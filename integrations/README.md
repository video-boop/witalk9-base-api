# Integrations

Ways to drive the WiTalk9 base from other systems, all over its HTTP API.

**Working:**

- [**Bitfocus Companion**](companion): Stream Deck and show-control buttons with live
  feedback. Mic kill per pack, hold-to-talk to one pack, all-call, gains, routing and
  scene recall. Tested against a live base.

**Specs to build against.** Pick one and open a `[claim] <name>` issue:

- [**OSC bridge**](osc): OSC to the API, for QLab, lighting desks and show control.
- [**Home Assistant**](home-assistant): entities for automation and dashboards.

See [`../ROADMAP.md`](../ROADMAP.md) for the full contribution list and
[`../SECURITY.md`](../SECURITY.md) before exposing the base beyond a trusted LAN.
