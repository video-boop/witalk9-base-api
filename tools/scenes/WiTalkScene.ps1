<#
.SYNOPSIS
  Save and recall named "scenes" (show presets) on a WiTalk9 base station.
.DESCRIPTION
  A scene captures the audio layout of the base — all gains and the full routing
  matrix (which of the 8 groups feed each input/output) — under a name such as
  "rehearsal", "show" or "break". Recalling a scene sends ONLY the domains that differ
  from the base's current state, then reads the base back and verifies every field.

  Domains in a scene:
    line_param   4-wire in/out gain, 4-wire routing, pinout mode
    call_voice   3.5mm mic/out gain, 3.5mm routing
    uac_param    USB (UAC) in/out routing
  With -IncludeRoles, also:
    role_group_config, headset_group_type   role/group layouts and talk modes

  Scenes never touch network settings, device name, Bluetooth, pairing, or firmware.

.PARAMETER Action
  Save | Recall | List | Diff | Show | Delete
.EXAMPLE
  .\WiTalkScene.ps1 Save   -Name show
.EXAMPLE
  .\WiTalkScene.ps1 Diff   -Name rehearsal        # what would change, sends nothing
.EXAMPLE
  .\WiTalkScene.ps1 Recall -Name rehearsal
.EXAMPLE
  .\WiTalkScene.ps1 Recall -Name rehearsal -DryRun
.EXAMPLE
  .\WiTalkScene.ps1 List
#>
param(
  [Parameter(Mandatory = $true, Position = 0)]
  [ValidateSet("Save", "Recall", "List", "Diff", "Show", "Delete")]
  [string]$Action,
  [Parameter(Position = 1)][string]$Name,
  [string]$BaseIp = "192.168.0.60",
  [string]$SceneDir = "$PSScriptRoot\scenes",
  [switch]$IncludeRoles,
  [switch]$DryRun,
  [switch]$Force
)

$ErrorActionPreference = "Stop"
$uri = "http://$BaseIp/cgi-bin/webd.cgi"
$CoreDomains = @("line_param", "call_voice", "uac_param")
$RoleDomains = @("role_group_config", "headset_group_type")

# ---------- helpers ----------
function Get-BaseState {
  try { (Invoke-WebRequest $uri -TimeoutSec 8 -UseBasicParsing).Content | ConvertFrom-Json }
  catch { throw "Can't reach the base at $uri ($($_.Exception.Message.Split([Environment]::NewLine)[0]))" }
}
function To-Json($v) { $v | ConvertTo-Json -Depth 20 -Compress }
function Get-ScenePath([string]$n) {
  if (-not $n) { throw "This action needs -Name." }
  if ($n -notmatch '^[A-Za-z0-9._-]+$') { throw "Scene names may use letters, digits, '.', '_' and '-' only." }
  Join-Path $SceneDir "$n.json"
}
function Read-Scene([string]$n) {
  $p = Get-ScenePath $n
  if (-not (Test-Path $p)) { throw "No scene named '$n' (looked for $p). Try: .\WiTalkScene.ps1 List" }
  Get-Content $p -Raw | ConvertFrom-Json
}
function Get-Label($domain, $field) {
  $labels = @{
    "line_param.input_gain_value"     = "4-wire in gain"
    "line_param.output_gain_value"    = "4-wire out gain"
    "line_param.line_in_group_flags"  = "4-wire in routing"
    "line_param.line_out_group_flags" = "4-wire out routing"
    "line_param.lineorder_mode"       = "pinout mode"
    "call_voice.mic_gain_value"       = "3.5mm mic gain"
    "call_voice.out_gain_value"       = "3.5mm out gain"
    "call_voice.mic_group_flags"      = "3.5mm mic routing"
    "call_voice.hp_group_flags"       = "3.5mm out routing"
    "uac_param.uac_in_group_flags"    = "USB in routing"
    "uac_param.uac_out_group_flags"   = "USB out routing"
  }
  $k = "$domain.$field"
  if ($labels.ContainsKey($k)) { $labels[$k] } else { $k }
}
function Format-Value($v) {
  if ($v -is [System.Array] -and $v.Count -gt 0 -and $v[0] -is [bool]) {
    $on = for ($i = 0; $i -lt $v.Count; $i++) { if ($v[$i]) { $i + 1 } }
    if (-not $on) { "groups: none" } else { "groups: " + ($on -join ",") }
  } else { To-Json $v }
}
# Field-level differences between a scene domain and the live domain.
function Compare-Domain($domain, $want, $have) {
  $out = @()
  if ($want -isnot [System.Management.Automation.PSCustomObject]) {
    # scalar domain (e.g. headset_group_type) or array domain (role_group_config)
    if ((To-Json $want) -ne (To-Json $have)) {
      $isArr = $want -is [System.Array]
      $out += [pscustomobject]@{
        Setting = $domain
        Now     = $(if ($isArr) { "(current layout)" } else { To-Json $have })
        Scene   = $(if ($isArr) { "(scene layout)" } else { To-Json $want })
      }
    }
    return $out
  }
  foreach ($p in $want.PSObject.Properties) {
    $h = $have.($p.Name)
    if ((To-Json $p.Value) -ne (To-Json $h)) {
      $out += [pscustomobject]@{
        Setting = (Get-Label $domain $p.Name)
        Now     = (Format-Value $h)
        Scene   = (Format-Value $p.Value)
      }
    }
  }
  $out
}
function Get-SceneDiff($scene, $state) {
  $rows = @()
  foreach ($d in $scene.meta.domains) {
    $rows += Compare-Domain $d $scene.state.$d $state.$d
  }
  $rows
}

# ---------- actions ----------
switch ($Action) {

  "Save" {
    $path = Get-ScenePath $Name
    if ((Test-Path $path) -and -not $Force) { throw "Scene '$Name' already exists. Use -Force to overwrite." }
    $state = Get-BaseState
    $domains = $CoreDomains + $(if ($IncludeRoles) { $RoleDomains } else { @() })
    $captured = [ordered]@{}
    foreach ($d in $domains) {
      if ($null -eq $state.$d) { throw "Base state has no '$d' domain; firmware may differ." }
      $captured[$d] = $state.$d
    }
    $scene = [ordered]@{
      meta  = [ordered]@{
        name     = $Name
        saved    = (Get-Date).ToString("s")
        firmware = ($state.device_firmware_current_version -join ".")
        domains  = $domains
      }
      state = $captured
    }
    New-Item -ItemType Directory -Force -Path $SceneDir | Out-Null
    $scene | ConvertTo-Json -Depth 20 | Out-File $path -Encoding utf8
    $lp = $state.line_param; $cv = $state.call_voice
    Write-Host "Saved scene '$Name' -> $path"
    Write-Host "  4-wire in/out $($lp.input_gain_value)/$($lp.output_gain_value) | 3.5mm mic/out $($cv.mic_gain_value)/$($cv.out_gain_value)"
    Write-Host "  domains: $($domains -join ', ')"
  }

  "List" {
    if (-not (Test-Path $SceneDir)) { Write-Host "No scenes yet. Save one: .\WiTalkScene.ps1 Save -Name show"; break }
    $files = Get-ChildItem $SceneDir -Filter *.json | Sort-Object Name
    if (-not $files) { Write-Host "No scenes yet. Save one: .\WiTalkScene.ps1 Save -Name show"; break }
    $files | ForEach-Object {
      $s = Get-Content $_.FullName -Raw | ConvertFrom-Json
      [pscustomobject]@{
        Scene       = $s.meta.name
        Saved       = $s.meta.saved
        "4W in/out" = "$($s.state.line_param.input_gain_value)/$($s.state.line_param.output_gain_value)"
        "3.5 mic/out" = "$($s.state.call_voice.mic_gain_value)/$($s.state.call_voice.out_gain_value)"
        Roles       = [bool]($s.meta.domains -contains "role_group_config")
      }
    } | Format-Table -AutoSize
  }

  "Show" {
    $scene = Read-Scene $Name
    Write-Host "Scene '$($scene.meta.name)'  saved $($scene.meta.saved)  (firmware $($scene.meta.firmware))"
    foreach ($d in $scene.meta.domains) {
      $v = $scene.state.$d
      if ($v -is [System.Array]) { Write-Host ("  {0,-22} {1} entries" -f $d, $v.Count); continue }
      foreach ($p in $v.PSObject.Properties) {
        Write-Host ("  {0,-22} {1}" -f (Get-Label $d $p.Name), (Format-Value $p.Value))
      }
    }
  }

  "Diff" {
    $scene = Read-Scene $Name
    $rows = Get-SceneDiff $scene (Get-BaseState)
    if (-not $rows) { Write-Host "Base already matches scene '$Name'. Nothing would change." }
    else { Write-Host "Recalling '$Name' would change:"; $rows | Format-Table -AutoSize }
  }

  "Recall" {
    $scene = Read-Scene $Name
    $state = Get-BaseState
    $fwNow = ($state.device_firmware_current_version -join ".")
    if ($scene.meta.firmware -and $scene.meta.firmware -ne $fwNow) {
      Write-Warning "Scene was saved on firmware $($scene.meta.firmware); base is on $fwNow."
    }
    $rows = Get-SceneDiff $scene $state
    if (-not $rows) { Write-Host "Base already matches scene '$Name'. Nothing sent."; break }

    Write-Host "Recalling '$Name':"
    $rows | Format-Table -AutoSize
    $changed = @($scene.meta.domains | Where-Object { (To-Json $scene.state.$_) -ne (To-Json $state.$_) })
    if ($DryRun) { Write-Host "(dry run) would POST: $($changed -join ', ')"; break }

    foreach ($d in $changed) {
      $body = To-Json @{ $d = $scene.state.$d }
      Invoke-RestMethod $uri -Method POST -ContentType "application/json" -Body $body -TimeoutSec 8 | Out-Null
    }
    Start-Sleep -Milliseconds 500

    $left = Get-SceneDiff $scene (Get-BaseState)
    if (-not $left) { Write-Host "Recalled '$Name'. Verified: base now matches the scene." }
    else {
      Write-Warning "Recall sent, but these settings did not take:"
      $left | Format-Table -AutoSize
      exit 1
    }
  }

  "Delete" {
    $path = Get-ScenePath $Name
    if (-not (Test-Path $path)) { throw "No scene named '$Name'." }
    Remove-Item $path
    Write-Host "Deleted scene '$Name'."
  }
}
