<#
.SYNOPSIS
  Log WiTalk9 headset signal, battery and dropouts to a CSV, for range, roaming and
  battery tests.
.DESCRIPTION
  Reads the base every -IntervalSec seconds and writes one CSV row per headset per
  read. It only sends GET requests and never changes anything on the base.

  While it runs it prints dropouts, reconnects, battery, charge and roaming changes as
  they happen, plus a live status line. Keys:
    M          drop a numbered marker (e.g. at each room or doorway in a walk test)
    Q, Ctrl+C  stop and print the summary

  The summary lists every dropout with its length, the signal before it and the last
  marker, signal statistics, battery level changes, charge time and roaming changes.
  -Report prints the same summary from any saved CSV.

  Battery is a level from 0 to 4 and signal from 0 to 5, as the base reports them.
  While a headset is offline the base keeps stale readings, so those are left blank.
.EXAMPLE
  .\WiTalkLog.ps1 -Name walk                      # range / roaming walk test, 1 read per second
.EXAMPLE
  .\WiTalkLog.ps1 -Name battery -IntervalSec 30   # battery rundown or charge time
.EXAMPLE
  .\WiTalkLog.ps1 -Packs 2,4 -Minutes 10          # only packs 2 and 4, stop after 10 minutes
.EXAMPLE
  .\WiTalkLog.ps1 -Report .\logs\walk-20261205-191500.csv
#>
param(
  [string]$BaseIp = "192.168.0.60",
  [ValidateRange(0.5, 3600)][double]$IntervalSec = 1,
  [int[]]$Packs,
  [ValidatePattern('^[A-Za-z0-9._-]+$')][string]$Name = "log",
  [string]$LogDir = "$PSScriptRoot\logs",
  [double]$Minutes = 0,
  [string]$Report
)

$ErrorActionPreference = "Stop"
$uri = "http://$BaseIp/cgi-bin/webd.cgi"
$inv = [Globalization.CultureInfo]::InvariantCulture

# ---------- helpers ----------
function D([string]$s) { [double]::Parse($s, $inv) }
function Format-Dur([double]$s) {
  if ($s -lt 60) { return ("{0:0.0}s" -f $s) }
  $t = [TimeSpan]::FromSeconds([math]::Round($s))
  if ($t.TotalHours -ge 1) { return ("{0}h {1:00}m {2:00}s" -f [int][math]::Floor($t.TotalHours), $t.Minutes, $t.Seconds) }
  "{0}m {1:00}s" -f $t.Minutes, $t.Seconds
}
function Format-Clock([double]$s) {
  $t = [TimeSpan]::FromSeconds([math]::Floor($s))
  "+{0:00}:{1:00}:{2:00}" -f [int][math]::Floor($t.TotalHours), $t.Minutes, $t.Seconds
}
function Get-ChargeLabel($c) { switch ([int]$c) { 2 { "charging" } 3 { "charge complete (probably)" } default { "on battery" } } }
function Csv($v) { $s = "$v"; if ($s -match '[",\r\n]') { '"' + $s.Replace('"', '""') + '"' } else { $s } }
function Get-Width { try { [math]::Max(40, $Host.UI.RawUI.WindowSize.Width - 1) } catch { 100 } }
function Write-Event([double]$el, [string]$text, [string]$color = "Gray") {
  $line = "{0} {1}  {2}" -f (Get-Date -Format "HH:mm:ss"), (Format-Clock $el), $text
  Write-Host ("`r" + $line.PadRight((Get-Width))) -ForegroundColor $color
}
function Get-PackLabel($p, $nm) { if ($nm) { "P$p $nm" } else { "P$p" } }

# ---------- summary ----------
function Show-Report([string]$path) {
  if (-not (Test-Path $path)) { throw "No log at $path" }
  $rows = @(Import-Csv $path)
  if (-not $rows.Count) { Write-Host "The log is empty."; return }

  Write-Host ""
  Write-Host "=== Summary: $(Split-Path $path -Leaf) ===" -ForegroundColor White
  Write-Host ("{0} to {1}  ({2})" -f $rows[0].time, $rows[-1].time, (Format-Dur (D $rows[-1].elapsed_s)))
  $down = @($rows | Where-Object { $_.base_ok -eq '0' })
  if ($down.Count) {
    Write-Host "Base unreachable for $($down.Count) reads. Those gaps are not counted as headset dropouts." -ForegroundColor Yellow
  }
  $marks = @($rows | Where-Object { $_.mark } | Group-Object mark | ForEach-Object { $_.Group[0] })
  if ($marks.Count) {
    Write-Host ("Markers: " + (($marks | ForEach-Object { "$($_.mark) $(Format-Clock (D $_.elapsed_s))" }) -join ", "))
  }

  $packRows = $rows | Where-Object { $_.base_ok -eq '1' -and $_.pack }
  foreach ($g in ($packRows | Group-Object pack | Sort-Object { [int]$_.Name })) {
    $r = @($g.Group)
    Write-Host ""
    Write-Host (Get-PackLabel $g.Name $r[-1].name) -ForegroundColor Cyan

    $drops = @(); $dropAt = $null; $dropSig = ""; $dropMark = ""
    $lastSig = ""; $lastMark = ""; $prevOn = $null
    $sigs = @(); $levels = @(); $prevBat = $null
    $chargeStart = $null; $chargeFull = $null
    $roams = @(); $prevRoam = $null
    $lastOnline = $null; $lastOnlineBat = ""

    foreach ($x in $r) {
      $el = D $x.elapsed_s
      if ($x.mark) { $lastMark = $x.mark }
      $on = $x.online -eq '1'
      if ($on) {
        if ($null -ne $dropAt) { $drops += [pscustomobject]@{ at = $dropAt; gap = $el - $dropAt; sig = $dropSig; mark = $dropMark }; $dropAt = $null }
        $sigs += [int]$x.signal
        $lastSig = $x.signal
        $lastOnline = $el; $lastOnlineBat = $x.battery
        $c = [int]$x.charge_state
        if ($c -eq 2 -and $null -eq $chargeStart) { $chargeStart = $el }
        if ($c -eq 3 -and $null -ne $chargeStart -and $null -eq $chargeFull) { $chargeFull = $el }
        if ($c -lt 2 -and $x.battery -ne $prevBat) { $levels += [pscustomobject]@{ at = $el; bat = $x.battery }; $prevBat = $x.battery }
        if ($null -ne $prevRoam -and $x.roam -ne $prevRoam) { $roams += [pscustomobject]@{ at = $el; roam = $x.roam } }
        $prevRoam = $x.roam
      } elseif ($prevOn -eq $true) {
        $dropAt = $el; $dropSig = $lastSig; $dropMark = $lastMark
      }
      $prevOn = $on
    }
    $endEl = D $r[-1].elapsed_s

    if ($r[0].online -ne '1') { Write-Host "  Offline when the log started." -ForegroundColor DarkGray }
    if (-not $sigs.Count) { Write-Host "  Never online during this log." -ForegroundColor DarkGray; continue }

    $total = ($drops | Measure-Object gap -Sum).Sum
    if ($null -ne $dropAt) { $total += $endEl - $dropAt }
    $n = $drops.Count + $(if ($null -ne $dropAt) { 1 } else { 0 })
    if ($n -eq 0) {
      Write-Host "  Dropouts: none" -ForegroundColor Green
    } else {
      $longest = ($drops | Measure-Object gap -Maximum).Maximum
      $txt = "  Dropouts: $n, total offline $(Format-Dur $total)"
      if ($drops.Count) { $txt += ", longest $(Format-Dur $longest)" }
      Write-Host $txt -ForegroundColor Yellow
      foreach ($d in $drops) {
        $extra = @(); if ($d.sig -ne "") { $extra += "signal before: $($d.sig)" }; if ($d.mark) { $extra += "after marker $($d.mark)" }
        Write-Host ("    {0}  lost for {1}{2}" -f (Format-Clock $d.at), (Format-Dur $d.gap), $(if ($extra) { "  (" + ($extra -join ", ") + ")" } else { "" }))
      }
      if ($null -ne $dropAt) {
        Write-Host ("    {0}  lost, still offline at the end (signal before: {1})" -f (Format-Clock $dropAt), $dropSig)
      }
    }

    $avg = ($sigs | Measure-Object -Average).Average
    $weak = @($sigs | Where-Object { $_ -le 1 }).Count
    Write-Host ("  Signal while online: min {0}, max {1}, average {2:0.0} of 5; at 0-1 bars {3:0}% of the time" -f `
      ($sigs | Measure-Object -Minimum).Minimum, ($sigs | Measure-Object -Maximum).Maximum, $avg, (100.0 * $weak / $sigs.Count))

    if ($levels.Count) {
      Write-Host ("  Battery on battery power: " + (($levels | ForEach-Object { "$($_.bat) bars at $(Format-Clock $_.at)" }) -join ", "))
    }
    if ($null -ne $dropAt -or $r[-1].online -ne '1') {
      Write-Host ("  Last online at {0} with battery {1} of 4" -f (Format-Clock $lastOnline), $lastOnlineBat)
    }
    if ($null -ne $chargeStart) {
      if ($null -ne $chargeFull) {
        Write-Host ("  Charging from {0}, charge complete at {1}: {2}" -f (Format-Clock $chargeStart), (Format-Clock $chargeFull), (Format-Dur ($chargeFull - $chargeStart)))
      } else {
        Write-Host ("  Charging from {0}, not complete by the end ({1} so far)" -f (Format-Clock $chargeStart), (Format-Dur ($endEl - $chargeStart)))
      }
    }
    foreach ($x in $roams) {
      Write-Host ("  Roaming {0} at {1}" -f $(if ($x.roam -eq '1') { "on" } else { "off" }), (Format-Clock $x.at))
    }
  }
  Write-Host ""
}

if ($Report) { Show-Report $Report; return }

# ---------- logging ----------
try { $null = Invoke-WebRequest $uri -TimeoutSec 5 -UseBasicParsing }
catch { throw "Can't reach the base at $uri ($($_.Exception.Message.Split([Environment]::NewLine)[0]))" }

New-Item -ItemType Directory -Force $LogDir | Out-Null
$csvPath = Join-Path $LogDir ("{0}-{1}.csv" -f $Name, (Get-Date -Format "yyyyMMdd-HHmmss"))
$w = New-Object System.IO.StreamWriter($csvPath, $false, (New-Object System.Text.UTF8Encoding $true))
$w.AutoFlush = $true
$w.WriteLine("time,elapsed_s,base_ok,pack,name,online,signal,battery,charge_state,roam,muted,mark")

$which = if ($Packs) { "packs " + ($Packs -join ", ") } else { "every paired pack" }
Write-Host "Logging $which every $IntervalSec s to $csvPath" -ForegroundColor White
Write-Host "M = marker   Q or Ctrl+C = stop" -ForegroundColor White

$prev = @{}
$baseOk = $true
$markNo = 0
$pendingMark = ""
$quit = $false
$oldCtrlC = $null
try { $oldCtrlC = [Console]::TreatControlCAsInput; [Console]::TreatControlCAsInput = $true } catch {}
$sw = [Diagnostics.Stopwatch]::StartNew()

function Read-Keys([double]$el) {
  try {
    while ([Console]::KeyAvailable) {
      $k = [Console]::ReadKey($true)
      if ($k.Key -eq 'Q' -or ($k.Key -eq 'C' -and ($k.Modifiers -band [ConsoleModifiers]::Control))) { $script:quit = $true }
      elseif ($k.Key -eq 'M') {
        $script:markNo++
        $script:pendingMark = "M$($script:markNo)"
        Write-Event $el "Marker $($script:pendingMark)" "Magenta"
      }
    }
  } catch {}
}

try {
  while (-not $quit) {
    $el = $sw.Elapsed.TotalSeconds
    $elTxt = $el.ToString("0.0", $inv)
    $now = Get-Date -Format "yyyy-MM-dd HH:mm:ss.fff"
    $mark = $pendingMark; $pendingMark = ""
    $state = $null
    try { $state = (Invoke-WebRequest $uri -TimeoutSec 3 -UseBasicParsing).Content | ConvertFrom-Json } catch {}

    $status = @()
    if ($state -and $state.headset) {
      if (-not $baseOk) { Write-Event $el "Base reachable again" "Green"; $baseOk = $true }
      $hs = @($state.headset)
      $list = if ($Packs) { $Packs } else { @(1..$hs.Count | Where-Object { $hs[$_ - 1].pair_state -eq 1 }) }
      foreach ($p in $list) {
        if ($p -lt 1 -or $p -gt $hs.Count) { continue }
        $h = $hs[$p - 1]
        $on = [int]$h.connect_state
        $nm = "$($h.name)"
        $lbl = Get-PackLabel $p $nm
        if ($on) { $sig = [int]$h.signal_rssi; $bat = [int]$h.electric_quantity; $chg = [int]$h.charge_state; $roam = [int]$h.roam }
        else { $sig = ""; $bat = ""; $chg = ""; $roam = "" }
        $w.WriteLine((@($now, $elTxt, 1, $p, (Csv $nm), $on, $sig, $bat, $chg, $roam, [int]$h.mute_state, $mark) -join ","))

        $o = $prev[$p]
        if ($null -eq $o) {
          if ($on) { Write-Event $el "$lbl online, signal $sig, battery $bat, $(Get-ChargeLabel $chg)" "Gray" }
          else { Write-Event $el "$lbl offline" "DarkGray" }
          $o = @{ on = $on; bat = $bat; chg = $chg; roam = $roam; lostAt = $(if ($on) { $null } else { $el }); sig = $sig }
          $prev[$p] = $o
        } else {
          if ($o.on -and -not $on) {
            Write-Event $el "$lbl LOST (signal before: $($o.sig))" "Red"; $o.lostAt = $el
          } elseif ($on -and -not $o.on) {
            $gap = if ($null -ne $o.lostAt) { " after $(Format-Dur ($el - $o.lostAt))" } else { "" }
            Write-Event $el "$lbl back$gap, signal $sig" "Green"; $o.lostAt = $null
          }
          if ($on) {
            if ("$($o.bat)" -ne "" -and $bat -ne $o.bat) { Write-Event $el "$lbl battery $($o.bat) -> $bat of 4" "Yellow" }
            if ("$($o.chg)" -ne "" -and $chg -ne $o.chg -and -not (($chg -lt 2) -and ($o.chg -lt 2))) { Write-Event $el "$lbl $(Get-ChargeLabel $chg)" "Yellow" }
            if ("$($o.roam)" -ne "" -and $roam -ne $o.roam) { Write-Event $el "$lbl roaming $(if ($roam) { 'on' } else { 'off' })" "Cyan" }
            $o.bat = $bat; $o.chg = $chg; $o.roam = $roam; $o.sig = $sig
          }
          $o.on = $on
        }
        if ($on) {
          $s = "P$p sig $sig bat $bat"; if ($chg -eq 2) { $s += " chg" } elseif ($chg -eq 3) { $s += " full" }; if ($roam) { $s += " roam" }
          $status += $s
        } else { $status += "P$p OFF" }
      }
    } else {
      if ($baseOk) { Write-Event $el "Base not reachable" "Red"; $baseOk = $false }
      $w.WriteLine((@($now, $elTxt, 0, "", "", "", "", "", "", "", "", $mark) -join ","))
      $status += "BASE NOT REACHABLE"
    }

    $line = "{0}  {1}" -f (Format-Clock $el), ($status -join " | ")
    Write-Host ("`r" + $line.PadRight((Get-Width)).Substring(0, (Get-Width))) -NoNewline

    if ($Minutes -gt 0 -and $el -ge $Minutes * 60) { break }
    $next = ([math]::Floor($el / $IntervalSec) + 1) * $IntervalSec
    while (-not $quit -and $sw.Elapsed.TotalSeconds -lt $next) {
      Read-Keys $sw.Elapsed.TotalSeconds
      Start-Sleep -Milliseconds 50
    }
  }
} finally {
  if ($null -ne $oldCtrlC) { try { [Console]::TreatControlCAsInput = $oldCtrlC } catch {} }
  $w.Close()
  Write-Host ""
  Write-Host "Saved $csvPath"
  Show-Report $csvPath
}
