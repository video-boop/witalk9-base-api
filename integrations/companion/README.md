# Bitfocus Companion module (stub)

A [Bitfocus Companion](https://bitfocus.io/companion) module would let any Stream Deck or
show-control system drive the WiTalk9 base over its HTTP API — tactile buttons with live
color/text feedback. This is the highest-leverage integration for live production.

**Status:** not built yet. This is a spec to build against. Claim it with a
`[claim] companion module` issue.

## Why Companion fits this device especially well

The API is a read/modify/read loop with per-headset and per-group state, which maps cleanly
onto Companion's model: **actions** (POST a change), **feedbacks** (color a button from
polled GET state), and **variables** (show battery/RSSI on the button).

## Proposed actions

| Action | API basis | Status |
|---|---|---|
| **Mic kill / restore (one pack)** — remote mute of a single headset | `headset[].mute_state` by id | needs POST-shape confirm |
| **Mute / isolate a group** | `*_group_flags` arrays (drop a group from an output) | confirmed writable |
| **Private call to one pack** — talk to just "Camera 2" from the PC | `call_ctrl.single_device` + UAC input routing | needs confirm |
| **All-call / broadcast** | `call_ctrl.broadcast_group` | needs confirm |
| **Recall scene / preset** | full-layout POST (see `ROADMAP.md` scene recall) | confirmed pattern |
| **Ride gain up/down** | `line_param` / `call_voice` gain fields (0–100) | confirmed writable |
| **Locate a pack** (beep/flash to find who has it) | `headset_find` `{id,flag,timeout}` | confirmed |
| **Re-route a group** to/from USB, 4-wire, or 3.5mm | `uac_*_group_flags`, `line_*_group_flags`, `call_voice *_group_flags` | confirmed writable |

## Proposed feedbacks (button state from polled GET)

- Button **red when a pack/group is muted**, green when live.
- Button **flashes on low battery** or when a pack goes offline (`connect_state`,
  `electric_quantity`).
- Text shows pack **name + battery + RSSI**.

## Proposed variables

`$(witalk:pack_<id>_battery)`, `_rssi`, `_online`, `_muted`, `$(witalk:gain_4wire_out)`, etc.

## Implementation notes

- Base module on `companion-module-base`; poll `GET /cgi-bin/webd.cgi` every 1–2 s for
  feedback state.
- All control is `POST` of a partial `{domain:{...}}` — see [`../../docs/API.md`](../../docs/API.md).
- Config fields: base IP, poll interval, optional proxy/auth (see [`../../SECURITY.md`](../../SECURITY.md)).
- Confirm the per-headset mute and `call_ctrl` POST shapes against a real unit before
  shipping — track findings in this folder.
