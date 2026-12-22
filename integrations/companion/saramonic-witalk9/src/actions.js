import {
	AUDIO_MODE,
	AUDIO_MODE_LABELS,
	IO,
	routeAllBody,
	renameBody,
	nextTalkMode,
	getPack,
	talkModeBody,
	clampGain,
	gainBody,
	getGain,
	isPackMuted,
	isPackOnline,
	isRouted,
	muteBody,
	locateBody,
	routeBody,
	scopeChoices,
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
	const keepOptions = [
		{ type: 'checkbox', id: 'keep_leaders', label: 'Keep leader packs live (usually the director)', default: true },
		{
			type: 'multidropdown',
			id: 'keep',
			label: 'Also keep these packs live',
			default: [],
			choices: self.packChoices(),
		},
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
				await self.send(muteBody(state, pack, muted, self.talkModes))
			},
		},

		pack_talk_mode: {
			name: 'Pack: set talk mode',
			description:
				'Talk & Listen, Listen Only, Talk, or Listen & PTT. Listen Only silences the mic (the same as mute).',
			options: [
				packOption,
				{
					type: 'dropdown',
					id: 'mode',
					label: 'Talk mode',
					default: AUDIO_MODE.TALK_LISTEN,
					choices: [
						...AUDIO_MODE_LABELS.map((label, id) => ({ id, label })),
						{ id: 'cycle', label: 'Cycle: Talk & Listen > Listen & PTT > Listen Only' },
					],
				},
			],
			callback: async ({ options }) => {
				const state = await self.freshState()
				const pack = Number(options.pack)
				const mode = options.mode === 'cycle' ? nextTalkMode(getPack(state, pack)?.audio_mode) : Number(options.mode)
				await self.send(talkModeBody(state, pack, mode, self.talkModes))
			},
		},

		pack_rename: {
			name: 'Pack: rename',
			description: 'Sets the name shown on the base and on every button. Leave blank to clear it.',
			options: [packOption, { type: 'textinput', id: 'name', label: 'New name', default: '', useVariables: true }],
			callback: async ({ options }, context) => {
				const name = context?.parseVariablesInString
					? await context.parseVariablesInString(String(options.name ?? ''))
					: String(options.name ?? '')
				const state = await self.freshState()
				await self.send(renameBody(state, Number(options.pack), name))
			},
		},

		route_all: {
			name: 'Routing: all groups on / off',
			description: 'Turns every group on or off for one input/output, or for all six at once.',
			options: [
				{
					type: 'dropdown',
					id: 'io',
					label: 'Input/output',
					default: 'all',
					choices: [{ id: 'all', label: 'All inputs and outputs' }, ...ALL_IO],
				},
				modeOption(
					[
						{ id: 'on', label: 'All groups on' },
						{ id: 'off', label: 'All groups off' },
					],
					'on',
				),
			],
			callback: async ({ options }) => {
				const keys = options.io === 'all' ? Object.keys(IO) : [options.io]
				await self.send(routeAllBody(keys, options.mode === 'on'))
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
				await self.send(locateBody(options.pack, on))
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

		kill: {
			name: 'Director: kill mics (all, a role, or a group) / restore',
			description:
				'Kill mutes every paired pack in the chosen scope except the kept ones, and remembers who was live. ' +
				'Restore unmutes exactly those packs.',
			options: [
				{ type: 'dropdown', id: 'scope', label: 'Which packs', default: 'all', choices: scopeChoices(self.state) },
				...keepOptions,
				modeOption(
					[
						{ id: 'kill', label: 'Kill' },
						{ id: 'restore', label: 'Restore' },
						{ id: 'toggle', label: 'Toggle' },
					],
					'toggle',
				),
			],
			callback: async ({ options }) => {
				const kill = options.mode === 'toggle' ? self.killSnapshot === null : options.mode === 'kill'
				if (kill) await self.killAll({ scope: options.scope, keepLeaders: options.keep_leaders, keep: options.keep })
				else await self.restoreKill()
			},
		},

		director_talk: {
			name: 'Director: kill everyone and talk to all (hold)',
			description:
				'Start on press: kills every mic except the kept packs and opens an all-call. ' +
				'Stop on release: ends the call and puts back whoever was live.',
			options: [
				...keepOptions,
				modeOption(
					[
						{ id: 'start', label: 'Start (press)' },
						{ id: 'stop', label: 'Stop (release)' },
					],
					'start',
				),
			],
			callback: async ({ options }) => {
				if (options.mode === 'start')
					await self.directorTalkStart({ keepLeaders: options.keep_leaders, keep: options.keep })
				else await self.directorTalkStop()
			},
		},

		alerts_ack: {
			name: 'Pack health: acknowledge alerts',
			description:
				'Clears "lost pack" alerts and snoozes low-battery alerts until that pack\'s battery level changes. Weak signal clears itself when fixed.',
			options: [],
			callback: async () => self.acknowledgeAlerts(),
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
