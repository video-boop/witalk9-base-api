// End-to-end test of the module against a real base, without Companion.
// Runs the real module class with a stand-in for Companion's host context, presses
// actions, checks feedbacks/variables, and puts every setting back the way it was.
//
//   node test/live-test.mjs [baseIp] [psSceneDir]
//
// Changes it makes (all reverted): pack 2 mute, USB-out group 8, 4-wire out gain,
// private talk to packs 1 and 2, all-call. Packs should be offline or not in use.

import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import WiTalkInstance from '../src/main.js'
import { deepEqual, isPackMuted, WiTalkClient } from '../src/api.js'
// Muted = can't be heard (Listen Only or the mute flag), the same rule as the module.
const mutedOf = (st, i) => (isPackMuted(st, i + 1) ? 1 : 0)

const host = process.argv[2] || '192.168.0.60'
const psSceneDir = process.argv[3] || ''
const client = new WiTalkClient(host)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let failures = 0
const check = (ok, msg) => {
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`)
	if (!ok) failures++
}

// ---- stand-in for Companion's host context ----
const host_ = {
	actions: {},
	feedbacks: {},
	variables: {},
	values: {},
	presets: null,
	sections: null,
	status: null,
	logs: [],
}
const context = {
	_isInstanceContext: true,
	id: 'test',
	label: 'witalk9',
	upgradeScripts: [],
	saveConfig() {},
	updateStatus: (s, m) => (host_.status = [s, m]),
	oscSend() {},
	setActionDefinitions: (d) => (host_.actions = d),
	setFeedbackDefinitions: (d) => (host_.feedbacks = d),
	setPresetDefinitions: (s, p) => ((host_.sections = s), (host_.presets = p)),
	setCompositeElementDefinitions() {},
	setVariableDefinitions: (d) => (host_.variables = d),
	setVariableValues: (v) => Object.assign(host_.values, v),
	getVariableValue: (id) => host_.values[id],
	checkFeedbacks() {},
	checkFeedbacksById() {},
	checkAllFeedbacks() {},
	subscribeActions() {},
	unsubscribeActions() {},
	unsubscribeFeedbacks() {},
	recordAction() {},
}

const tmpScenes = await fs.mkdtemp(path.join(os.tmpdir(), 'witalk-scenes-'))
if (psSceneDir) {
	for (const f of await fs.readdir(psSceneDir)) await fs.copyFile(path.join(psSceneDir, f), path.join(tmpScenes, f))
}

const before = await client.getState()
const P = before.headset.findIndex((h) => h.connect_state === 1) + 1 || 2
console.log(`Mic kill / talk tests use pack ${P}${before.headset[P - 1].connect_state ? ' (ONLINE)' : ' (offline)'}`)
const inst = new WiTalkInstance(context)
inst.log = (level, msg) => host_.logs.push(`${level}: ${msg}`)
await inst.init({ host, poll_ms: 1000, battery_low: 1, scene_dir: tmpScenes })
await sleep(1500)

const strip = (hs) => (Array.isArray(hs) ? hs.map(stripOne) : stripOne(hs))
const stripOne = ({ signal_rssi, electric_quantity, charge_state, ...h }) => h
const press = async (id, options) => host_.actions[id].callback({ options }, {})
const fb = async (id, options) => host_.feedbacks[id].callback({ options }, {})
const base = () => client.getState()
// The base applies some writes a moment later (e.g. right after routing changes): wait up to `ms`.
const baseWhen = async (ok, ms = 4000) => {
	const end = Date.now() + ms
	for (;;) {
		const st = await base()
		if (ok(st) || Date.now() > end) return st
		await sleep(250)
	}
}

try {
	// ---- definitions ----
	check(host_.status?.[0] === 'ok', `status ok (got ${host_.status})`)
	check(Object.keys(host_.actions).length >= 10, `${Object.keys(host_.actions).length} actions defined`)
	check(Object.keys(host_.feedbacks).length >= 7, `${Object.keys(host_.feedbacks).length} feedbacks defined`)
	check(Object.keys(host_.variables).length > 100, `${Object.keys(host_.variables).length} variables defined`)
	const presetIds = Object.keys(host_.presets)
	const badRefs = []
	for (const [pid, p] of Object.entries(host_.presets)) {
		for (const step of p.steps)
			for (const a of [...step.down, ...step.up]) if (!host_.actions[a.actionId]) badRefs.push(`${pid}:${a.actionId}`)
		for (const f of p.feedbacks) if (!host_.feedbacks[f.feedbackId]) badRefs.push(`${pid}:${f.feedbackId}`)
	}
	const listed = host_.sections.flatMap((s) => s.definitions)
	check(badRefs.length === 0, `${presetIds.length} presets, all action/feedback ids exist ${badRefs.join(' ')}`)
	check(deepEqual([...listed].sort(), [...presetIds].sort()), 'every preset is listed in a section')
	check(
		host_.values.pack_2_name === (before.headset[1].name || 'Pack 2'),
		`pack_2_name = "${host_.values.pack_2_name}"`,
	)
	check(host_.values.gain_4w_out === before.line_param.output_gain_value, `gain_4w_out = ${host_.values.gain_4w_out}`)

	// ---- mic kill ----
	const m0 = mutedOf(before, P - 1)
	await press('pack_mute', { pack: P, mode: 'toggle' })
	let s = await base()
	check(
		mutedOf(s, P - 1) === 1 - m0,
		`mic kill toggles pack ${P} (${m0} -> ${mutedOf(s, P - 1)}, talk mode ${s.headset[P - 1].audio_mode})`,
	)
	check((await fb('pack_muted', { pack: P })) === (mutedOf(s, P - 1) === 1), 'pack_muted feedback matches base')
	check(
		host_.values[`pack_${P}_status`] ===
			(s.headset[P - 1].connect_state !== 1 ? 'OFFLINE' : mutedOf(s, P - 1) ? 'MUTED' : 'LIVE'),
		`pack_${P}_status = ${host_.values[`pack_${P}_status`]}`,
	)
	check(
		s.headset.every((h, i) => i === P - 1 || deepEqual(strip(h), strip(before.headset[i]))),
		'no other pack changed',
	)
	await press('pack_mute', { pack: P, mode: m0 === 1 ? 'mute' : 'unmute' })
	s = await base()
	check(
		mutedOf(s, P - 1) === m0 && s.headset[P - 1].audio_mode === before.headset[P - 1].audio_mode,
		`pack ${P} mute and talk mode restored`,
	)

	// ---- routing ----
	const r0 = before.uac_param.uac_out_group_flags[7]
	await press('route', { io: 'usb_out', group: 8, mode: 'toggle' })
	s = await base()
	check(s.uac_param.uac_out_group_flags[7] === !r0, `USB out group 8 toggled (${r0} -> ${!r0})`)
	check((await fb('routed', { io: 'usb_out', group: 8 })) === !r0, 'routed feedback matches base')
	await press('route', { io: 'usb_out', group: 8, mode: r0 ? 'on' : 'off' })
	check((await base()).uac_param.uac_out_group_flags[7] === r0, 'USB out group 8 restored')

	// ---- route all ----
	await press('route_all', { io: 'usb_out', mode: 'off' })
	s = await base()
	check(
		s.uac_param.uac_out_group_flags.every((f) => f === false),
		'route_all: USB out all groups off',
	)
	check(deepEqual(s.uac_param.uac_in_group_flags, before.uac_param.uac_in_group_flags), 'route_all: USB in untouched')
	await press('route_all', { io: 'all', mode: 'on' })
	s = await base()
	check(
		['line_param', 'call_voice', 'uac_param'].every((d) =>
			Object.values(s[d])
				.filter(Array.isArray)
				.every((a) => a.every((f) => f === true)),
		),
		'route_all: every input/output all groups on',
	)
	for (const d of ['line_param', 'call_voice', 'uac_param']) await client.post({ [d]: before[d] })

	// ---- talk mode ----
	const mode0 = before.headset[P - 1].audio_mode
	const testMode = mode0 === 3 ? 0 : 3
	await press('pack_talk_mode', { pack: P, mode: testMode })
	s = await baseWhen((st) => st.headset[P - 1].audio_mode === testMode)
	await inst.poll()
	check(s.headset[P - 1].audio_mode === testMode, `talk mode set to ${testMode} on pack ${P}`)
	check((await fb('pack_talk_mode', { pack: P, mode: testMode })) === true, 'pack_talk_mode feedback matches')
	check(
		host_.values[`pack_${P}_mode`] === ['Talk', 'Listen Only', 'Talk & Listen', 'Listen & PTT'][testMode],
		`pack_${P}_mode = ${host_.values[`pack_${P}_mode`]}`,
	)
	check(
		s.headset.every((h, i) => i === P - 1 || deepEqual(strip(h), strip(before.headset[i]))),
		'talk mode: no other pack changed',
	)
	await press('pack_talk_mode', { pack: P, mode: mode0 })
	s = await baseWhen((st) => st.headset[P - 1].audio_mode === mode0)
	check(
		s.headset[P - 1].audio_mode === mode0 && s.headset[P - 1].mute_state === before.headset[P - 1].mute_state,
		'talk mode restored',
	)

	// ---- v0.5: cycle, rename, base power, presets ----
	{
		const m0c = (await base()).headset[P - 1].audio_mode
		await press('pack_talk_mode', { pack: P, mode: 'cycle' })
		const want = { 2: 3, 3: 1, 1: 2 }[m0c] ?? 2
		s = await baseWhen((st) => st.headset[P - 1].audio_mode === want)
		check(s.headset[P - 1].audio_mode === want, `talk mode cycle ${m0c} -> ${want}`)
		await press('pack_talk_mode', { pack: P, mode: m0c })
		await baseWhen((st) => st.headset[P - 1].audio_mode === m0c)

		const name0 = before.headset[P - 1].name
		await press('pack_rename', { pack: P, name: 'ZTEST' })
		s = await baseWhen((st) => st.headset[P - 1].name === 'ZTEST')
		check(s.headset[P - 1].name === 'ZTEST', 'rename pack')
		await inst.poll()
		check(host_.values[`pack_${P}_name`] === 'ZTEST', 'renamed pack name shows in variable')
		await sleep(2000) // let the base settle: back-to-back writes to one field can land out of order
		await press('pack_rename', { pack: P, name: name0 })
		s = await baseWhen((st) => st.headset[P - 1].name === name0)
		check(s.headset[P - 1].name === name0, `rename restored to "${name0}"`)

		check(['EXTERNAL', 'BATTERY'].includes(host_.values.base_power), `base_power = ${host_.values.base_power}`)
		check(
			!!host_.presets.base_power && !!host_.presets[`talk_mode_${P}`] && !!host_.presets.scene_save_show,
			'new presets exist',
		)
		const roleT0 = before.headset[P - 1].role_group_type
		check(!!host_.presets[`kill_role_${roleT0}`], `kill preset for role ${roleT0} in use`)
	}

	// ---- gain ----
	const g0 = before.line_param.output_gain_value
	await press('gain_adjust', { io: '4w_out', step: 5 })
	check((await base()).line_param.output_gain_value === Math.min(100, g0 + 5), `gain nudge +5 (${g0} -> ${g0 + 5})`)
	check(host_.values.gain_4w_out === Math.min(100, g0 + 5), 'gain variable updated after action')
	await press('gain_set', { io: '4w_out', value: g0 })
	check((await base()).line_param.output_gain_value === g0, 'gain restored')

	// ---- talk to one pack ----
	for (const pack of [...new Set([1, P])]) {
		const leader = before.headset[pack - 1].leader_sign === 1
		await press('talk_pack', { pack, mode: 'start' })
		s = await base()
		const want = leader ? pack : pack + 16
		check(
			s.call_ctrl.single_device === want,
			`talk to pack ${pack} sends id ${want} (${leader ? 'leader' : 'member'}); base has ${s.call_ctrl.single_device}`,
		)
		check(
			(await fb('talking_to_pack', { pack })) === true && host_.values.talk_pack === pack,
			`talking_to_pack feedback + variable for pack ${pack}`,
		)
		await press('talk_pack', { pack, mode: 'stop' })
		check((await base()).call_ctrl.single_device === 0, `talk to pack ${pack} stopped`)
	}

	// ---- all-call ----
	await press('all_call', { group: 1, mode: 'start' })
	check((await base()).call_ctrl.broadcast_group === 1, 'all-call starts')
	check((await fb('call_active', { group: 0 })) === true, 'call_active feedback on')
	await press('all_call', { group: 1, mode: 'stop' })
	check((await base()).call_ctrl.broadcast_group === 0, 'all-call stops')

	// ---- director kill / restore ----
	const muteMap = (st) => st.headset.map((h, i) => mutedOf(st, i))
	const m_before = muteMap(await base())
	await press('kill', { scope: 'all', keep_leaders: true, keep: [], mode: 'kill' })
	s = await base()
	const expectKilled = before.headset.map((h, i) => (h.pair_state === 1 && !(h.leader_sign === 1) ? 1 : m_before[i]))
	check(deepEqual(muteMap(s), expectKilled), `kill all: every paired non-leader pack muted [${muteMap(s)}]`)
	check(
		(await fb('kill_active', {})) === true && host_.values.kill_active === true,
		'kill_active feedback + variable on',
	)
	check(
		before.headset.every((h, i) => h.leader_sign !== 1 || mutedOf(s, i) === m_before[i]),
		'leader pack (director) left alone',
	)
	await press('kill', { scope: 'all', keep_leaders: true, keep: [], mode: 'restore' })
	check(deepEqual(muteMap(await base()), m_before), `restore puts every mic back as it was [${m_before}]`)
	check((await fb('kill_active', {})) === false, 'kill_active off after restore')

	// keep a specific pack live
	await press('kill', { scope: 'all', keep_leaders: true, keep: [P], mode: 'kill' })
	check(mutedOf(await base(), P - 1) === m_before[P - 1], `"keep pack ${P}" leaves it as it was`)
	await press('kill', { scope: 'all', mode: 'restore' })
	check(deepEqual(muteMap(await base()), m_before), 'restored after keep-pack kill')

	// kill a role (the role pack P is in) and restore
	const roleT = before.headset[P - 1].role_group_type
	await press('kill', { scope: `role:${roleT}`, keep_leaders: true, keep: [], mode: 'toggle' })
	s = await base()
	const roleOk = before.headset.every((h, i) => {
		const inRole = h.pair_state === 1 && h.role_group_type === roleT && h.leader_sign !== 1
		return inRole ? mutedOf(s, i) === 1 : mutedOf(s, i) === m_before[i]
	})
	check(roleOk, `kill role ${roleT} mutes only that role's packs`)
	await press('kill', { scope: `role:${roleT}`, mode: 'toggle' })
	check(deepEqual(muteMap(await base()), m_before), 'role kill toggled back off')

	// director talk: press and release
	await press('director_talk', { keep_leaders: true, keep: [], mode: 'start' })
	s = await base()
	check(s.call_ctrl.broadcast_group === 1 && mutedOf(s, P - 1) === 1, 'director talk: all-call open and mics killed')
	await press('director_talk', { mode: 'stop' })
	s = await base()
	check(
		s.call_ctrl.broadcast_group === 0 && deepEqual(muteMap(s), m_before),
		'director talk release: call closed, mics restored',
	)

	// ---- pack health ----
	await inst.poll()
	const lowPacks = before.headset
		.map((h, i) => (h.connect_state === 1 && h.electric_quantity <= 1 ? i + 1 : 0))
		.filter(Boolean)
	for (const n of lowPacks) {
		check(
			inst.packAlerts(n).includes('LOW BATT'),
			`pack ${n} (battery ${before.headset[n - 1].electric_quantity}/4) flagged LOW BATT`,
		)
		check((await fb('pack_alert', { pack: n, flash: false })) === true, `pack_alert on for pack ${n}`)
		inst.blinkOn = false
		const off = await fb('pack_alert', { pack: n, flash: true })
		inst.blinkOn = true
		const on = await fb('pack_alert', { pack: n, flash: true })
		check(off === false && on === true, `pack ${n} button flashes (off/on with the blink)`)
	}
	if (lowPacks.length) {
		const n = lowPacks[0]
		inst.acknowledgeAlerts()
		check(!inst.packAlerts(n).includes('LOW BATT'), `acknowledge snoozes LOW BATT on pack ${n}`)
		const st2 = structuredClone(await base())
		st2.headset[n - 1].electric_quantity = Math.max(0, st2.headset[n - 1].electric_quantity - 1)
		inst.applyState(st2)
		check(inst.packAlerts(n).includes('LOW BATT'), 'snoozed LOW BATT returns when the level changes')
		inst.battSnooze.clear()
		await inst.poll()
	}
	check(lowPacks.length === 0 || host_.values.alert_text.startsWith('P'), `alert_text = "${host_.values.alert_text}"`)
	// simulate pack P dropping offline, then coming back
	const dropped = structuredClone(await base())
	dropped.headset[P - 1].connect_state = 0
	inst.applyState(dropped)
	check(
		inst.packAlerts(P).includes('LOST') && host_.values[`pack_${P}_alert`].includes('LOST'),
		`simulated drop: pack ${P} LOST`,
	)
	check(
		host_.logs.some((l) => l.includes('dropped offline')),
		'drop written to the log',
	)
	inst.acknowledgeAlerts()
	check(!inst.packAlerts(P).includes('LOST'), 'acknowledge clears LOST')
	inst.applyState(dropped)
	check(!inst.packAlerts(P).includes('LOST'), 'acknowledged pack does not re-alert while still offline')
	await inst.poll()
	check(!inst.packAlerts(P).includes('LOST'), `pack ${P} back online: no LOST alert`)

	// ---- scenes ----
	await press('scene_save', { name: 'jsmade', roles: false })
	const saved = JSON.parse(await fs.readFile(path.join(tmpScenes, 'jsmade.json'), 'utf8'))
	check(saved.meta.domains.join() === 'line_param,call_voice,uac_param', 'scene_save writes the shared scene format')
	check((await fb('scene_active', { name: 'jsmade' })) === true, 'scene_active true right after save')
	await client.post({ line_param: { output_gain_value: g0 === 100 ? 99 : g0 + 1 } })
	await inst.poll()
	inst.sceneCache.clear()
	check((await fb('scene_active', { name: 'jsmade' })) === false, 'scene_active false after a change')
	await press('scene_recall', { name: 'jsmade' })
	check((await base()).line_param.output_gain_value === g0, 'scene_recall puts the gain back')
	check((await fb('scene_active', { name: 'jsmade' })) === true, 'scene_active true after recall')
	if (psSceneDir) {
		const psScenes = (await fs.readdir(psSceneDir)).filter((f) => f.endsWith('.json'))
		for (const f of psScenes) {
			const name = f.replace(/\.json$/, '')
			const sc = await inst.loadScene(name, 0)
			check(!!sc && Array.isArray(sc.meta.domains), `reads PowerShell-made scene '${name}' (with BOM)`)
		}
	}
	check(
		!host_.logs.some((l) => l.startsWith('error')),
		`no errors logged ${host_.logs.filter((l) => l.startsWith('error')).join(' | ')}`,
	)
} catch (e) {
	check(false, `test crashed: ${e.stack}`)
} finally {
	await inst.destroy()
	// ---- final safety net: put everything back exactly as found ----
	const after = await client.getState()
	for (const d of ['line_param', 'call_voice', 'uac_param', 'call_ctrl']) {
		if (!deepEqual(after[d], before[d])) await client.post({ [d]: before[d] })
	}
	const fin = await client.getState()
	const drift = ['line_param', 'call_voice', 'uac_param', 'call_ctrl'].filter((d) => !deepEqual(fin[d], before[d]))
	if (!deepEqual(strip(fin.headset), strip(before.headset))) drift.push('headset')
	check(drift.length === 0, `base left exactly as found ${drift.join(', ')}`)
	console.log(`\nScenes from this run: ${tmpScenes}`)
	console.log(failures ? `${failures} FAILED` : 'ALL PASSED')
	process.exit(failures ? 1 : 0)
}
