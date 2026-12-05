// HTTP client and pure helpers for the WiTalk9 base. No Companion imports here, so this
// file can be tested directly against a base with plain Node.

export const PACK_COUNT = 16

// The six audio inputs/outputs on the base's Audio Settings page.
export const IO = {
	'4w_in': { label: '4-wire in', domain: 'line_param', flags: 'line_in_group_flags', gain: 'input_gain_value' },
	'4w_out': { label: '4-wire out', domain: 'line_param', flags: 'line_out_group_flags', gain: 'output_gain_value' },
	'35_mic': { label: '3.5mm mic', domain: 'call_voice', flags: 'mic_group_flags', gain: 'mic_gain_value' },
	'35_out': { label: '3.5mm out', domain: 'call_voice', flags: 'hp_group_flags', gain: 'out_gain_value' },
	usb_in: { label: 'USB in', domain: 'uac_param', flags: 'uac_in_group_flags', gain: null },
	usb_out: { label: 'USB out', domain: 'uac_param', flags: 'uac_out_group_flags', gain: null },
}

export const SCENE_DOMAINS = ['line_param', 'call_voice', 'uac_param']
export const ROLE_DOMAINS = ['role_group_config', 'headset_group_type']

// Fields the base expects for a headset slot when writing the roster.
const HEADSET_WRITE_FIELDS = [
	'role_group_type',
	'leader_sign',
	'chnnelA',
	'chnnelB',
	'audio_mode',
	'name',
	'mute_state',
]

export class WiTalkClient {
	constructor(host, timeoutMs = 4000) {
		this.url = `http://${host}/cgi-bin/webd.cgi`
		this.timeoutMs = timeoutMs
	}

	async getState() {
		const res = await fetch(this.url, { signal: AbortSignal.timeout(this.timeoutMs) })
		if (!res.ok) throw new Error(`GET failed: HTTP ${res.status}`)
		return res.json()
	}

	async post(body) {
		const res = await fetch(this.url, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(this.timeoutMs),
		})
		if (!res.ok) throw new Error(`POST failed: HTTP ${res.status}`)
	}
}

export function getPack(state, pack) {
	return state?.headset?.[pack - 1]
}

export function isPackMuted(state, pack) {
	return getPack(state, pack)?.mute_state === 1
}

export function isPackOnline(state, pack) {
	return getPack(state, pack)?.connect_state === 1
}

// Mute or unmute one pack. The base takes the whole 16-slot roster array, with null in
// every slot that should stay as it is (confirmed on firmware 1.26.0).
export function muteBody(state, pack, muted) {
	const target = getPack(state, pack)
	if (!target) throw new Error(`No headset slot ${pack}`)
	const slot = Object.fromEntries(HEADSET_WRITE_FIELDS.map((f) => [f, target[f]]))
	slot.mute_state = muted ? 1 : 0
	return { headset: state.headset.map((_, i) => (i === pack - 1 ? slot : null)) }
}

// The id the base uses to talk privately to one pack: the pack number for a leader pack,
// the pack number + 16 otherwise. Same rule as the base's own web console.
export function talkId(state, pack) {
	const h = getPack(state, pack)
	if (!h) throw new Error(`No headset slot ${pack}`)
	return h.leader_sign === 1 ? pack : pack + 16
}

// Which pack (1-16) the base is currently talking to privately, or 0.
export function talkingToPack(state) {
	const id = state?.call_ctrl?.single_device || 0
	if (!id) return 0
	for (let p = 1; p <= PACK_COUNT; p++) {
		const h = getPack(state, p)
		if (h && talkId(state, p) === id) return p
	}
	return 0
}

export function routeBody(state, ioKey, group, on) {
	const io = IO[ioKey]
	const flags = [...(state[io.domain]?.[io.flags] ?? [])]
	if (flags.length < group) throw new Error(`${io.label} has no group ${group}`)
	flags[group - 1] = !!on
	return { [io.domain]: { [io.flags]: flags } }
}

export function isRouted(state, ioKey, group) {
	const io = IO[ioKey]
	return state?.[io.domain]?.[io.flags]?.[group - 1] === true
}

export function gainBody(ioKey, value) {
	const io = IO[ioKey]
	if (!io.gain) throw new Error(`${io.label} has no gain control`)
	return { [io.domain]: { [io.gain]: clampGain(value) } }
}

export function getGain(state, ioKey) {
	const io = IO[ioKey]
	return io.gain ? state?.[io.domain]?.[io.gain] : undefined
}

export function clampGain(v) {
	return Math.max(0, Math.min(100, Math.round(Number(v) || 0)))
}

// ---------- scenes (same file format as tools/scenes/WiTalkScene.ps1) ----------

export function sceneFromState(name, state, includeRoles) {
	const domains = includeRoles ? [...SCENE_DOMAINS, ...ROLE_DOMAINS] : [...SCENE_DOMAINS]
	const captured = {}
	for (const d of domains) {
		if (state[d] === undefined) throw new Error(`Base state has no '${d}' domain`)
		captured[d] = state[d]
	}
	return {
		meta: {
			name,
			saved: new Date().toISOString().slice(0, 19),
			firmware: (state.device_firmware_current_version || []).join('.'),
			domains,
		},
		state: captured,
	}
}

// Domains where the base differs from the scene.
export function sceneDiffDomains(scene, state) {
	return scene.meta.domains.filter((d) => !deepEqual(scene.state[d], state[d]))
}

export function parseSceneFile(text) {
	return JSON.parse(text.replace(/^﻿/, '')) // PowerShell 5.1 writes a UTF-8 BOM
}

export function isValidSceneName(name) {
	return typeof name === 'string' && /^[A-Za-z0-9._-]+$/.test(name)
}

export function deepEqual(a, b) {
	if (a === b) return true
	if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false
	if (Array.isArray(a) !== Array.isArray(b)) return false
	const ka = Object.keys(a)
	const kb = Object.keys(b)
	if (ka.length !== kb.length) return false
	return ka.every((k) => deepEqual(a[k], b[k]))
}
