// iPhones over USB on the hub (libimobiledevice, shipped with the hub; it talks to Apple's own
// driver, which comes with the free "Apple Devices" app from the Microsoft Store).
//
// Plug the iPhone in, tap "Trust" on it (and type its passcode): the hub reads the exact model,
// storage, serial, IMEI, iOS version, battery health and cycles, and whether Find My is on.
// The test itself still runs on the phone (scan the QR code on the hub): a cable can't show
// web pages on an iPhone the way it can on Android.
//
// Read-only: nothing on the phone is changed.

const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

function tool(name) {
  const exe = process.platform === 'win32' ? name + '.exe' : name;
  const places = [
    process.resourcesPath && path.join(process.resourcesPath, 'iphone', exe),
    path.join(__dirname, '..', 'vendor', 'iphone', exe)
  ].filter(Boolean);
  return places.find((p) => { try { return fs.existsSync(p); } catch { return false; } }) || exe;
}
const haveTools = () => tool('idevice_id') !== (process.platform === 'win32' ? 'idevice_id.exe' : 'idevice_id') || !!process.env.PTS_IPHONE_PATH_OK;

function run(name, args, timeout = 12000) {
  return new Promise((resolve) => {
    const exe = tool(name);
    execFile(exe, args, { timeout, windowsHide: true, maxBuffer: 8 * 1024 * 1024, cwd: path.dirname(exe) === '.' ? undefined : path.dirname(exe) }, (err, stdout, stderr) => {
      resolve({ ok: !err, out: String(stdout || ''), err: String(stderr || '') + (err && err.code === 'ENOENT' ? ' missing' : '') });
    });
  });
}

// Model names from Apple's model identifiers
const MODELS = {
  'iPhone8,1': 'iPhone 6s', 'iPhone8,2': 'iPhone 6s Plus', 'iPhone8,4': 'iPhone SE (1st gen)',
  'iPhone9,1': 'iPhone 7', 'iPhone9,3': 'iPhone 7', 'iPhone9,2': 'iPhone 7 Plus', 'iPhone9,4': 'iPhone 7 Plus',
  'iPhone10,1': 'iPhone 8', 'iPhone10,4': 'iPhone 8', 'iPhone10,2': 'iPhone 8 Plus', 'iPhone10,5': 'iPhone 8 Plus', 'iPhone10,3': 'iPhone X', 'iPhone10,6': 'iPhone X',
  'iPhone11,2': 'iPhone XS', 'iPhone11,4': 'iPhone XS Max', 'iPhone11,6': 'iPhone XS Max', 'iPhone11,8': 'iPhone XR',
  'iPhone12,1': 'iPhone 11', 'iPhone12,3': 'iPhone 11 Pro', 'iPhone12,5': 'iPhone 11 Pro Max', 'iPhone12,8': 'iPhone SE (2nd gen)',
  'iPhone13,1': 'iPhone 12 mini', 'iPhone13,2': 'iPhone 12', 'iPhone13,3': 'iPhone 12 Pro', 'iPhone13,4': 'iPhone 12 Pro Max',
  'iPhone14,4': 'iPhone 13 mini', 'iPhone14,5': 'iPhone 13', 'iPhone14,2': 'iPhone 13 Pro', 'iPhone14,3': 'iPhone 13 Pro Max', 'iPhone14,6': 'iPhone SE (3rd gen)',
  'iPhone14,7': 'iPhone 14', 'iPhone14,8': 'iPhone 14 Plus', 'iPhone15,2': 'iPhone 14 Pro', 'iPhone15,3': 'iPhone 14 Pro Max',
  'iPhone15,4': 'iPhone 15', 'iPhone15,5': 'iPhone 15 Plus', 'iPhone16,1': 'iPhone 15 Pro', 'iPhone16,2': 'iPhone 15 Pro Max',
  'iPhone17,3': 'iPhone 16', 'iPhone17,4': 'iPhone 16 Plus', 'iPhone17,1': 'iPhone 16 Pro', 'iPhone17,2': 'iPhone 16 Pro Max', 'iPhone17,5': 'iPhone 16e'
};

function kv(text) {
  const out = {};
  for (const line of String(text).split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z0-9]+):\s?(.*)$/);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}
const plistNum = (xml, key) => { const m = String(xml).match(new RegExp(`<key>${key}</key>\\s*<integer>(-?\\d+)</integer>`)); return m ? Number(m[1]) : null; };

function soldSize(bytes) {
  const gb = bytes / 1e9;
  for (const s of [16, 32, 64, 128, 256, 512, 1024, 2048]) if (gb <= s * 1.02) return s >= 1024 ? `${s / 1024}TB` : `${s}GB`;
  return `${Math.round(gb)}GB`;
}

// iPhones on USB right now. driver: false = Apple's driver isn't installed on this PC.
async function list() {
  if (!haveTools()) return { tools: false, driver: null, udids: [] };
  const r = await run('idevice_id', ['-l'], 8000);
  if (!r.ok) return { tools: !/missing/.test(r.err), driver: false, error: (r.err || r.out).split(/\r?\n/).map((x) => x.trim()).filter(Boolean)[0] || '', udids: [] };
  return { tools: true, driver: true, udids: r.out.split(/\r?\n/).map((s) => s.trim()).filter((s) => /^[0-9A-Fa-f-]{20,}$/.test(s)) };
}

// Paired ("Trust" tapped)? If not, ask: the iPhone shows "Trust This Computer?"
async function trust(udid) {
  const v = await run('idevicepair', ['-u', udid, 'validate'], 8000);
  if (v.ok && /SUCCESS/i.test(v.out)) return 'paired';
  const p = await run('idevicepair', ['-u', udid, 'pair'], 8000);
  if (p.ok && /SUCCESS/i.test(p.out)) return 'paired';
  const said = p.out + p.err;
  if (/passcode/i.test(said)) return 'passcode';
  return 'trust';
}

async function read(udid) {
  const [base, disk, batt, fmip, diag] = await Promise.all([
    run('ideviceinfo', ['-u', udid]),
    run('ideviceinfo', ['-u', udid, '-q', 'com.apple.disk_usage']),
    run('ideviceinfo', ['-u', udid, '-q', 'com.apple.mobile.battery']),
    run('ideviceinfo', ['-u', udid, '-q', 'com.apple.fmip']),
    run('idevicediagnostics', ['-u', udid, 'ioregentry', 'AppleSmartBattery'], 15000)
  ]);
  if (!base.ok) return null;
  const i = kv(base.out); const d = kv(disk.out); const b = kv(batt.out); const f = kv(fmip.out);
  const type = i.ProductType || '';
  const name = MODELS[type] || (type.startsWith('iPad') ? 'iPad' : type.replace(/^iPhone/, 'iPhone ') || 'iPhone');
  const total = Number(d.TotalDiskCapacity || i.TotalDiskCapacity || 0);
  const design = plistNum(diag.out, 'DesignCapacity');
  const nominal = plistNum(diag.out, 'NominalChargeCapacity') || plistNum(diag.out, 'AppleRawMaxCapacity');
  const cycles = plistNum(diag.out, 'CycleCount');
  const healthPct = design && nominal ? Math.min(100, Math.round((nominal / design) * 100)) : null;
  // Find My: only trusted when the phone actually answers; otherwise it's checked by hand
  const fm = /^(true|1)$/i.test(f.IsAssociated || '') ? true : /^(false|0)$/i.test(f.IsAssociated || '') ? false : null;
  const locks = [];
  if (fm === true) locks.push({ id: 'findmy', title: 'Find My is on (Activation Lock)', detail: 'The customer turns it off: Settings › their name › Find My' });
  return {
    ok: true,
    usb: true,
    brand: 'Apple',
    name,
    model: [type, i.ModelNumber && i.RegionInfo ? i.ModelNumber + i.RegionInfo : i.ModelNumber].filter(Boolean).join(' · '),
    ios: i.ProductVersion || '',
    storage: total ? soldSize(total) : '',
    imei: i.InternationalMobileEquipmentIdentity || '',
    hwSerial: i.SerialNumber || udid,
    deviceName: i.DeviceName || '',
    activation: i.ActivationState || '',
    findMy: fm,
    battery: {
      level: Number(b.BatteryCurrentCapacity || 0),
      charging: /true/i.test(b.BatteryIsCharging || ''),
      cycles,
      healthPct,
      health: healthPct == null ? 'Unknown' : healthPct >= 80 ? 'Good' : 'Service'
    },
    locks,
    features: { face: !/SE|8|7|6s/.test(name), fingerprint: /SE|8|7|6s/.test(name) },
    sim: i.SIMStatus === 'kCTSIMSupportSIMStatusReady' ? 'SIM in' : ''
  };
}

const idFor = (udid) => 'iphone-' + String(udid).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40);

module.exports = { list, trust, read, idFor, MODELS, haveTools };
