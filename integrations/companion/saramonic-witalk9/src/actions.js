import {
	IO,
	clampGain,
	gainBody,
	getGain,
	isPackMuted,
	isPackOnline,
	isRouted,
	muteBody,
	routeBody,
	talkId,
	talkingToPack,
} from './api.js'

const GAIN_IO = Object.entries(IO)
	.filter(([, io]) => io.gain)
	.map(([id, io]) => ({ id, label: io.label }))
const ALL_IO = Object.entries(IO).map(([id, io]) => ({ id, label: io.label }))
const GROUPS = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, label: `Group ${i + 1}` }))
const CALL_GROUPS = [
	{ id: 1, label: 'Everyone (group 1)' },
	...Array.from({ length: 7 }, (_, i) => ({ id: i + 2, label: `Group ${i + 2}` })),
]

export function UpdateActions(self) {
	const packOption = { type: 'dropdown', id: 'pack', label: 'Pack', default: 1, choices: self.packChoices() }
	const modeOption = (choices, def) => ({ type: 'dropdown', id: 'mode', label: 'Mode', default: def, choices })
	const onOffToggle = [
		{ id: 'on', label: 'On' },
		{ id: 'off', label: 'Off' },
		{ id: 'toggle', label: 'Toggle' },
	]

	self.setActionDefinitions({
		pack_mute: {
			name: 'Pack: mic kill (mute / unmute)',
			description: "Mutes or unmutes one headset's microphone from Companion.",
			options: [
				packOption,
				modeOption(
					[
						{ id: 'mute', label: 'Mute (kill mic)' },
						{ id: 'unmute', label: 'Unmute (mic live)' },
						{ id: 'toggle', label: 'Toggle' },
					],
					'toggle',
				),
			],
			callback: async ({ options }) => {
				const state = await self.freshState()
				const pack = Number(options.pack)
				const muted = options.mode === 'toggle' ? !isPackMuted(state, pack) : options.mode === 'mute'
				await self.send(muteBody(state, pack, muted))
			},
		},

		talk_pack: {
			name: 'Talk: private line to one pack',
			description: 'Talk from the base to just this pack. Use Start on press and Stop on release for push-to-talk.',
			options: [
				packOption,
				modeOption(
					[
						{ id: 'start', label: 'Start talking' },
						{ id: 'stop', label: 'Stop talking' },
						{ id: 'toggle', label: 'Toggle' },
					],
					'toggle',
				),
			],
			callback: async ({ options }) => {
				const state = await self.freshState()
				const pack = Number(options.pack)
				const talking = talkingToPack(state) === pack
				const start = options.mode === 'toggle' ? !talking : options.mode === 'start'
				if (start && !isPackOnline(state, pack))
					self.log('warn', `${self.packLabel(pack)} is offline; the base may ignore this`)
				await self.send({ call_ctrl: { broadcast_group: 0, single_device: start ? talkId(state, pack) : 0 } })
			},
		},

		all_call: {
			name: 'Talk: all-call / group call',
			description: 'Talk from the base to everyone (group 1) or to one group.',
			options: [
				{ type: 'dropdown', id: 'group', label: 'Call', default: 1, choices: CALL_GROUPS },
				modeOption(
					[
						{ id: 'start', label: 'Start' },
						{ id: 'stop', label: 'Stop' },
						{ id: 'toggle', label: 'Toggle' },
					],
					'toggle',
				),
			],
			callback: async ({ options }) => {
				const state = await self.freshState()
				const group = Number(options.group)
				const active = state.call_ctrl?.broadcast_group === group
				const start = options.mode === 'toggle' ? !active : options.mode === 'start'
				await self.send({ call_ctrl: { broadcast_group: start ? group : 0, single_device: 0 } })
			},
		},

		talk_stop: {
			name: 'Talk: stop all talk / calls',
			options: [],
			callback: async () => {
				await self.send({ call_ctrl: { broadcast_group: 0, single_device: 0 } })
			},
		},

		gain_set: {
			name: 'Gain: set',
			options: [
				{ type: 'dropdown', id: 'io', label: 'Input/output', default: '4w_out', choices: GAIN_IO },
				{ type: 'number', id: 'value', label: 'Gain (0-100)', default: 60, min: 0, max: 100 },
			],
			callback: async ({ options }) => {
				await self.send(gainBody(options.io, options.value))
			},
		},

		gain_adjust: {
			name: 'Gain: nudge up / down',
			options: [
				{ type: 'dropdown', id: 'io', label: 'Input/output', default: '4w_out', choices: GAIN_IO },
				{ type: 'number', id: 'step', label: 'Step (negative = down)', default: 5, min: -100, max: 100 },
			],
			callback: async ({ options }) => {
				const state = await self.freshState()
				const now = getGain(state, options.io) ?? 0
				await self.send(gainBody(options.io, clampGain(now + Number(options.step))))
			},
		},

		route: {
			name: 'Routing: group to input/output',
			description: 'Turns a group on or off for one input/output, as on the Audio Settings page.',
			options: [
				{ type: 'dropdown', id: 'io', label: 'Input/output', default: 'usb_out', choices: ALL_IO },
				{ type: 'dropdown', id: 'group', label: 'Group', default: 1, choices: GROUPS },
				modeOption(onOffToggle, 'toggle'),
			],
			callback: async ({ options }) => {
				const state = await self.freshState()
				const group = Number(options.group)
				const on = options.mode === 'toggle' ? !isRouted(state, options.io, group) : options.mode === 'on'
				await self.send(routeBody(state, options.io, group, on))
			},
		},

		locate_pack: {
			name: 'Pack: locate (make it signal)',
			options: [
				packOption,
				modeOption(
					[
						{ id: 'start', label: 'Start (60 s)' },
						{ id: 'stop', label: 'Stop' },
					],
					'start',
				),
			],
			callback: async ({ options }) => {
				const on = options.mode === 'start'
				await self.send({ headset_find: { id: Number(options.pack), flag: on ? 1 : 0, timeout: on ? 60 : 0 } })
			},
		},

		scene_recall: {
			name: 'Scene: recall',
			description: 'Applies a saved scene (gains + routing). Only settings that differ are sent, then verified.',
			options: [{ type: 'textinput', id: 'name', label: 'Scene name', default: 'show' }],
			callback: async ({ options }) => {
				try {
					await self.recallScene(String(options.name).trim())
				} catch (e) {
					self.log('error', e.message)
				}
			},
		},

		scene_save: {
			name: 'Scene: save current layout',
			description: 'Saves the current gains and routing as a scene. Overwrites a scene with the same name.',
			options: [
				{ type: 'textinput', id: 'name', label: 'Scene name', default: 'show' },
				{ type: 'checkbox', id: 'roles', label: 'Include role layouts and talk modes', default: false },
			],
			callback: async ({ options }) => {
				try {
					await self.saveScene(String(options.name).trim(), !!options.roles)
				} catch (e) {
					self.log('error', e.message)
				}
			},
		},

		refresh: {
			name: 'Refresh state from base',
			options: [],
			callback: async () => {
				await self.poll()
			},
		},
	})
}
