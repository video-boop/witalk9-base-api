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
| **Mic kill / restore (one pack)** — remote mute of a single headset | `headset[]` array write, `mute_state` 0/1 | ✅ mechanism confirmed; slot indexing to verify on a live pack |
| **Mute / isolate a group** | `*_group_flags` arrays (drop a group from an output) | ✅ confirmed writable |
| **Private call to one pack** — talk to just "Camera 2" from the PC | `call_ctrl.single_device` | ✅ confirmed writable |
| **All-call / broadcast** | `call_ctrl.broadcast_group` | ✅ confirmed writable |
| **Recall scene / preset** | full-layout POST (see `ROADMAP.md` scene recall) | ✅ confirmed pattern |
| **Ride gain up/down** | `line_param` / `call_voice` gain fields (0–100) | ✅ confirmed writable |
| **Locate a pack** (beep/flash to find who has it) | `headset_find` `{id,flag,timeout}` | ✅ confirmed |
| **Re-route a group** to/from USB, 4-wire, or 3.5mm | `uac_*_group_flags`, `line_*_group_flags`, `call_voice *_group_flags` | ✅ confirmed writable |

## Confirmed API shapes (probed against a live base, firmware 1.26.0, 2026-12-04)

**Talk to one pack (private line):**
```json
POST /cgi-bin/webd.cgi   {"call_ctrl":{"single_device":<packId>}}
```
Accepts an arbitrary pack id (stored verbatim, no clamping). All-call:
```json
POST /cgi-bin/webd.cgi   {"call_ctrl":{"broadcast_group":<group>}}
```
Set back to `0` to clear.

**Mic kill / mute one pack** — the base expects the `headset` **array**, not a partial by
id. The web app sends a **position-indexed, sparse** array: `null` in a slot means "leave
unchanged"; the target slot carries an object with `mute_state` (`0` = live, `1` = muted)
plus its identity fields. Observed shape:
```json
POST /cgi-bin/webd.cgi
{"headset":[ null, {"mute_state":1,"role_group_type":0,"leader_sign":1,
  "chnnelA":1,"chnnelB":2,"audio_mode":2,"name":""}, null, ... ]}
```
> ⚠️ **To verify before shipping:** whether slot position is indexed against the full
> 16-slot roster or per-group, and the exact null-padding. The live mute control is
> *disabled while a pack is offline*, so capture one real mute from a powered-on pack to
> confirm indexing. A wrong-length/wrong-position array risks disturbing the roster — always
> snapshot first (`tools/backup`).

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
