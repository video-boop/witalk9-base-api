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
| Pack: mic kill | Mute, unmute or toggle one headset's mic. Mute switches the pack to Listen Only (which reliably silences it) and unmute puts its talk mode back. It can't turn on a mic that was switched off on the headset itself; those show MIC OFF |
| Talk: private line to one pack | Talk from the base to one pack. Use Start on press and Stop on release for push-to-talk |
| Talk: all-call / group call | Talk to everyone (group 1) or to one group |
| Talk: stop all talk / calls | Ends any private talk or call |
| Gain: set / nudge | 4-wire in/out, 3.5mm mic/out (0-100). USB has no gain on the base |
| Routing: group to input/output | Turn a group on/off for 4-wire, 3.5mm or USB in/out |
| Routing: all groups on / off | Every group on or off for one input/output, or all six at once |
| Pack: set talk mode | Talk & Listen, Listen Only, Talk, Listen & PTT, or Cycle (Talk & Listen > Listen & PTT > Listen Only). Listen Only silences the mic |
| Pack: rename | Set the name shown on the base and every button |
| Director: kill mics / restore | Mute every pack, one role (e.g. Production) or one group, keeping leader packs and any packs you pick live. Restore unmutes exactly the packs that were live before |
| Director: kill everyone and talk to all | Hold button: press kills every mic except the director and opens an all-call; release closes the call and restores the mics |
| Pack health: acknowledge alerts | Clears "lost pack" alerts and snoozes low-battery alerts until that pack's battery level changes |
| Pack: locate | Make a pack signal for 60 s so you can find it |
| Scene: save / recall | Save or apply a named layout of gains and routing |
| Refresh state | Read the base now instead of waiting for the next poll |

## Feedbacks

Pack muted (Listen Only), pack mic off on the headset, pack talk mode, pack online, pack low battery, private talk active, call active, group
routed, scene active, kill active, base not reachable, **pack meter** (battery and signal bars, see below), and two flashing ones: **pack needs
attention** and **any pack needs attention**.

## Pack meters

The **Pack meter** feedback draws a battery (4 segments) and signal (5 bars) on any button:

- Green when healthy, yellow in the middle, red when low.
- Blue battery while charging; full battery when charge is complete.
- Grey outlines when the pack is offline. The base keeps stale readings for offline packs,
  so they are ignored.
- Options: show battery, signal or both; at the bottom or top of the button; small or large.

The **Pack meters** preset section has one button per pack: name and status on top, meters
at the bottom. It turns dark red when muted, grey when offline and flashes orange on a
health alert. Press it to make the pack signal so you can find it.

## Base power

The base can run on its internal battery. Variables `base_power` (EXTERNAL / BATTERY),
`base_on_battery` and `base_battery` (a level, seen from about 1 when low to 5 when full;
blank on external power). Feedbacks **Base: running on battery** and **Base: battery low**
(flashes). A low base battery also shows in the HEALTH button as `BASE LOW BATT`. Set the
threshold in the connection settings (0 turns it off).

## Pack health

A pack needs attention when it is:

- **LOST**: it was online and dropped offline. Stays on until it comes back or you
  acknowledge it.
- **LOW BATT**: battery level at or below the threshold in the connection settings
  (default 1 of 4).
- **WEAK SIG**: signal level at or below the threshold (default 1 of 5; 0 turns it off).

Mic-kill preset buttons show battery and signal bars, flash orange and show the problem on their third line. The
**HEALTH** preset shows `ALL OK` or the first problem (for example `P2 LOW BATT +1`) and
flashes while anything is wrong; press it to acknowledge lost packs. Each change is also
written to the connection log.

## Director kill

All kill buttons share one memory of who was live, so any restore puts back everything
that any kill muted. A pack you unmute by hand while a kill is on stays unmuted.

## Variables

`base_name`, `firmware`, `connected`, `packs_online`, `talk_pack`, `talk_pack_name`,
`call_group`, `last_scene`, `alert_text`, `alert_count`, `kill_active`, `gain_4w_in`,
`gain_4w_out`, `gain_35_mic`, `gain_35_out`, and for each pack 1-16: `pack_N_name`,
`pack_N_status` (LIVE / MUTED / MIC OFF / OFFLINE / UNPAIRED), `pack_N_mic_off`, `pack_N_alert`, `pack_N_online`,
`pack_N_muted`, `pack_N_battery` (0-4), `pack_N_rssi` (0-5), `pack_N_charge` (CHARGING /
FULL), `pack_N_meter` (short text such as `B3 S4`), `pack_N_mode` (talk mode).

## Presets

Ready-made buttons: pack meters on every pack (press to locate), BASE power status, talk mode per pack (press to cycle), Director (kill all, and kill per role and per group your headsets use) (kill all, director talk, restore, kill Directing, kill
Production), pack HEALTH, mic kill and hold-to-talk on every pack, all-call and group
calls, gain up/down, USB routing per group, route all on/off (all inputs and outputs, USB out, USB in), and save/recall for scenes `show`, `rehearsal` and
`break`.

## Scenes

Scenes are JSON files in the scene folder (default: `WiTalkScenes` in your user folder).
They use the same format as the `WiTalkScene.ps1` tool, so you can point both at the same
folder. Recall sends only the settings that differ and then checks the base took them;
problems show in the connection log.

## Notes

- Pack numbers 1-16 match the order on the base's Headset Setting page.
- Talking to an offline pack is accepted by the base but does nothing.
- Project, API docs and issues: https://github.com/video-boop/witalk9-base-api
