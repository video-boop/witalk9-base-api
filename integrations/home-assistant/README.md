# Home Assistant integration (stub)

Expose the WiTalk9 base as Home Assistant entities for automation and dashboards.

**Status:** not built yet. Claim it with a `[claim] home assistant` issue.

## Proposed entities

| Entity | Type | API basis |
|---|---|---|
| Group N → USB / 4-wire / 3.5mm | `switch` | `*_group_flags` arrays |
| 4-wire in/out gain, 3.5mm mic/out gain | `number` (0–100) | `line_param`, `call_voice` |
| Pack `<name>` battery | `sensor` (%) | `headset[].electric_quantity` |
| Pack `<name>` signal | `sensor` (RSSI) | `headset[].signal_rssi` |
| Pack `<name>` online | `binary_sensor` | `headset[].connect_state` |
| Pack `<name>` muted | `switch` | `headset[].mute_state` (confirm shape) |
| Scene recall | `scene` / `button` | full-layout POST |

## Notes

- Easiest path: a **RESTful** / **command_line** YAML package first (no custom component),
  then graduate to a proper integration.
- Poll `GET /cgi-bin/webd.cgi`; write with partial `POST`.
- Good automations: alert on low pack battery, auto-recall a scene at a scheduled time,
  mute all packs when a "break" scene is selected.
- See [`../../docs/API.md`](../../docs/API.md) and [`../../SECURITY.md`](../../SECURITY.md).
