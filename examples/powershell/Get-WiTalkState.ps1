<#
.SYNOPSIS
  Read the full WiTalk9 base state and print a short summary.
.EXAMPLE
  .\Get-WiTalkState.ps1 -BaseIp 192.168.0.60
#>
param([string]$BaseIp = "192.168.0.60")

$state = Invoke-RestMethod "http://$BaseIp/cgi-bin/webd.cgi" -TimeoutSec 5
$ip = ($state.network_param.ip_addr -join '.')
$fw = ($state.device_firmware_current_version -join '.')

"Device:    $($state.device_name)"
"IP:        $ip"
"Firmware:  $fw"
"Bluetooth: $(@('off','on')[[int]$state.bluetooth_param.blueTooth_state])"
"Gain:      in=$($state.line_param.input_gain_value) out=$($state.line_param.output_gain_value)"
""
"Paired headsets:"
$i = 0
foreach ($h in $state.headset | Where-Object { $_.pair_state -eq 1 }) {
  $name = if ($h.name) { $h.name } else { "(unnamed)" }
  "  [$i] {0,-12} chA={1} chB={2} leader={3} connected={4}" -f $name,$h.chnnelA,$h.chnnelB,
    (@('no','yes')[[int]$h.leader_sign]),(@('no','yes')[[int]$h.connect_state])
  $i++
}
