// Phone tester (Hub only). Android over USB with Google's adb tool, which ships with the Hub.
//
// How it works:
//  - The hub watches for phones on USB. A phone with USB debugging on shows up; the first time,
//    the phone asks "Allow USB debugging?" and the hub waits for that.
//  - It reads the phone's details over USB: model, storage, battery, accounts and locks.
//  - The test screens are a web page the hub serves (phone-web/index.html). The hub links the phone
//    to it over the same USB cable (adb reverse) and opens it in the phone's browser. On the phone
//    it counts as "localhost", so the camera, microphone and motion sensors work.
//  - The hub is in charge of which step is showing. PASS / FAIL / SKIP on either the phone or the PC
//    moves both on. Things a web page can't see (volume / power buttons, the call, fingerprint
//    setup, light level, accounts) are read over USB.
//
// iPhones: no cable needed. The tester scans the QR code on the hub; Safari opens the same test
// page from the web (GitHub Pages, proper https so the camera and mic are allowed) and talks
// to the hub over the internet, locked with the hub's code (relay.js). Things only USB could
// read on Android (buttons, light level, accounts) are PASS / FAIL by the tester on iPhone.
//
// Nothing is installed on the phone, and nothing on it is changed apart from what each step says
// (e.g. turning USB debugging off at the end, when the tester presses that button).

const { spawn, execFile } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');

const WEB_PORT = 47802;
const iphone = require('./iphone');

// ---- adb ------------------------------------------------------------------------

function adbPath() {
  const exe = process.platform === 'win32' ? 'adb.exe' : 'adb';
  const places = [
    process.resourcesPath && path.join(process.resourcesPath, 'phone', 'platform-tools', exe),
    path.join(__dirname, '..', 'vendor', 'phone', 'platform-tools', exe)
  ].filter(Boolean);
  return places.find((p) => { try { return fs.existsSync(p); } catch { return false; } }) || exe; // last resort: adb on the PATH
}

function adb(args, { serial, timeout = 15000, binary = false } = {}) {
  return new Promise((resolve) => {
    const full = serial ? ['-s', serial, ...args] : args;
    execFile(adbPath(), full, { timeout, windowsHide: true, encoding: binary ? 'buffer' : 'utf8', maxBuffer: 32 * 1024 * 1024 }, (err, stdout, stderr) => {
      resolve({ ok: !err, out: stdout || (binary ? Buffer.alloc(0) : ''), err: String(stderr || (err && err.message) || '') });
    });
  });
}
// The first value of each recent event for sensors whose name matches, oldest first. The dump
// lists sensors as a header line ("... Proximity Sensor ... last 10 events") then one event per line.
function sensorEvents(dump, name) {
  const vals = []; let on = false;
  for (const line of String(dump).split('\n')) {
    if (/last \d+ events|events:\s*$/i.test(line)) { on = name.test(line); continue; }
    if (!on) continue;
    const m = line.match(/^\s*\d+\s*\(.*?\)\s*(-?[\d.]+)/) || line.match(/^\s*\d+\)?\s+.*?\b(?:wall|ts)=[^)]*\)\s*(-?[\d.]+)/);
    if (m) vals.push(Number(m[1])); else if (line.trim() && !/^\s*\d/.test(line)) on = false;
  }
  return vals;
}
const sh = (serial, cmd, timeout) => adb(['shell', cmd], { serial, timeout }).then((r) => (r.ok ? String(r.out).trim() : ''));

// ---- Reading the phone ----------------------------------------------------------

function parseProps(text) {
  const out = {};
  for (const line of String(text).split(/\r?\n/)) {
    const m = line.match(/^\[([^\]]+)\]: \[(.*)\]$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

// Storage sizes are sold in round numbers: 117 GB free-of-system -> 128GB
function marketingSize(bytes) {
  const gb = bytes / 1e9;
  for (const s of [8, 16, 32, 64, 128, 256, 512, 1024, 2048]) if (gb <= s * 1.02) return s >= 1024 ? `${s / 1024}TB` : `${s}GB`;
  return `${Math.round(gb)}GB`;
}

function kv(text, key) {
  const m = String(text).match(new RegExp('^\\s*' + key + ':\\s*(.+)$', 'mi'));
  return m ? m[1].trim() : '';
}

// The IMEI isn't freely readable on newer Android; this works on many phones, otherwise the
// tester reads it from the phone (dial *#06#).
async function readImei(serial) {
  for (const code of [1, 4]) {
    const out = await sh(serial, `service call iphonesubinfo ${code} s16 com.android.shell`, 5000);
    const digits = (out.match(/'([^']*)'/g) || []).map((s) => s.replace(/[^0-9]/g, '')).join('');
    if (/^\d{15}$/.test(digits)) return digits;
  }
  return '';
}

function enrolled(fpDump) {
  const m = String(fpDump).match(/"count":\s*(\d+)/) || String(fpDump).match(/prints=(\d+)/);
  return m ? Number(m[1]) : null;
}

async function readDetails(serial) {
  const props = parseProps(await sh(serial, 'getprop', 10000));
  const get = (k) => props[k] || '';
  const [deviceName, df, mem, battery, accounts, policy, su, features, wifi, bt, nfc, fp, imei] = await Promise.all([
    sh(serial, 'settings get global device_name'),
    sh(serial, 'df -k /data'),
    sh(serial, 'cat /proc/meminfo'),
    sh(serial, 'dumpsys battery'),
    sh(serial, 'dumpsys account'),
    sh(serial, 'dumpsys device_policy'),
    sh(serial, 'which su'),
    sh(serial, 'pm list features'),
    sh(serial, 'settings get global wifi_on'),
    sh(serial, 'settings get global bluetooth_on'),
    sh(serial, 'dumpsys nfc'),
    sh(serial, 'dumpsys fingerprint'),
    readImei(serial)
  ]);
  const has = (f) => new RegExp('feature:' + f.replace(/\./g, '\\.') + '(\\b|$)', 'm').test(features);

  // Storage: the whole flash chip, rounded to what it's sold as
  const dfLine = df.split(/\r?\n/).find((l) => /\/data/.test(l)) || '';
  const totalKb = Number((dfLine.trim().split(/\s+/)[1]) || 0);
  const ramKb = Number((mem.match(/MemTotal:\s+(\d+)/) || [])[1] || 0);

  // Accounts still signed in = Factory Reset Protection will lock it after a reset
  const acc = [];
  const accRe = /Account \{name=([^,]+), type=([^}]+)\}/g;
  let m;
  while ((m = accRe.exec(accounts))) acc.push({ name: m[1], type: m[2] });
  const google = acc.filter((a) => a.type === 'com.google');
  const samsung = acc.filter((a) => /osp\.app\.signin|samsung/i.test(a.type));
  const mdm = /Device Owner|Profile Owner/i.test(policy) && !/Device Owner:\s*none/i.test(policy) ? (policy.match(/admin=ComponentInfo\{([^/}]+)/) || [])[1] || 'a company' : '';
  const verified = get('ro.boot.verifiedbootstate'); // green = locked and genuine software
  const flashLocked = get('ro.boot.flash.locked');
  const rooted = !!su.trim();
  const bootloaderUnlocked = flashLocked === '0' || verified === 'orange';
  const knox = get('ro.boot.warranty_bit') === '1'; // Samsung: tripped by unofficial software

  const level = Number(kv(battery, 'level') || 0);
  const healthCode = Number(kv(battery, 'health') || 0); // 2 good, 3 overheat, 4 dead, 5 over-voltage, 7 cold
  const cycles = Number(kv(battery, 'cycle count')) || null; // Android 14+ on many phones
  const plugged = /USB powered: true|AC powered: true|Wireless powered: true/i.test(battery);

  const brand = get('ro.product.brand') || get('ro.product.manufacturer');
  const model = get('ro.product.model');
  const name = (deviceName && deviceName !== 'null' ? deviceName : '') || get('ro.product.marketname') || get('ro.product.vendor.marketname') || model;
  const simState = get('gsm.sim.state').split(',')[0];

  const locks = [];
  if (google.length) locks.push({ id: 'google', title: 'Google account signed in', detail: google.map((a) => a.name).join(', ') });
  if (samsung.length) locks.push({ id: 'samsung', title: 'Samsung account signed in', detail: samsung.map((a) => a.name).join(', ') });
  if (mdm) locks.push({ id: 'mdm', title: 'Managed by a company (MDM)', detail: mdm });
  if (rooted) locks.push({ id: 'root', title: 'Rooted', detail: 'su found' });
  if (bootloaderUnlocked) locks.push({ id: 'bootloader', title: 'Bootloader unlocked', detail: `boot state ${verified || 'unknown'}` });
  if (knox) locks.push({ id: 'knox', title: 'Knox tripped', detail: 'Unofficial software has been installed' });

  return {
    ok: true,
    serial,
    brand: brand ? brand[0].toUpperCase() + brand.slice(1) : '',
    model,
    name,
    android: get('ro.build.version.release'),
    storage: totalKb ? marketingSize(totalKb * 1024) : '',
    ram: ramKb ? `${[2, 3, 4, 6, 8, 12, 16, 18, 24].find((g) => g >= ramKb / 1024 / 1024 - 0.2) || Math.round(ramKb / 1024 / 1024)}GB` : '', // sold as the next size up
    imei,
    hwSerial: get('ro.serialno') || serial,
    sim: simState === 'READY' ? (get('gsm.sim.operator.alpha').split(',')[0] || 'SIM in') : simState === 'ABSENT' ? '' : simState,
    battery: { level, health: { 2: 'Good', 3: 'Overheating', 4: 'Dead', 5: 'Over-voltage', 7: 'Cold' }[healthCode] || 'Unknown', cycles, charging: plugged },
    locks,
    accounts: acc.length,
    features: {
      wifi: has('android.hardware.wifi'), wifiOn: wifi === '1',
      bluetooth: has('android.hardware.bluetooth'), bluetoothOn: bt === '1',
      nfc: has('android.hardware.nfc'), nfcOn: /mState=on|mState=3|state:\s*on/i.test(nfc),
      gps: has('android.hardware.location.gps'),
      fingerprint: has('android.hardware.fingerprint'), face: has('android.hardware.biometrics.face'),
      telephony: has('android.hardware.telephony'),
      fingerprintsEnrolled: enrolled(fp)
    },
    parts: null // not reported over USB on Android: shown as "Not reported"
  };
}

// ---- Phones on USB ----------------------------------------------------------------

function startPhones({ resultsDir, emit, relaySend = () => Promise.resolve(false), log = () => {} }) {
  const phones = new Map(); // serial -> { serial, state, details, step, buttons:Set, listeners:Set<res> } (+ remote: iPhone)
  const listChanged = () => emit('pts:phones', [...phones.values()].map(publicPhone));
  const publicPhone = (p) => ({ serial: p.serial, state: p.state, usbModel: p.usbModel, details: p.details || null, opened: !!p.opened, kind: p.remote ? 'ios' : 'android', usb: !!p.usb, online: p.remote ? !!p.usb || Date.now() - (p.seen || 0) < 90000 : true, trust: p.trust || '' });

  // A photo or answer from a phone's page (USB page or iPhone over the internet)
  function fromPage(serial, body) {
    if (body.type === 'photo' && body.dataUrl) {
      const dir = path.join(resultsDir, 'photos');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `${serial.replace(/\W/g, '')}-${Date.now()}-${String(body.lens || 'cam').replace(/\W/g, '')}.jpg`);
      fs.writeFileSync(file, Buffer.from(String(body.dataUrl).split(',')[1] || '', 'base64'));
      emit('pts:phone-event', { serial, type: 'photo', lens: body.lens, file, dataUrl: body.dataUrl });
    } else {
      emit('pts:phone-event', { serial, ...body });
    }
  }

  // iPhones over the internet
  const aliases = new Map(); // page id -> the USB iPhone it belongs to (general QR scanned instead of that phone's own)
  function fromRelay(msg) {
    const pageId = String(msg.id || '').replace(/[^\w-]/g, '').slice(0, 48);
    if (!pageId || !/^iphone-/.test(pageId)) return;
    let id = aliases.get(pageId) || pageId;
    if (msg.t === 'phone-hello' && !phones.has(id)) {
      const waiting = [...phones.values()].filter((x) => x.usb && !x.opened && x.state === 'device');
      if (waiting.length === 1) { id = waiting[0].serial; aliases.set(pageId, id); waiting[0].pageId = pageId; }
    }
    if (msg.t === 'phone-hello') {
      const p = phones.get(id) || { serial: id, listeners: new Set(), buttons: new Set(), remote: true };
      const fresh = !phones.has(id);
      Object.assign(p, { state: 'device', peer: msg.from, seen: Date.now(), opened: true });
      // Plugged in too? The details read over USB are exact: keep those, only add what the page knows
      p.details = p.usbDetails ? { ...p.usbDetails, ios: p.usbDetails.ios || (msg.details && msg.details.ios) } : { ...(msg.details || {}), ...(p.edited || {}), ok: true, serial: id, hwSerial: (p.edited && p.edited.hwSerial) || id, locks: [], features: (msg.details && msg.details.features) || {} };
      phones.set(id, p);
      listChanged();
      tell(id, { type: 'hello', details: p.details, step: p.step || null });
      if (fresh) log('iPhone linked', id);
    } else if (msg.t === 'phone-bye') {
      // Safari closed the page: gone straight away (unless it's still plugged in)
      const p = phones.get(id);
      if (p && !p.usb) { phones.delete(id); emit('pts:phone-gone', { serial: id }); listChanged(); }
      else if (p) { p.opened = false; listChanged(); }
    } else if (msg.t === 'phone-ping') {
      const p = phones.get(id); if (p) { p.seen = Date.now(); p.peer = msg.from; }
    } else if (msg.t === 'phone-send') {
      const p = phones.get(id); if (!p) return;
      p.seen = Date.now();
      fromPage(id, msg.body || {});
    }
  }
  // A phone page that's gone quiet for 30 seconds is treated as gone (its answers are kept, like an
  // unplugged phone, so scanning again carries on). Still plugged in: only the page is marked closed.
  setInterval(() => {
    for (const [id, p] of phones) {
      if (!p.remote || !p.opened || Date.now() - (p.seen || 0) <= 30000) continue;
      if (!p.usb) { phones.delete(id); emit('pts:phone-gone', { serial: id }); } else p.opened = false;
      listChanged();
    }
  }, 5000);

  // adb sees phones as "device" (ready), "unauthorized" (waiting for Allow) or "offline"
  async function poll() {
    const r = await adb(['devices', '-l'], { timeout: 8000 });
    if (!r.ok) { if (!poll.warned) { log('adb not available:', r.err); poll.warned = true; emit('pts:phones-error', 'The phone tools didn’t start. Reinstall the Hub, or check antivirus isn’t blocking adb.'); } return; }
    poll.warned = false;
    const seen = new Set();
    for (const line of String(r.out).split(/\r?\n/).slice(1)) {
      const m = line.trim().match(/^(\S+)\s+(device|unauthorized|offline|authorizing)\b(.*)$/);
      if (!m) continue;
      const [, serial, state, rest] = m;
      seen.add(serial);
      const usbModel = ((rest.match(/model:(\S+)/) || [])[1] || '').replace(/_/g, ' ');
      const p = phones.get(serial) || { serial, listeners: new Set(), buttons: new Set() };
      const was = p.state;
      Object.assign(p, { state, usbModel });
      phones.set(serial, p);
      if (state === 'device' && (was !== 'device' || !p.details)) {
        p.details = null;
        listChanged();
        readDetails(serial).then((d) => { p.details = d; listChanged(); }).catch((e) => log('phone details', e.message));
      } else if (was !== state) listChanged();
    }
    for (const [serial, p] of phones) {
      if (!seen.has(serial) && !p.remote) {
        stopButtons(p);
        phones.delete(serial);
        emit('pts:phone-gone', { serial });
        listChanged();
      }
    }
  }
  poll();
  const timer = setInterval(poll, 2000);

  // ---- iPhones on USB (exact details; the test page opens from the QR code) ----
  let iphoneState = { tools: iphone.haveTools(), driver: null };
  let iphoneBusy = false;
  async function pollIphones() {
    if (iphoneBusy) return;
    iphoneBusy = true;
    try {
      const l = await iphone.list();
      if (l.driver === false && iphoneState.driver !== false) log('iphone driver', l.error || 'not answering');
      iphoneState = { tools: l.tools, driver: l.driver, error: l.error || '' };
      const seen = new Set();
      for (const udid of l.udids) {
        const id = iphone.idFor(udid);
        seen.add(id);
        const p = phones.get(id) || { serial: id, listeners: new Set(), buttons: new Set(), remote: true, seen: 0 };
        const fresh = !phones.has(id);
        p.udid = udid; p.usb = true;
        phones.set(id, p);
        if (!p.usbDetails) {
          const t = await iphone.trust(udid);
          if (t !== 'paired') {
            if (p.state !== 'unauthorized' || p.trust !== t || fresh) { p.state = 'unauthorized'; p.trust = t; p.usbModel = 'iPhone'; listChanged(); }
            continue;
          }
          const d = await iphone.read(udid);
          if (d) {
            p.usbDetails = { ...d, serial: id };
            p.details = { ...p.usbDetails, ios: d.ios || (p.details && p.details.ios) };
            p.state = 'device'; p.trust = '';
            listChanged();
          }
        } else if (fresh) listChanged();
      }
      // Unplugged: forgotten unless its test page is still linked over the internet
      for (const [id, p] of phones) {
        if (p.usb && !seen.has(id)) {
          p.usb = false;
          if (!p.opened) { phones.delete(id); emit('pts:phone-gone', { serial: id }); }
          listChanged();
        }
      }
    } catch (e) { log('iphone', e.message); }
    iphoneBusy = false;
  }
  if (process.platform === 'win32' || iphone.haveTools()) { pollIphones(); setInterval(pollIphones, 2500); }

  // ---- The test page the phone shows ----
  const web = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const serial = url.searchParams.get('s') || '';
    const p = phones.get(serial);
    const json = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
    try {
      if (url.pathname === '/phone/' || url.pathname === '/phone/index.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end(fs.readFileSync(path.join(__dirname, 'phone-web', 'index.html')));
      }
      if (url.pathname === '/phone/events') {
        // The phone listens here for "show step X" and button presses
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        res.write(': hi\n\n');
        if (!p) { res.write(`data: ${JSON.stringify({ type: 'unknown' })}\n\n`); return undefined; }
        p.listeners.add(res);
        p.opened = true;
        listChanged();
        res.write(`data: ${JSON.stringify({ type: 'hello', details: p.details, step: p.step || null })}\n\n`);
        const ping = setInterval(() => res.write(': ping\n\n'), 15000);
        req.on('close', () => { clearInterval(ping); p.listeners.delete(res); });
        return undefined;
      }
      if (req.method === 'POST' && url.pathname === '/phone/send') {
        fromPage(serial, await readJson(req));
        return json(200, { ok: true });
      }
      return json(404, { ok: false });
    } catch (err) {
      log('phone web', err.message);
      return json(400, { ok: false });
    }
  });
  web.on('error', (err) => log('phone web server', err.message));
  web.listen(WEB_PORT, '0.0.0.0');

  const tell = (serial, msg) => {
    const p = phones.get(serial);
    if (!p) return false;
    if (p.remote) { relaySend({ t: 'phone', to: p.peer, id: p.pageId || serial, msg }, { keep: false }); return true; }
    for (const res of p.listeners) res.write(`data: ${JSON.stringify(msg)}\n\n`);
    return p.listeners.size > 0;
  };

  // ---- Buttons: read straight from the phone's input events ----
  function startButtons(p) {
    if (p.getevent) return;
    const child = spawn(adbPath(), ['-s', p.serial, 'shell', 'getevent', '-lq'], { windowsHide: true });
    p.getevent = child;
    let buf = '';
    child.stdout.on('data', (d) => {
      buf += d.toString();
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      for (const line of lines) {
        const m = line.match(/EV_KEY\s+(\S+)\s+DOWN/);
        if (!m) continue;
        const key = { KEY_VOLUMEUP: 'volup', KEY_VOLUMEDOWN: 'voldown', KEY_POWER: 'power', KEY_WINK: 'bixby', KEY_HOMEPAGE: 'home', KEY_BACK: 'back', KEY_APPSELECT: 'recent' }[m[1]] || m[1].toLowerCase();
        emit('pts:phone-event', { serial: p.serial, type: 'key', key });
        tell(p.serial, { type: 'key', key });
      }
    });
    child.on('exit', () => { p.getevent = null; });
  }
  function stopButtons(p) { if (p && p.getevent) { try { p.getevent.kill(); } catch { /* gone */ } p.getevent = null; } }

  // ---- Actions the PC asks for ----
  async function action(serial, what, arg) {
    const p = phones.get(serial);
    if (!p) return { ok: false, error: 'Phone not connected' };
    if (p.remote) {
      // iPhone: no cable, so only what the page itself does
      switch (what) {
        case 'goto': p.step = arg; tell(serial, { type: 'goto', step: arg }); return { ok: true };
        case 'answer': tell(serial, { type: 'answered', step: arg }); return { ok: true };
        case 'tell': tell(serial, arg); return { ok: true };
        case 'details': case 'locks': {
          if (p.usb && p.udid) { const d = await iphone.read(p.udid); if (d) { p.usbDetails = { ...d, serial: serial }; p.details = { ...p.usbDetails }; listChanged(); } }
          return { ok: true, details: p.details };
        }
        case 'edit': p.edited = { ...(p.edited || {}), ...(arg || {}) }; p.details = { ...p.details, ...p.edited }; listChanged(); return { ok: true, details: p.details };
        case 'forget': phones.delete(serial); emit('pts:phone-gone', { serial }); listChanged(); return { ok: true };
        case 'open': case 'back': case 'hangup': case 'call': case 'fingerprint': case 'devOff': return { ok: true };
        default: return { ok: false, manual: true };
      }
    }
    switch (what) {
      case 'details': p.details = await readDetails(serial); listChanged(); return { ok: true, details: p.details };
      case 'open': {
        // Link the phone to the hub over USB, then open the test page in its browser
        await adb(['reverse', `tcp:${WEB_PORT}`, `tcp:${WEB_PORT}`], { serial });
        const url = `http://localhost:${WEB_PORT}/phone/?s=${encodeURIComponent(serial)}`;
        await sh(serial, 'input keyevent KEYCODE_WAKEUP');
        let r = await sh(serial, `am start -a android.intent.action.VIEW -d '${url}' -p com.android.chrome`);
        if (!r || /Error|not found/i.test(r)) r = await sh(serial, `am start -a android.intent.action.VIEW -d '${url}'`);
        return { ok: true };
      }
      case 'goto': p.step = arg; if (arg === 'buttons') startButtons(p); else stopButtons(p); tell(serial, { type: 'goto', step: arg }); return { ok: true };
      case 'answer': tell(serial, { type: 'answered', step: arg }); return { ok: true };
      case 'screen': {
        // A picture of the phone's screen for the PC's live view
        const r = await adb(['exec-out', 'screencap', '-p'], { serial, binary: true, timeout: 8000 });
        return r.ok && r.out.length > 1000 ? { ok: true, dataUrl: 'data:image/png;base64,' + r.out.toString('base64') } : { ok: false };
      }
      case 'lux': {
        // The light sensor only reports while something is using it, so Auto-Brightness is switched on
        // for this step (and put back as it was afterwards: see 'luxDone')
        if (p.brightMode == null) {
          p.brightMode = (await sh(serial, 'settings get system screen_brightness_mode', 4000)) || '';
          if (p.brightMode === '0') await sh(serial, 'settings put system screen_brightness_mode 1', 4000);
        }
        const out = await sh(serial, 'dumpsys display', 6000);
        const m = out.match(/mAmbientLux=([\d.]+)/) || out.match(/mLastObservedLux=([\d.]+)/) || out.match(/ambient lux[^\d]*([\d.]+)/i);
        let lux = m ? Number(m[1]) : null;
        if (lux == null) { const ev = sensorEvents(await sh(serial, 'dumpsys sensorservice', 6000), /light|als\b|ambient/i); if (ev.length) lux = ev[ev.length - 1]; }
        return { ok: true, lux: lux == null ? null : Math.round(lux) };
      }
      case 'luxDone': {
        if (p.brightMode === '0') await sh(serial, 'settings put system screen_brightness_mode 0', 4000);
        p.brightMode = null; return { ok: true };
      }
      case 'prox': {
        // Only reports during a call (the phone turns it on to blank the screen against your ear)
        const ev = sensorEvents(await sh(serial, 'dumpsys sensorservice', 6000), /proximity|prox\b/i);
        if (!ev.length) return { ok: true, near: null };
        const far = Math.max(...ev);
        return { ok: true, near: ev.some((v) => v < far), now: ev[ev.length - 1] < far ? 'covered' : 'clear' };
      }
      case 'call': await sh(serial, 'am start -a android.intent.action.CALL -d tel:123'); return { ok: true };
      case 'callState': {
        const out = await sh(serial, 'dumpsys telephony.registry', 6000);
        const st = (out.match(/mCallState=(\d)/) || [])[1];
        return { ok: true, state: st === '2' ? 'connected' : st === '1' ? 'ringing' : 'idle' };
      }
      case 'hangup': await sh(serial, 'input keyevent KEYCODE_ENDCALL'); await action(serial, 'open'); return { ok: true };
      case 'fingerprint': {
        let out = await sh(serial, 'am start -a android.settings.BIOMETRIC_ENROLL');
        if (!out || /Error/i.test(out)) out = await sh(serial, 'am start -a android.settings.FINGERPRINT_ENROLL');
        if (!out || /Error/i.test(out)) await sh(serial, 'am start -a android.settings.SECURITY_SETTINGS');
        return { ok: true };
      }
      case 'back': await action(serial, 'open'); return { ok: true };
      case 'tell': tell(serial, arg); return { ok: true };
      case 'fpCount': return { ok: true, count: enrolled(await sh(serial, 'dumpsys fingerprint', 6000)) };
      case 'locks': { const d = await readDetails(serial); p.details = d; listChanged(); return { ok: true, details: d }; }
      case 'devOff': {
        // Last thing before unplugging: turns off developer options and USB debugging (the link drops after this)
        await sh(serial, 'settings put global development_settings_enabled 0');
        await sh(serial, 'settings put global adb_enabled 0');
        return { ok: true };
      }
      default: return { ok: false, error: 'Unknown action' };
    }
  }

  return { list: () => [...phones.values()].map(publicPhone), action, fromRelay, iphoneStatus: () => iphoneState, stop: () => { clearInterval(timer); web.close(); for (const p of phones.values()) stopButtons(p); } };
}

function readJson(req, limit = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

module.exports = { startPhones, readDetails, parseProps, marketingSize, WEB_PORT };
