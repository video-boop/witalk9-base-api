# `witalk` — Python client

A minimal client for the WiTalk9 base HTTP API.

## Install

```bash
pip install requests
```

Then copy `witalk.py` next to your script (or add this folder to your `PYTHONPATH`).

## Usage

```python
from witalk import WiTalkBase

base = WiTalkBase("192.168.0.60")

# Read state
state = base.get_state()
print("Name:", state["device_name"])
print("Firmware:", base.firmware_version())
print("Paired headsets:", [h["name"] for h in base.paired_headsets()])

# Change settings
base.set_output_gain(45)
base.set_input_gain(55)
base.rename("STAGE-LEFT")

# USB-audio routing: only channels 1 and 2 feed the computer
base.set_usb_out_routing([True, True, False, False, False, False, False, False])

# Locate headset id 1 for 60s, then stop
base.locate_headset(1, on=True, timeout=60)
base.locate_headset(1, on=False)

# Low-level: send any partial state object
base.post({"line_param": {"lineorder_mode": 0}})
```

## Notes

- There is no authentication required by the device; `set_credentials()` only changes the
  web UI password (stored in plaintext).
- `upload_firmware()` is provided for completeness. Firmware operations can disrupt or
  damage your device — only use trusted files on hardware you own.
