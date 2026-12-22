# WiTalk9 Base — API Reference

Base URL: `http://<base-ip>/cgi-bin/webd.cgi`

All requests and responses are JSON. IP addresses and subnet masks are represented as
4-element integer arrays, e.g. `192.168.0.60` → `[192,168,0,60]`.

---

## `GET /cgi-bin/webd.cgi`

Returns the **complete device state** as a single JSON object. Takes no parameters.

```bash
curl -s http://192.168.0.60/cgi-bin/webd.cgi
```

The top-level keys (domains) are documented in [SCHEMA.md](SCHEMA.md). A GET is also how you
discover current values and exact array lengths before writing.

**Response:** `200 OK`, `Content-Type: application/json`, body = full state object.

---

## `POST /cgi-bin/webd.cgi`

Applies a change. Send `Content-Type: application/json` and a **partial** object containing
only the domain(s)/field(s) you want to change. The device merges it into current state.

```bash
curl -s http://192.168.0.60/cgi-bin/webd.cgi \
  -H 'Content-Type: application/json' \
  -d '{"line_param":{"output_gain_value":45}}'
```

**General rule:** read a domain with GET, modify the field(s) you care about, POST that
domain back. Unspecified fields are left unchanged.

### Confirmed request bodies

These payload shapes are taken directly from the stock web UI.

| Action | Body |
|---|---|
| Rename base | `{"device_name":"STAGE-LEFT"}` |
| Headphone/output gain (0–100) | `{"line_param":{"output_gain_value":45}}` |
| Mic/input gain (0–100) | `{"line_param":{"input_gain_value":55}}` |
| Line order mode | `{"line_param":{"lineorder_mode":0}}` |
| Line-out channel enables (8 bools) | `{"line_param":{"line_out_group_flags":[true,true,false,false,false,false,false,false]}}` |
| USB-audio out routing (8 bools) | `{"uac_param":{"uac_out_group_flags":[true,true,true,true,true,true,true,true]}}` |
| USB-audio in routing (8 bools) | `{"uac_param":{"uac_in_group_flags":[true,false,false,false,false,false,false,false]}}` |
| Bluetooth on/off + name | `{"bluetooth_param":{"blueTooth_state":1,"bluetooth_name":"WiTalk Base"}}` |
| Change web credentials | `{"network_param":{"user_name":"admin","user_password":"NEWPASS"}}` |
| Static IP config | `{"network_param":{"dhcp_state":0,"ip_addr":[192,168,0,60],"subnetmask":[255,255,255,0],"gateway":[192,168,0,1]}}` |
| Locate a headset (beep) | `{"headset_find":{"id":1,"flag":true,"timeout":60}}` (use `true`/`false`: some firmware ignores `1`/`0`) |
| Stop locating | `{"headset_find":{"id":1,"flag":false,"timeout":0}}` |

> ⚠️ **Handle with care:** `network_param` (can lock you out of the API), `reset_factory_stage`
> (erases config/pairings), `device_upgrade_param` (firmware), and anything that re-pairs or
> deletes headsets. Test on known-safe fields (`device_name`, gains) first.

---

## Firmware upgrade (multipart upload)

The base app/firmware bundle is uploaded as `multipart/form-data` with a single file field
named **`myfile`**, then progress is polled via `device_upgrade_param.headset_upgrade_stage`
in the GET state (observed values: `3` = success).

```bash
curl -s http://192.168.0.60/cgi-bin/webd.cgi \
  -F 'myfile=@update_app.tar.gz'
```

The device verifies the bundle by **MD5** (an embedded `md5sum.txt`) and **rolls back** on
failure. There is no cryptographic signature check. The separate "wireless upgrade" path
flashes the DECT RF module from `.dfu` images (CRC32-checked) and is higher risk.

> This project documents the mechanism for completeness. Only flash firmware you trust, on
> hardware you own; a failed RF-module flash may not be recoverable.

---

## `POST/GET /cgi-bin/dockey.cgi`

Secondary CGI for the charging dock's keyboard and for relaying per-headset group
parameters (`headset_all`, `headset_pair`, `headset_delete`, `headset_find`, the various
`*_group_headset_param`, `commu_headset_name1/2`, etc.). It mirrors the `webd.cgi` JSON
style. Field coverage here is partial — contributions welcome.

---

## Status / error behavior

- Success: `200 OK`. GET returns the full state; POST typically returns an updated state or
  a small status object.
- The CGI returns `200` even for some application-level errors; check the returned/subsequent
  state rather than relying solely on HTTP status.
- Unauthenticated requests are accepted (see Authentication in the README).

---

## Notes on types

- **IP/mask/gateway**: 4-int arrays.
- **`*_group_flags` / `uac_*_group_flags`**: arrays of 8 booleans (channels 1–8).
- **`version` fields**: 3-int arrays, e.g. `[1,26,0]`.
- **Gains**: integers, observed range 0–100 (UI slider).
- **Booleans in state**: real JSON `true`/`false` (e.g. `dockey_connected`), while many
  on/off settings use `1`/`0` integers (e.g. `blueTooth_state`). Match what GET shows.
