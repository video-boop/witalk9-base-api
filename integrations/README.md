# Integrations

Ways to drive the WiTalk9 base from other systems, all over its HTTP API. These are
**specs/stubs to build against**, not finished modules — pick one and open a
`[claim] <name>` issue.

- [**Bitfocus Companion**](companion) — Stream Deck & show-control buttons with live
  feedback. Highest-leverage for live production; mic kill, private call, scene recall.
- [**OSC bridge**](osc) — OSC → API, for QLab, lighting desks, show control.
- [**Home Assistant**](home-assistant) — entities for automation and dashboards.

See [`../ROADMAP.md`](../ROADMAP.md) for the full contribution list and
[`../SECURITY.md`](../SECURITY.md) before exposing the base beyond a trusted LAN.
