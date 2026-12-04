# Pass the Specs: lists physical drives with their health details. Read-only.
# Output: JSON array, one entry per drive.
$ErrorActionPreference = 'SilentlyContinue'

$bootDisks = @(Get-Disk | Where-Object { $_.IsBoot -or $_.IsSystem } | ForEach-Object { [int]$_.Number })
$wmiDisks = @(Get-CimInstance Win32_DiskDrive)
$predictData = @(Get-CimInstance -Namespace root\wmi -ClassName MSStorageDriver_FailurePredictData)
$predictStatus = @(Get-CimInstance -Namespace root\wmi -ClassName MSStorageDriver_FailurePredictStatus)

# SATA SMART attributes we care about -> raw values
$wanted = @(5, 9, 187, 194, 196, 197, 198, 199, 231, 233)
function Read-Smart($bytes) {
  $out = @{}
  if (-not $bytes) { return $out }
  for ($i = 2; $i -le $bytes.Length - 12; $i += 12) {
    $id = [int]$bytes[$i]
    if ($id -eq 0) { continue }
    if ($wanted -contains $id) {
      $raw = [int64]0
      for ($b = 5; $b -ge 0; $b--) { $raw = ($raw * 256) + [int64]$bytes[$i + 5 + $b] }
      if ($id -eq 194) { $raw = $raw -band 0xFF }
      $out["$id"] = @{ raw = $raw; value = [int]$bytes[$i + 3]; worst = [int]$bytes[$i + 4] }
    }
  }
  return $out
}

# Every drive Windows can see. Get-PhysicalDisk misses some USB caddies and card readers,
# so the list starts from Win32_DiskDrive and Get-Disk and fills in from Get-PhysicalDisk where it can.
$physical = @(Get-PhysicalDisk)
$disks = @(Get-Disk)
$numbers = @(@($wmiDisks | ForEach-Object { [int]$_.Index }) + @($disks | ForEach-Object { [int]$_.Number }) + @($physical | Where-Object { "$($_.DeviceId)" -match '^\d+$' } | ForEach-Object { [int]$_.DeviceId }) | Sort-Object -Unique)

$out = @()
foreach ($n in $numbers) {
  $pd = $physical | Where-Object { "$($_.DeviceId)" -eq "$n" } | Select-Object -First 1
  $gd = $disks | Where-Object { $_.Number -eq $n } | Select-Object -First 1
  $w = $wmiDisks | Where-Object { $_.Index -eq $n } | Select-Object -First 1
  $size = [int64]$(if ($pd -and $pd.Size) { $pd.Size } elseif ($gd -and $gd.Size) { $gd.Size } elseif ($w) { $w.Size } else { 0 })
  if ($size -le 0) { continue } # a card reader with no card in it
  $rc = $null
  if ($pd) { $rc = $pd | Get-StorageReliabilityCounter }
  $smart = @{}
  $predict = $null
  if ($w -and $w.PNPDeviceID) {
    $pnp = [string]$w.PNPDeviceID
    $f = $predictData | Where-Object { ([string]$_.InstanceName).ToUpper().StartsWith($pnp.ToUpper()) } | Select-Object -First 1
    if ($f) { $smart = Read-Smart $f.VendorSpecific }
    $s = $predictStatus | Where-Object { ([string]$_.InstanceName).ToUpper().StartsWith($pnp.ToUpper()) } | Select-Object -First 1
    if ($s) { $predict = [bool]$s.PredictFailure }
  }
  $vols = @()
  foreach ($p in @(Get-Partition -DiskNumber $n -ErrorAction SilentlyContinue | Where-Object { $_.DriveLetter })) {
    $v = Get-Volume -DriveLetter $p.DriveLetter
    if ($v) { $vols += @{ letter = [string]$p.DriveLetter; label = [string]$v.FileSystemLabel; fs = [string]$v.FileSystem; size = [int64]$v.Size; free = [int64]$v.SizeRemaining } }
  }
  $model = if ($pd) { [string]$pd.FriendlyName } elseif ($gd) { [string]$gd.FriendlyName } else { [string]$w.Model }
  $bus = if ($pd) { [string]$pd.BusType } elseif ($gd) { [string]$gd.BusType } else { [string]$w.InterfaceType }
  $out += [pscustomobject]@{
    number = $n
    model = $model.Trim()
    serial = $(if ($pd) { ([string]$pd.SerialNumber).Trim() } elseif ($gd) { ([string]$gd.SerialNumber).Trim() } else { ([string]$w.SerialNumber).Trim() })
    firmware = $(if ($pd) { [string]$pd.FirmwareVersion } else { [string]$w.FirmwareRevision })
    media = $(if ($pd) { [string]$pd.MediaType } else { 'Unspecified' })
    bus = $bus
    spindle = $(if ($pd) { $pd.SpindleSpeed } else { $null })
    sizeBytes = $size
    sector = $(if ($pd) { [int]$pd.PhysicalSectorSize } elseif ($gd) { [int]$gd.PhysicalSectorSize } else { [int]$w.BytesPerSector })
    health = $(if ($pd) { [string]$pd.HealthStatus } elseif ($gd) { [string]$gd.HealthStatus } else { 'Unknown' })
    blank = $(if ($gd) { "$($gd.PartitionStyle)" -eq 'RAW' } else { $false })
    boot = ($bootDisks -contains $n)
    temp = $rc.Temperature
    wear = $rc.Wear
    hours = $rc.PowerOnHours
    readErrors = $rc.ReadErrorsUncorrected
    writeErrors = $rc.WriteErrorsUncorrected
    predictFail = $predict
    smart = $smart
    volumes = $vols
  }
}
ConvertTo-Json -Depth 6 -Compress -InputObject @($out)
