import {
	AUDIO_MODE_LABELS,
	IO,
	baseBatteryLevel,
	baseOnBattery,
	deepEqual,
	getPack,
	isMicOff,
	isPackMuted,
	isPackOnline,
	isRouted,
	talkingToPack,
} from './api.js'
import { drawPackMeter } from './meters.js'

const RED = 0xcc0000
const GREEN = 0x007a33
const YELLOW = 0xffc400
const ORANGE = 0xff7a00
const BLUE = 0x0055cc
const GREY = 0x333333
const WHITE = 0xffffff
const BLACK = 0x000000

export function UpdateFeedbacks(self) {
	const packOption = { type: 'dropdown', id: 'pack', label: 'Pack', default: 1, choices: self.packChoices() }
	const s = () => self.state

	self.setFeedbackDefinitions({
		pack_muted: {
			type: 'boolean',
			name: 'Pack: muted from Companion (Listen Only)',
			defaultStyle: { bgcolor: RED, color: WHITE },
			options: [packOption],
			callback: ({ options }) => !!s() && isPackMuted(s(), Number(options.pack)),
		},

		pack_mic_off: {
			type: 'boolean',
			name: 'Pack: mic is off on the headset (its own button)',
			defaultStyle: { bgcolor: 0x5a4500, color: WHITE },
			options: [packOption],
			callback: ({ options }) => !!s() && isMicOff(s(), Number(options.pack)),
		},

		pack_online: {
			type: 'boolean',
			name: 'Pack: online',
			defaultStyle: { bgcolor: GREEN, color: WHITE },
			showInvert: true,
			options: [packOption],
			callback: ({ options }) => !!s() && isPackOnline(s(), Number(options.pack)),
		},

		pack_low_battery: {
			type: 'boolean',
			name: 'Pack: low battery (while online)',
			defaultStyle: { bgcolor: ORANGE, color: BLACK },
			options: [packOption],
			callback: ({ options }) => {
				const pack = Number(options.pack)
				const h = getPack(s(), pack)
				if (!h || !isPackOnline(s(), pack)) return false
				return h.electric_quantity <= (Number(self.config.battery_low ?? 1) || 0)
			},
		},

		pack_meter: {
			type: 'advanced',
			name: 'Pack meter: battery and signal bars',
			description:
				'Draws battery (4 segments) and signal (5 bars) on the button. Green, yellow or red by level; ' +
				'blue battery while charging; grey outlines when the pack is offline. Nothing is drawn for an unpaired slot.',
			options: [
				packOption,
				{
					type: 'dropdown',
					id: 'mode',
					label: 'Show',
					default: 'both',
					choices: [
						{ id: 'both', label: 'Battery and signal' },
						{ id: 'battery', label: 'Battery only' },
						{ id: 'signal', label: 'Signal only' },
					],
				},
				{
					type: 'dropdown',
					id: 'position',
					label: 'Position',
					default: 'bottom',
					choices: [
						{ id: 'bottom', label: 'Bottom of button' },
						{ id: 'top', label: 'Top of button' },
					],
				},
				{
					type: 'dropdown',
					id: 'size',
					label: 'Size',
					default: 'small',
					choices: [
						{ id: 'small', label: 'Small (leaves room for 2-3 lines of text)' },
						{ id: 'large', label: 'Large' },
					],
				},
			],
			callback: (feedback) => {
				if (!s()) return {}
				const { options, image } = feedback
				return drawPackMeter(getPack(s(), Number(options.pack)), {
					width: image?.width ?? 72,
					height: image?.height ?? 72,
					mode: options.mode,
					position: options.position,
					size: options.size,
				})
			},
		},

		pack_talk_mode: {
			type: 'boolean',
			name: 'Pack: talk mode is',
			defaultStyle: { bgcolor: BLUE, color: WHITE },
			options: [
				packOption,
				{
					type: 'dropdown',
					id: 'mode',
					label: 'Talk mode',
					default: 1,
					choices: AUDIO_MODE_LABELS.map((label, id) => ({ id, label })),
				},
			],
			callback: ({ options }) => getPack(s(), Number(options.pack))?.audio_mode === Number(options.mode),
		},

		talking_to_pack: {
			type: 'boolean',
			name: 'Talk: private line to pack is active',
			defaultStyle: { bgcolor: YELLOW, color: BLACK },
			options: [packOption],
			callback: ({ options }) => !!s() && talkingToPack(s()) === Number(options.pack),
		},

		call_active: {
			type: 'boolean',
			name: 'Talk: all-call / group call is active',
			defaultStyle: { bgcolor: YELLOW, color: BLACK },
			options: [
				{
					type: 'dropdown',
					id: 'group',
					label: 'Call',
					default: 0,
					choices: [
						{ id: 0, label: 'Any call' },
						{ id: 1, label: 'Everyone (group 1)' },
						...Array.from({ length: 7 }, (_, i) => ({ id: i + 2, label: `Group ${i + 2}` })),
					],
				},
			],
			callback: ({ options }) => {
				const g = s()?.call_ctrl?.broadcast_group || 0
				return Number(options.group) === 0 ? g > 0 : g === Number(options.group)
			},
		},

		routed: {
			type: 'boolean',
			name: 'Routing: group is on for input/output',
			defaultStyle: { bgcolor: GREEN, color: WHITE },
			options: [
				{
					type: 'dropdown',
					id: 'io',
					label: 'Input/output',
					default: 'usb_out',
					choices: Object.entries(IO).map(([id, io]) => ({ id, label: io.label })),
				},
				{
					type: 'dropdown',
					id: 'group',
					label: 'Group',
					default: 1,
					choices: Array.from({ length: 8 }, (_, i) => ({ id: i + 1, label: `Group ${i + 1}` })),
				},
			],
			callback: ({ options }) => !!s() && isRouted(s(), options.io, Number(options.group)),
		},

		scene_active: {
			type: 'boolean',
			name: 'Scene: base matches scene',
			defaultStyle: { bgcolor: BLUE, color: WHITE },
			options: [{ type: 'textinput', id: 'name', label: 'Scene name', default: 'show' }],
			callback: async ({ options }) => {
				if (!s()) return false
				const scene = await self.loadScene(String(options.name).trim())
				if (!scene) return false
				return scene.meta.domains.every((d) => deepEqual(scene.state[d], s()[d]))
			},
		},

		pack_alert: {
			type: 'boolean',
			name: 'Pack health: pack needs attention (flashes)',
			description: 'On when the pack is lost (dropped offline), low on battery, or has weak signal.',
			defaultStyle: { bgcolor: ORANGE, color: BLACK },
			options: [packOption, { type: 'checkbox', id: 'flash', label: 'Flash', default: true }],
			callback: ({ options }) => self.packAlerts(Number(options.pack)).length > 0 && (!options.flash || self.blinkOn),
		},

		any_alert: {
			type: 'boolean',
			name: 'Pack health: any pack needs attention (flashes)',
			defaultStyle: { bgcolor: ORANGE, color: BLACK },
			options: [{ type: 'checkbox', id: 'flash', label: 'Flash', default: true }],
			callback: ({ options }) => self.allAlerts().length > 0 && (!options.flash || self.blinkOn),
		},

		kill_active: {
			type: 'boolean',
			name: 'Director: kill is active',
			defaultStyle: { bgcolor: RED, color: WHITE },
			options: [],
			callback: () => self.killSnapshot !== null,
		},

		base_on_battery: {
			type: 'boolean',
			name: 'Base: running on battery',
			defaultStyle: { bgcolor: ORANGE, color: BLACK },
			options: [],
			callback: () => baseOnBattery(s()),
		},

		base_battery_low: {
			type: 'boolean',
			name: 'Base: battery low (flashes)',
			description: 'On when the base is on battery at or below the level set in the connection settings.',
			defaultStyle: { bgcolor: RED, color: WHITE },
			options: [{ type: 'checkbox', id: 'flash', label: 'Flash', default: true }],
			callback: ({ options }) => {
				const low = Number(self.config.base_battery_low ?? 1)
				const lvl = baseBatteryLevel(s())
				return low > 0 && lvl !== null && lvl <= low && (!options.flash || self.blinkOn)
			},
		},

		disconnected: {
			type: 'boolean',
			name: 'Base: not reachable',
			defaultStyle: { bgcolor: GREY, color: WHITE },
			options: [],
			callback: () => !s(),
		},
	})
}
