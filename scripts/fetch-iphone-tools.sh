#!/bin/bash
# Release build (Windows, inside MSYS2): the iPhone tools for the hub (libimobiledevice).
# Copies idevice_id / ideviceinfo / idevicepair / idevicediagnostics and every MSYS2 DLL they
# need into vendor/iphone. They talk to Apple's own driver (the free "Apple Devices" app).
# MSYS2 builds libimobiledevice for UCRT64 now (the old MINGW64 package was dropped in 2026),
# so UCRT64 first, MINGW64 only as a fallback.
set -e
OUT="$1"
mkdir -p "$OUT"
pick() { # env-prefix package-prefix
  pacman -Sy --noconfirm --needed "$2-libimobiledevice" >/dev/null && [ -f "/$1/bin/ideviceinfo.exe" ]
}
if pick ucrt64 mingw-w64-ucrt-x86_64; then ENV=ucrt64; elif pick mingw64 mingw-w64-x86_64; then ENV=mingw64; else echo "libimobiledevice not found in MSYS2"; exit 1; fi
echo "Using $ENV"
cd "/$ENV/bin"
for t in idevice_id ideviceinfo idevicepair idevicediagnostics; do
  cp "$t.exe" "$OUT/"
  ldd "$t.exe" | awk '{print $3}' | grep -i "/$ENV/" | while read -r dll; do cp -n "$dll" "$OUT/" || true; done
done
ls -la "$OUT"
