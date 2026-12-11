// Linking over the internet with the hub's code (when the laptop and the hub aren't on the same
// network, e.g. the hub is on the office cable and laptops are on a different Wi-Fi).
//
//  - The hub shows an 8-character code, e.g. K7P4-9XQ2. Typing it on a laptop (or scanning the
//    hub's QR code on an iPhone) links them.
//  - Messages go through ntfy.sh, a free public relay: the laptop posts, the hub is listening.
//  - Everything is locked with the code first (AES-256-GCM, key made from the code), and the
//    relay's channel name is also made from the code. The relay only ever sees scrambled data.
//  - The relay keeps messages for 12 hours, so a report sent while the hub was off arrives
//    when it's back on. The USB stick is still the backup.
//
// No Wi-Fi or network settings are touched on any machine.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const RELAY = (process.env.PTS_RELAY || 'https://ntfy.sh').replace(/\/$/, '');
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0/O, 1/I/L
const SMALL = 3500; // bigger than this goes as a file (the relay's message limit is 4096)

const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
const isCode = (c) => cleanCode(c).length === 8 && [...cleanCode(c)].every((ch) => ALPHABET.includes(ch));
const showCode = (c) => `${cleanCode(c).slice(0, 4)}-${cleanCode(c).slice(4)}`;

function newCode() {
  const bytes = crypto.randomBytes(8);
  return [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
}

// Same maths as the phone page (WebCrypto), so iPhones can join too
function keys(code) {
  const c = cleanCode(code);
  return {
    topic: 'pts' + crypto.createHash('sha256').update('pts-topic:' + c).digest('hex').slice(0, 32),
    key: crypto.pbkdf2Sync(c, 'pts-relay-v1', 100000, 32, 'sha256')
  };
}
function seal(key, obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final(), c.getAuthTag()]);
  return Buffer.concat([iv, body]).toString('base64');
}
function open(key, text) {
  try {
    const buf = Buffer.from(String(text).trim(), 'base64');
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(buf.length - 16);
    const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
    d.setAuthTag(tag);
    return JSON.parse(Buffer.concat([d.update(buf.subarray(12, buf.length - 16)), d.final()]).toString('utf8'));
  } catch { return null; } // not ours / wrong code
}

// One channel, both directions. `me` tells our own messages apart.
function channel(code, { onMessage, onState = () => {}, since = 'all', saveSince = () => {}, log = () => {} }) {
  const { topic, key } = keys(code);
  const me = crypto.randomBytes(6).toString('hex');
  let stopped = false;
  let ctrl = null;
  let cursor = since;
  let up = false;
  const setUp = (v) => { if (v !== up) { up = v; onState(v); } };

  async function handle(line) {
    let m; try { m = JSON.parse(line); } catch { return; }
    if (m.event !== 'message') return;
    cursor = m.id; saveSince(m.id);
    let text = m.message;
    if (m.attachment && m.attachment.url) {
      try { const r = await fetch(m.attachment.url); text = await r.text(); } catch (e) { log('relay file', e.message); return; }
    }
    const msg = open(key, text);
    if (!msg || msg.from === me) return;
    try { await onMessage(msg); } catch (e) { log('relay handle', e.message); }
  }

  (async function listen() {
    let wait = 1000;
    while (!stopped) {
      try {
        ctrl = new AbortController();
        const r = await fetch(`${RELAY}/${topic}/json?since=${encodeURIComponent(cursor)}`, { signal: ctrl.signal });
        if (!r.ok || !r.body) throw new Error('relay ' + r.status);
        setUp(true); wait = 1000;
        const reader = r.body.getReader();
        const dec = new TextDecoder();
        let buf = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (line.trim()) await handle(line); }
        }
      } catch (e) { if (!stopped) log('relay listen', e.message); }
      setUp(false);
      if (stopped) break;
      await new Promise((r) => setTimeout(r, wait));
      wait = Math.min(30000, wait * 2);
    }
  }());

  // keep = false: live-only things (progress) aren't stored by the relay
  async function send(obj, { keep = true } = {}) {
    const body = seal(key, { ...obj, from: me });
    const headers = { 'Content-Type': 'text/plain' };
    if (!keep) headers.Cache = 'no';
    if (body.length > SMALL) headers.Filename = 'pts.bin';
    try {
      const r = await fetch(`${RELAY}/${topic}`, { method: body.length > SMALL ? 'PUT' : 'POST', headers, body });
      return r.ok;
    } catch (e) { log('relay send', e.message); return false; }
  }

  return { send, me, topic, isUp: () => up, stop: () => { stopped = true; try { ctrl && ctrl.abort(); } catch { /* done */ } } };
}

// ---- Hub: its code, kept between runs ----------------------------------------------------

function hubCode(dataDir) {
  const file = path.join(dataDir, 'hub-code.json');
  try { const s = JSON.parse(fs.readFileSync(file, 'utf8')); if (isCode(s.code)) return s; } catch { /* first time */ }
  const s = { code: newCode(), since: '12h' };
  try { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(file, JSON.stringify(s), 'utf8'); } catch { /* read-only */ }
  return s;
}
function saveHubSince(dataDir, since) {
  const file = path.join(dataDir, 'hub-code.json');
  try { const s = JSON.parse(fs.readFileSync(file, 'utf8')); s.since = since; fs.writeFileSync(file, JSON.stringify(s), 'utf8'); } catch { /* fine */ }
}
function newHubCode(dataDir) {
  const s = { code: newCode(), since: '12h' };
  fs.writeFileSync(path.join(dataDir, 'hub-code.json'), JSON.stringify(s), 'utf8');
  return s;
}

// The code is left on USB sticks that already carry Pass the Specs (next to the app or its
// report folder, nowhere else), so a laptop run from the stick links without typing.
function leaveCodeOnSticks(code, roots) {
  let n = 0;
  for (const root of roots) {
    // The stick's top, and two folders down ("App files", or the stick unzipped into a folder)
    const places = [root];
    const sub = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((x) => x.isDirectory() && !x.name.startsWith('.')).map((x) => path.join(d, x.name)); } catch { return []; } };
    for (const d of sub(root)) { places.push(d); places.push(...sub(d)); }
    for (const dir of places) {
      // Only where the app keeps its files: its waiting folder, or next to the Windows app
      // (never the top of a new-layout stick, which only holds the start files)
      const ours = ['pts-for-hub', 'Pass the Specs.exe', 'PassTheSpecs.exe'].some((f) => { try { return fs.existsSync(path.join(dir, f)); } catch { return false; } });
      if (!ours) continue;
      try {
        const file = path.join(dir, 'pts-for-hub', 'hub-code.txt');
        let same = false; try { same = fs.readFileSync(file, 'utf8').trim() === showCode(code); } catch { /* new */ }
        if (!same) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, showCode(code), 'utf8'); n += 1; }
      } catch { /* read-only stick */ }
    }
  }
  return n;
}
function codeOnStick(stickDir) {
  try { const c = fs.readFileSync(path.join(stickDir, 'pts-for-hub', 'hub-code.txt'), 'utf8'); return isCode(c) ? cleanCode(c) : ''; } catch { return ''; }
}

module.exports = { channel, keys, seal, open, hubCode, saveHubSince, newHubCode, leaveCodeOnSticks, codeOnStick, cleanCode, isCode, showCode, newCode, RELAY };
