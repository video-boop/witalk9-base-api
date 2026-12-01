# State Schema

The object returned by `GET /cgi-bin/webd.cgi`. Field names are the device's own. Values
below are a **sanitized example** (serial number, credentials, and Bluetooth suffix
replaced with placeholders).

## Top-level domains

| Domain | Type | Notes |
|---|---|---|
| `param_status` | int | Overall param status flag |
| `server_status` | int | Web/server status flag |
| `dockey_connected` | bool | Charging-dock keyboard present |
| `network_param` | object | IP config + web credentials |
| `bluetooth_param` | object | Bluetooth state + name |
| `line_param` | object | Mic/headphone gain + line routing |
| `uac_param` | object | USB-audio channel routing to a host computer |
| `information_param` | object | Language, serial number |
| `device` | object | Live status: connectivity, battery, etc. |
| `nfc_state` | int | NFC pairing state |
| `masterslave_param` | object | Multi-base master/slave linking |
| `device_name` | string | Base display name |
| `headset` | array | Per-headset slots (see below) |
| `headset_group_type` | int | Active grouping scheme |
| `role_group_config` | object/array | Role group configuration |
| `custom_group_headset_param` | array | Per-headset params for the custom group |
| `filme_group_headset_param` | array | …film group |
| `stage_group_headset_param` | array | …stage group |
| `activity_group_headset_param` | array | …activity group |
| `device_firmware_current_version` | int[3] | e.g. `[1,26,0]` |
| `device_firmware_new_version` | int[3] | `[0,0,0]` when none pending |
| `master_station_version` | int[3] | Linked master version |
| `headset_version` | int[3] | |
| `headset_new_version` | int[3] | |
| `headset_pair_param` | object | Pairing control/state |
| `headset_delete_param` | object | Deletion control/state |
| `reset_factory_stage` | int | Factory-reset progress |
| `call_ctrl` | object | Intercom call control |
| `call_voice` | object | Intercom voice |
| `param_set_param` | object | Generic parameter set channel |
| `device_upgrade_param` | object | Upgrade control + `headset_upgrade_stage` |
| `headset_find` | object | Locate-headset control |
| `multi_dev` | object | Multi-device mode + remote messages |

## Nested objects

### `network_param`
| Field | Type | Notes |
|---|---|---|
| `dhcp_state` | int | `1` = DHCP, `0` = static |
| `ip_addr` | int[4] | |
| `subnetmask` | int[4] | |
| `gateway` | int[4] | |
| `user_name` | string | Web username (default `admin`) |
| `user_password` | string | Web password (default `123456`) — **plaintext** |

### `bluetooth_param`
| Field | Type | Notes |
|---|---|---|
| `blueTooth_state` | int | `1` = on, `0` = off |
| `bluetooth_name` | string | Advertised name |

### `line_param`
| Field | Type | Notes |
|---|---|---|
| `output_gain_value` | int | Headphone/output gain (0–100) |
| `input_gain_value` | int | Mic/input gain (0–100) |
| `lineorder_mode` | int | Line ordering mode |
| `line_out_group_flags` | bool[8] | Per-channel line-out enable |
| `line_in_group_flags` | bool[8] | Per-channel line-in enable |

### `uac_param` (USB audio to a host computer)
| Field | Type | Notes |
|---|---|---|
| `uac_out_group_flags` | bool[8] | Which channels are sent to the USB soundcard output |
| `uac_in_group_flags` | bool[8] | Which channels receive from USB soundcard input |

### `information_param`
| Field | Type | Notes |
|---|---|---|
| `language_type` | int | UI language |
| `sn` | string | Serial number |

### `device` (live status, read-only)
| Field | Type | Notes |
|---|---|---|
| `bluetooth_connect_state` | int | |
| `network_connect_state` | int | |
| `network_addr_obtained` | int | |
| `network_addr_conflict` | int | IP conflict detected |
| `ms_mode_connect_state` / `ms_mode_addr_obtained` / `ms_mode_addr_conflict` | int | Master/slave link status |
| `power_type` | int | |
| `battery_voltage` | int | |
| `battery_capacity` | int | Percent |
| `log_export_enable` | int | |

### `masterslave_param`
| Field | Type | Notes |
|---|---|---|
| `masterslave_mode` | int | Role in a linked setup |
| `dhcp_state` | int | |
| `ip_addr` / `subnetmask` / `gateway` | int[4] | Separate link addressing |
| `roam_state` | int | Headset roaming across bases |

### `headset[]` (one object per slot)
| Field | Type | Notes |
|---|---|---|
| `name` | string | Headset label (empty if unset) |
| `role_group_type` | int | Group type assignment |
| `chnnelA` | int | Channel A assignment (device spelling: `chnnelA`) |
| `chnnelB` | int | Channel B assignment |
| `leader_sign` | int | `1` = leader |
| `audio_mode` | int | |
| `mute_state` | int | |
| `pair_state` | int | `1` = paired |
| `connect_state` | int | `1` = currently connected |
| `signal_rssi` | int | Link signal |
| `electric_quantity` | int | Headset battery |
| `charge_state` | int | |
| `roam` | int | |
| `version` | int[3] | Headset firmware |

## Sanitized example response

```json
{
  "param_status": 0,
  "server_status": 0,
  "dockey_connected": false,
  "network_param": {
    "dhcp_state": 0,
    "ip_addr": [192, 168, 0, 60],
    "subnetmask": [255, 255, 255, 0],
    "gateway": [192, 168, 0, 1],
    "user_name": "admin",
    "user_password": "********"
  },
  "bluetooth_param": { "blueTooth_state": 1, "bluetooth_name": "WiTalk Base XXXX" },
  "line_param": {
    "output_gain_value": 60,
    "input_gain_value": 60,
    "lineorder_mode": 0,
    "line_out_group_flags": [true, true, true, true, true, true, true, true],
    "line_in_group_flags": [true, true, true, true, true, true, true, true]
  },
  "uac_param": {
    "uac_out_group_flags": [true, true, true, true, true, true, true, true],
    "uac_in_group_flags": [true, true, true, true, true, true, true, true]
  },
  "information_param": { "language_type": 1, "sn": "XXXXXXXXXXX" },
  "device": {
    "bluetooth_connect_state": 0,
    "network_connect_state": 1,
    "network_addr_obtained": 1,
    "network_addr_conflict": 0,
    "ms_mode_connect_state": 0,
    "ms_mode_addr_obtained": 0,
    "ms_mode_addr_conflict": 0,
    "power_type": 0,
    "battery_voltage": 160,
    "battery_capacity": 5,
    "log_export_enable": 0
  },
  "masterslave_param": {
    "masterslave_mode": 1,
    "dhcp_state": 1,
    "ip_addr": [192, 168, 218, 10],
    "subnetmask": [255, 255, 255, 0],
    "gateway": [0, 0, 0, 0],
    "roam_state": 0
  },
  "device_name": "WiTalk Base",
  "headset": [
    {
      "role_group_type": 0, "leader_sign": 1, "chnnelA": 1, "chnnelB": 2,
      "audio_mode": 2, "mute_state": 1, "name": "", "pair_state": 1,
      "connect_state": 0, "signal_rssi": 0, "electric_quantity": 0,
      "charge_state": 0, "roam": 0, "version": [0, 0, 0]
    }
  ],
  "headset_group_type": 1,
  "device_firmware_current_version": [1, 26, 0],
  "device_firmware_new_version": [0, 0, 0],
  "master_station_version": [0, 0, 0],
  "headset_version": [0, 0, 0],
  "headset_new_version": [0, 0, 0],
  "reset_factory_stage": 0
}
```
