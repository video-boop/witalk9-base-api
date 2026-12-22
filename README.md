# WiTalk9 Base — Unofficial HTTP API

Reverse-engineered documentation and client library for the **Saramonic WiTalk9**
wireless intercom **base station**'s built-in HTTP API.

The base station runs an embedded Linux web server and exposes a simple JSON API at
`/cgi-bin/webd.cgi` — the same API its own web control panel uses. This project documents
that API and provides a client so you can read device state and control the base
programmatically (gains, USB-audio routing, headset/group config, Bluetooth, and more).

> **Unofficial.** This project is not affiliated with, endorsed by, or supported by
> Saramonic. It is independent interoperability documentation produced by observing a
> device's own web interface. No vendor firmware or proprietary binaries are included or
> redistributed. Use on hardware you own. See [DISCLAIMER](#disclaimer).

- 📖 **Full API reference:** [`docs/API.md`](docs/API.md)
- 🧬 **State schema:** [`docs/SCHEMA.md`](docs/SCHEMA.md)
- 🎧 **Headsets (USB identity, firmware, status fields):** [`docs/HEADSET.md`](docs/HEADSET.md)
- 🏗️ **How it works:** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- 🔌 **OpenAPI spec:** [`openapi.yaml`](openapi.yaml)
- 🐍 **Python client:** [`clients/python`](clients/python)
- ⚡ **Examples:** [`examples/`](examples)
- 🖼️ **Web UI gallery:** [`docs/GALLERY.md`](docs/GALLERY.md)
- 🖥️ **Control console (gains, routing grid, headset meters):** [`tools/console`](tools/console)
- 💾 **Backup / restore:** [`tools/backup`](tools/backup)
- 🎚️ **Scene recall (show presets):** [`tools/scenes`](tools/scenes)
- 📈 **Headset logger (range, roaming, battery tests):** [`tools/logger`](tools/logger)
- 🗺️ **Roadmap & good first contributions:** [`ROADMAP.md`](ROADMAP.md)
- 🎛️ **Bitfocus Companion module (Stream Deck):** [`integrations/companion`](integrations/companion) · [download v0.5.0](https://github.com/video-boop/witalk9-base-api/releases/tag/companion-v0.5.0)
- 🔌 **More integrations (OSC, Home Assistant specs):** [`integrations/`](integrations)
- 🧪 **Experiments (firmware / root):** [`EXPERIMENTS.md`](EXPERIMENTS.md)
- 🔒 **Security / hardening:** [`SECURITY.md`](SECURITY.md)

---

## Device at a glance

| | |
|---|---|
| Product | Saramonic WiTalk9 wireless intercom base station |
| Platform | ARM aarch64 embedded Linux |
| Wireless link | DECT (1.9 GHz) to the headsets |
| Control API | HTTP, JSON, at `http://<base-ip>/cgi-bin/webd.cgi` |
| Web UI | Served from the same host at `http://<base-ip>/` |
| USB to a computer | USB Audio class soundcard + HID buttons (the control API is **not** on USB — it's on the network) |

## Quick start

The base must be reachable over the network (Ethernet or its WiFi). Find its IP from the
base's on-screen **Settings → Network** menu, then:

```bash
# Read the entire device state
curl -s http://192.168.0.60/cgi-bin/webd.cgi | jq .
```

```powershell
# PowerShell
Invoke-RestMethod http://192.168.0.60/cgi-bin/webd.cgi | ConvertTo-Json -Depth 12
```

Change something (POST a partial object; it merges):

```bash
# Set headphone output gain to 45
curl -s http://192.168.0.60/cgi-bin/webd.cgi \
  -H 'Content-Type: application/json' \
  -d '{"line_param":{"output_gain_value":45}}'
```

Python:

```python
from witalk import WiTalkBase
base = WiTalkBase("192.168.0.60")
state = base.get_state()
print(state["device_name"], state["device_firmware_current_version"])
base.set_output_gain(45)
```

## The API in one paragraph

There is effectively **one endpoint**, `/cgi-bin/webd.cgi`:

- **`GET`** returns the complete device state as a single JSON object.
- **`POST`** with `Content-Type: application/json` and a **partial** object of the form
  `{ "<domain>": { …fields… } }` applies that change. You send back the same structure you
  read, containing only the branch you want to change.

A second CGI, `/cgi-bin/dockey.cgi`, handles the charging-dock keyboard and headset
parameter relay. See [`docs/API.md`](docs/API.md) for every domain and field.

## Authentication

The base's web "login" is **enforced only in the browser**. The `GET` response contains
`network_param.user_name` and `network_param.user_password` in plaintext, and the CGI does
not require authentication for requests. The factory default credentials are
`admin` / `123456`.

**Security note:** anything that can reach the base's HTTP port can read full state
(including the password) and change settings. Keep the base on a trusted network and change
the default password (`{"network_param":{"user_name":"admin","user_password":"…"}}`).

## Capability overview

| Domain | What it controls |
|---|---|
| `device_name` | Base display name |
| `line_param` | Mic/headphone **gain** (`input_gain_value`, `output_gain_value`), routing flags |
| `uac_param` | Which channels feed the **USB soundcard** to a computer |
| `bluetooth_param` | Bluetooth on/off and name |
| `headset` + `headset_group_type` | Paired headset list, names, channel (A/B), leader flags, groups |
| `role_group_config`, `*_group_headset_param` | Role/custom/stage/film/activity group layouts |
| `headset_pair_param` / `headset_delete_param` / `headset_find` | Pair / remove / locate a headset |
| `masterslave_param` | Link multiple bases (master/slave over IP) |
| `call_ctrl`, `call_voice` | Intercom call control / voice |
| `network_param` | IP config + web credentials |
| `device_upgrade_param` | Firmware upgrade (multipart upload, field `myfile`) |
| `reset_factory_stage` | Factory reset |

## Project layout

```
.
├── README.md
├── LICENSE
├── ROADMAP.md                # Contribution ideas (API-level, safe)
├── EXPERIMENTS.md            # Firmware / root experiments (risky)
├── SECURITY.md               # Auth caveats + hardening recipe
├── openapi.yaml              # OpenAPI 3.1 spec
├── docs/
│   ├── API.md                # Full endpoint + domain reference
│   ├── SCHEMA.md             # Every state field documented
│   ├── ARCHITECTURE.md       # How the device/API is built
│   ├── HEADSET.md            # Headset USB identity and status fields
│   └── GALLERY.md            # Redacted web UI screenshots
├── integrations/             # Companion module + OSC / Home Assistant specs
├── examples/
│   ├── curl/                 # curl one-liners
│   └── powershell/           # PowerShell scripts
├── tools/
│   ├── backup/               # Snapshot / restore (PowerShell)
│   ├── console/              # Web control panel: gains, routing grid, headsets (Node)
│   ├── logger/               # Headset signal / battery / dropout logger (PowerShell)
│   └── scenes/               # Named scene save / recall (PowerShell)
└── clients/
    └── python/               # `witalk` Python client + examples
```

## Compatibility

Documented against base firmware reporting `device_firmware_current_version` `[1, 26, 0]`
(web UI build V66.0). Other firmware versions are likely similar but unverified. If you
confirm another version, please open a PR noting it.

## Contributing

Issues and PRs welcome — especially confirmations on other firmware versions, additional
field meanings, and client ports to other languages. Please do **not** add vendor firmware
images or proprietary binaries to this repository.

## Disclaimer

This is independent documentation of a network protocol for interoperability, created by
observing a device's own publicly reachable web interface on hardware the authors own. It
includes **no** Saramonic source code, firmware, or other proprietary material. "Saramonic"
and "WiTalk" are trademarks of their respective owner and are used here only for accurate
identification. Everything here is provided **as-is, without warranty**; you are responsible
for how you use it. Changing settings, re-pairing headsets, or flashing firmware can disrupt
or damage your equipment.

## License

MIT © contributors. See [LICENSE](LICENSE).
