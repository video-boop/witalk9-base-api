# Scene recall

Save the base's audio layout under a name and switch to it in one command. A **scene**
holds every gain and the full routing matrix: which of the 8 groups feed the 4-wire,
3.5mm and USB inputs and outputs. Use it for show presets like `rehearsal`, `show`,
`press-conf` or `break`.

Recall changes only what differs from the base's current state, then reads the base back
and checks every field. Scenes never touch network settings, device name, Bluetooth,
pairing or firmware.

## Usage

```powershell
.\WiTalkScene.ps1 Save   -Name show                 # capture the current layout
.\WiTalkScene.ps1 Save   -Name show -Force          # overwrite an existing scene
.\WiTalkScene.ps1 List                              # all scenes, with gains
.\WiTalkScene.ps1 Show   -Name show                 # every setting in a scene
.\WiTalkScene.ps1 Diff   -Name rehearsal            # what a recall would change (sends nothing)
.\WiTalkScene.ps1 Recall -Name rehearsal -DryRun    # same, in recall form
.\WiTalkScene.ps1 Recall -Name rehearsal            # apply and verify
.\WiTalkScene.ps1 Delete -Name old
```

Add `-BaseIp 10.0.0.5` if the base isn't at `192.168.0.60`. Scenes are stored as JSON in
`scenes\` next to the script; that folder is git-ignored. Pass `-SceneDir` to keep them
elsewhere, such as a shared drive.

Example recall:

```
Recalling 'home':

Setting         Now                   Scene
-------         ---                   -----
4-wire out gain 61                    60
3.5mm mic gain  55                    60
USB out routing groups: 1,2,3,4,5,6,7 groups: 1,2,3,4,5,6,7,8

Recalled 'home'. Verified: base now matches the scene.
```

## What a scene contains

| Domain | Settings |
|---|---|
| `line_param` | 4-wire in/out gain, 4-wire in/out routing, pinout mode |
| `call_voice` | 3.5mm mic/out gain, 3.5mm mic/out routing |
| `uac_param` | USB in/out routing (USB has no on-device gain) |
| `role_group_config`, `headset_group_type` | only with `-IncludeRoles`: role layouts and talk modes |

Per-headset settings (names, mute, channel A/B) are not part of a scene. The headset roster
is written as an array and isn't safe to replay blindly; use
[`../backup`](../backup) for a full configuration snapshot.

## Notes

- If a scene was saved on different firmware than the base is running, recall warns but
  still proceeds.
- If any setting doesn't take, recall lists it and exits with code 1, so you can use it in
  scripts and show-control triggers.
- Tested against firmware 1.26.0.
