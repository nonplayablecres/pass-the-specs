#!/bin/bash
# Release build (Windows, inside MSYS2): the iPhone tools for the hub (libimobiledevice).
# Copies idevice_id / ideviceinfo / idevicepair / idevicediagnostics and every MSYS2 DLL they
# need into vendor/iphone. They talk to Apple's own driver (the free "Apple Devices" app).
set -e
OUT="$1"
pacman -Sy --noconfirm --needed mingw-w64-x86_64-libimobiledevice
mkdir -p "$OUT"
cd /mingw64/bin
for t in idevice_id ideviceinfo idevicepair idevicediagnostics; do
  cp "$t.exe" "$OUT/"
  ldd "$t.exe" | awk '{print $3}' | grep -i '/mingw64/' | while read -r dll; do cp -n "$dll" "$OUT/" || true; done
done
ls -la "$OUT"
