# Pass the Specs

CeX device tester. Two apps that work together:

- **Pass the Specs Hub** on the main PC: tests phones, tablets, controllers, monitors, headphones, mics, keyboards, mice, MIDI, GPUs and drives, and keeps every report in **Reports**.
- **Pass the Specs** on the laptop, desktop or Mac being tested, run from a USB stick. It tests that machine and sends the report to the hub.

**Get it:** [nonplayablecres.github.io/pass-the-specs](https://nonplayablecres.github.io/pass-the-specs) · Mac: [one-page guide](https://nonplayablecres.github.io/pass-the-specs/mac-help/)

## Downloads (Releases › latest)

| File | For |
|---|---|
| **PassTheSpecs-USB-stick.zip** | The USB stick. Extract it onto the stick: **Start on Windows**, **Start on Mac** and **READ ME FIRST** at the top, the app tucked away in **App files**. |
| **PassTheSpecsHub-Windows.zip** | The hub PC. Extract it, open **Pass the Specs Hub.exe**. |
| PassTheSpecs-Windows.zip | The laptop / desktop app on its own (if you’re not using the stick). |
| PassTheSpecs-Mac.zip | The Mac app on its own (see the Mac guide). |
| pts-ui.zip | Used by the apps to update themselves. Don’t download it. |

## Setting up

**Hub PC (once)**
1. Download **PassTheSpecsHub-Windows.zip** › right-click › **Extract All…** › Desktop › **Extract**.
2. Open **Pass the Specs Hub** › double-click **Pass the Specs Hub.exe** (first time: *More info › Run anyway*, then *Yes*; allow it on the network).
3. For iPhones over USB: install the free **Apple Devices** app from the Microsoft Store.

**USB stick (once)**
1. Download **PassTheSpecs-USB-stick.zip** › right-click › **Extract All…** › **Browse…** › the USB stick itself › untick nothing › **Extract**. Replacing an older stick? Delete its old **Pass the Specs** folder first (plug it into the hub before, so any waiting reports are picked up).
2. Plug the stick into the hub PC (hub app open) for 20 seconds: it adds the hub’s code, so everything run from the stick links to the hub by itself.

## Testing

- **Windows laptop / desktop:** stick › double-click **Start on Windows**.
- **Mac:** stick › double-click **Start on Mac** (no stick: the Terminal line on the download page).
- Saved reports and PDFs are in **Reports** at the top of the stick.
- **Phones:** on the hub pick **Phone / tablet**, then plug it in (Android or iPhone) or scan the QR code with an iPhone.
- **Finish:** pick the grade, type the test order, press **SAVE + SEND TO HUB** (laptops) or **SAVE REPORT** (hub). Not linked? Type the hub code on the result page. No internet? The report waits on the stick until it’s plugged into the hub.

## Updates

The screens update themselves. When the hub or the app says a new version **needs the new download**, get the zips again from the latest release.

Building and changing the apps: [DEVELOPING.md](DEVELOPING.md).
