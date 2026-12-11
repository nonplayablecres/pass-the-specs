#!/bin/bash
# Pass the Specs · double-click this on a Mac (it's on the USB stick, next to PassTheSpecs-Mac.zip).
# It copies the app from the stick onto the Mac, clears the "downloaded from the internet" block and
# opens it. Reports still save back onto this stick, so the hub picks them up.
cd "$(dirname "$0")" || exit 1
STICK="$(pwd)"
ZIP="$STICK/PassTheSpecs-Mac.zip"
DEST="$HOME/Pass the Specs"
APP="$DEST/Pass the Specs.app"
clear
echo ""
echo "  PASS THE SPECS · getting this Mac ready"
echo ""
if [ ! -f "$ZIP" ]; then
  echo "  PassTheSpecs-Mac.zip isn't on the stick next to this file."
  echo "  Copy it back onto the stick (don't unzip it), then try again."
  echo ""; read -n 1 -s -r -p "  Press any key to close."; exit 1
fi
mkdir -p "$DEST"
STAMP="$(stat -f '%z-%m' "$ZIP")"
if [ -d "$APP" ] && [ "$(cat "$DEST/.pts-stamp" 2>/dev/null)" = "$STAMP" ]; then
  echo "  Already on this Mac."
else
  echo "  Copying the app onto this Mac (about a minute)…"
  rm -rf "$APP"
  ditto -x -k "$ZIP" "$DEST" || { echo "  Couldn't unpack it. Copy PassTheSpecs-Mac.zip onto the stick again."; read -n 1 -s -r -p "  Press any key to close."; exit 1; }
  echo "$STAMP" > "$DEST/.pts-stamp"
fi
xattr -dr com.apple.quarantine "$APP" 2>/dev/null
printf '%s' "$STICK" > "$DEST/pts-data-folder.txt"
echo "  Opening Pass the Specs. Click OK if it asks for the camera and microphone."
open "$APP"
echo ""
echo "  Done. You can close this window."
