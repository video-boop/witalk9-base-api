# Web UI Gallery

Screenshots of the stock web control panel the base station serves at `http://<base-ip>/`.
These show what the [API](API.md) drives behind the scenes. Serial number and personal
role names have been redacted.

## Login
![Login](screenshots/00-login.jpg)

## Broadcast Console
Per-base mic/headphone gain and push-to-broadcast. Maps to `line_param`.
![Broadcast Console](screenshots/01-broadcast-console.jpg)

## Headset Setting
Paired headsets grouped by role, with channel A/B assignment per group. Maps to `headset`,
`headset_group_type`, and the `*_group_headset_param` domains.
![Headset Setting](screenshots/02-headset-setting.jpg)

## Audio Settings
Per-source gain and an 8-group routing matrix for 4-Wire, **UAC (USB audio)**, and 3.5mm
I/O, plus the Pinout Switch mode. Maps to `line_param` and `uac_param`.
![Audio Settings](screenshots/03-audio-settings.jpg)

### Pinout Switch (Standard / Cross)
![Pinout Switch](screenshots/10-dropdown-pinout-switch.jpg)

## Role Settings
Named roles with color, talk mode, and Leader A / Member B group mapping. Maps to
`role_group_config`.
![Role Settings](screenshots/04-role-settings.jpg)

### Edit Role dialog
![Edit Role](screenshots/11-dialog-role-edit.jpg)

## Keyboard Settings
Programmable dock-keyboard key layout (broadcast, audio control, role folders).
![Keyboard Settings](screenshots/05-keyboard-settings.jpg)

## Other Settings
Device name, Bluetooth, language, version, web/IP config (`network_param`), M/R mode
(`masterslave_param`), firmware upgrade, and factory reset.
![Other Settings](screenshots/06-other-settings.jpg)
