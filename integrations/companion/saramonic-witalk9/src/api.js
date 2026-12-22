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

	// While it is busy applying a change, the base sometimes answers with a short text message
	// instead of JSON. Retry a few times before giving up.
	async getState(tries = 4) {
		let lastText = ''
		for (let i = 0; i < tries; i++) {
			const res = await fetch(this.url, { signal: AbortSignal.timeout(this.timeoutMs) })
			if (!res.ok) throw new Error(`GET failed: HTTP ${res.status}`)
			lastText = await res.text()
			try {
				return JSON.parse(lastText.replace(/^\uFEFF/, ''))
			} catch {
				await new Promise((r) => setTimeout(r, 250))
			}
		}
		throw new Error(`Base sent a non-JSON reply: ${lastText.slice(0, 80)}`)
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

// Headset talk modes (audio_mode).
export const AUDIO_MODE = { TALK: 0, LISTEN_ONLY: 1, TALK_LISTEN: 2, LISTEN_PTT: 3 }

// Two different things silence a headset:
// - Muted from here: the pack is in Listen Only mode. This is what mute/kill controls, because
//   switching to Listen Only reliably silences the mic (confirmed on a live base).
// - Mic off on the headset: `mute_state` mirrors the headset's own mic button. The base
//   reports it, but writing it doesn't reliably mute or unmute, so this module only reads it.
export function isPackMuted(state, pack) {
	return getPack(state, pack)?.audio_mode === AUDIO_MODE.LISTEN_ONLY
}

// The headset's own mic button is off.
export function isMicOff(state, pack) {
	return getPack(state, pack)?.mute_state === 1
}

export function isPackOnline(state, pack) {
	return getPack(state, pack)?.connect_state === 1
}

// The talk mode to put a pack back to when it's unmuted: what it had before the mute if we
// remember it, else its role's default, else Talk & Listen.
export function talkModeFor(state, pack, remembered) {
	if (remembered !== undefined && remembered !== AUDIO_MODE.LISTEN_ONLY) return remembered
	const h = getPack(state, pack)
	if (h && h.audio_mode !== AUDIO_MODE.LISTEN_ONLY) return h.audio_mode
	const roleMode = state?.role_group_config?.[h?.role_group_type]?.call_audio_mode
	if (roleMode !== undefined && roleMode !== AUDIO_MODE.LISTEN_ONLY) return roleMode
	return AUDIO_MODE.TALK_LISTEN
}

// Mute or unmute one pack. The base takes the 16-slot roster array with null in every slot
// that should stay as it is. Only the changed fields are sent: a slot with just
// { audio_mode } keeps its name and groups, so a slightly stale read can't write old values
// back. If a base ignores a partial slot, fullHeadsetBody() resends the whole record.
// `memory` (optional, { packNumber: audio_mode }) remembers each pack's talk mode across a
// mute so unmute can restore it; it is updated in place.
export function muteBody(state, pack, muted, memory) {
	return muteManyBody(state, { [pack]: muted }, memory)
}

// Mute/unmute several packs in one request: changes = { packNumber: true(mute)/false(live) }.
export function muteManyBody(state, changes, memory = {}) {
	const headset = state.headset.map(() => null)
	for (const [p, muted] of Object.entries(changes)) {
		const n = Number(p)
		const target = getPack(state, n)
		if (!target) throw new Error(`No headset slot ${p}`)
		const slot = {}
		if (muted) {
			if (target.audio_mode !== AUDIO_MODE.LISTEN_ONLY) memory[n] = target.audio_mode
			slot.audio_mode = AUDIO_MODE.LISTEN_ONLY
		} else {
			slot.audio_mode = talkModeFor(state, n, memory[n])
			delete memory[n]
		}
		headset[n - 1] = slot
	}
	return { headset }
}

export const AUDIO_MODE_LABELS = ['Talk', 'Listen Only', 'Talk & Listen', 'Listen & PTT']

// Set one pack's talk mode. Listen Only counts as muted; any other mode forgets the
// remembered pre-mute mode. The headset's own mic button (mute_state) is left alone.
export function talkModeBody(state, pack, mode, memory = {}) {
	const n = Number(pack)
	const m = Number(mode)
	if (!AUDIO_MODE_LABELS[m]) throw new Error(`Unknown talk mode ${mode}`)
	const target = getPack(state, n)
	if (!target) throw new Error(`No headset slot ${pack}`)
	const slot = { audio_mode: m }
	if (m === AUDIO_MODE.LISTEN_ONLY) {
		if (target.audio_mode !== AUDIO_MODE.LISTEN_ONLY) memory[n] = target.audio_mode
	} else delete memory[n]
	const headset = state.headset.map(() => null)
	headset[n - 1] = slot
	return { headset }
}

// The same change as a full headset record (every write field), for bases that need it.
export function fullHeadsetBody(state, body) {
	return {
		headset: body.headset.map((slot, i) => {
			if (!slot) return null
			const h = state.headset[i]
			return { ...Object.fromEntries(HEADSET_WRITE_FIELDS.map((f) => [f, h[f]])), ...slot }
		}),
	}
}

// Rename one pack (the name shown on the base and on every button).
export function renameBody(state, pack, name) {
	const n = Number(pack)
	const target = getPack(state, n)
	if (!target) throw new Error(`No headset slot ${pack}`)
	const slot = { name: String(name ?? '').trim() }
	const headset = state.headset.map(() => null)
	headset[n - 1] = slot
	return { headset }
}

// Next talk mode for the "cycle" button: Talk & Listen -> Listen & PTT -> Listen Only -> ...
export function nextTalkMode(current) {
	const order = [AUDIO_MODE.TALK_LISTEN, AUDIO_MODE.LISTEN_PTT, AUDIO_MODE.LISTEN_ONLY]
	const i = order.indexOf(current)
	return i < 0 ? AUDIO_MODE.TALK_LISTEN : order[(i + 1) % order.length]
}

// Base power: power_type 1 = external power, 0 = battery. battery_capacity is a level
// (seen from 1 when low to 5 when full); on external power it reads 255.
export function baseOnBattery(state) {
	return state?.device?.power_type === 0
}

export function baseBatteryLevel(state) {
	return baseOnBattery(state) ? state.device.battery_capacity : null
}

// Every group on or off for some inputs/outputs (default: all six), in one request.
export function routeAllBody(ioKeys = Object.keys(IO), on = true) {
	const body = {}
	for (const k of ioKeys) {
		const io = IO[k]
		if (!io) throw new Error(`Unknown input/output '${k}'`)
		body[io.domain] = { ...(body[io.domain] || {}), [io.flags]: Array(8).fill(!!on) }
	}
	return body
}

// Locate (make a pack signal). Some firmware ignores flag: 1 and needs a real boolean.
export function locateBody(pack, on, seconds = 60) {
	return { headset_find: { id: Number(pack), flag: !!on, timeout: on ? seconds : 0 } }
}

// ---------- roles and kill scopes ----------

// Role names as the base's English web UI shows them. Custom roles (pos_num > 8) use their own name.
const ROLE_NAMES = ['Directing', 'Switcher', 'Production', 'Cam', 'Audio', 'Lighting', 'Roaming', 'Unassigned']

export function roleName(state, type) {
	const cfg = state?.role_group_config?.[type]
	if (cfg && cfg.pos_num > 8 && cfg.group_name?.trim()) return cfg.group_name.trim()
	return ROLE_NAMES[type] ?? `Role ${type}`
}

export function packInScope(h, scope) {
	if (!scope || scope === 'all') return true
	const [kind, v] = String(scope).split(':')
	const n = Number(v)
	if (kind === 'role') return h.role_group_type === n
	if (kind === 'group') return h.chnnelB === n || (n === 1 && h.chnnelA === 1)
	return false
}

export function scopeLabel(state, scope) {
	if (!scope || scope === 'all') return 'all packs'
	const [kind, v] = String(scope).split(':')
	return kind === 'role' ? `role ${roleName(state, Number(v))}` : `group ${v}`
}

// Kill scopes for dropdowns: all packs, each role that has paired packs, groups 1-8.
export function scopeChoices(state) {
	const out = [{ id: 'all', label: 'All packs' }]
	const counts = new Map()
	for (const h of state?.headset || []) {
		if (h.pair_state === 1) counts.set(h.role_group_type, (counts.get(h.role_group_type) || 0) + 1)
	}
	for (const [t, c] of [...counts].sort((a, b) => a[0] - b[0])) {
		out.push({ id: `role:${t}`, label: `Role: ${roleName(state, t)} (${c} paired)` })
	}
	for (let g = 1; g <= 8; g++) out.push({ id: `group:${g}`, label: `Group ${g}` })
	return out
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
