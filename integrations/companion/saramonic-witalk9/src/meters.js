// Battery and signal meters drawn as raw RGBA pixels for Companion's advanced feedbacks.
// Pure functions with no Companion imports, so they can be tested with plain Node.

export const COLORS = {
	good: 0x00c853,
	mid: 0xffc400,
	bad: 0xff1744,
	charging: 0x00b0ff,
	outline: 0xdddddd,
	empty: 0x444444,
	offline: 0x666666,
}

export const BATTERY_MAX = 4
export const SIGNAL_MAX = 5

// charge_state: 2 = charging, 3 = charge complete (see docs/HEADSET.md).
export function chargeLabel(h) {
	if (!h || h.connect_state !== 1) return ''
	if (h.charge_state === 2) return 'CHARGING'
	if (h.charge_state === 3) return 'FULL'
	return ''
}

// Colour for a level: green when healthy, yellow in the middle, red when low.
export function levelColor(level, max) {
	if (level <= 1) return COLORS.bad
	if (level <= Math.floor(max / 2)) return COLORS.mid
	return COLORS.good
}

class Canvas {
	constructor(w, h) {
		this.w = w
		this.h = h
		this.buf = Buffer.alloc(w * h * 4) // transparent
	}

	fill(x, y, w, h, color, alpha = 255) {
		const x0 = Math.max(0, Math.round(x))
		const y0 = Math.max(0, Math.round(y))
		const x1 = Math.min(this.w, Math.round(x + w))
		const y1 = Math.min(this.h, Math.round(y + h))
		const r = (color >> 16) & 0xff
		const g = (color >> 8) & 0xff
		const b = color & 0xff
		for (let yy = y0; yy < y1; yy++) {
			for (let xx = x0; xx < x1; xx++) {
				const i = (yy * this.w + xx) * 4
				this.buf[i] = r
				this.buf[i + 1] = g
				this.buf[i + 2] = b
				this.buf[i + 3] = alpha
			}
		}
	}

	outline(x, y, w, h, color) {
		this.fill(x, y, w, 1, color)
		this.fill(x, y + h - 1, w, 1, color)
		this.fill(x, y, 1, h, color)
		this.fill(x + w - 1, y, 1, h, color)
	}
}

// Battery icon: outlined body, a nub on the right, and BATTERY_MAX segments inside.
function drawBattery(c, x, y, w, h, h_) {
	const online = h_?.connect_state === 1
	const nubW = Math.max(2, Math.round(w * 0.08))
	const bodyW = w - nubW
	const line = online ? COLORS.outline : COLORS.offline
	c.outline(x, y, bodyW, h, line)
	c.fill(x + bodyW, y + Math.round(h * 0.3), nubW, Math.max(2, Math.round(h * 0.4)), line)
	if (!online) return

	const charge = h_.charge_state
	const level = charge === 3 ? BATTERY_MAX : clamp(h_.electric_quantity, 0, BATTERY_MAX)
	const color = charge === 2 ? COLORS.charging : levelColor(level, BATTERY_MAX)
	const pad = 2
	const innerW = bodyW - pad * 2
	const innerH = h - pad * 2
	const gap = 1
	const segW = (innerW - gap * (BATTERY_MAX - 1)) / BATTERY_MAX
	for (let i = 0; i < BATTERY_MAX; i++) {
		const sx = x + pad + i * (segW + gap)
		if (i < level) c.fill(sx, y + pad, segW, innerH, color)
	}
	// Empty battery: fill the first segment's outline red so it reads as "flat", not "offline".
	if (level === 0 && charge !== 2) c.outline(x + pad, y + pad, segW, innerH, COLORS.bad)
}

// Signal bars: SIGNAL_MAX bars rising left to right, filled up to the level.
function drawSignal(c, x, y, w, h, h_) {
	const online = h_?.connect_state === 1
	const level = online ? clamp(h_.signal_rssi, 0, SIGNAL_MAX) : 0
	const color = levelColor(level, SIGNAL_MAX)
	const gap = Math.max(1, Math.round(w * 0.06))
	const barW = (w - gap * (SIGNAL_MAX - 1)) / SIGNAL_MAX
	for (let i = 0; i < SIGNAL_MAX; i++) {
		const bh = Math.max(2, Math.round((h * (i + 1)) / SIGNAL_MAX))
		const bx = x + i * (barW + gap)
		const by = y + h - bh
		if (!online) c.outline(bx, by, barW, bh, COLORS.offline)
		else c.fill(bx, by, barW, bh, i < level ? color : COLORS.empty)
	}
}

/**
 * Draw a pack's meter strip.
 * @param {object|null} pack  headset record from the base (null = unknown)
 * @param {object} opts  width/height of the button image, mode 'both' | 'battery' | 'signal',
 *                       position 'bottom' | 'top', size 'small' | 'large'
 * @returns Companion advanced-feedback result, or {} when there is nothing to draw
 */
export function drawPackMeter(
	pack,
	{ width = 72, height = 72, mode = 'both', position = 'bottom', size = 'small' } = {},
) {
	if (!pack || pack.pair_state !== 1) return {}
	const w = Math.max(16, Math.round(width))
	const stripH = Math.max(8, Math.round(height * (size === 'large' ? 0.34 : 0.22)))
	const c = new Canvas(w, stripH)
	const m = Math.max(2, Math.round(w * 0.06)) // side margin
	const v = Math.max(1, Math.round(stripH * 0.12)) // vertical margin
	const innerH = stripH - v * 2
	// Dark backing so the bars stay readable on any button colour (e.g. the orange alert flash).
	c.fill(0, 0, w, stripH, 0x000000, 150)

	if (mode === 'battery') {
		const bw = Math.min(w - m * 2, Math.round(innerH * 2.4))
		drawBattery(c, (w - bw) / 2, v, bw, innerH, pack)
	} else if (mode === 'signal') {
		const sw = Math.min(w - m * 2, Math.round(innerH * 2))
		drawSignal(c, (w - sw) / 2, v, sw, innerH, pack)
	} else {
		const half = (w - m * 3) / 2
		drawBattery(c, m, v, half, innerH, pack)
		drawSignal(c, m * 2 + half, v, half, innerH, pack)
	}

	return {
		imageBuffer: c.buf.toString('base64'),
		imageBufferEncoding: { pixelFormat: 'RGBA' },
		imageBufferPosition: { x: 0, y: position === 'top' ? 0 : Math.round(height) - stripH, width: w, height: stripH },
	}
}

function clamp(n, lo, hi) {
	const x = Number(n)
	return Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x))) : lo
}
