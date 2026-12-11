// All the testing checks, in the same order as MEPoS.
// Visual inspection is left out on purpose: that's done at the till.
// Edit wording here. Fields:
//   id      - unique, used by the auto-checks in src/lib/autoChecks.js
//   section - heading shown above the title
//   title   - big title on the card
//   how     - one line telling the tester what to do
//   tool    - optional built-in test: photo | keys | keysFull | screen | speaker | mic | camera | touch | trackpad | pad | stress
//             | ports | card | mobicode | fingerprint | monitor | media | mouse | drive
//   pages   - monitor tool: which full-screen tests to show
//   step    - drive tool: scan | health | speed | format
//   final   - done on the last screen (factory reset), not in the click-through
//
// Example photos: put a picture at public/examples/<id>.jpg (e.g. public/examples/v1.jpg)
// and it will show on any check with tool: 'photo'.

export const DEVICE_TYPES = [
  { id: 'laptop', name: 'Laptop', list: 'computer', ready: true, icon: 'M4 5h16v11H4zM2 19h20' },
  { id: 'desktop', name: 'Desktop', list: 'computer', ready: true, icon: 'M3 4h18v12H3zM8 20h8M12 16v4' },
  { id: 'mac', name: 'Mac', list: 'computer', ready: true, icon: 'M5 4h14v11H5zM3 18h18M10 18v-1h4v1' },
  { id: 'controller', name: 'Controller', list: 'controller', ready: true, icon: 'M7 9h10a4 4 0 014 4v1a3 3 0 01-5.5 1.6L14 14h-4l-1.5 1.6A3 3 0 013 14v-1a4 4 0 014-4zM8 12v3M6.5 13.5h3' },
  { id: 'monitor', name: 'Monitor', list: 'monitor', ready: true, icon: 'M3 4h18v12H3zM12 16v4M8 20h8' },
  { id: 'headphones', name: 'Headphones', list: 'headphones', ready: true, icon: 'M4 14v-2a8 8 0 0116 0v2M4 14h3v6H4zM17 14h3v6h-3z' },
  { id: 'microphone', name: 'Microphone', list: 'microphone', ready: true, icon: 'M9 3h6v10H9zM5 11a7 7 0 0014 0M12 18v3M8 21h8' },
  { id: 'keyboard', name: 'Keyboard', list: 'keyboard', ready: true, icon: 'M2 8h20v9H2zM6 11h.01M10 11h.01M14 11h.01M18 11h.01M7 14h10' },
  { id: 'mouse', name: 'Mouse', list: 'mouse', ready: true, icon: 'M12 3a6 6 0 016 6v6a6 6 0 01-12 0V9a6 6 0 016-6zM12 3v6M6 9h12' },
  { id: 'midi', name: 'MIDI / DJ', list: 'midi', ready: true, icon: 'M2 6h20v12H2zM6 6v7M10 6v7M14 6v7M18 6v7M5 16h2M9 16h2M13 16h2M17 16h2' },
  { id: 'gpu', name: 'GPU', list: 'gpu', ready: true, icon: 'M2 7h20v10H2zM5 17v3M7 12a2.5 2.5 0 105 0 2.5 2.5 0 10-5 0M15 10h4M15 14h4' },
  { id: 'drive', name: 'Drive', list: 'drive', ready: true, icon: 'M3 6h18v12H3zM7 14h.01M11 14h6M3 10h18' },
  // Phones and tablets: Hub only (needs the phone tools that ship with the Hub)
  { id: 'phone', name: 'Phone / tablet', list: 'phone', ready: true, hubOnly: true, icon: 'M7 2h10v20H7zM11 18h2' },
  { id: 'speakers', name: 'Speakers', list: 'speakers', ready: true, hubOnly: true, icon: 'M6 3h12v18H6zM12 14a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM12 6.5h.01' },
  { id: 'webcam', name: 'Webcam / capture', list: 'webcam', ready: true, hubOnly: true, icon: 'M12 3a6 6 0 110 12 6 6 0 010-12zM12 7a2 2 0 110 4 2 2 0 010-4zM8 21h8M12 15v6' },
  { id: 'usbhub', name: 'USB hub / dock', list: 'usbhub', ready: true, hubOnly: true, icon: 'M4 9h16v6H4zM7 12h2M11 12h2M15 12h2M12 9V5M10 5h4' },
  { id: 'tablet', name: 'Drawing tablet', list: 'tablet', ready: true, hubOnly: true, icon: 'M3 5h18v14H3zM14 8l3 3-6 6H8v-3z' }
];

// The Hub's start screen: similar things share one tile, so it stays uncluttered.
// Plugging something in opens its own test; a tile with more than one kind asks which.
export const HUB_GROUPS = [
  { id: 'phone', name: 'Phone / tablet', sub: 'Android · iPhone · iPad', kinds: ['phone'], icon: 'M7 2h10v20H7zM11 18h2' },
  { id: 'controller', name: 'Controller', sub: 'pads · wheels · sticks', kinds: ['controller'], icon: 'M7 9h10a4 4 0 014 4v1a3 3 0 01-5.5 1.6L14 14h-4l-1.5 1.6A3 3 0 013 14v-1a4 4 0 014-4zM8 12v3M6.5 13.5h3' },
  { id: 'audio', name: 'Audio + DJ', sub: 'headphones · mics · speakers · DJ', kinds: ['headphones', 'microphone', 'speakers', 'midi'], icon: 'M4 14v-2a8 8 0 0116 0v2M4 14h3v6H4zM17 14h3v6h-3z' },
  { id: 'screen', name: 'Screen + camera', sub: 'monitors · webcams · capture', kinds: ['monitor', 'webcam'], icon: 'M3 4h18v12H3zM12 16v4M8 20h8' },
  { id: 'input', name: 'Keyboard + mouse', sub: 'and drawing tablets', kinds: ['keyboard', 'mouse', 'tablet'], icon: 'M2 8h20v9H2zM6 11h.01M10 11h.01M14 11h.01M18 11h.01M7 14h10' },
  { id: 'parts', name: 'Drives + parts', sub: 'drives · cards · GPU · hubs', kinds: ['drive', 'gpu', 'usbhub'], icon: 'M3 6h18v12H3zM7 14h.01M11 14h6M3 10h18' }
];
export const groupOf = (device) => HUB_GROUPS.find((g) => g.kinds.includes(device)) || null;

const M = 'Main inspection';

export const COMPUTER_CHECKS = [
  { id: 'm1', section: M, title: 'Mobicode check', how: 'Check the serial number on Mobicode. It must come back clear (not lost or stolen).', tool: 'mobicode' },
  { id: 'm4', section: M, title: 'Licence key intact', how: 'Windows licence key present.' },
  { id: 'm5', section: M, title: 'Spec matches quote', how: 'Specs read from the machine compared with the listing.' },
  { id: 'm6', section: M, title: 'BIOS passwords', how: 'Restart into the BIOS / firmware setup. No admin or system password set.' },
  { id: 'm7', section: M, title: 'Windows 11 PC Health Check', how: 'Machine meets Windows 11 requirements.' },
  { id: 'm8', section: M, title: 'Boot test', how: 'Boots cleanly to the desktop.' },
  { id: 'm9', section: M, title: 'Encryption / BitLocker removed', how: 'Drive must not be encrypted.' },
  { id: 'v6', section: M, title: '‘Find My’ removed', how: 'Mac only: Find My / Activation Lock must be off.' },
  { id: 'm10', section: M, title: 'Remote management', how: 'Not enrolled in any company management (Intune, Azure AD, domain, MDM). On a Mac, run the full profile check: it asks for the Mac’s password once.', tool: 'profiles' },
  { id: 'm11', section: M, title: 'Functionality (stress test)', how: 'Pushes the processor, graphics and memory hard for a minute. Watches for freezes, crashes and overheating slow-downs.', tool: 'stress' },
  { id: 'm32', section: M, title: 'Graphics (3D test)', how: 'Runs a heavy 3D scene full screen for two minutes on this machine’s graphics. Watches frame rate, freezes, driver crashes and slow-downs from heat.', tool: 'gpu', step: 'stress' },
  { id: 'm33', section: M, title: 'Drive health', how: 'Every drive inside this machine (a second M.2 or SATA drive too): each one’s health report (bad sectors, wear, hours, temperature), then a quick read / write speed check. Nothing on the drives is changed.', tool: 'drive', step: 'own' },
  { id: 'm35', section: M, title: 'Keyboard', how: 'Desktop with a keyboard: press every key. Each one goes green when it works. Smaller keyboard? Switch off the parts it doesn’t have.', tool: 'keysFull' },
  { id: 'm34', section: M, title: 'Mouse', how: 'Desktop with a mouse: click every button, scroll both ways and move it around the box.', tool: 'mouse' },
  { id: 'm12', section: M, title: 'Trackpad + input', how: 'Move, tap, click both buttons and two-finger scroll in the box.', tool: 'trackpad' },
  { id: 'm13', section: M, title: 'Fingerprint scanner', how: 'Check the fingerprint reader recognises a finger.', tool: 'fingerprint' },
  { id: 'm14', section: M, title: 'Keyboard', how: 'Press every key. Each one goes green when it works. Click a key to mark it by hand.', tool: 'keys' },
  { id: 'm15', section: M, title: 'Touchscreen', how: 'Drag your finger over every square until the whole grid is red.', tool: 'touch' },
  { id: 'm16', section: M, title: 'Screen', how: 'Show each colour full screen. Look for dead pixels, lines or bleed. Click to change colour, Esc to exit.', tool: 'screen' },
  { id: 'm17', section: M, title: 'WiFi + Bluetooth', how: 'Connects to WiFi and finds Bluetooth devices.' },
  { id: 'm18', section: M, title: 'Speakers', how: 'Play each side. Both channels work, no rattle.', tool: 'speaker' },
  { id: 'm19', section: M, title: 'Camera', how: 'Clear picture and the camera light comes on.', tool: 'camera' },
  { id: 'm20', section: M, title: 'Microphone', how: 'Talk normally. The meter moves and playback is clear.', tool: 'mic' },
  { id: 'm21', section: M, title: 'Ports', how: 'Plug something into each port in turn: USB sticks in every USB-A and USB-C port, a screen into HDMI / DisplayPort, a network cable, headphones and an SD card. Each one ticks off as it’s detected.', tool: 'ports' },
  { id: 'm22', section: M, title: 'Memory card slot', how: 'Insert a memory card. It passes by itself as soon as the card is read.', tool: 'card' },
  { id: 'm23', section: M, title: 'Eject mechanism', how: 'Put a disc in, then eject it and close it three times. Each time is counted by itself. Disc drive not being tested? NOT NEEDED skips this and Reads discs.', tool: 'disc', step: 'eject', notNeeded: ['m25'] },
  { id: 'm24', section: M, title: 'Battery', how: 'Battery health and charging.' },
  { id: 'm31', section: M, title: 'Battery drain test', how: 'Unplug the charger and leave it idle for a minute. Shows how much charge it used and roughly how long a full battery would last.', tool: 'drain' },
  { id: 'm25', section: M, title: 'Reads discs', how: 'Put a DVD or CD in. It passes by itself once the disc is read.', tool: 'disc', step: 'read', notNeeded: [] },
  { id: 'm26', section: M, title: 'Error check via software', how: 'Drive health check.' },
  { id: 'm28', section: M, title: 'Activate Windows', how: 'Windows is activated.' },
  { id: 'm29', section: M, title: 'If no OS, set default password', how: 'Only when there is no operating system.' },
  // These two happen on the very last screen, after the result
  { id: 'm27', section: M, title: 'Factory reset', how: 'Reset to make it ready for sale.', final: true },
  { id: 'm30', section: M, title: 'Verify data deleted', how: 'After the reset it boots to the first-time setup screen.', final: true }
];

export const CONSOLE_CHECKS = [
  { id: 'c4', section: M, title: 'Boot test', how: 'Powers on and reaches the home screen with no errors.' },
  { id: 'c5', section: M, title: 'Controller test', how: 'Plug the pad into this computer by USB. Leave the sticks still, then press every button.', tool: 'pad' },
  { id: 'c6', section: M, title: 'Reads discs', how: 'Load a game disc and a Blu-ray. Both should load first time.' },
  { id: 'c7', section: M, title: 'Eject mechanism', how: 'Eject a disc three times. Clean every time.' },
  { id: 'c8', section: M, title: 'HDMI output', how: 'Picture and sound with no flicker.' },
  { id: 'c9', section: M, title: 'WiFi + Bluetooth', how: 'Join the store WiFi and pair a pad wirelessly.' },
  { id: 'c10', section: M, title: 'Ports', how: 'Every USB port with a pad or USB stick.' },
  { id: 'c11', section: M, title: 'Fan noise', how: 'Run a game for a few minutes. No grinding, rattling or overheating.' },
  { id: 'c12', section: M, title: 'Account removed', how: 'No user accounts or online sign-ins left.' },
  { id: 'c13', section: M, title: 'Factory reset', how: 'Reset from settings. Boots to first-time setup.' }
];

export const CONTROLLER_CHECKS = [
  { id: 'p2', section: M, title: 'Buttons + sticks', how: 'Plug it in by USB and press any button. Pads, wheels, fight sticks and flight sticks each get their own view. Anything that doesn’t work fully turns red.', tool: 'pad' },
  { id: 'p3', section: M, title: 'Charging', how: 'Charges over the cable and the light shows.', steps: ['Plug the pad into a USB port with its cable.', 'The light should glow or pulse (white on Xbox, orange on PlayStation).', 'Wiggle the cable gently: the light shouldn’t flicker or cut out.'] },
  { id: 'p4', section: M, title: 'Wireless pairing', how: 'Pairs to a console or this computer over Bluetooth.', steps: ['Unplug the cable.', 'Hold the pairing button (Xbox: small button on top · PlayStation: Create + PS) until the light flashes.', 'Pair it to a console or this computer’s Bluetooth. A button press should still register.'] },
  { id: 'p5', section: M, title: 'Headphone jack', how: 'Plug in headphones on a console. Sound comes through.', steps: ['Connect the pad to a console.', 'Plug headphones into the pad’s jack.', 'Game or menu sound should come through both ears, without crackle.'] }
];

// Monitor: each screen-test check opens the full-screen tests at its own pages
export const MONITOR_CHECKS = [
  { id: 'mo1', section: M, title: 'Power + inputs', how: 'Turns on, and every input (HDMI, DisplayPort, USB-C) shows a picture.' },
  { id: 'mo2', section: M, title: 'Dead or stuck pixels', how: 'Full black, white, red, green and blue. Look for any dot that’s lit, dark or the wrong colour.', tool: 'monitor', pages: ['black', 'white', 'red', 'green', 'blue'] },
  { id: 'mo3', section: M, title: 'Backlight + uniformity', how: 'Grey at 25%, 50% and 75%. Brightness even all over, no patches, clouding or tinted areas.', tool: 'monitor', pages: ['uniformity', 'black'] },
  { id: 'mo4', section: M, title: 'Colours + gradients', how: 'Circles round, lines clear, gradients smooth with no banding or jumps.', tool: 'monitor', pages: ['pattern', 'gradients', 'distances', 'gamma'] },
  { id: 'mo5', section: M, title: 'Sharpness + viewing angle', how: 'Text crisp with no shadowing. Circles keep their shape from the side.', tool: 'monitor', pages: ['sharpness', 'angle'] },
  { id: 'mo6', section: M, title: 'Motion + refresh rate', how: 'Moving blocks leave short streaks. Measured refresh rate matches the monitor.', tool: 'monitor', pages: ['response'] },
  { id: 'mo7', section: M, title: 'Buttons + menu', how: 'Every button works, the menu opens and brightness changes.' },
];

export const HEADPHONE_CHECKS = [
  { id: 'h1', section: M, title: 'Left + right', how: 'Pick the headphones as the sound output. Left only in the left ear, right only in the right.', tool: 'speaker' },
  { id: 'h2', section: M, title: 'No crackle', how: 'Play the sweep and wiggle the cable at both ends. No crackle, buzz or cut-outs.', tool: 'speaker' },
  { id: 'h3', section: M, title: 'Microphone', how: 'Plug the headset in: its mic is picked by itself. Talk: the meter moves and playback is clear. Laptop jack and Windows asks what you plugged in? Pick Headset. No mic on this pair? Just press PASS.', tool: 'mic' }
];

export const MIC_CHECKS = [
  { id: 'mi1', section: M, title: 'Microphone', how: 'Pick the mic and talk normally: the meter moves and playback is clear. Then stay quiet: the quiet level stays low (no hiss or hum).', tool: 'mic' }
];

export const KEYBOARD_CHECKS = [
  { id: 'k1', section: M, title: 'Keyboard', how: 'Press every key. Each one goes green when it works. Click a key to mark it by hand.', tool: 'keysFull' }
];

export const MOUSE_CHECKS = [
  { id: 'k3', section: M, title: 'Mouse', how: 'Click every button, scroll both ways and move it around the box.', tool: 'mouse' }
];

// Drive: plug it into this computer (SATA, M.2 slot or a USB adapter)
export const DRIVE_CHECKS = [
  { id: 'd2', section: M, title: 'Sector check', how: 'Pick the drive and press Start. Reads it to find unreadable or slow areas. Read-only: nothing on the drive is changed.', tool: 'drive', step: 'scan' },
  { id: 'd1', section: M, title: 'Health check', how: 'The drive’s own health report: bad sectors, wear, hours and temperature.', tool: 'drive', step: 'health' },
  { id: 'd3', section: M, title: 'Read / write check', how: 'Press Start. Read and write speed compared with what this drive should do.', tool: 'drive', step: 'speed' },
  { id: 'd4', section: M, title: 'Real capacity', how: 'USB sticks and memory cards only: catches fake ones that claim more space than they have. Wipes it, checks it, then formats it ready to sell. Drives skip this by themselves.', tool: 'drive', step: 'capacity' },
  { id: 'd5', section: M, title: 'Format', how: 'Optional: wipes the drive and formats it ready to sell. Not needed? Just press PASS.', tool: 'drive', step: 'format' }
];

// Graphics card: fitted in a test PC with the screen plugged into the card
export const GPU_CHECKS = [
  { id: 'g1', section: M, title: 'Right card detected', how: 'The 3D test has to run on the card being tested. Check the name and memory match it.', tool: 'gpu', step: 'info' },
  { id: 'g2', section: M, title: '3D stress test', how: 'Runs a heavy 3D scene full screen for two minutes, like Heaven or 3DMark. Watches frame rate, freezes, driver crashes and slow-downs from heat.', tool: 'gpu', step: 'stress' },
  { id: 'g3', section: M, title: 'No artefacts', how: 'During the 3D test: no flickering, coloured dots, lines or stretched shapes, and the screen never went black.' },
  { id: 'g4', section: M, title: 'Fans + noise', how: 'Every fan spins under load. No grinding, rattling or loud coil whine.' },
  { id: 'g5', section: M, title: 'Display outputs', how: 'Plug the screen into each HDMI / DisplayPort on the card in turn. Every one shows a picture.' },
  { id: 'g6', section: M, title: 'Physical condition', how: 'No damaged fins, fans or bracket, no missing screws, power sockets and the gold connector intact.' }
];

// MIDI keyboards, pad controllers and DJ decks (plugged in by USB)
export const MIDI_CHECKS = [
  { id: 'x1', section: M, title: 'Connects', how: 'Plug it in by USB (switch it on if it has a power button). Passes by itself as soon as it’s detected.', tool: 'midi', step: 'detect' },
  { id: 'x2', section: M, title: 'Keys + pads', how: 'Press every key and pad, soft then hard. Each one lights up when it registers. No pads? Just press PASS.', tool: 'midi', step: 'notes' },
  { id: 'x3', section: M, title: 'Knobs, faders + jog wheels', how: 'Turn every knob, slide every fader end to end and spin the jog wheels. Each bar fills when the whole range works.', tool: 'midi', step: 'controls' },
  { id: 'x4', section: M, title: 'Buttons + lights', how: 'Every button responds and its light comes on. Screens on the unit (if any) show clearly.' },
  { id: 'x5', section: M, title: 'Sound output', how: 'DJ controllers with a sound card: pick it as the output and play both sides through the master and headphone sockets. No sound card? Just press PASS.', tool: 'speaker' },
  { id: 'x6', section: M, title: 'Physical condition', how: 'No missing knobs or fader caps, sockets firm, no cracks. Power supply included if it needs one.' }
];

// Phones / tablets: each step shows on the phone itself (see electron/phone-web). PASS / FAIL / SKIP
// on either the phone or the PC moves both on.
const P = 'On the phone';
export const PHONE_CHECKS = [
  { id: 'p01', section: P, title: 'Buttons', how: 'Press volume up, volume down, then power. Each one ticks on the phone and here as it’s pressed.', tool: 'phone', step: 'buttons' },
  { id: 'p02', section: P, title: 'Display', how: 'Tap through the six colours looking for dots, lines or marks, then drag over every square of the touch grid.', tool: 'phone', step: 'display' },
  { id: 'p03', section: P, title: 'Camera', how: 'Hold it at something detailed. It photographs with every lens and fires the flash by itself. Check the photos.', tool: 'phone', step: 'camera' },
  { id: 'p04', section: P, title: 'Vibration', how: 'Hold the phone: it buzzes three times by itself.', tool: 'phone', step: 'vibration' },
  { id: 'p05', section: P, title: 'Light sensor', how: 'Cover the top of the screen with your hand, then take it away. The light level is read here (Auto-Brightness is switched on for this step and put back after).', tool: 'phone', step: 'light' },
  { id: 'p06', section: P, title: 'Speakers', how: 'Plays through the bottom speaker by itself and checks the phone heard it. Listen for crackle.', tool: 'phone', step: 'speakers' },
  { id: 'p07', section: P, title: 'Microphone', how: 'Records three seconds and plays it back. Say a few words while it records.', tool: 'phone', step: 'mic' },
  { id: 'p08', section: P, title: 'Frequency', how: 'Four tones play by themselves, low to very high, and the phone listens for each one.', tool: 'phone', step: 'frequency' },
  { id: 'p09', section: P, title: 'Movement', how: 'Tilt to roll the ball into each corner, then turn round once for the compass.', tool: 'phone', step: 'movement' },
  { id: 'p10', section: P, title: 'Call + proximity', how: 'Tap CALL 123 on the phone, listen through the earpiece, cover the top while it rings (the screen should go black: the proximity reading shows here), then hang up.', tool: 'phone', step: 'call' },
  { id: 'p11', section: P, title: 'Fingerprint + face', how: 'Add a fingerprint when the phone asks and unlock with it. Then face unlock, if it has it. The factory reset removes them.', tool: 'phone', step: 'unlock' }
];

// Speakers (USB, Bluetooth or plugged into the PC's sound output)
export const SPEAKER_CHECKS = [
  { id: 'sp1', section: M, title: 'Left + right', how: 'Pick the speakers as the sound output. Left plays only from the left, right only from the right. One speaker? Both sounds come from it.', tool: 'speaker' },
  { id: 'sp2', section: M, title: 'No rattle or crackle', how: 'Play the sweep with the volume turned up. No rattle, buzz or crackle anywhere from low to high.', tool: 'speaker' },
  { id: 'sp3', section: M, title: 'Every input', how: 'Try each way in it has: Bluetooth, AUX cable, USB, optical. Sound comes through every one.', steps: ['Bluetooth: pair a phone and play something.', 'AUX / optical: plug into this PC or a phone.', 'The volume knob or buttons change the volume smoothly, with no crackle.'] },
  { id: 'sp4', section: M, title: 'Condition + power', how: 'Grilles not dented, no loose parts. Power supply or charging cable included, and it holds charge if it has a battery.' }
];

// Webcams and capture cards (a capture card needs a games console or camera plugged into it)
export const WEBCAM_CHECKS = [
  { id: 'w1', section: M, title: 'Picture', how: 'Plug it in: the picture shows by itself. Several cameras? Pick it on the right. Capture card: plug a console or camera into its HDMI in first.', tool: 'camera' },
  { id: 'w2', section: M, title: 'Focus + sharpness', how: 'Hold some small text about 30 cm away. It becomes sharp within a few seconds, with no blur, spots or dead lines across the picture.', steps: ['Hold a phone screen or a label with small text up to it.', 'The text should come into focus by itself (or with the focus ring, if it has one).', 'Look for dust spots, scratches or lines in the picture.'] },
  { id: 'w3', section: M, title: 'Microphone', how: 'Its built-in mic is picked by itself. Talk: the meter moves and playback is clear. No mic, or a capture card? Just press PASS.', tool: 'mic' },
  { id: 'w4', section: M, title: 'Clip, stand + cable', how: 'The clip or stand holds it steady, the light (if it has one) comes on, the cable isn’t frayed.' }
];

// Drawing tablets (Wacom, Huion, XP-Pen…): the pen draws on this computer's screen
export const TABLET_CHECKS = [
  { id: 'tb1', section: M, title: 'Pen + pressure', how: 'Draw in the box, pressing lightly then hard: the line gets thicker. Then cover every square, corners included.', tool: 'pen' },
  { id: 'tb2', section: M, title: 'Pen buttons + eraser', how: 'Hold each button on the pen side while touching the box, and flip the pen to the eraser end if it has one. Each one ticks.', tool: 'pen' },
  { id: 'tb3', section: M, title: 'Express keys + ring', how: 'Press every shortcut key on the tablet and turn the touch ring or dial, if it has them. Each should do something (zoom, undo, scroll).' },
  { id: 'tb4', section: M, title: 'Nib, surface + cable', how: 'Spare nibs if any, the nib isn’t worn flat, no deep scratches on the drawing area, cable and pen holder included.' }
];

// USB hubs + docking stations (plugged into the Hub PC; its own dock is ignored)
export const HUB_CHECKS = [
  { id: 'u1', section: M, title: 'Every port', how: 'Plug a USB stick or mouse into each port in turn: each one ticks by itself with its speed. Docks: plug a screen, a network cable and headphones in too.', tool: 'usbhub' },
  { id: 'u2', section: M, title: 'Charging + power', how: 'Docks and hubs with a power socket: does a laptop charge through it?', steps: ['Plug the dock’s power adapter in.', 'Connect a laptop by USB-C: its battery icon should show charging.', 'Hub with no power socket? Just press PASS.'] },
  { id: 'u3', section: M, title: 'Condition + cable', how: 'Cable not frayed or bent at the plug, no loose ports, power adapter included if it came with one.' }
];

const LISTS = {
  usbhub: HUB_CHECKS,
  speakers: SPEAKER_CHECKS, webcam: WEBCAM_CHECKS, tablet: TABLET_CHECKS,
  console: CONSOLE_CHECKS, controller: CONTROLLER_CHECKS, monitor: MONITOR_CHECKS, headphones: HEADPHONE_CHECKS,
  microphone: MIC_CHECKS, keyboard: KEYBOARD_CHECKS, mouse: MOUSE_CHECKS, drive: DRIVE_CHECKS, gpu: GPU_CHECKS, midi: MIDI_CHECKS, phone: PHONE_CHECKS, computer: COMPUTER_CHECKS
};

// iPhone wording: a web page can't see an iPhone's buttons, light sensor or Face ID, so the
// tester checks those by eye (still PASS / FAIL on the phone or here)
export const IOS_PHONE = {
  p01: { how: 'Volume up, volume down, the side button and the ring switch / Action button. Watch the screen for each one, then PASS or FAIL.' },
  p04: { how: 'Flip the ring / silent switch, or hold the Action button: it buzzes each time.' },
  p05: { title: 'Light sensor', how: 'Hold a hand over the top of the screen for about 5 seconds: it slowly dims, then brightens when you take it away (needs Auto-Brightness on). Proximity is checked in the call.' },
  p10: { title: 'Call + proximity', how: 'Tap CALL 123 on the iPhone and hold it to your ear: clear through the earpiece, and the screen goes black at your ear and lights up away from it. That’s the only way to test proximity on an iPhone. Hang up and go back to Safari.' },
  p11: { title: 'Face ID / Touch ID', how: 'Settings › Face ID (or Touch ID) & Passcode › set it up, lock the phone and unlock with it. “Face ID not available” means FAIL. Erasing the phone removes it.' }
};

// iPad wording: no ring switch, a top button, and a Home button on the older ones
export const IPAD = {
  p01: { how: 'Volume up, volume down, the top button and the Home button if it has one. Watch the screen for each one, then PASS or FAIL.' },
  p11: { title: 'Face ID / Touch ID', how: 'Settings › Face ID (or Touch ID) & Passcode › set it up, lock the iPad and unlock with it. Touch ID is in the top button or the Home button.' }
};

export function checksFor(deviceType) {
  const dev = DEVICE_TYPES.find((d) => d.id === deviceType);
  if (!dev || !dev.list) return [];
  return LISTS[dev.list] || [];
}
