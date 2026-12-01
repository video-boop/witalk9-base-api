<#
.SYNOPSIS
  Restore a WiTalk9 base configuration from a snapshot JSON (made by Backup-WiTalk.ps1).
.DESCRIPTION
  POSTs the saved configuration domains back to the base via /cgi-bin/webd.cgi.
  Posts each domain exactly as it was captured.

  Restores: device_name, bluetooth_param (settings), line_param, uac_param,
            headset_group_type, role_group_config, and (opt-in) the per-group
            headset assignment arrays, and (opt-in) network_param.

  Does NOT (cannot) restore: DECT RF pairing bonds, Bluetooth device bonds.
  Those are not in the config; re-pair physically if a flash wiped them.

  Use -DryRun to preview without sending anything.
.EXAMPLE
  .\Restore-WiTalk.ps1 -Snapshot .\snapshots\witalk-snapshot-20261201-154555.json -DryRun
.EXAMPLE
  .\Restore-WiTalk.ps1 -Snapshot .\snapshots\...json -IncludeGroups
.EXAMPLE
  # also restore IP settings (can change the address you reach it at)
  .\Restore-WiTalk.ps1 -Snapshot .\snapshots\...json -IncludeNetwork
#>
param(
  [Parameter(Mandatory=$true)][string]$Snapshot,
  [string]$BaseIp = "192.168.0.60",
  [switch]$IncludeGroups,
  [switch]$IncludeNetwork,
  [switch]$DryRun
)

if (-not (Test-Path $Snapshot)) { throw "Snapshot not found: $Snapshot" }
$state = Get-Content $Snapshot -Raw | ConvertFrom-Json
$uri = "http://$BaseIp/cgi-bin/webd.cgi"

# Default domains (known-writable, matching GET/POST shapes)
$domains = @("device_name","bluetooth_param","line_param","uac_param","headset_group_type","role_group_config")
if ($IncludeGroups)  { $domains += @("custom_group_headset_param","filme_group_headset_param","stage_group_headset_param","activity_group_headset_param") }
if ($IncludeNetwork) { $domains += "network_param" }  # last: may change the IP you reach it at

function Send-Domain($name, $value) {
  $payload = @{ $name = $value }
  $body = $payload | ConvertTo-Json -Depth 20 -Compress
  if ($DryRun) { Write-Host "[dry-run] would POST $name  ($($body.Length) bytes)"; return }
  try {
    Invoke-RestMethod $uri -Method POST -ContentType "application/json" -Body $body -TimeoutSec 8 | Out-Null
    Write-Host "  restored $name"
  } catch { Write-Host "  FAILED $name : $($_.Exception.Message.Split([Environment]::NewLine)[0])" -ForegroundColor Red }
}

Write-Host "Restoring from: $Snapshot"
Write-Host "Target:         $uri"
if ($DryRun) { Write-Host "(dry run - nothing will be sent)" }
Write-Host ""

foreach ($d in $domains) {
  if ($null -ne $state.$d) { Send-Domain $d $state.$d }
  else { Write-Host "  (skip $d - not in snapshot)" }
}

Write-Host ""
Write-Host "Done. Reminder: RF pairing bonds and Bluetooth device bonds are NOT restored by config;"
Write-Host "re-pair physically if a flash wiped them. Verify with Backup-WiTalk.ps1 and compare."
