// Builds one of the two apps from the same code:
//   node scripts/dist.js hub win       -> Pass the Specs Hub (the main PC): app folder (zipped by the workflow)
//   node scripts/dist.js machine win   -> Pass the Specs (laptops / desktops, from a USB stick): app folder
// Windows is a plain folder, not a single self-unpacking exe: that one unpacked itself into the temp
// folder first, which shop / work PCs often block, and it was slow to start.
//   node scripts/dist.js machine mac   -> Pass the Specs for Macs / iMacs (folder .app; the workflow signs and zips it)
// The screens are the same; a tag in the app's package.json ("ptsKind") tells it which one it is.
// Run `npm run build:ui` first.
const path = require('path');
const builder = require('electron-builder');

const [kind = 'machine', platform = 'win'] = process.argv.slice(2);
if (!['hub', 'machine'].includes(kind)) throw new Error('kind must be hub or machine');

const hub = kind === 'hub';
const name = hub ? 'Pass the Specs Hub' : 'Pass the Specs';
const base = require(path.join(__dirname, '..', 'package.json')).build;

const config = {
  ...base,
  appId: hub ? 'com.passthespecs.hub' : 'com.passthespecs.app',
  productName: name,
  extraMetadata: { ptsKind: kind, productName: name },
  directories: { output: path.join('release', kind) },
  win: { ...base.win, target: ['dir'] },
  // Only the hub carries the phone tools (Android platform-tools), when they've been fetched
  extraResources: hub ? [{ from: 'vendor/phone', to: 'phone', filter: ['**/*'] }, ...(require('fs').existsSync(require('path').join(__dirname, '..', 'vendor', 'iphone')) ? [{ from: 'vendor/iphone', to: 'iphone', filter: ['**/*'] }] : [])] : []
};

const targets = platform === 'mac'
  ? builder.Platform.MAC.createTarget(['dir'], builder.Arch.universal)
  : builder.Platform.WINDOWS.createTarget(['dir'], builder.Arch.x64);

builder.build({ targets, config, publish: 'never' })
  .then((out) => { console.log(`Built ${name}:`); out.forEach((f) => console.log('  ' + f)); })
  .catch((err) => { console.error(err); process.exit(1); });
