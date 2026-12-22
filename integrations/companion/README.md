# Bitfocus Companion module

An unofficial [Bitfocus Companion](https://bitfocus.io/companion) module for the WiTalk9
base: Stream Deck buttons for mic kill per pack, hold-to-talk to one pack, all-call,
gains, routing and scene recall, with live colour feedback. Source is in
[`saramonic-witalk9/`](saramonic-witalk9).

**Status:** working, v0.4.1. Tested end to end against a live base with two online packs, and builds as a Companion package. Needs Companion 4.1 or later
(module API 2.x, node22 runtime); developed against Companion 5.0.6.

## Install

### Option A: import the package (easiest)

1. Download `saramonic-witalk9-<version>.tgz` from the
   [latest release](https://github.com/video-boop/witalk9-base-api/releases/tag/companion-v0.4.1),
   or build it yourself:
   ```
   cd saramonic-witalk9
   npm install
   npx companion-module-build
   ```
2. In Companion, open **Modules**, choose **Import module package**, and pick the `.tgz`.
3. Go to **Connections**, add **Saramonic WiTalk9**, and enter the base's IP.

### Option B: developer module (for working on the code)

1. In Companion's launcher, open the cog (Advanced Settings). Under **Developer**, set the
   developer modules folder to this `integrations/companion` folder (the folder that
   *contains* `saramonic-witalk9`), and turn on **Enable Developer Modules**.
2. Run `npm install` in `saramonic-witalk9/`.
3. The module appears under **Connections**, and Companion reloads it when files change.

## What you get

See [`saramonic-witalk9/companion/HELP.md`](saramonic-witalk9/companion/HELP.md) for the
full list of actions, feedbacks, variables and presets. Highlights:

- **Director kill:** one press mutes every mic except the director (or just one role,
  such as Production, or one group). Press again and exactly the mics that were live come
  back.
- **Director talk:** hold to kill everyone and talk to all; release to close the call and
  restore the mics.
- **Pack health:** mic-kill buttons flash orange when a pack is lost, low on battery or has
  weak signal, and a HEALTH button shows `ALL OK` or the first problem.
- **Mic kill:** one button per pack. Green = live, red = muted, grey = offline.
- **Hold to talk:** private line from the base to one pack while held. Turns yellow while
  talking.
- **All-call / group call:** hold to talk to everyone or to a group.
- **Scenes:** recall `show`, `rehearsal` and `break` layouts. Same file format as
  [`tools/scenes`](../../tools/scenes).

## Protocol notes (confirmed against a live base)

**Talk to one pack:**

```json
{"call_ctrl":{"broadcast_group":0,"single_device":<id>}}
```

`<id>` is the pack number (1-16) for a **leader** pack (`leader_sign` 1), and pack
number + 16 for any other pack. This matches the base's own web console. Send `0` to stop.

**All-call / group call:**

```json
{"call_ctrl":{"broadcast_group":<group>,"single_device":0}}
```

Group `1` is everyone. Send `0` to stop.

**Mic kill:** the base takes the whole 16-slot `headset` array. Put `null` in every slot
you aren't changing, and put the full record in the target slot with `mute_state` set to
`1` (muted) or `0` (live):

```json
{"headset":[null, null, null,
  {"role_group_type":0,"leader_sign":0,"chnnelA":0,"chnnelB":2,"audio_mode":2,
   "name":"Control","mute_state":1},
  null, null, null, null, null, null, null, null, null, null, null, null]}
```

Slot position = pack number - 1. Confirmed on an online pack: only the target pack's
mute changes, and the headset's own mute light follows each change within about a
second.

**Locate a pack:** `{"headset_find":{"id":<pack number>,"flag":true,"timeout":60}}` (a boolean: some firmware ignores `1`). Use
`flag` 0 and `timeout` 0 to stop.

**Pack levels:** `electric_quantity` is a battery level 0-4 and `signal_rssi` a signal
level 0-5. Both read 0 while the pack is offline.

## Testing

`npm test` (or `node test/live-test.mjs <baseIp>`) runs the real module class against a
base without Companion. It presses every kind of action, checks feedbacks and variables,
and puts the base back exactly as it found it. It briefly mutes the first online pack and
opens a private line to it, so don't run it during a show.
