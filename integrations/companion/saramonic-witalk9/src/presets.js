import { PACK_COUNT, roleName } from './api.js'

const RED = 0xcc0000
const DARK_GREEN = 0x004d1f
const YELLOW = 0xffc400
const GREY = 0x333333
const BLUE = 0x0055cc
const ORANGE = 0xff7a00
const WHITE = 0xffffff
const BLACK = 0x000000

export function UpdatePresets(self) {
	const L = self.label
	const presets = {}
	const sections = []
	const add = (sectionId, id, preset) => {
		presets[id] = { type: 'simple', ...preset }
		sections.find((x) => x.id === sectionId).definitions.push(id)
	}
	const section = (id, name, description) => sections.push({ id, name, description, definitions: [] })
	const style = (text, bgcolor = BLACK, color = WHITE) => ({ text, size: 'auto', color, bgcolor })

	section('director', 'Director', 'Kill everyone, a role or a group, and restore; director-only talk')
	section(
		'health',
		'Pack health and base power',
		'Flashes when a pack is lost, low on battery or has weak signal, or the base battery is low',
	)
	section('talk_mode', 'Talk mode', 'Press to cycle a pack: Talk & Listen > Listen & PTT > Listen Only')
	section(
		'meters',
		'Pack meters',
		'Pack name and status with battery and signal bars. Press to make the pack signal (locate)',
	)
	section('mic_kill', 'Mic kill', 'One button per pack: press to mute or unmute. Flashes orange on a pack problem')
	section('talk', 'Talk to one pack', 'Hold to talk privately to one pack')
	section('calls', 'All-call and group calls', 'Hold to talk to everyone or to a group')
	section('gain', 'Gain', 'Nudge gains up and down')
	section('usb', 'Routing', 'Toggle which groups feed the USB output to the computer, or route everything on/off')
	section('scenes', 'Scenes', 'Save the current gains and routing as a scene, then recall it with one press')

	const keep = { keep_leaders: true, keep: [] }
	const killFb = [{ feedbackId: 'kill_active', options: {}, style: { bgcolor: RED, color: WHITE } }]
	add('director', 'kill_all', {
		name: 'Kill all mics except leaders (press again to restore)',
		style: style('KILL\\nALL MICS', 0x4d0000),
		steps: [{ down: [{ actionId: 'kill', options: { scope: 'all', ...keep, mode: 'toggle' } }], up: [] }],
		feedbacks: killFb,
	})
	add('director', 'director_talk', {
		name: 'Director talk: hold to kill everyone and talk to all',
		style: style('DIRECTOR\\nTALK', 0x4d0000),
		steps: [
			{
				down: [{ actionId: 'director_talk', options: { ...keep, mode: 'start' } }],
				up: [{ actionId: 'director_talk', options: { ...keep, mode: 'stop' } }],
			},
		],
		feedbacks: [{ feedbackId: 'call_active', options: { group: 1 }, style: { bgcolor: YELLOW, color: BLACK } }],
	})
	add('director', 'kill_restore', {
		name: 'Restore mics after a kill',
		style: style('RESTORE\\nMICS'),
		steps: [{ down: [{ actionId: 'kill', options: { scope: 'all', ...keep, mode: 'restore' } }], up: [] }],
		feedbacks: [],
	})
	// Kill buttons for the roles and groups your paired headsets actually use.
	const paired = (self.state?.headset || []).filter((h) => h.pair_state === 1)
	const roles = [...new Set(paired.map((h) => h.role_group_type))].sort((a, b) => a - b)
	const groups = [...new Set(paired.map((h) => h.chnnelB).filter((g) => g >= 2 && g <= 8))].sort((a, b) => a - b)
	for (const t of roles.length ? roles : [0, 2]) {
		const label = roleName(self.state, t).toUpperCase()
		add('director', `kill_role_${t}`, {
			name: `Kill role: ${label.toLowerCase()} (press again to restore)`,
			style: style(`KILL\\n${label}`, 0x4d0000),
			steps: [{ down: [{ actionId: 'kill', options: { scope: `role:${t}`, ...keep, mode: 'toggle' } }], up: [] }],
			feedbacks: killFb,
		})
	}
	for (const g of groups) {
		add('director', `kill_group_${g}`, {
			name: `Kill group ${g} (press again to restore)`,
			style: style(`KILL\\nGROUP ${g}`, 0x4d0000),
			steps: [{ down: [{ actionId: 'kill', options: { scope: `group:${g}`, ...keep, mode: 'toggle' } }], up: [] }],
			feedbacks: killFb,
		})
	}

	add('health', 'health_summary', {
		name: 'Pack health summary (press to acknowledge lost packs)',
		style: style(`HEALTH\\n$(${L}:alert_text)`, DARK_GREEN),
		steps: [{ down: [{ actionId: 'alerts_ack', options: {} }], up: [] }],
		feedbacks: [
			{ feedbackId: 'any_alert', options: { flash: true }, style: { bgcolor: ORANGE, color: BLACK } },
			{ feedbackId: 'disconnected', options: {}, style: { bgcolor: GREY, color: WHITE } },
		],
	})

	add('health', 'base_power', {
		name: 'Base power and battery',
		style: style(`BASE\\n$(${L}:base_power)\\n$(${L}:base_battery)`, DARK_GREEN),
		steps: [{ down: [{ actionId: 'refresh', options: {} }], up: [] }],
		feedbacks: [
			{ feedbackId: 'base_on_battery', options: {}, style: { bgcolor: ORANGE, color: BLACK } },
			{ feedbackId: 'base_battery_low', options: { flash: true }, style: { bgcolor: RED, color: WHITE } },
			{ feedbackId: 'disconnected', options: {}, style: { bgcolor: GREY, color: WHITE } },
		],
	})

	for (let n = 1; n <= PACK_COUNT; n++) {
		const offline = {
			feedbackId: 'pack_online',
			options: { pack: n },
			isInverted: true,
			style: { bgcolor: GREY, color: 0x999999 },
		}
		add('meters', `meter_${n}`, {
			name: `Pack meter: pack ${n}`,
			style: {
				...style(`$(${L}:pack_${n}_name)\\n$(${L}:pack_${n}_status)\\nLOCATE`),
				size: '14',
				alignment: 'center:top',
			},
			steps: [{ down: [{ actionId: 'locate_pack', options: { pack: n, mode: 'start' } }], up: [] }],
			feedbacks: [
				{ feedbackId: 'pack_mic_off', options: { pack: n }, style: { bgcolor: 0x5a4500, color: WHITE } },
				{ feedbackId: 'pack_muted', options: { pack: n }, style: { bgcolor: 0x4d0000, color: WHITE } },
				offline,
				{ feedbackId: 'pack_alert', options: { pack: n, flash: true }, style: { bgcolor: ORANGE, color: BLACK } },
				{ feedbackId: 'pack_meter', options: { pack: n, mode: 'both', position: 'bottom', size: 'small' } },
			],
		})
		add('talk_mode', `talk_mode_${n}`, {
			name: `Talk mode: pack ${n} (press to cycle)`,
			style: { ...style(`$(${L}:pack_${n}_name)\\n$(${L}:pack_${n}_mode)`), size: '14' },
			steps: [{ down: [{ actionId: 'pack_talk_mode', options: { pack: n, mode: 'cycle' } }], up: [] }],
			feedbacks: [
				{ feedbackId: 'pack_talk_mode', options: { pack: n, mode: 3 }, style: { bgcolor: BLUE, color: WHITE } },
				{ feedbackId: 'pack_talk_mode', options: { pack: n, mode: 1 }, style: { bgcolor: RED, color: WHITE } },
				offline,
			],
		})
		add('mic_kill', `mic_kill_${n}`, {
			name: `Mic kill: pack ${n}`,
			style: {
				...style(`$(${L}:pack_${n}_name)\\n$(${L}:pack_${n}_status)\\n$(${L}:pack_${n}_alert)`, DARK_GREEN),
				size: '14',
				alignment: 'center:top',
			},
			steps: [{ down: [{ actionId: 'pack_mute', options: { pack: n, mode: 'toggle' } }], up: [] }],
			feedbacks: [
				{ feedbackId: 'pack_mic_off', options: { pack: n }, style: { bgcolor: 0x5a4500, color: WHITE } },
				{ feedbackId: 'pack_muted', options: { pack: n }, style: { bgcolor: RED, color: WHITE } },
				offline,
				{ feedbackId: 'pack_alert', options: { pack: n, flash: true }, style: { bgcolor: ORANGE, color: BLACK } },
				{ feedbackId: 'pack_meter', options: { pack: n, mode: 'both', position: 'bottom', size: 'small' } },
			],
		})
		add('talk', `talk_${n}`, {
			name: `Hold to talk: pack ${n}`,
			style: style(`TALK\\n$(${L}:pack_${n}_name)`),
			steps: [
				{
					down: [{ actionId: 'talk_pack', options: { pack: n, mode: 'start' } }],
					up: [{ actionId: 'talk_pack', options: { pack: n, mode: 'stop' } }],
				},
			],
			feedbacks: [
				offline,
				{ feedbackId: 'talking_to_pack', options: { pack: n }, style: { bgcolor: YELLOW, color: BLACK } },
			],
		})
	}

	for (let g = 1; g <= 8; g++) {
		add('calls', `call_${g}`, {
			name: g === 1 ? 'Hold for all-call' : `Hold to call group ${g}`,
			style: style(g === 1 ? 'ALL\\nCALL' : `CALL\\nGROUP ${g}`),
			steps: [
				{
					down: [{ actionId: 'all_call', options: { group: g, mode: 'start' } }],
					up: [{ actionId: 'all_call', options: { group: g, mode: 'stop' } }],
				},
			],
			feedbacks: [{ feedbackId: 'call_active', options: { group: g }, style: { bgcolor: YELLOW, color: BLACK } }],
		})
		add('usb', `usb_out_${g}`, {
			name: `USB out: group ${g}`,
			style: style(`USB OUT\\nGRP ${g}`),
			steps: [{ down: [{ actionId: 'route', options: { io: 'usb_out', group: g, mode: 'toggle' } }], up: [] }],
			feedbacks: [
				{ feedbackId: 'routed', options: { io: 'usb_out', group: g }, style: { bgcolor: DARK_GREEN, color: WHITE } },
			],
		})
	}
	for (const [io, short] of [
		['all', 'ALL I/O'],
		['usb_out', 'USB OUT'],
		['usb_in', 'USB IN'],
	]) {
		for (const on of [true, false]) {
			add('usb', `route_all_${io}_${on ? 'on' : 'off'}`, {
				name: `Routing: ${short.toLowerCase()} all groups ${on ? 'on' : 'off'}`,
				style: style(`${short}\\nALL ${on ? 'ON' : 'OFF'}`, on ? DARK_GREEN : 0x4d0000),
				steps: [{ down: [{ actionId: 'route_all', options: { io, mode: on ? 'on' : 'off' } }], up: [] }],
				feedbacks: [],
			})
		}
	}
	add('calls', 'talk_stop', {
		name: 'Stop all talk',
		style: style('STOP\\nTALK', RED),
		steps: [{ down: [{ actionId: 'talk_stop', options: {} }], up: [] }],
		feedbacks: [],
	})

	const gains = [
		['4w_out', '4W OUT'],
		['4w_in', '4W IN'],
		['35_mic', '3.5 MIC'],
		['35_out', '3.5 OUT'],
	]
	for (const [io, short] of gains) {
		for (const [dir, step] of [
			['up', 5],
			['down', -5],
		]) {
			add('gain', `gain_${io}_${dir}`, {
				name: `${short} gain ${dir}`,
				style: style(`${short} ${dir === 'up' ? '+' : '-'}\\n$(${L}:gain_${io})`),
				steps: [{ down: [{ actionId: 'gain_adjust', options: { io, step } }], up: [] }],
				feedbacks: [],
			})
		}
	}

	for (const name of ['show', 'rehearsal', 'break']) {
		add('scenes', `scene_save_${name}`, {
			name: `Save scene: ${name} (current gains and routing)`,
			style: style(`SAVE\\n${name.toUpperCase()}`, 0x222266),
			steps: [{ down: [{ actionId: 'scene_save', options: { name, roles: false } }], up: [] }],
			feedbacks: [],
		})
		add('scenes', `scene_${name}`, {
			name: `Recall scene: ${name}`,
			style: style(`SCENE\\n${name.toUpperCase()}`),
			steps: [{ down: [{ actionId: 'scene_recall', options: { name } }], up: [] }],
			feedbacks: [{ feedbackId: 'scene_active', options: { name }, style: { bgcolor: BLUE, color: WHITE } }],
		})
	}

	self.setPresetDefinitions(sections, presets)
}
