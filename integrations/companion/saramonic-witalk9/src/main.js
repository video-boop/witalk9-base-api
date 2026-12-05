import { InstanceBase, InstanceStatus } from '@companion-module/base'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
	WiTalkClient,
	PACK_COUNT,
	getPack,
	isValidSceneName,
	parseSceneFile,
	sceneDiffDomains,
	sceneFromState,
} from './api.js'
import { UpgradeScripts } from './upgrades.js'
import { UpdateActions } from './actions.js'
import { UpdateFeedbacks } from './feedbacks.js'
import { UpdateVariableDefinitions, UpdateVariableValues } from './variables.js'
import { UpdatePresets } from './presets.js'

export { UpgradeScripts }

export default class WiTalkInstance extends InstanceBase {
	constructor(internal) {
		super(internal)
		this.state = null
		this.timer = null
		this.polling = false
		this.packNamesKey = ''
		this.sceneCache = new Map()
		this.lastScene = ''
	}

	async init(config) {
		this.config = config
		this.rebuildDefinitions()
		this.start()
	}

	async configUpdated(config) {
		this.config = config
		this.stop()
		this.sceneCache.clear()
		this.start()
	}

	async destroy() {
		this.stop()
	}

	getConfigFields() {
		return [
			{
				type: 'static-text',
				id: 'info',
				label: 'Unofficial module',
				value:
					'Controls the WiTalk9 base over its network HTTP API. The base must be reachable on the network ' +
					'(Ethernet or Wi-Fi), not just USB. Find its IP under Settings > Network on the base.',
				width: 12,
			},
			{ type: 'textinput', id: 'host', label: 'Base IP address', default: '192.168.0.60', width: 6 },
			{
				type: 'number',
				id: 'poll_ms',
				label: 'Poll interval (ms)',
				default: 1000,
				min: 250,
				max: 10000,
				width: 6,
			},
			{
				type: 'number',
				id: 'battery_low',
				label: 'Low battery at or below (pack battery level, 0-4)',
				default: 1,
				min: 0,
				max: 4,
				width: 6,
			},
			{
				type: 'textinput',
				id: 'scene_dir',
				label: 'Scene folder (blank = WiTalkScenes in your user folder)',
				default: '',
				width: 12,
			},
		]
	}

	// ---------- polling ----------

	start() {
		const host = (this.config.host || '').trim()
		if (!host) {
			this.updateStatus(InstanceStatus.BadConfig, 'Set the base IP address')
			return
		}
		this.client = new WiTalkClient(host)
		this.updateStatus(InstanceStatus.Connecting)
		this.poll()
		this.timer = setInterval(() => this.poll(), Math.max(250, Number(this.config.poll_ms) || 1000))
	}

	stop() {
		if (this.timer) clearInterval(this.timer)
		this.timer = null
	}

	async poll() {
		if (this.polling || !this.client) return
		this.polling = true
		try {
			this.applyState(await this.client.getState())
		} catch (e) {
			if (this.state !== null) this.log('warn', `Lost contact with the base: ${e.message}`)
			this.state = null
			this.updateStatus(InstanceStatus.ConnectionFailure, e.message)
			UpdateVariableValues(this)
			this.checkAllFeedbacks()
		} finally {
			this.polling = false
		}
	}

	applyState(state) {
		const wasDown = this.state === null
		this.state = state
		if (wasDown) {
			this.updateStatus(InstanceStatus.Ok)
			this.log(
				'info',
				`Connected to ${state.device_name} (firmware ${(state.device_firmware_current_version || []).join('.')})`,
			)
		}
		// Pack names appear in dropdowns and preset names, so rebuild those when they change.
		const key = state.headset?.map((h) => `${h.name}|${h.pair_state}`).join(',') ?? ''
		if (key !== this.packNamesKey) {
			this.packNamesKey = key
			this.rebuildDefinitions()
		}
		UpdateVariableValues(this)
		this.checkAllFeedbacks()
	}

	rebuildDefinitions() {
		UpdateActions(this)
		UpdateFeedbacks(this)
		UpdateVariableDefinitions(this)
		UpdatePresets(this)
	}

	// Read the base fresh before a read-modify-write, so we never write stale data.
	async freshState() {
		const s = await this.client.getState()
		this.applyState(s)
		return s
	}

	async send(body) {
		if (!this.client) throw new Error('No base configured')
		await this.client.post(body)
		await this.poll()
	}

	// ---------- helpers for actions/feedbacks ----------

	packLabel(n) {
		const h = getPack(this.state, n)
		const name = h?.name ? ` ${h.name}` : ''
		const unpaired = h && h.pair_state !== 1 ? ' (not paired)' : ''
		return `Pack ${n}${name}${unpaired}`
	}

	packChoices() {
		return Array.from({ length: PACK_COUNT }, (_, i) => ({ id: i + 1, label: this.packLabel(i + 1) }))
	}

	// ---------- scenes ----------

	sceneDir() {
		const dir = (this.config.scene_dir || '').trim()
		return dir || path.join(os.homedir(), 'WiTalkScenes')
	}

	scenePath(name) {
		if (!isValidSceneName(name)) throw new Error(`Bad scene name '${name}': use letters, digits, '.', '_' or '-'`)
		return path.join(this.sceneDir(), `${name}.json`)
	}

	async loadScene(name, maxAgeMs = 3000) {
		const cached = this.sceneCache.get(name)
		if (cached && Date.now() - cached.at < maxAgeMs) return cached.scene
		let scene = null
		try {
			scene = parseSceneFile(await fs.readFile(this.scenePath(name), 'utf8'))
		} catch (e) {
			if (e.code !== 'ENOENT') this.log('warn', `Can't read scene '${name}': ${e.message}`)
		}
		this.sceneCache.set(name, { scene, at: Date.now() })
		return scene
	}

	async saveScene(name, includeRoles) {
		const state = await this.freshState()
		const scene = sceneFromState(name, state, includeRoles)
		await fs.mkdir(this.sceneDir(), { recursive: true })
		await fs.writeFile(this.scenePath(name), JSON.stringify(scene, null, 2), 'utf8')
		this.sceneCache.delete(name)
		this.log('info', `Saved scene '${name}' to ${this.scenePath(name)}`)
		this.checkFeedbacks('scene_active')
	}

	async recallScene(name) {
		const scene = await this.loadScene(name, 0)
		if (!scene) throw new Error(`No scene '${name}' in ${this.sceneDir()}`)
		const state = await this.freshState()
		const fw = (state.device_firmware_current_version || []).join('.')
		if (scene.meta.firmware && scene.meta.firmware !== fw) {
			this.log('warn', `Scene '${name}' was saved on firmware ${scene.meta.firmware}; base is on ${fw}`)
		}
		const changed = sceneDiffDomains(scene, state)
		for (const d of changed) await this.client.post({ [d]: scene.state[d] })
		const after = await this.freshState()
		const left = sceneDiffDomains(scene, after)
		this.lastScene = name
		UpdateVariableValues(this)
		if (left.length) throw new Error(`Scene '${name}' recalled, but these didn't take: ${left.join(', ')}`)
		this.log(
			'info',
			changed.length ? `Recalled scene '${name}' (${changed.join(', ')})` : `Scene '${name}' already active`,
		)
	}
}
