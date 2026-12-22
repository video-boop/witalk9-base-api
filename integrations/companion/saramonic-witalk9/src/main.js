import { InstanceBase, InstanceStatus } from '@companion-module/base'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
	WiTalkClient,
	PACK_COUNT,
	getPack,
	muteManyBody,
	baseBatteryLevel,
	isPackMuted,
	packInScope,
	scopeLabel,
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
		// pack health
		this.blinkOn = false
		this.blinkTimer = null
		this.seenOnline = new Set() // packs seen online since start / last acknowledge
		this.lostPacks = new Set() // packs that dropped offline after being seen online
		this.lowBattPacks = new Set()
		this.battSnooze = new Map() // pack -> battery level when its low-battery alert was acknowledged
		// director kill: mute state of each pack before kill-all, so it can be put back
		this.killSnapshot = null
		// talk mode of each pack before it was muted (mute = Listen Only), so unmute can restore it
		this.talkModes = {}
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
				type: 'number',
				id: 'base_battery_low',
				label: 'Base on battery: alert at or below (base battery level, about 1-5; 0 = off)',
				default: 1,
				min: 0,
				max: 5,
				width: 6,
			},
			{
				type: 'number',
				id: 'weak_signal',
				label: 'Weak signal at or below (pack signal level, 0-5; 0 = off)',
				default: 1,
				min: 0,
				max: 5,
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
		// Flash alert buttons twice a second while anything needs attention.
		this.blinkTimer = setInterval(() => {
			this.blinkOn = !this.blinkOn
			if (this.blinkOn || this.allAlerts().length) this.checkFeedbacks('pack_alert', 'any_alert')
		}, 500)
	}

	stop() {
		if (this.timer) clearInterval(this.timer)
		if (this.blinkTimer) clearInterval(this.blinkTimer)
		this.timer = null
		this.blinkTimer = null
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
		const key = state.headset?.map((h) => `${h.name}|${h.pair_state}|${h.role_group_type}`).join(',') ?? ''
		if (key !== this.packNamesKey) {
			this.packNamesKey = key
			this.rebuildDefinitions()
		}
		this.trackHealth(state)
		UpdateVariableValues(this)
		this.checkAllFeedbacks()
	}

	// ---------- pack health ----------

	trackHealth(state) {
		const low = Number(this.config.battery_low ?? 1)
		for (let n = 1; n <= PACK_COUNT; n++) {
			const h = getPack(state, n)
			if (!h) continue
			const label = this.packLabel(n)
			if (h.connect_state === 1) {
				if (this.lostPacks.delete(n)) this.log('info', `${label} is back online`)
				this.seenOnline.add(n)
				const isLow = h.electric_quantity <= low
				if (isLow && !this.lowBattPacks.has(n)) this.log('warn', `${label} battery low (${h.electric_quantity}/4)`)
				if (isLow) this.lowBattPacks.add(n)
				else this.lowBattPacks.delete(n)
				// A snoozed low-battery alert comes back when the level changes.
				if (this.battSnooze.has(n) && this.battSnooze.get(n) !== h.electric_quantity) this.battSnooze.delete(n)
			} else {
				this.lowBattPacks.delete(n)
				if (this.seenOnline.has(n) && h.pair_state === 1 && !this.lostPacks.has(n)) {
					this.lostPacks.add(n)
					this.log('warn', `${label} dropped offline`)
				}
			}
		}
	}

	// Problems for one pack, most urgent first: 'LOST', 'LOW BATT', 'WEAK SIG'.
	packAlerts(n) {
		const h = getPack(this.state, n)
		const out = []
		if (this.lostPacks.has(n)) out.push('LOST')
		if (h?.connect_state === 1) {
			if (this.lowBattPacks.has(n) && this.battSnooze.get(n) !== h.electric_quantity) out.push('LOW BATT')
			const weak = Number(this.config.weak_signal ?? 1)
			if (weak > 0 && h.signal_rssi <= weak) out.push('WEAK SIG')
		}
		return out
	}

	allAlerts() {
		if (!this.state) return []
		const out = []
		const baseLow = Number(this.config.base_battery_low ?? 1)
		const lvl = baseBatteryLevel(this.state)
		if (baseLow > 0 && lvl !== null && lvl <= baseLow) out.push({ pack: 0, text: 'BASE LOW BATT' })
		for (let n = 1; n <= PACK_COUNT; n++) for (const text of this.packAlerts(n)) out.push({ pack: n, text })
		return out
	}

	// Clear "lost" alerts. Packs that are offline now won't alert again until they've been back online.
	acknowledgeAlerts() {
		// Snooze low-battery alerts until each pack's level changes.
		for (const n of this.lowBattPacks) this.battSnooze.set(n, getPack(this.state, n)?.electric_quantity)
		this.lostPacks.clear()
		this.seenOnline = new Set(
			(this.state?.headset || []).map((h, i) => (h.connect_state === 1 ? i + 1 : 0)).filter(Boolean),
		)
		UpdateVariableValues(this)
		this.checkFeedbacks('pack_alert', 'any_alert')
		this.log('info', 'Pack alerts acknowledged')
	}

	// ---------- director kill ----------

	// Mute every paired pack in scope except the kept ones. Remembers what each pack was,
	// so restoreKill() can put back exactly what was live.
	// scope: 'all', 'role:<type>' (a role section, e.g. Production) or 'group:<n>'.
	async killAll({ scope = 'all', keepLeaders = true, keep = [] } = {}) {
		const state = await this.freshState()
		const keepSet = new Set((keep || []).map(Number))
		const changes = {}
		const snapshot = { ...(this.killSnapshot || {}) }
		state.headset.forEach((h, i) => {
			const n = i + 1
			if (h.pair_state !== 1 || keepSet.has(n)) return
			if (keepLeaders && h.leader_sign === 1) return
			if (!packInScope(h, scope)) return
			const muted = isPackMuted(state, n)
			if (!(n in snapshot)) snapshot[n] = muted ? 1 : 0
			if (!muted) changes[n] = true
		})
		this.killSnapshot = snapshot
		if (Object.keys(changes).length) await this.client.post(muteManyBody(state, changes, this.talkModes))
		await this.poll()
		this.log('warn', `Kill (${scopeLabel(state, scope)}): muted ${Object.keys(changes).length} pack(s)`)
	}

	// Director-only talk: press = kill everyone except the kept packs and open an all-call;
	// release = end the call and put back whoever was live. If a kill was already on before
	// the press, the release leaves it on.
	async directorTalkStart(opts) {
		this.directorOwnsKill = this.killSnapshot === null
		await this.killAll({ scope: 'all', ...opts })
		await this.send({ call_ctrl: { broadcast_group: 1, single_device: 0 } })
	}

	async directorTalkStop() {
		await this.send({ call_ctrl: { broadcast_group: 0, single_device: 0 } })
		if (this.directorOwnsKill) await this.restoreKill()
		this.directorOwnsKill = false
	}

	async restoreKill() {
		const snap = this.killSnapshot
		this.killSnapshot = null
		if (!snap) return
		const state = await this.freshState()
		const changes = {}
		for (const [n, was] of Object.entries(snap)) {
			if (was === 0 && isPackMuted(state, Number(n))) changes[n] = false
		}
		if (Object.keys(changes).length) await this.client.post(muteManyBody(state, changes, this.talkModes))
		await this.poll()
		this.log('info', `Kill released: ${Object.keys(changes).length} pack(s) back live`)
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
		if (body.headset) await this.confirmHeadsetWrite(body)
		await this.poll()
	}

	// The base applies headset changes asynchronously and its reads can lag a little, so wait
	// (up to 5 s) until the change shows before reading state for the next step. Resending is
	// avoided: the base queues writes, so a resend can land after a newer change and undo it.
	async confirmHeadsetWrite(body, timeoutMs = 5000) {
		const fields = ['audio_mode', 'name']
		const matches = (st) =>
			body.headset.every(
				(slot, i) => !slot || fields.every((f) => slot[f] === undefined || st.headset?.[i]?.[f] === slot[f]),
			)
		for (let waited = 0; waited < timeoutMs; waited += 500) {
			if (matches(await this.client.getState())) return
			await new Promise((r) => setTimeout(r, 500))
		}
		this.log('warn', 'The base has not shown a headset change after 5 seconds')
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
