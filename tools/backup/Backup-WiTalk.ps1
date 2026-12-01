<#
.SYNOPSIS
  Snapshot a WiTalk9 base station's full configuration to a timestamped JSON file.
.DESCRIPTION
  Captures everything the device exposes via GET /cgi-bin/webd.cgi:
  device name, network, Bluetooth settings, gains, UAC/line routing, M/R mode,
  headset roster (names / channel A-B / roles / group assignments), and role/group config.

  NOT captured (device limitation, not this script's):
    * DECT headset PAIRING BONDS (RF link keys live in the RF module, not the config)
    * Bluetooth device BONDS (paired phones)
  If a firmware flash wipes those, you must physically re-pair. The saved roster tells
  you exactly which headset goes where.
.EXAMPLE
  .\Backup-WiTalk.ps1 -BaseIp 192.168.0.60
#>
param(
  [string]$BaseIp = "192.168.0.60",
  [string]$OutDir = "$PSScriptRoot\snapshots"
)

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$uri   = "http://$BaseIp/cgi-bin/webd.cgi"

$raw = (Invoke-WebRequest $uri -TimeoutSec 8 -UseBasicParsing).Content
$state = $raw | ConvertFrom-Json

$file = Join-Path $OutDir "witalk-snapshot-$stamp.json"
$raw | Out-File $file -Encoding utf8

$fw = ($state.device_firmware_current_version -join '.')
$paired = @($state.headset | Where-Object { $_.pair_state -eq 1 }).Count
Write-Host "Snapshot saved: $file"
Write-Host "  firmware $fw | device '$($state.device_name)' | SN $($state.information_param.sn)"
Write-Host "  gains in=$($state.line_param.input_gain_value) out=$($state.line_param.output_gain_value) | BT '$($state.bluetooth_param.bluetooth_name)' | paired headsets $paired"
Write-Host ""
Write-Host "NOTE: RF pairing bonds and Bluetooth device bonds are NOT in this snapshot."
Write-Host "      If a flash wipes them, re-pair physically; the roster above/in-file shows placements."
$file
