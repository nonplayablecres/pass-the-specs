#!/bin/bash
# Pass the Specs · double-click this on a Mac (it's at the top of the USB stick; the app is in "App files/Mac").
# It copies the app from the stick onto the Mac, clears the "downloaded from the internet" block and
# opens it. Reports still save back onto this stick, so the hub picks them up.
cd "$(dirname "$0")" || exit 1
STICK="$(pwd)"
ZIP="$STICK/App files/Mac/PassTheSpecs-Mac.zip"
[ -f "$ZIP" ] || ZIP="$STICK/PassTheSpecs-Mac.zip" # older sticks kept it next to this file
DEST="$HOME/Pass the Specs"
APP="$DEST/Pass the Specs.app"
clear
echo ""
echo "  PASS THE SPECS · getting this Mac ready"
echo ""
if [ ! -f "$ZIP" ]; then
  echo "  The Mac app isn't on the stick (App files › Mac › PassTheSpecs-Mac.zip)."
  echo "  Put the USB stick download back onto the stick (don't unzip the Mac zip), then try again."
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
# Reports and the hub's code stay on the stick ("Reports" at the top, the rest in "App files")
if [ -d "$STICK/App files" ]; then printf '%s' "$STICK/App files" > "$DEST/pts-data-folder.txt"; else printf '%s' "$STICK" > "$DEST/pts-data-folder.txt"; fi
echo "  Opening Pass the Specs. Click OK if it asks for the camera and microphone."
open "$APP"
echo ""
echo "  Done. You can close this window."
