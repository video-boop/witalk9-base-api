# Experiments (firmware / root level)

> ⚠️ **Here be dragons.** Everything in this file goes below the HTTP API — into firmware,
> the USB gadget, or a root shell. Do this **only on hardware you own and can afford to
> lose**, and read the risk notes first. The maintainers are not responsible for bricked
> devices. Nothing here redistributes vendor firmware or proprietary binaries.

For safe, API-level work see [`ROADMAP.md`](ROADMAP.md).

---

## What we know about the platform

Observed on our unit (firmware `[1,26,0]`, web UI V66.0):

- **SoC / OS:** ARM aarch64 embedded Linux (Allwinner-class), serial UART consoles present
  at `/dev/ttyAS4` and `/dev/ttyAS7`.
- **Audio codec:** stereo DA7211 — hence the 2-channel ceiling on the analog side.
- **USB:** enumerates as a 2-channel (stereo) 48 kHz / 24-bit UAC sound card **plus** HID
  buttons. The channel count is defined in the **kernel / rootfs USB-gadget config
  (configfs)** — *not* in the application bundle (we checked: no UAC/configfs/chmask
  references in any app binary).
- **Update safety nets:**
  - App + web UI: backed up to `/run/media/mmcblk0p7/backup_apps` + `backup_webd`,
    MD5-verified, **auto-rolls back** on failure.
  - Root filesystem: swupdate **A/B** with an `upgrade_recovery` power-fail-safe mode.
  - RF / AVD / CPLD SPI flash: **no rollback** — the one real brick vector, and only if
    power is lost mid-write.
- **Firmware integrity:** MD5 only, no cryptographic signing observed.

**Takeaway:** the app and rootfs layers are recoverable by design; be paranoid only around
the RF SPI step and keep the device on charged AC power for anything that writes flash.

---

## Experiments, roughly by ambition

### 1. ⭐ Expose more than 2 USB channels
The marquee experiment. Goal: present a 4- or 6-channel UAC interface so each intercom
**group** maps to its own discrete USB channel pair instead of being summed to stereo.

- **Path:** get a root console (see #4) → inspect the USB-gadget `configfs`
  (`/sys/kernel/config/usb_gadget/...`) and the UAC function's channel mask / sample
  config → try raising the channel count.
- **Unknowns:** whether the codec/DMA path and the base's internal mixer can actually feed
  >2 discrete streams. The analog codec is stereo, but group audio is digital upstream of
  it, so discrete USB channels may still be feasible.
- **Fallback:** if the hardware can't, this becomes a **vendor firmware** request (a draft
  exists privately). Worth filing upstream regardless.

### 2. Networked audio out (RTP / AES67-style)
Turn the base into a networked intercom node that streams group audio over IP directly,
removing the PC-bridge middleman. Needs root + CPU headroom assessment.

### 3. On-base SIP client
Run a lightweight SIP endpoint on the base so it can join a Zoom/SIP bridge **without** a
computer in the loop. Ambitious; depends on available userspace + CPU.

### 4. Serial-console root
The enabling step for most of the above. UART consoles exist at `ttyAS4` / `ttyAS7`.
Document pinout, baud, and whether a root shell is reachable at boot. **Start here** — it
unlocks read-only inspection (safe) before any write.

### 5. Custom / augmented web UI
The web UI is served from the base and has an auto-rollback backup
(`backup_webd`). Replacing or extending it is comparatively low-risk and a good way to add
controls the stock UI lacks (e.g. a routing matrix, scene recall) *on the device itself*.

### 6. Unsigned custom app bundle
Because the app layer MD5-verifies and auto-rolls-back, experimenting with a modified app
bundle is relatively safe. Note: the app does **not** control USB channel count, so this
won't help with #1 — but it's the place for other on-device behavior.

---

## Ground rules for contributing experiments

- **Document the recovery path _before_ the change** in any write-up.
- Note exactly what firmware version you tested on.
- Never commit vendor firmware, extracted binaries, or SPI dumps.
- Prefer **read-only inspection** PRs first (pinouts, configfs dumps, `/proc` info) — they
  help everyone and brick nothing.
