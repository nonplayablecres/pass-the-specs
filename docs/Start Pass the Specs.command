#!/bin/bash
# Keep this next to "Pass the Specs.app" on the USB stick. Double-click it on a Mac: it clears the
# "downloaded from the internet" flag (if the app was copied from a download) and opens the app.
cd "$(dirname "$0")"
xattr -dr com.apple.quarantine "Pass the Specs.app" 2>/dev/null
open "Pass the Specs.app"
