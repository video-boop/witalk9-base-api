import {
	AUDIO_MODE_LABELS,
	IO,
	baseBatteryLevel,
	baseOnBattery,
	PACK_COUNT,
	getGain,
	getPack,
	isMicOff,
	isPackMuted,
	talkingToPack,
} from './api.js'
import { chargeLabel } from './meters.js'

export function UpdateVariableDefinitions(self) {
	const defs = {
		base_name: { name: 'Base name' },
		firmware: { name: 'Base firmware' },
		connected: { name: 'Base reachable (true/false)' },
		talk_pack: { name: 'Pack being talked to privately (0 = none)' },
		talk_pack_name: { name: 'Name of pack being talked to' },
		call_group: { name: 'All-call / group call active (0 = none, 1 = everyone)' },
		packs_online: { name: 'Number of packs online' },
		last_scene: { name: 'Last scene recalled from Companion' },
		alert_text: { name: 'Pack health summary, e.g. "ALL OK" or "P2 LOW BATT +1"' },
		alert_count: { name: 'Number of pack health alerts' },
		kill_active: { name: 'Director kill is on (true/false)' },
		base_power: { name: 'Base power: EXTERNAL or BATTERY' },
		base_on_battery: { name: 'Base is running on battery (true/false)' },
		base_battery: { name: 'Base battery level when on battery (about 1-5; blank on external power)' },
	}
	for (const [id, io] of Object.entries(IO)) {
		if (io.gain) defs[`gain_${id}`] = { name: `Gain: ${io.label}` }
	}
	for (let n = 1; n <= PACK_COUNT; n++) {
		defs[`pack_${n}_name`] = { name: `Pack ${n}: name` }
		defs[`pack_${n}_status`] = { name: `Pack ${n}: LIVE / MUTED / MIC OFF / OFFLINE / UNPAIRED` }
		defs[`pack_${n}_mic_off`] = { name: `Pack ${n}: mic switched off on the headset itself (true/false)` }
		defs[`pack_${n}_online`] = { name: `Pack ${n}: online (true/false)` }
		defs[`pack_${n}_muted`] = { name: `Pack ${n}: mic muted (true/false)` }
		defs[`pack_${n}_battery`] = { name: `Pack ${n}: battery level (0-4, blank when offline)` }
		defs[`pack_${n}_rssi`] = { name: `Pack ${n}: signal level (0-5, blank when offline)` }
		defs[`pack_${n}_mode`] = { name: `Pack ${n}: talk mode (Talk & Listen, Listen Only, Talk, Listen & PTT)` }
		defs[`pack_${n}_charge`] = { name: `Pack ${n}: CHARGING / FULL (blank when on battery or offline)` }
		defs[`pack_${n}_meter`] = { name: `Pack ${n}: short text meter, e.g. "B3 S4" (blank when offline)` }
		defs[`pack_${n}_alert`] = { name: `Pack ${n}: health alert (LOST / LOW BATT / WEAK SIG, blank if OK)` }
	}
	self.setVariableDefinitions(defs)
}

export function UpdateVariableValues(self) {
	const s = self.state
	const alerts = self.allAlerts()
	const v = {
		connected: !!s,
		last_scene: self.lastScene || '',
		alert_count: alerts.length,
		alert_text: !s
			? 'NO BASE'
			: alerts.length
				? `${alerts[0].pack ? `P${alerts[0].pack} ` : ''}${alerts[0].text}${alerts.length > 1 ? ` +${alerts.length - 1}` : ''}`
				: 'ALL OK',
		kill_active: self.killSnapshot !== null,
	}
	if (s) {
		v.base_name = s.device_name
		v.firmware = (s.device_firmware_current_version || []).join('.')
		v.base_on_battery = baseOnBattery(s)
		v.base_power = s.device ? (baseOnBattery(s) ? 'BATTERY' : 'EXTERNAL') : ''
		v.base_battery = baseBatteryLevel(s) ?? ''
		const talk = talkingToPack(s)
		v.talk_pack = talk
		v.talk_pack_name = talk ? packName(s, talk) : ''
		v.call_group = s.call_ctrl?.broadcast_group || 0
		v.packs_online = (s.headset || []).filter((h) => h.connect_state === 1).length
		for (const [id, io] of Object.entries(IO)) {
			if (io.gain) v[`gain_${id}`] = getGain(s, id)
		}
	}
	for (let n = 1; n <= PACK_COUNT; n++) {
		const h = getPack(s, n)
		v[`pack_${n}_name`] = s ? packName(s, n) : `Pack ${n}`
		v[`pack_${n}_online`] = h?.connect_state === 1
		v[`pack_${n}_muted`] = isPackMuted(s, n)
		v[`pack_${n}_mic_off`] = isMicOff(s, n)
		v[`pack_${n}_battery`] = h?.connect_state === 1 ? h.electric_quantity : ''
		v[`pack_${n}_rssi`] = h?.connect_state === 1 ? h.signal_rssi : ''
		v[`pack_${n}_mode`] = h?.pair_state === 1 ? (AUDIO_MODE_LABELS[h.audio_mode] ?? '') : ''
		v[`pack_${n}_charge`] = chargeLabel(h)
		v[`pack_${n}_meter`] = h?.connect_state === 1 ? `B${h.electric_quantity} S${h.signal_rssi}` : ''
		v[`pack_${n}_alert`] = s ? self.packAlerts(n).join(' ') : ''
		v[`pack_${n}_status`] = !h
			? ''
			: h.pair_state !== 1
				? 'UNPAIRED'
				: h.connect_state !== 1
					? 'OFFLINE'
					: isPackMuted(s, n)
						? 'MUTED'
						: isMicOff(s, n)
							? 'MIC OFF'
							: 'LIVE'
	}
	self.setVariableValues(v)
}

function packName(state, n) {
	const h = getPack(state, n)
	return h?.name ? h.name : `Pack ${n}`
}
