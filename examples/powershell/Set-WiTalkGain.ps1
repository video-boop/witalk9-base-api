<#
.SYNOPSIS
  Set WiTalk9 base input/output gain (0-100).
.EXAMPLE
  .\Set-WiTalkGain.ps1 -Output 45 -Input 55 -BaseIp 192.168.0.60
#>
param(
  [int]$Output = -1,
  [int]$Input = -1,
  [string]$BaseIp = "192.168.0.60"
)

$line = @{}
if ($Output -ge 0) { $line.output_gain_value = $Output }
if ($Input  -ge 0) { $line.input_gain_value  = $Input }
if ($line.Count -eq 0) { throw "Specify -Output and/or -Input (0-100)." }

$body = @{ line_param = $line } | ConvertTo-Json -Depth 5
Invoke-RestMethod "http://$BaseIp/cgi-bin/webd.cgi" -Method POST -ContentType "application/json" -Body $body
"Applied: $body"
