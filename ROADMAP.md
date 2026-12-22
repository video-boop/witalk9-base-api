# Roadmap & Good First Contributions

Everything here is built **on top of the documented HTTP API** — no firmware changes, no
root, no risk to the device. If you want to help, these are the highest-value places to
start. Pick one, open an issue to claim it, and PR away.

See [`EXPERIMENTS.md`](EXPERIMENTS.md) for the riskier, firmware/root-level ideas, and
[`SECURITY.md`](SECURITY.md) for why you should put auth in front of the base.

---

## How the API makes all of this possible

- **`GET /cgi-bin/webd.cgi`** returns the complete device state as one JSON object.
- **`POST`** a partial `{ "<domain>": { …fields… } }` and it merges — so any tool can read
  state, change one thing, and read it back.

That read/modify/read loop is all you need for everything below. The only things the API
does **not** expose: USB channel count (kernel-level), and any DSP (denoise/EQ/AGC — the
device has none; do it host-side).

---

## Tier 1 — Tools on the API (start here)

### ✅ Scene recall / show presets — shipped
Save and recall a named layout (all gains + the full routing matrix, optionally roles):
[`tools/scenes`](tools/scenes). Recall sends only what differs and verifies the result.

Follow-ups wanted: a Python port in the client library, a one-tap web/Stream Deck front
end, and scheduled recall (e.g. switch to `break` at a set time).

### ✅ Mixer-style control panel — shipped
Gains, routing grid and live headset roster with meters: [`tools/console`](tools/console).
Original brief:
A single-page web app that beats the stock UI:
- Faders for the four gains (`line_param` in/out, `call_voice` mic/out).
- A **routing matrix** grid (6 I/O rows × 8 group columns) — toggle the `*_group_flags`.
- Live **headset roster**: name, channel A/B, RSSI, battery, online/offline.
- Poll `GET` every 1–2 s for live state.

### Headset health monitor + alerting
Poll the `headset[]` array; raise an alert when a pack goes low-battery or drops offline
mid-show. Outputs: console, Slack/Discord webhook, email, or an on-screen overlay for
production. A daemon + a config file is enough.

### Host-side DSP chain (the denoise/EQ the base lacks)
The base does **no** noise suppression, EQ, AGC, or auto-duck. Document and script a clean
chain that adds them on the computer side of the USB bridge — VST host, RTX Voice/Krisp,
or an auto-mixer (gate + priority ducking). This is a docs + recipe contribution as much
as code.

---

## Tier 2 — Integrations (unlock whole ecosystems)

### ✅ Bitfocus Companion module — shipped (v0.1.0)
Mic kill per pack, hold-to-talk to one pack, all-call, gains, routing and scene recall,
with live feedback and ready-made presets: [`integrations/companion`](integrations/companion).

Follow-ups wanted: support for linked bases (master/slave), a battery/signal meter
button style, and submitting the module to the official Bitfocus module list.

### OSC bridge (OSC → HTTP)
Translate OSC messages to API POSTs so QLab, lighting desks, and show-control can trigger
the base. Stub in [`integrations/osc`](integrations/osc).

### Stream Deck / MIDI control surface
Map physical buttons and faders to gain + routing + group mute. (Or just use Companion.)

### Home Assistant integration
Expose the base as entities (switches for group routing, numbers for gains, sensors for
battery/RSSI) for automation. Stub in [`integrations/home-assistant`](integrations/home-assistant).

### Telemetry exporter (Prometheus / Grafana)
Export RSSI, battery, online-pack count, gains as metrics for dashboards and historical
graphs.

---

## Client libraries wanted

The Python client is in [`clients/python`](clients/python). Ports welcome:
- **JavaScript / TypeScript** (Node + browser) — would also unblock the web panel.
- **Go**, **Rust**, **C#**.
- A small **WebSocket/polling state-watch** helper any client can reuse.

## Docs wanted

- Confirmations on **other firmware versions** (we document `[1,26,0]` / UI V66.0).
- Field meanings we haven't fully pinned: `masterslave_param` (linking bases over IP),
  `multi_dev`, `call_ctrl`, `nfc_state`.
- A **Postman collection** alongside the existing `openapi.yaml`.

---

## Claiming work

Open an issue titled `[claim] <feature>` so two people don't build the same thing. Small,
focused PRs are easier to merge than big ones. Please don't add vendor firmware images or
proprietary binaries.
