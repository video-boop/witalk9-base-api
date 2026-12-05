# OSC bridge (stub)

A small daemon that translates **OSC** messages into WiTalk9 API POSTs, so QLab, lighting
desks, and other show-control systems can trigger the base.

**Status:** not built yet. Claim it with a `[claim] osc bridge` issue.

## Proposed address space

```
/witalk/gain/4wire/out      <0-100>      -> {"line_param":{"output_gain_value":v}}
/witalk/gain/4wire/in       <0-100>      -> {"line_param":{"input_gain_value":v}}
/witalk/gain/35mm/mic       <0-100>      -> {"call_voice":{"mic_gain_value":v}}
/witalk/gain/35mm/out       <0-100>      -> {"call_voice":{"out_gain_value":v}}
/witalk/group/<1-8>/usb/out <0|1>        -> toggle uac_out_group_flags[n]
/witalk/pack/<id>/mute      <0|1>        -> per-headset mute (confirm shape)
/witalk/pack/<id>/locate                 -> {"headset_find":{"id":id,"flag":1,"timeout":60}}
/witalk/scene/recall        <name>       -> full-layout POST
```

## Notes

- Thin and stateless: receive OSC → map → `POST /cgi-bin/webd.cgi`.
- Optional: emit OSC **back** (battery/RSSI/mute) by polling GET, for motorized faders and
  feedback-capable surfaces.
- Any language with an OSC lib works; Python or Node keeps it approachable.
- See [`../../docs/API.md`](../../docs/API.md) and [`../../SECURITY.md`](../../SECURITY.md).
