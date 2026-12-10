# Pass the Specs - battery charge right now, in mWh (read-only). Used by the battery drain test.
$ErrorActionPreference = 'SilentlyContinue'
$s = Get-CimInstance -Namespace root\wmi -ClassName BatteryStatus | Select-Object -First 1
$f = Get-CimInstance -Namespace root\wmi -ClassName BatteryFullChargedCapacity | Select-Object -First 1
$b = Get-CimInstance Win32_Battery | Select-Object -First 1
[ordered]@{
  present = [bool]($s -or $b)
  plugged = $(if ($s) { [bool]$s.PowerOnline } else { $b.BatteryStatus -ne 1 })
  remaining = $(if ($s) { [int64]$s.RemainingCapacity } else { $null })
  full = $(if ($f) { [int64]$f.FullChargedCapacity } else { $null })
  rate = $(if ($s) { [int64]$s.DischargeRate } else { $null })
  percent = $(if ($b) { [int]$b.EstimatedChargeRemaining } else { $null })
  minutesLeft = $(if ($b -and $b.EstimatedRunTime -and $b.EstimatedRunTime -lt 71582788) { [int]$b.EstimatedRunTime } else { $null })
  unit = 'mWh'
} | ConvertTo-Json -Compress
