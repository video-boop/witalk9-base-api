# WiTalk9 Headset (Pack)

What we know about the WiTalk9 wireless headsets ("packs"), from two read-only sources:

- the headset's **USB identity**, as reported to Windows when one is plugged into a computer
- the **headset records** the base station publishes through its HTTP API, decoded using the
  base's own web console

Nothing was ever sent to a headset over USB. Observed on base firmware 1.26.0 and headset
firmware 0.53.0, December 2026.

---

## At a glance

| | |
|---|---|
| Radio | DECT 1.9 GHz, "portable part" (PP) to the base's "fixed part" (FP) |
| Firmware version (as reported by the base) | `0.53.0` |
| USB role | Charging + a **data channel** (no audio, no buttons) |
| USB name | `WiTalk9 X R` |
| USB manufacturer string | `Shenzhen Jiayz Photo Industrial Co.,Ltd` (Saramonic's parent company) |
| Pairing | Over the air, started from the base (web UI **Headset Pairing**) |
| Control from the network | Through the base only; see [`API.md`](API.md) and the fields below |

---

## USB identity

Plugging a headset into a computer with a USB cable adds one device:

| Property | Value |
|---|---|
| Vendor ID / Product ID | `0x2F05` / `0x0001` (the base station is `0x2F05` / `0x000A`) |
| Device revision | `0x0200` |
| Product string | `WiTalk9 X R` |
| Serial number | 12 hex digits, unique per unit (redacted here) |
| USB class | HID (class 3, subclass 0, protocol 0): not a keyboard/mouse "boot" device |
| Interfaces | **One** HID interface. No USB Audio interface |
| HID usage page / usage | `0x008C` / `0x0006` |
| Report sizes | 64-byte input, 64-byte output (65 with the report ID), no feature reports |
| Driver | Windows' built-in HID driver (`HidUsb`); no vendor driver needed or installed |

**What this means:**

- **It is not a USB audio headset.** On USB it can't be used as a computer microphone or
  speaker. For computer audio, use the **base station's** USB connection, which is a
  2-channel sound card.
- **It's a general-purpose data channel.** Fixed 64-byte messages in each direction are the
  usual design for a PC firmware updater or configuration tool. The HID usage tables assign
  page `0x8C` to bar code scanners; here it is evidently reused as a generic data pipe.
- **The headset keeps working while it charges.** A headset on the USB cable stayed online
  on the radio, and the base reported it as charging.
- The message format is **not documented here**. Writing to an unknown update channel can
  brick a headset, so we haven't. A Saramonic PC updater would show it.

## Firmware

The headset has its own DECT radio firmware, separate from the base's. In DECT terms the
headset is the "portable part" (PP) and the base the "fixed part" (FP), and firmware images
are built for one or the other. There appear to be at least two headset hardware variants
with separate images.

Headset firmware is likely flashed through the USB data channel above, or relayed by the
base. Which one is unconfirmed. No firmware is included in this repository.

The base reports each headset's firmware in its `version` field (below). An online headset
reported `[0, 53, 0]`, i.e. **0.53.0**; offline and unpaired slots report `[0, 0, 0]`.
The base-level fields `headset_version` and `headset_new_version` read `[0, 0, 0]`, probably
because no headset update is staged.

---

## Headset records in the base API

`GET /cgi-bin/webd.cgi` returns a `headset` array of 16 slots, one per pack. **Slot position
+ 1 = pack number**, the same order as the base's Headset Setting page.

| Field | Values | Meaning |
|---|---|---|
| `name` | text, may be empty | Pack name shown in the UI |
| `pair_state` | `0` / `1` | Slot has a paired headset |
| `connect_state` | `0` / `1` | Headset is online on the radio right now |
| `mute_state` | `0` live, `1` muted | Mic mute flag. Writable from the API. On 1.26.0 the headset's mute light followed within about a second; on some firmware the base stores the flag but the mic stays live. Setting `audio_mode` to `1` (Listen Only) reliably silences the mic |
| `electric_quantity` | `0`–`4` | Battery level (bars) |
| `charge_state` | `0`/`1`, `2`, `3` | `0`/`1`: on battery, shows the level icon. `2`: **charging**, animated icon. `3`: a separate icon, probably "charge complete" (unconfirmed) |
| `signal_rssi` | `0`–`5` | Radio signal level (bars) |
| `roam` | `0` / `1` | `1` = roaming (shown when bases are linked) |
| `version` | `[major, minor, patch]` | Headset firmware, e.g. `[0, 53, 0]` |
| `role_group_type` | `0`–`7`, or a custom role | Role section. Defaults: 0 Directing, 1 Switcher, 2 Production, 3 Cam, 4 Audio, 5 Lighting, 6 Roaming, 7 Unassigned. Custom roles take their name from `role_group_config` |
| `leader_sign` | `0` / `1` | Leader of its role. Leaders sit on group 1 (channel A) |
| `chnnelA` | `0` / `1` | `1` = on group 1 (the leader channel) |
| `chnnelB` | `0`–`8` | The headset's other group |
| `audio_mode` | `0`–`3` | Talk mode: `0` Talk, `1` Listen Only, `2` Talk & Listen, `3` Listen & PTT |

**Things to know:**

- **Offline readings are stale.** When a headset goes offline, the base keeps its last
  battery and signal values (we watched for 4 minutes and they didn't change). The base's
  own UI ignores them while `connect_state` is `0`, and so should any tool.
- **Battery and signal are levels, not percentages:** 0–4 and 0–5.
- **Writing:** headset changes (mute, name, channels, talk mode) are sent as the whole
  16-slot array with `null` in slots that shouldn't change. See
  [`../integrations/companion/README.md`](../integrations/companion/README.md#protocol-notes-confirmed-against-a-live-base).

---

## Open questions

- The message format on the USB data channel, and whether it is only for firmware updates.
- What `X R` in the USB name stands for, and how the headset hardware variants differ.
- Exact meaning of `charge_state` `1` vs `0`, and confirmation that `3` means fully charged.
- Whether headset firmware can be updated over the air through the base.

Confirmations from other units or firmware versions are welcome. Please open an issue or a PR.
