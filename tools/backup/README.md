# WiTalk9 Base — Backup / Restore Procedure

Config snapshot + rollback for the base station, over its HTTP API. Use this before any
firmware flash or risky change.

## What this covers (and what it can't)

| ✅ Snapshotted & restorable via API | ❌ NOT in config — physical re-do if lost |
|---|---|
| Device name | **DECT headset pairing bonds** (RF link keys, in the RF module) |
| Gains (mic/headphone), line & UAC routing | **Bluetooth device bonds** (paired phones) |
| Bluetooth **settings** (on/off, name) | |
| Network / IP, M/R (master-slave) mode | |
| Headset **names, channel A/B, roles, group assignments** | |
| Role definitions & group layouts | |

**Key point:** the snapshot saves *which headset sits where* (name, channel, role), but **not
the RF bond itself**. A normal app-bundle flash backs up and should not touch RF pairings;
only the DECT `.dfu` layer could wipe them. If that happens, re-pair the physical headsets —
the snapshot tells you exactly where each one goes.

## Procedure

### 1. Snapshot (before any change/flash)
```powershell
.\Backup-WiTalk.ps1 -BaseIp 192.168.0.60
```
Writes `snapshots\witalk-snapshot-<timestamp>.json` and prints a summary. Keep this file.

### 2. (If you need to roll back) Restore
Preview first:
```powershell
.\Restore-WiTalk.ps1 -Snapshot .\snapshots\witalk-snapshot-<timestamp>.json -DryRun
```
Apply:
```powershell
.\Restore-WiTalk.ps1 -Snapshot .\snapshots\witalk-snapshot-<timestamp>.json
```
Options:
- `-IncludeGroups` also restores per-group headset assignment arrays.
- `-IncludeNetwork` also restores IP settings (can change the address you reach it at — do last).

### 3. Verify
```powershell
.\Backup-WiTalk.ps1    # take a fresh snapshot and compare to the original
```

## Flash-day checklist
1. **On AC power** (`power_type` = 1) and **charged to a real buffer** — the battery is the only
   cushion if AC blips during the one non-rollback-able step (SPI/RF erase-write).
2. Fresh **snapshot** taken and saved.
3. Have the **stable/production firmware** from the vendor on hand (the one layer without
   auto-rollback is the RF/AVD SPI flash).
4. Don't power-cycle or unplug mid-flash. Let it finish and reboot on its own.
5. After boot: snapshot again, compare, re-pair headsets only if the RF bond was wiped.

## Notes on the device's own safety nets
- App + web UI update: backs up to `/run/media/mmcblk0p7/backup_apps` + `backup_webd`,
  MD5-verifies, **auto-rolls back** on failure.
- Root filesystem: swupdate A/B with an `upgrade_recovery` mode (power-fail safe).
- RF/AVD/CPLD SPI flash: **no rollback** — this is the only real brick vector, and only if
  power is lost mid-write.
