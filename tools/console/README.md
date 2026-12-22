# WiTalk Console

A local web control panel for the WiTalk9 base, nicer than the stock web UI for running a show:

- **Gains:** faders for the base's four gains (4-wire in/out, 3.5mm mic/out).
- **Routing grid:** the full 6 × 8 matrix of inputs/outputs against groups, one click per cell.
  Hover a group heading to see which headsets are on it.
- **Headsets:** every paired pack with live battery and signal meters, status, role and group,
  low-battery and weak-signal warnings, and Mute and Locate buttons.

It refreshes every second, so changes made on the base or in Companion show up too.

## Run it

Needs [Node.js](https://nodejs.org) 22 or later. No install step.

```powershell
node tools/console/server.mjs --base 192.168.0.60
```

Then open http://127.0.0.1:8090.

| Option          | Default        | Meaning                                                                      |
| --------------- | -------------- | ---------------------------------------------------------------------------- |
| `--base <ip>`   | `192.168.0.60` | The base's IP address (Settings > Network on the base)                       |
| `--port <n>`    | `8090`         | Port for the console                                                         |
| `--listen <ip>` | `127.0.0.1`    | Use `0.0.0.0` to open it from other devices, e.g. a tablet at front of house |
| `--sim`         | off            | Use a built-in simulated base, for trying it without hardware                |

## How it works

`server.mjs` serves `index.html` and relays its requests to the base's HTTP API, using the
same helpers as the Companion module (`integrations/companion/saramonic-witalk9/src/api.js`).
A browser page can't call the base directly, because the base doesn't allow cross-site
requests.

Routing changes read the base fresh, change one cell and write the row back, so they don't
undo changes made elsewhere in the meantime.

## Security

- By default it listens on this computer only. With `--listen 0.0.0.0`, anyone who can reach
  the port can control the base. The base's own API has the same problem, so keep both on a
  trusted network.
- Changes need a header that only the console page sends, so other websites open in your
  browser can't drive the base through it.
- The base's web password and serial number are removed before state is sent to the page.

## Limits

- The base has no per-headset mic gain and no gain on USB, so the console can't offer them.
- Battery and signal are levels (0–4 and 0–5), not percentages. Offline packs keep stale
  readings on the base; the console ignores them.
