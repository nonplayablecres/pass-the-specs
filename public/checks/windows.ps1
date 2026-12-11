# Pass the Specs - Windows system scan
# Read-only: this script only LOOKS at the machine, it never changes anything.
# Output is one line of JSON that the app reads.

$ErrorActionPreference = 'SilentlyContinue'
$r = [ordered]@{ platform = 'windows' }

# --- Basics ---------------------------------------------------------------
$cs = Get-CimInstance Win32_ComputerSystem
$r.manufacturer = "$($cs.Manufacturer)".Trim()
$r.model = "$($cs.Model)".Trim()
$r.serial = "$((Get-CimInstance Win32_BIOS).SerialNumber)".Trim()
# Lenovo keeps the friendly name (e.g. "ThinkPad T14 Gen 1") here
$r.productVersion = "$((Get-CimInstance Win32_ComputerSystemProduct).Version)".Trim()
$r.board = "$((Get-CimInstance Win32_BaseBoard).Manufacturer)".Trim()
# Some makers (Gigabyte, MSI) put the code CeX lists by in the SKU, e.g. "GA63H"
$r.sku = "$($cs.SystemSKUNumber)".Trim()

# Laptop or desktop? (chassis types 8-14, 30-32 are portable)
$chassis = @((Get-CimInstance Win32_SystemEnclosure).ChassisTypes)
$r.chassis = 'unknown'
foreach ($c in $chassis) {
  if (@(8, 9, 10, 11, 12, 14, 30, 31, 32) -contains [int]$c) { $r.chassis = 'laptop' }
  elseif (@(3, 4, 5, 6, 7, 13, 15, 16, 35, 36) -contains [int]$c -and $r.chassis -ne 'laptop') { $r.chassis = 'desktop' }
}

# Graphics cards, with real memory size (the usual value maxes out at 4GB)
$gpus = @()
$classKey = 'HKLM:\SYSTEM\ControlSet001\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}'
foreach ($k in (Get-ChildItem $classKey)) {
  $p = Get-ItemProperty $k.PSPath
  if (-not $p.DriverDesc) { continue }
  $mem = $p.'HardwareInformation.qwMemorySize'
  if (-not $mem) { $mem = $p.'HardwareInformation.MemorySize' }
  if ($mem -is [byte[]]) { $mem = [BitConverter]::ToUInt32($mem, 0) }
  $gpus += [ordered]@{ name = "$($p.DriverDesc)"; vramGB = $(if ($mem) { [math]::Round([double]$mem / 1GB) } else { $null }) }
}
if (-not $gpus.Count) {
  foreach ($v in (Get-CimInstance Win32_VideoController)) { $gpus += [ordered]@{ name = "$($v.Name)"; vramGB = $null } }
}
$r.gpus = $gpus

# Built-in screen size in inches
$disp = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBasicDisplayParams | Where-Object { $_.Active } | Select-Object -First 1
if ($disp -and $disp.MaxHorizontalImageSize -gt 0) {
  $r.screenInches = [math]::Round([math]::Sqrt([math]::Pow($disp.MaxHorizontalImageSize, 2) + [math]::Pow($disp.MaxVerticalImageSize, 2)) / 2.54, 1)
  # Shape of the screen (16:10 or 16:9): the size is only given in whole cm, so this picks the right size
  $r.screenAspect = [math]::Round($disp.MaxHorizontalImageSize / [math]::Max(1, $disp.MaxVerticalImageSize), 2)
}

$os = Get-CimInstance Win32_OperatingSystem
$r.os = [ordered]@{ name = "$($os.Caption)".Trim(); version = "$($os.Version)"; build = "$($os.BuildNumber)" }

$r.cpu = "$((Get-CimInstance Win32_Processor | Select-Object -First 1).Name)".Trim()

# Memory type (DDR4, DDR5...) for CeX-style custom PC names
$memTypes = @{ 20 = 'DDR'; 21 = 'DDR2'; 24 = 'DDR3'; 26 = 'DDR4'; 27 = 'LPDDR'; 28 = 'LPDDR2'; 29 = 'LPDDR3'; 30 = 'LPDDR4'; 34 = 'DDR5'; 35 = 'LPDDR5' }
$mt = [int]((Get-CimInstance Win32_PhysicalMemory | Select-Object -First 1).SMBIOSMemoryType)
$r.ramType = $memTypes[$mt]

# Highest screen refresh rate (for laptop names like 18"240Hz)
$r.maxRefresh = [int]((Get-CimInstance Win32_VideoController | Measure-Object -Property MaxRefreshRate -Maximum).Maximum)

$ram = (Get-CimInstance Win32_PhysicalMemory | Measure-Object -Property Capacity -Sum).Sum
if ($ram) { $r.ramGB = [math]::Round($ram / 1GB) } else { $r.ramGB = [math]::Round($cs.TotalPhysicalMemory / 1GB) }

# --- Drives (ignores USB drives, e.g. the stick this runs from) -------------
# Get-PhysicalDisk can miss a drive (a second M.2 behind some controllers), so every drive
# Windows knows by any of three names is listed, with Get-PhysicalDisk's details where it has them.
$disks = @()
$pds = @(Get-PhysicalDisk)
$gds = @(Get-Disk)
$wds = @(Get-CimInstance Win32_DiskDrive)
$nums = @(@($wds | ForEach-Object { [int]$_.Index }) + @($gds | ForEach-Object { [int]$_.Number }) + @($pds | Where-Object { "$($_.DeviceId)" -match '^\d+$' } | ForEach-Object { [int]$_.DeviceId }) | Sort-Object -Unique)
foreach ($n in $nums) {
  $d = $pds | Where-Object { "$($_.DeviceId)" -eq "$n" } | Select-Object -First 1
  $g = $gds | Where-Object { $_.Number -eq $n } | Select-Object -First 1
  $w = $wds | Where-Object { $_.Index -eq $n } | Select-Object -First 1
  $bus = if ($d) { "$($d.BusType)" } elseif ($g) { "$($g.BusType)" } else { "$($w.InterfaceType)" }
  if ($bus -eq 'USB' -or $bus -eq 'SD' -or $bus -eq 'MMC') { continue }
  $size = [int64]$(if ($d -and $d.Size) { $d.Size } elseif ($g -and $g.Size) { $g.Size } elseif ($w) { $w.Size } else { 0 })
  if ($size -le 0) { continue }
  $name = if ($d) { "$($d.FriendlyName)" } elseif ($g) { "$($g.FriendlyName)" } else { "$($w.Model)" }
  $type = if ($d -and "$($d.MediaType)" -ne 'Unspecified') { "$($d.MediaType)" } elseif ($bus -eq 'NVMe' -or $name -match 'NVMe|SSD') { 'SSD' } else { "$(if ($d) { $d.MediaType } else { 'Unspecified' })" }
  $wear = $null
  if ($d) { try { $wear = ($d | Get-StorageReliabilityCounter).Wear } catch {} }
  $disks += [ordered]@{
    name = $name.Trim()
    sizeGB = [math]::Round($size / 1000000000)
    type = $type
    bus = $bus
    health = $(if ($d) { "$($d.HealthStatus)" } elseif ($g) { "$($g.HealthStatus)" } else { "$($w.Status)" })
    wear = $wear
  }
}
$r.disks = $disks

# --- Encryption / BitLocker -----------------------------------------------
$enc = [ordered]@{ state = 'unknown'; detail = '' }
$bl = Get-BitLockerVolume -MountPoint $env:SystemDrive
if ($bl) {
  $enc.detail = "$($bl.VolumeStatus), protection $($bl.ProtectionStatus)"
  # Windows 11 encrypts the drive by itself after a reset, but the lock is only switched on
  # once someone signs in with a Microsoft account. Protection Off = no key needed: fine to sell.
  if ("$($bl.VolumeStatus)" -eq 'FullyDecrypted') { $enc.state = 'off' }
  elseif ("$($bl.ProtectionStatus)" -eq 'On') { $enc.state = 'on' }
  elseif ("$($bl.VolumeStatus)" -eq 'DecryptionInProgress') { $enc.state = 'decrypting' }
  else { $enc.state = 'waiting' }
} else {
  # Works without admin rights
  $v = (New-Object -ComObject Shell.Application).NameSpace("$($env:SystemDrive)\").Self.ExtendedProperty('System.Volume.BitLockerProtection')
  switch ($v) {
    0 { $enc.state = 'off'; $enc.detail = 'Drive cannot be encrypted' }
    1 { $enc.state = 'on'; $enc.detail = 'BitLocker on' }
    2 { $enc.state = 'off'; $enc.detail = 'BitLocker off' }
    3 { $enc.state = 'on'; $enc.detail = 'Encrypting' }
    4 { $enc.state = 'decrypting'; $enc.detail = 'Decrypting (still in progress)' }
    5 { $enc.state = 'waiting'; $enc.detail = 'BitLocker suspended (no key needed)' }
    6 { $enc.state = 'on'; $enc.detail = 'BitLocker on (locked)' }
    8 { $enc.state = 'waiting'; $enc.detail = 'Device encryption waiting to activate' }
  }
}
$r.encryption = $enc

# --- Remote management (work/school accounts, domain, MDM) -----------------
$mgmt = [ordered]@{ known = $true; azureAd = $false; enterprise = $false; domain = [bool]$cs.PartOfDomain; mdm = @() }
$ds = dsregcmd /status 2>$null
if ($ds) {
  $mgmt.azureAd = [bool]($ds | Select-String 'AzureAdJoined\s*:\s*YES')
  $mgmt.enterprise = [bool]($ds | Select-String 'EnterpriseJoined\s*:\s*YES')
  $mdmUrl = $ds | Select-String 'MdmUrl\s*:\s*(https?://\S+)'
  if ($mdmUrl) { $mgmt.mdm += 'MDM server: ' + ([uri]$mdmUrl.Matches[0].Groups[1].Value).Host }
}
# Every Windows PC has built-in entries here ("Deploy Authority", "Cloud Authority",
# "Local Authority"...). A real enrolment has a server address and a signed-in account.
$builtIn = @('Deploy Authority', 'Cloud Authority', 'Local Authority', 'WMI_Bridge_Server', 'SCCM', 'Microsoft Device Management')
foreach ($e in (Get-ChildItem 'HKLM:\SOFTWARE\Microsoft\Enrollments')) {
  $p = Get-ItemProperty $e.PSPath
  if ($p.EnrollmentState -ne 1) { continue }
  if ($builtIn -contains "$($p.ProviderID)") { continue }
  if (-not $p.DiscoveryServiceFullURL -and -not $p.UPN) { continue }
  $name = if ($p.ProviderID -eq 'MS DM Server') { 'Microsoft Intune' } elseif ($p.ProviderID) { "$($p.ProviderID)" } else { 'Unknown MDM' }
  if ($mgmt.mdm -notcontains $name) { $mgmt.mdm += $name }
}
# Windows Autopilot: a company-registered laptop downloads its company's setup after a reset
# and locks itself to them again. Once it has, the company shows up here.
$ap = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Provisioning\Diagnostics\Autopilot'
if ($ap -and $ap.CloudAssignedTenantDomain) { $mgmt.mdm += "Windows Autopilot ($($ap.CloudAssignedTenantDomain))" }
elseif ($ap -and $ap.CloudAssignedTenantId) { $mgmt.mdm += 'Windows Autopilot (company registered)' }
$r.management = $mgmt

# --- BIOS / firmware passwords ----------------------------------------------
# Dell, HP and Lenovo business machines report this directly. Others fall back
# to the generic Windows value, which is less reliable.
$bios = [ordered]@{ known = $false; set = $false; source = ''; detail = '' }
$dell = Get-CimInstance -Namespace 'root/dcim/sysman/wmisecurity' -ClassName PasswordObject
if ($dell) {
  $bios.known = $true; $bios.source = 'Dell'
  $on = @($dell | Where-Object { $_.IsPasswordSet -eq 1 } | ForEach-Object { "$($_.NameId)" })
  if ($on.Count) { $bios.set = $true; $bios.detail = ($on -join ', ') + ' password set' }
}
if (-not $bios.known) {
  $hp = Get-CimInstance -Namespace 'root/HP/InstrumentedBIOS' -ClassName HP_BIOSPassword
  if ($hp) {
    $bios.known = $true; $bios.source = 'HP'
    $on = @($hp | Where-Object { $_.IsSet -eq 1 } | ForEach-Object { "$($_.Name)" })
    if ($on.Count) { $bios.set = $true; $bios.detail = ($on -join ', ') + ' set' }
  }
}
if (-not $bios.known) {
  $lv = Get-CimInstance -Namespace 'root/WMI' -ClassName Lenovo_BiosPasswordSettings
  if ($lv) {
    $bios.known = $true; $bios.source = 'Lenovo'
    if ([int]$lv.PasswordState -ne 0) { $bios.set = $true; $bios.detail = 'Supervisor / power-on / drive password set' }
  }
}
if (-not $bios.known) {
  $a = [int]$cs.AdminPasswordStatus; $po = [int]$cs.PowerOnPasswordStatus
  if ((@(0, 1) -contains $a) -or (@(0, 1) -contains $po)) {
    $bios.known = $true; $bios.source = 'generic'
    if ($a -eq 1 -or $po -eq 1) { $bios.set = $true; $bios.detail = 'Firmware reports a password is enabled' }
  }
}
$r.biosPassword = $bios

# --- Stability history (last 30 days) ----------------------------------------
$since = (Get-Date).AddDays(-30)
$r.stability = [ordered]@{
  unexpectedShutdowns = @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; Id = 41; StartTime = $since }).Count
  bluescreens = @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-WER-SystemErrorReporting'; Id = 1001; StartTime = $since }).Count
  appHangs = @(Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Id = 1002; StartTime = $since }).Count
  uptimeHours = [math]::Round(((Get-Date) - $os.LastBootUpTime).TotalHours, 1)
}

# --- Windows activation and licence ----------------------------------------
$lic = Get-CimInstance SoftwareLicensingProduct -Filter "ApplicationID='55c92734-d682-4d71-983e-d6ec3f16059f' AND PartialProductKey IS NOT NULL" | Select-Object -First 1
$r.activation = [ordered]@{ known = [bool]$lic; activated = ($lic.LicenseStatus -eq 1); channel = "$($lic.ProductKeyChannel)" }
$oa3 = (Get-CimInstance SoftwareLicensingService).OA3xOriginalProductKey
$r.firmwareKey = [bool]$oa3   # true/false only, the key itself is never read out

# --- Windows 11 readiness ---------------------------------------------------
$tpm = [ordered]@{ present = $null; version = $null }
$t = Get-Tpm
if ($t) { $tpm.present = [bool]$t.TpmPresent }
$tw = Get-CimInstance -Namespace 'root/cimv2/security/microsofttpm' -ClassName Win32_Tpm
if ($tw) { $tpm.present = $true; $tpm.version = ("$($tw.SpecVersion)" -split ',')[0].Trim() }
$r.tpm = $tpm
$sb = $null
try { $sb = Confirm-SecureBootUEFI -ErrorAction Stop } catch { $sb = $null }
$r.secureBoot = $sb

# --- Battery ---------------------------------------------------------------
# Uses Windows' own battery report (powercfg), which works on almost every laptop
# without admin rights. Falls back to WMI if that isn't available.
$batt = [ordered]@{ present = [bool](Get-CimInstance Win32_Battery); source = '' }
$design = $null; $full = $null; $cycles = $null
$xmlPath = Join-Path $env:TEMP 'pts-battery-report.xml'
Remove-Item $xmlPath -ErrorAction SilentlyContinue
powercfg /batteryreport /xml /output "$xmlPath" | Out-Null
if (Test-Path $xmlPath) {
  [xml]$bx = Get-Content $xmlPath -Raw
  $b0 = @($bx.BatteryReport.Batteries.Battery)[0]
  if ($b0) {
    $batt.present = $true
    $batt.source = 'powercfg'
    $design = [double]$b0.DesignCapacity
    $full = [double]$b0.FullChargeCapacity
    $cycles = [int]$b0.CycleCount
    $batt.name = "$($b0.Manufacturer) $($b0.Id)".Trim()
  }
}
if ($batt.present -and -not ($design -and $full)) {
  $batt.source = 'wmi'
  $design = (Get-CimInstance -Namespace root/wmi -ClassName BatteryStaticData | Select-Object -First 1).DesignedCapacity
  $full = (Get-CimInstance -Namespace root/wmi -ClassName BatteryFullChargedCapacity | Select-Object -First 1).FullChargedCapacity
  $cycles = (Get-CimInstance -Namespace root/wmi -ClassName BatteryCycleCount | Select-Object -First 1).CycleCount
}
if ($batt.present) {
  if ($design -and $full) {
    $batt.designmWh = $design
    $batt.fullmWh = $full
    $batt.healthPct = [math]::Min(100, [math]::Round(($full / $design) * 100))
  }
  if ($cycles) { $batt.cycles = $cycles }
  $status = Get-CimInstance -Namespace root/wmi -ClassName BatteryStatus | Select-Object -First 1
  $batt.charging = [bool]$status.Charging
  $batt.pluggedIn = [bool]$status.PowerOnline
  $batt.chargePct = [int](Get-CimInstance Win32_Battery | Select-Object -First 1).EstimatedChargeRemaining
}
$r.battery = $batt

# --- Wireless ---------------------------------------------------------------
$wifiAdapter = Get-NetAdapter -Physical | Where-Object { $_.InterfaceDescription -match 'Wi-?Fi|Wireless|802\.11|WLAN' -or $_.Name -match 'Wi-?Fi|WLAN' } | Select-Object -First 1
$r.wifi = [ordered]@{ present = [bool]$wifiAdapter; up = ("$($wifiAdapter.Status)" -eq 'Up') }
$r.bluetooth = [ordered]@{ present = [bool](Get-PnpDevice -Class Bluetooth -PresentOnly | Where-Object { $_.Status -eq 'OK' }) }

# --- Which parts this machine has (used to skip checks that don't apply) ----
$pnp = Get-PnpDevice -PresentOnly
$r.touch = [bool]($pnp | Where-Object { $_.FriendlyName -match 'touch ?screen' })
$r.fingerprint = [bool](Get-PnpDevice -Class Biometric -PresentOnly)
$r.optical = [bool](Get-CimInstance Win32_CDROMDrive)
$r.cardReader = [bool]($pnp | Where-Object { $_.FriendlyName -match 'card reader|SD Host|SDXC|SD Card|MMC' })
$r.cameras = @($pnp | Where-Object { $_.Class -eq 'Camera' -or $_.Class -eq 'Image' }).Count
# Mice plugged in (USB / Bluetooth / wireless dongle). Leaves out the built-in PS/2 port entry
# and touchpads, so a desktop only gets the mouse test when there's really a mouse.
# Keyboards plugged in (same idea: not the built-in PS/2 port entry)
$r.keyboards = @(Get-CimInstance Win32_Keyboard | Where-Object { "$($_.PNPDeviceID)" -match '^(HID|USB|BTH)' } | ForEach-Object { "$($_.Name)" }).Count
$r.mice = @(Get-CimInstance Win32_PointingDevice | Where-Object { "$($_.PNPDeviceID)" -match '^(HID|USB|BTH)' -and "$($_.Name)$($_.Description)" -notmatch 'touch ?pad|precision|trackpad|pen|digitizer' } | ForEach-Object { "$($_.Name)" }).Count

# --- User accounts left on the machine --------------------------------------
$skip = @('Public', 'Default', 'Default User', 'All Users')
$r.profiles = @(Get-ChildItem "$($env:SystemDrive)\Users" -Directory | Where-Object { $skip -notcontains $_.Name } | ForEach-Object { $_.Name })

$r | ConvertTo-Json -Depth 5 -Compress
