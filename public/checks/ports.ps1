# Pass the Specs - live port check (read-only)
# Run every few seconds while the Ports / Memory card checks are on screen.
$ErrorActionPreference = 'SilentlyContinue'
$out = [ordered]@{}

# Top-level USB devices and which physical port they are in.
# LocationInfo ("Port_#0002.Hub_#0001") names the port; some USB-C / USB4 ports leave it
# blank, so the full location path is used as a fallback.
$usb = @(Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -like 'USB\VID_*' -and $_.InstanceId -notmatch '&MI_' })
$loc = @{}
$path = @{}
if ($usb.Count) {
  foreach ($p in (Get-PnpDeviceProperty -InstanceId $usb.InstanceId -KeyName 'DEVPKEY_Device_LocationInfo')) { $loc[$p.InstanceId] = "$($p.Data)" }
  foreach ($p in (Get-PnpDeviceProperty -InstanceId $usb.InstanceId -KeyName 'DEVPKEY_Device_LocationPaths')) { $path[$p.InstanceId] = "$(@($p.Data)[0])" }
}
$out.usb = @($usb | ForEach-Object {
  $l = $loc[$_.InstanceId]; $lp = $path[$_.InstanceId]
  [ordered]@{ id = $_.InstanceId; name = "$($_.FriendlyName)"; port = $(if ($l -match 'Port_#') { $l } elseif ($lp) { $lp } elseif ($l) { $l } else { $_.InstanceId }); usbc = ($lp -match 'USB4|TBT|UCSI') }
})

# USB hubs + docks (Hub app): which hub each device hangs off, and which physical box each
# belongs to. ContainerId groups the parts of one physical hub / dock (its USB 2 and USB 3
# halves, its network socket, its sound card), so a dock under test is told apart from the
# dock that's always on this PC.
$par = @{}; $con = @{}
if ($usb.Count) {
  foreach ($p in (Get-PnpDeviceProperty -InstanceId $usb.InstanceId -KeyName 'DEVPKEY_Device_Parent')) { $par[$p.InstanceId] = "$($p.Data)" }
  foreach ($p in (Get-PnpDeviceProperty -InstanceId $usb.InstanceId -KeyName 'DEVPKEY_Device_ContainerId')) { $con[$p.InstanceId] = "$($p.Data)" }
}
$out.tree = @($usb | ForEach-Object {
  $n = "$($_.FriendlyName)"
  $l = $loc[$_.InstanceId]
  [ordered]@{
    id = $_.InstanceId; name = $n; cls = "$($_.Class)"; parent = $par[$_.InstanceId]; container = $con[$_.InstanceId]
    hub = ("$($_.Class)" -eq 'USB' -and $n -match 'hub')
    superSpeed = ($n -match 'SuperSpeed|USB ?3|3\.0|3\.1|3\.2')
    portNo = $(if ($l -match 'Port_#0*(\d+)') { [int]$matches[1] } else { 0 })
  }
})
# Network sockets and sound outputs, with the box they belong to (a dock's own ones share its container)
$nets = @(Get-NetAdapter -Physical -ErrorAction SilentlyContinue | Where-Object { "$($_.MediaType)" -eq '802.3' })
$out.netBox = @($nets | ForEach-Object {
  $c = $null; try { $c = "$((Get-PnpDeviceProperty -InstanceId $_.PnPDeviceID -KeyName 'DEVPKEY_Device_ContainerId').Data)" } catch {}
  [ordered]@{ name = "$($_.InterfaceDescription)"; up = ($_.Status -eq 'Up'); speed = "$($_.LinkSpeed)"; container = $c }
})
$eps = @(Get-PnpDevice -Class AudioEndpoint -PresentOnly | Where-Object { $_.Status -eq 'OK' })
$out.audioBox = @($eps | ForEach-Object {
  $c = $null; try { $c = "$((Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName 'DEVPKEY_Device_ContainerId').Data)" } catch {}
  [ordered]@{ name = "$($_.FriendlyName)"; container = $c }
})

# A memory card in a card reader: an SD / MMC disk, or a card-reader disk that has a card in it
$cardDisks = @(Get-Disk | Where-Object { $_.Size -gt 0 -and ("$($_.BusType)" -match 'SD|MMC' -or "$($_.FriendlyName)" -match 'card|SD/|SD |MMC|reader|SDXC|SDHC|Multi') })
if (-not $cardDisks.Count) {
  $cardDisks = @(Get-CimInstance Win32_DiskDrive | Where-Object { $_.Size -gt 0 -and "$($_.Model) $($_.PNPDeviceID)" -match 'SD|MMC|card|reader|RTSUER|GENSTOR' } | ForEach-Object { [pscustomobject]@{ FriendlyName = $_.Model; Size = $_.Size } })
}
$out.card = [ordered]@{ present = ($cardDisks.Count -gt 0); name = $(if ($cardDisks.Count) { "$($cardDisks[0].FriendlyName) $([math]::Round($cardDisks[0].Size / 1000000000))GB" } else { '' }) }

# Wired network: any wired (802.3) adapter, built-in or USB. "up" = a live cable is in it.
$eth = @(Get-NetAdapter -IncludeHidden | Where-Object { "$($_.MediaType)" -eq '802.3' -and $_.HardwareInterface -and "$($_.InterfaceDescription)" -notmatch 'Wi-?Fi|Wireless|802\.11|WLAN|Bluetooth|Virtual|Hyper-V|VPN|TAP|Loopback' })
$out.ethernet = [ordered]@{ present = ($eth.Count -gt 0); up = [bool]($eth | Where-Object { $_.Status -eq 'Up' -or "$($_.MediaConnectionState)" -eq 'Connected' }) }

# Headphone jack: Windows adds (or switches on) a Headphones / Headset sound device when
# something is plugged into the jack.
$jack = @(Get-PnpDevice -Class AudioEndpoint -PresentOnly | Where-Object { $_.Status -eq 'OK' -and "$($_.FriendlyName)" -match 'Headphone|Headset|Earphone|Line Out|Casque|Kopfh' })
$out.audio = @($jack | ForEach-Object { "$($_.FriendlyName)" })

# Disc drives: whether a disc is in and readable (the disc checks watch this change)
$out.discs = @(Get-CimInstance Win32_CDROMDrive | ForEach-Object {
  $vol = $null
  if ($_.Drive) { $vol = Get-Volume -DriveLetter ("$($_.Drive)".TrimEnd(':')) -ErrorAction SilentlyContinue }
  [ordered]@{ name = "$($_.Name)"; drive = "$($_.Drive)"; loaded = [bool]$_.MediaLoaded; label = "$($_.VolumeName)"; sizeMB = $(if ($vol) { [math]::Round($vol.Size / 1MB) } else { 0 }) }
})
$out | ConvertTo-Json -Depth 4 -Compress
