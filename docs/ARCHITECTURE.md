# Architecture

How the WiTalk9 base station is built, to the extent it's observable from the outside and
from its own web assets. No proprietary firmware is reproduced here — this is a high-level
description for context.

## Hardware / OS

- **SoC:** ARM **aarch64**, embedded **Linux** (glibc). Evidence points to an Allwinner SoC.
- **Wireless link:** **DECT** in the **1.9 GHz** band between the base and the headsets. A
  dedicated DECT module handles the RF; the base flashes it from `.dfu` images.
- **Front panel:** color touchscreen UI, plus physical buttons (exposed to a host computer
  over USB HID).

## Processes

The base runs a set of cooperating daemons:

| Component | Role |
|---|---|
| `main` | Orchestrator; **hosts the HTTP server**; network/WiFi/DHCP, GPIO, PWM, I²C |
| `ui` | On-device touchscreen GUI |
| `commu` | DECT RF communication with headsets |
| `dect` | DECT stack / RF-module link |
| `algorithm` | Audio DSP |
| `ota` | Update + rollback |
| `dockey` / `dockey.cgi` | Charging-dock keyboard + headset-parameter relay |
| `webd.cgi` | The HTTP JSON API |

Internally the components communicate over SysV message queues, shared memory, and a Unix
domain socket. `webd.cgi` is a thin translator between HTTP JSON and those internal messages.

## Web stack

- `main` serves a static web root plus a `cgi-bin` directory.
- The front end is a **Vue** single-page app (the "Saramonic" control panel). It talks to
  `/cgi-bin/webd.cgi` with `fetch()` — `GET` to load state, `POST` with a partial JSON object
  to change settings.

## Networking

The base is a self-contained IP device: Ethernet and WiFi (station and AP modes), DHCP
client, and an optional **master/slave** mode that links multiple bases over IP (its own
`masterslave_param` carries a separate IP/subnet). The HTTP API lives on this network
interface. The USB connection to a computer presents only a **USB-audio soundcard** and
**HID** buttons — not the control API.

## Update model

- Application bundle: a `tar.gz` verified by **MD5** (`md5sum.txt`), with **rollback** on
  failure. No cryptographic signature.
- RF module: `.dfu` images, CRC32-checked, flashed over the DECT link.
- The base can also query a vendor cloud endpoint to check for newer base firmware.
