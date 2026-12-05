# Headset logger (range, roaming, battery tests)

`WiTalkLog.ps1` reads the base every second (or whatever `-IntervalSec` you choose) and logs
each headset's online state, signal, battery, charge state and roaming to a CSV. It only
reads; it never changes anything on the base.

```powershell
.\WiTalkLog.ps1 -Name walk                      # walk test, 1 read per second
.\WiTalkLog.ps1 -Name battery -IntervalSec 30   # battery rundown or charge time
.\WiTalkLog.ps1 -Packs 2,4 -Minutes 10          # only packs 2 and 4, stop after 10 minutes
.\WiTalkLog.ps1 -Report .\logs\walk-20261205-191500.csv   # summary of a saved log
```

While it runs:

- Dropouts, reconnects, battery, charge and roaming changes print as they happen.
- A status line shows every pack: `P4 sig 4 bat 3 chg`.
- Press **M** to drop a numbered marker (M1, M2, ...), for example at each doorway or
  floor in a walk test. Press **Q** or **Ctrl+C** to stop.

When it stops it prints a summary per pack: every dropout with its length, the signal
just before it and the last marker; signal min/max/average and the share of time at 0-1
bars; battery level changes; charge time; and roaming changes.

Logs go to `logs\` next to the script (git-ignored; they contain your pack names). Pass
`-LogDir` to put them elsewhere. Open the CSV in Excel to chart signal against time.

## Test recipes

| Test | How |
|---|---|
| **Range** | Start the logger, walk the building with a headset, press **M** at each landmark and note what it was. Dropouts are listed with the marker before them. |
| **Roaming** | Same as range, walking between two linked bases. The summary shows roaming changes and the gap length of any dropout during the handoff. |
| **Battery runtime** | Charge the headset fully, unplug it, start with `-IntervalSec 30`, use it at normal talk until it dies. "Last online at" is the runtime. |
| **Charge time** | Plug in a flat headset (it stays online while charging) and log with `-IntervalSec 30`. The summary reports the time from charging until the base shows charge complete. |

## Limits

- Battery is a level 0-4 and signal 0-5, as the base reports them, so battery changes are
  coarse (five steps).
- A headset that goes offline keeps stale battery and signal values in the base; the
  logger leaves those blank.
- The base reports "charge complete" as `charge_state` 3. That meaning is inferred from the
  base's web console and not yet confirmed.
- A read that fails (base unreachable) is logged as such and not counted as a dropout.
