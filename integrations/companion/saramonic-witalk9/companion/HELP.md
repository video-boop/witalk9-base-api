# Saramonic WiTalk9 (unofficial)

Controls a Saramonic WiTalk9 intercom base station over its network HTTP API: mic kill
per pack, private talk to one pack, all-call, gains, audio routing and scene recall, with
live button feedback.

**Unofficial:** not made or supported by Saramonic. Tested on base firmware 1.26.0.

## Setup

1. Connect the base to your network (Ethernet or Wi-Fi). USB alone is not enough.
2. Find its IP on the base under **Settings > Network**.
3. Add this connection and enter the IP. The status turns green once the base answers.

The base has no real login on its API. Anything on the network can control it, so keep it
on a trusted network.

## Actions

| Action | What it does |
|---|---|
| Pack: mic kill | Mute, unmute or toggle one headset's mic |
| Talk: private line to one pack | Talk from the base to one pack. Use Start on press and Stop on release for push-to-talk |
| Talk: all-call / group call | Talk to everyone (group 1) or to one group |
| Talk: stop all talk / calls | Ends any private talk or call |
| Gain: set / nudge | 4-wire in/out, 3.5mm mic/out (0-100). USB has no gain on the base |
| Routing: group to input/output | Turn a group on/off for 4-wire, 3.5mm or USB in/out |
| Pack: locate | Make a pack signal for 60 s so you can find it |
| Scene: save / recall | Save or apply a named layout of gains and routing |
| Refresh state | Read the base now instead of waiting for the next poll |

## Feedbacks

Pack mic muted, pack online, pack low battery, private talk active, call active, group
routed, scene active, base not reachable.

## Variables

`base_name`, `firmware`, `connected`, `packs_online`, `talk_pack`, `talk_pack_name`,
`call_group`, `last_scene`, `gain_4w_in`, `gain_4w_out`, `gain_35_mic`, `gain_35_out`, and
for each pack 1-16: `pack_N_name`, `pack_N_status` (LIVE / MUTED / OFFLINE / UNPAIRED),
`pack_N_online`, `pack_N_muted`, `pack_N_battery` (0-4), `pack_N_rssi` (0-5).

## Presets

Ready-made buttons for mic kill and hold-to-talk on every pack, all-call and group calls,
gain up/down, USB routing per group, and scene recall for `show`, `rehearsal` and `break`.

## Scenes

Scenes are JSON files in the scene folder (default: `WiTalkScenes` in your user folder).
They use the same format as the `WiTalkScene.ps1` tool, so you can point both at the same
folder. Recall sends only the settings that differ and then checks the base took them;
problems show in the connection log.

## Notes

- Pack numbers 1-16 match the order on the base's Headset Setting page.
- Talking to an offline pack is accepted by the base but does nothing.
- Project, API docs and issues: https://github.com/video-boop/witalk9-base-api
