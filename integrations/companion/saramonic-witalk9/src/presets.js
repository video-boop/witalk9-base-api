import { PACK_COUNT } from './api.js'

const RED = 0xcc0000
const DARK_GREEN = 0x004d1f
const YELLOW = 0xffc400
const GREY = 0x333333
const BLUE = 0x0055cc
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

	section('mic_kill', 'Mic kill', 'One button per pack: press to mute or unmute that headset mic')
	section('talk', 'Talk to one pack', 'Hold to talk privately to one pack')
	section('calls', 'All-call and group calls', 'Hold to talk to everyone or to a group')
	section('gain', 'Gain', 'Nudge gains up and down')
	section('usb', 'USB routing', 'Toggle which groups feed the USB output to the computer')
	section('scenes', 'Scenes', 'Recall saved scenes (save them first with the Scene: save action or WiTalkScene.ps1)')

	for (let n = 1; n <= PACK_COUNT; n++) {
		const offline = {
			feedbackId: 'pack_online',
			options: { pack: n },
			isInverted: true,
			style: { bgcolor: GREY, color: 0x999999 },
		}
		add('mic_kill', `mic_kill_${n}`, {
			name: `Mic kill: pack ${n}`,
			style: style(`$(${L}:pack_${n}_name)\\n$(${L}:pack_${n}_status)`, DARK_GREEN),
			steps: [{ down: [{ actionId: 'pack_mute', options: { pack: n, mode: 'toggle' } }], up: [] }],
			feedbacks: [{ feedbackId: 'pack_muted', options: { pack: n }, style: { bgcolor: RED, color: WHITE } }, offline],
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
		add('scenes', `scene_${name}`, {
			name: `Recall scene: ${name}`,
			style: style(`SCENE\\n${name.toUpperCase()}`),
			steps: [{ down: [{ actionId: 'scene_recall', options: { name } }], up: [] }],
			feedbacks: [{ feedbackId: 'scene_active', options: { name }, style: { bgcolor: BLUE, color: WHITE } }],
		})
	}

	self.setPresetDefinitions(sections, presets)
}
