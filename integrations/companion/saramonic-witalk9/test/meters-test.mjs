// Offline tests for the battery/signal meters. No base or Companion needed.
//
//   node test/meters-test.mjs [outDir]
//
// Checks the drawing logic, runs the whole module against a simulated base, and writes
// preview PNGs of sample buttons to outDir (default: test/preview) so you can eyeball them.

import fs from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { COLORS, chargeLabel, drawPackMeter, levelColor } from '../src/meters.js'
import WiTalkInstance from '../src/main.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const outDir = process.argv[2] || path.join(here, 'preview')
let failures = 0
const check = (ok, msg) => {
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`)
	if (!ok) failures++
}

const pack = (o) => ({
	pair_state: 1,
	connect_state: 1,
	mute_state: 0,
	electric_quantity: 4,
	charge_state: 0,
	signal_rssi: 5,
	name: '',
	...o,
})

// ---- pure logic ----
check(
	levelColor(1, 4) === COLORS.bad && levelColor(2, 4) === COLORS.mid && levelColor(3, 4) === COLORS.good,
	'battery colours',
)
check(
	levelColor(1, 5) === COLORS.bad && levelColor(2, 5) === COLORS.mid && levelColor(4, 5) === COLORS.good,
	'signal colours',
)
check(chargeLabel(pack({ charge_state: 2 })) === 'CHARGING', 'charging label')
check(chargeLabel(pack({ charge_state: 3 })) === 'FULL', 'full label')
check(chargeLabel(pack({ connect_state: 0, charge_state: 2 })) === '', 'no charge label when offline')
check(Object.keys(drawPackMeter(null)).length === 0, 'nothing drawn for unknown pack')
check(Object.keys(drawPackMeter(pack({ pair_state: 0 }))).length === 0, 'nothing drawn for unpaired slot')

const r = drawPackMeter(pack({}), { width: 72, height: 72 })
const buf = Buffer.from(r.imageBuffer, 'base64')
check(r.imageBufferEncoding.pixelFormat === 'RGBA', 'RGBA encoding')
check(buf.length === r.imageBufferPosition.width * r.imageBufferPosition.height * 4, 'buffer size matches position')
check(r.imageBufferPosition.y + r.imageBufferPosition.height === 72, 'strip sits at the bottom')
check(drawPackMeter(pack({}), { position: 'top' }).imageBufferPosition.y === 0, 'top position')
check(countColor(buf, COLORS.good) > 0, 'full pack draws green')
check(
	countColor(
		Buffer.from(drawPackMeter(pack({ electric_quantity: 1, signal_rssi: 1 })).imageBuffer, 'base64'),
		COLORS.bad,
	) > 0,
	'low pack draws red',
)
check(
	countColor(
		Buffer.from(drawPackMeter(pack({ charge_state: 2, electric_quantity: 2 })).imageBuffer, 'base64'),
		COLORS.charging,
	) > 0,
	'charging draws blue',
)
const off = Buffer.from(
	drawPackMeter(pack({ connect_state: 0, electric_quantity: 4, signal_rssi: 5 })).imageBuffer,
	'base64',
)
check(
	countColor(off, COLORS.good) === 0 && countColor(off, COLORS.offline) > 0,
	'offline ignores stale values, draws grey',
)
check(
	drawPackMeter(pack({}), { width: 58, height: 58, size: 'large' }).imageBufferPosition.width === 58,
	'odd button sizes',
)
check(!!drawPackMeter(pack({ electric_quantity: 'x', signal_rssi: null })).imageBuffer, 'bad values do not throw')

// ---- whole module against a simulated base ----
const state = fakeState()
const server = http.createServer((req, res) => {
	res.setHeader('Content-Type', 'application/json')
	res.end(JSON.stringify(state))
})
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
const host = `127.0.0.1:${server.address().port}`

const host_ = { feedbacks: {}, values: {}, presets: null, sections: null }
const context = {
	_isInstanceContext: true,
	id: 'test',
	label: 'witalk9',
	upgradeScripts: [],
	saveConfig() {},
	updateStatus() {},
	oscSend() {},
	setActionDefinitions() {},
	setFeedbackDefinitions: (d) => (host_.feedbacks = d),
	setPresetDefinitions: (s, p) => ((host_.sections = s), (host_.presets = p)),
	setCompositeElementDefinitions() {},
	setVariableDefinitions() {},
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
const inst = new WiTalkInstance(context)
inst.log = () => {}
await inst.init({ host, poll_ms: 5000, battery_low: 1, weak_signal: 1 })
await new Promise((ok) => setTimeout(ok, 300))

check(host_.values.pack_1_meter === 'B4 S5', 'pack 1 text meter')
check(host_.values.pack_3_charge === 'CHARGING', 'pack 3 charging variable')
check(host_.values.pack_5_meter === '', 'offline pack has blank meter')
const fbRes = await host_.feedbacks.pack_meter.callback(
	{ options: { pack: 2, mode: 'both', position: 'bottom', size: 'small' }, image: { width: 72, height: 72 } },
	{},
)
check(!!fbRes.imageBuffer, 'pack_meter feedback returns an image')
check(
	host_.presets.meter_1?.feedbacks.some((f) => f.feedbackId === 'pack_meter'),
	'meter preset uses pack_meter',
)
check(
	host_.sections.some((s) => s.id === 'meters' && s.definitions.length === 16),
	'meters preset section has 16 buttons',
)
inst.stop()
server.close()

// ---- preview PNGs ----
await fs.mkdir(outDir, { recursive: true })
const samples = [
	['full', pack({}), 0x000000],
	['mid', pack({ electric_quantity: 2, signal_rssi: 3 }), 0x000000],
	['low', pack({ electric_quantity: 1, signal_rssi: 1 }), 0xff7a00],
	['flat', pack({ electric_quantity: 0, signal_rssi: 2 }), 0x000000],
	['charging', pack({ electric_quantity: 2, charge_state: 2 }), 0x000000],
	['offline', pack({ connect_state: 0 }), 0x333333],
	['muted', pack({ mute_state: 1, electric_quantity: 3, signal_rssi: 4 }), 0x4d0000],
]
const SCALE = 3
const tiles = samples.map(([, p, bg]) => renderButton(p, bg))
const gap = 6
const W = samples.length * (72 + gap) - gap
const sheet = Buffer.alloc(W * 72 * 4)
tiles.forEach((t, i) => blit(sheet, W, t, 72, 72, i * (72 + gap), 0))
await fs.writeFile(path.join(outDir, 'meters.png'), png(scaleUp(sheet, W, 72, SCALE), W * SCALE, 72 * SCALE))
for (const [i, [name]] of samples.entries()) {
	await fs.writeFile(
		path.join(outDir, `meter-${name}.png`),
		png(scaleUp(tiles[i], 72, 72, SCALE), 72 * SCALE, 72 * SCALE),
	)
}
console.log(`Preview: ${path.join(outDir, 'meters.png')} (${samples.map((s) => s[0]).join(', ')})`)

console.log(failures ? `\n${failures} FAILED` : '\nAll passed')
process.exit(failures ? 1 : 0)

// ---------- helpers ----------

function countColor(b, color) {
	let n = 0
	for (let i = 0; i < b.length; i += 4) {
		if (b[i + 3] && b[i] === color >> 16 && b[i + 1] === ((color >> 8) & 0xff) && b[i + 2] === (color & 0xff)) n++
	}
	return n
}

// A 72x72 button: background colour plus the meter strip (text is drawn by Companion, not here).
function renderButton(p, bg) {
	const b = Buffer.alloc(72 * 72 * 4)
	for (let i = 0; i < b.length; i += 4) {
		b[i] = bg >> 16
		b[i + 1] = (bg >> 8) & 0xff
		b[i + 2] = bg & 0xff
		b[i + 3] = 255
	}
	const m = drawPackMeter(p, { width: 72, height: 72 })
	const s = Buffer.from(m.imageBuffer, 'base64')
	const { x, y, width, height } = m.imageBufferPosition
	for (let yy = 0; yy < height; yy++) {
		for (let xx = 0; xx < width; xx++) {
			const si = (yy * width + xx) * 4
			if (!s[si + 3]) continue
			const di = ((y + yy) * 72 + x + xx) * 4
			const a = s[si + 3] / 255
			for (let k = 0; k < 3; k++) b[di + k] = Math.round(s[si + k] * a + b[di + k] * (1 - a))
		}
	}
	return b
}

function blit(dst, dw, src, sw, sh, ox, oy) {
	for (let y = 0; y < sh; y++) src.copy(dst, ((oy + y) * dw + ox) * 4, y * sw * 4, (y + 1) * sw * 4)
}

function scaleUp(src, w, h, k) {
	const out = Buffer.alloc(w * k * h * k * 4)
	for (let y = 0; y < h * k; y++) {
		for (let x = 0; x < w * k; x++) {
			src.copy(
				out,
				(y * w * k + x) * 4,
				(((y / k) | 0) * w + ((x / k) | 0)) * 4,
				(((y / k) | 0) * w + ((x / k) | 0)) * 4 + 4,
			)
		}
	}
	return out
}

function png(rgba, w, h) {
	const raw = Buffer.alloc((w * 4 + 1) * h)
	for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4)
	const chunk = (type, data) => {
		const len = Buffer.alloc(4)
		len.writeUInt32BE(data.length)
		const td = Buffer.concat([Buffer.from(type), data])
		const crc = Buffer.alloc(4)
		crc.writeUInt32BE(zlib.crc32(td) >>> 0)
		return Buffer.concat([len, td, crc])
	}
	const ihdr = Buffer.alloc(13)
	ihdr.writeUInt32BE(w, 0)
	ihdr.writeUInt32BE(h, 4)
	ihdr[8] = 8
	ihdr[9] = 6
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk('IHDR', ihdr),
		chunk('IDAT', zlib.deflateSync(raw)),
		chunk('IEND', Buffer.alloc(0)),
	])
}

// Minimal base state with the fields the module reads.
function fakeState() {
	const slot = (o) => ({
		pair_state: 0,
		connect_state: 0,
		mute_state: 0,
		electric_quantity: 0,
		charge_state: 0,
		signal_rssi: 0,
		name: '',
		role_group_type: 7,
		leader_sign: 0,
		chnnelA: 0,
		chnnelB: 0,
		audio_mode: 2,
		...o,
	})
	const headset = Array.from({ length: 16 }, () => slot({}))
	headset[0] = slot({ pair_state: 1, connect_state: 1, electric_quantity: 4, signal_rssi: 5, name: 'DIR' })
	headset[1] = slot({ pair_state: 1, connect_state: 1, electric_quantity: 1, signal_rssi: 1, name: 'CAM1' })
	headset[2] = slot({ pair_state: 1, connect_state: 1, electric_quantity: 2, charge_state: 2, signal_rssi: 4 })
	headset[4] = slot({ pair_state: 1, connect_state: 0, electric_quantity: 4, signal_rssi: 5 })
	return {
		device_name: 'Sim Base',
		device_firmware_current_version: [1, 26, 0],
		headset,
		call_ctrl: { broadcast_group: 0, single_device: 0 },
		line_param: { input_gain_value: 60, output_gain_value: 60, line_in_group_flags: [], line_out_group_flags: [] },
		call_voice: { mic_gain_value: 60, out_gain_value: 60, mic_group_flags: [], hp_group_flags: [] },
		uac_param: { uac_in_group_flags: [], uac_out_group_flags: [] },
	}
}
