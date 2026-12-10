// The link between the two apps.
//
// Hub (the main PC):  listens on the shop network. Laptops running Pass the Specs find it by
//                     themselves, send their progress while they're being tested, and send the
//                     finished report. Everything tested ends up in the hub's results folder.
// Pass the Specs:     looks for the hub when it starts. Can't find it (some Wi-Fi blocks devices
//                     talking to each other)? You can type the hub's code, and the report also
//                     waits on the USB stick: the hub imports it when the stick is plugged in there.
//
// Only plain JSON over the local network, port 47800 (and 47801 to find each other).

const dgram = require('dgram');
const http = require('http');
const os = require('os');
const fs = require('fs');
const path = require('path');

const PORT = 47800;
const FIND = 47801;
const ASK = 'PTS-HUB?';
const STICK_FOLDER = 'pts-for-hub';

// ---- Shared -----------------------------------------------------------------

function localNets() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const n of list || []) {
      if (n.family !== 'IPv4' && n.family !== 4) continue;
      if (n.internal) continue;
      const ip = n.address.split('.').map(Number);
      const mask = String(n.netmask || '255.255.255.0').split('.').map(Number);
      const bcast = ip.map((b, i) => (b | (~mask[i] & 255))).join('.');
      out.push({ address: n.address, broadcast: bcast });
    }
  }
  return out;
}

// The hub's short code: the last number of its address on the shop network (e.g. 192.168.1.20 -> 20)
function hubCode() {
  const n = localNets()[0];
  return n ? { code: n.address.split('.').pop(), address: n.address } : { code: '', address: '' };
}

const safeId = (id) => String(id || '').replace(/[^a-z0-9_.-]+/gi, '_').slice(0, 100) || 'test-' + Date.now();

function saveResult(dir, record) {
  fs.mkdirSync(dir, { recursive: true });
  const rec = { ...record, id: safeId(record.id), savedAt: Date.now() };
  fs.writeFileSync(path.join(dir, rec.id + '.json'), JSON.stringify(rec, null, 1), 'utf8');
  return rec;
}

function listResults(dir) {
  try {
    return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => {
      try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return null; }
    }).filter(Boolean).sort((a, b) => (b.finishedAt || b.savedAt || 0) - (a.finishedAt || a.savedAt || 0));
  } catch {
    return [];
  }
}

function readBody(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

function request(address, port, method, route, body, timeout = 3000) {
  return new Promise((resolve) => {
    const data = body ? Buffer.from(JSON.stringify(body)) : null;
    const req = http.request({ host: address, port, method, path: route, timeout, headers: data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {} }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => { try { resolve({ ok: res.statusCode === 200, data: JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') }); } catch { resolve({ ok: false }); } });
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve({ ok: false }));
    if (data) req.write(data);
    req.end();
  });
}

// ---- Hub ----------------------------------------------------------------------

function startHub({ resultsDir, name, version, onLinked, onResult, log = () => {} }) {
  const machines = new Map(); // laptops being tested, by test id
  const list = () => [...machines.values()].sort((a, b) => b.seen - a.seen);
  const changed = () => onLinked(list());

  const server = http.createServer(async (req, res) => {
    const reply = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
    try {
      if (req.method === 'GET' && req.url === '/pts/hello') return reply(200, { app: 'pts-hub', name, version });
      if (req.method === 'POST' && req.url === '/pts/progress') {
        const b = await readBody(req, 64 * 1024);
        machines.set(safeId(b.id), { ...b, id: safeId(b.id), from: req.socket.remoteAddress, seen: Date.now() });
        changed();
        return reply(200, { ok: true });
      }
      if (req.method === 'POST' && req.url === '/pts/report') {
        const b = await readBody(req);
        const rec = saveResult(resultsDir, { ...b, source: b.source || 'laptop' });
        const m = machines.get(rec.id);
        machines.set(rec.id, { ...(m || {}), id: rec.id, machine: rec.title || rec.device, tester: rec.tester, verdict: rec.verdict, done: true, seen: Date.now() });
        changed();
        onResult(rec);
        return reply(200, { ok: true, id: rec.id });
      }
      return reply(404, { ok: false });
    } catch (err) {
      log('hub request', err.message);
      return reply(400, { ok: false });
    }
  });
  server.on('error', (err) => log('hub server', err.message));
  server.listen(PORT, '0.0.0.0');

  // Laptops shout "PTS-HUB?" on the network; the hub answers with its port and name
  const udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  udp.on('message', (msg, rinfo) => {
    if (String(msg) !== ASK) return;
    const out = Buffer.from('PTS-HUB ' + JSON.stringify({ port: PORT, name }));
    udp.send(out, rinfo.port, rinfo.address);
  });
  udp.on('error', (err) => log('hub udp', err.message));
  udp.bind(FIND);

  // Forget laptops that went quiet a while ago (finished ones stay for the day)
  setInterval(() => {
    const now = Date.now();
    for (const [id, m] of machines) {
      if ((!m.done && now - m.seen > 30 * 60 * 1000) || (m.done && new Date(m.seen).toDateString() !== new Date().toDateString())) machines.delete(id);
    }
    changed();
  }, 60 * 1000);

  return { list, stop: () => { server.close(); udp.close(); } };
}

// Reports that waited on a USB stick: the hub looks for a "pts-for-hub" folder on any stick
// plugged into it (at the top, or one folder down next to the app), imports them and moves
// them into "sent".
function importFromSticks(resultsDir, onResult, only) {
  const roots = only ? [...only] : [];
  if (only) { /* given (tests) */ } else if (process.platform === 'win32') {
    for (const l of 'DEFGHIJKLMNOPQRSTUVWXYZ') { const r = l + ':\\'; try { if (fs.existsSync(r)) roots.push(r); } catch { /* not ready */ } }
  } else if (process.platform === 'darwin') {
    try { for (const v of fs.readdirSync('/Volumes')) roots.push(path.join('/Volumes', v)); } catch { /* none */ }
  }
  let count = 0;
  for (const root of roots) {
    const places = [path.join(root, STICK_FOLDER)];
    try { for (const d of fs.readdirSync(root, { withFileTypes: true })) if (d.isDirectory()) places.push(path.join(root, d.name, STICK_FOLDER)); } catch { /* unreadable */ }
    for (const dir of places) {
      let files = [];
      try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')); } catch { continue; }
      for (const f of files) {
        try {
          const rec = saveResult(resultsDir, { ...JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), source: 'usb stick' });
          fs.mkdirSync(path.join(dir, 'sent'), { recursive: true });
          fs.renameSync(path.join(dir, f), path.join(dir, 'sent', f));
          onResult(rec);
          count += 1;
        } catch { /* leave it for next time */ }
      }
    }
  }
  return count;
}

// ---- Pass the Specs (laptop) ----------------------------------------------------

function startMachine({ stickDir, onStatus, log = () => {} }) {
  let hub = null; // { address, port, name }
  let status = 'searching';
  const started = Date.now();
  const set = (s) => { status = s; onStatus({ status, hub }); };

  const udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  udp.on('message', (msg, rinfo) => {
    const m = String(msg).match(/^PTS-HUB (.*)$/);
    if (!m || hub) return;
    try {
      const info = JSON.parse(m[1]);
      hub = { address: rinfo.address, port: info.port || PORT, name: info.name || 'Hub' };
      set('linked');
    } catch { /* not ours */ }
  });
  udp.on('error', (err) => log('link udp', err.message));
  udp.bind(() => { try { udp.setBroadcast(true); } catch { /* ignore */ } });

  const shout = () => {
    if (hub) return;
    const msg = Buffer.from(ASK);
    const targets = new Set(['255.255.255.255', ...localNets().map((n) => n.broadcast)]);
    for (const t of targets) udp.send(msg, FIND, t, () => {});
    if (status === 'searching' && Date.now() - started > 15000) set('not-found');
  };
  shout();
  const timer = setInterval(shout, 4000);

  // Still linked? Check now and then; if the hub went away, start looking again
  setInterval(async () => {
    if (!hub) return;
    const r = await request(hub.address, hub.port, 'GET', '/pts/hello');
    if (!r.ok) { hub = null; set('searching'); }
  }, 20000);

  // The hub's code typed by hand: the last number of its address, or the whole address
  async function useCode(code) {
    const c = String(code || '').trim();
    const tries = /^\d{1,3}(\.\d{1,3}){3}$/.test(c) ? [c] : /^\d{1,3}$/.test(c) ? localNets().map((n) => n.address.split('.').slice(0, 3).concat(c).join('.')) : [];
    for (const address of tries) {
      const r = await request(address, PORT, 'GET', '/pts/hello', null, 2500);
      if (r.ok && r.data && r.data.app === 'pts-hub') { hub = { address, port: PORT, name: r.data.name || 'Hub' }; set('linked'); return { ok: true, hub }; }
    }
    return { ok: false };
  }

  // Progress goes to the hub if it's there; the finished report also waits on the USB stick if not
  async function send(kind, payload) {
    if (hub) {
      const r = await request(hub.address, hub.port, 'POST', kind === 'report' ? '/pts/report' : '/pts/progress', payload, kind === 'report' ? 10000 : 3000);
      if (r.ok) {
        if (kind === 'report') { try { fs.unlinkSync(path.join(stickDir, STICK_FOLDER, safeId(payload.id) + '.json')); } catch { /* wasn't waiting */ } }
        return { ok: true, sent: true, hub: hub.name };
      }
    }
    if (kind !== 'report') return { ok: false };
    try {
      const dir = path.join(stickDir, STICK_FOLDER);
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, safeId(payload.id) + '.json');
      fs.writeFileSync(file, JSON.stringify(payload, null, 1), 'utf8');
      return { ok: true, sent: false, waiting: file };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  return { status: () => ({ status, hub }), useCode, send, stop: () => { clearInterval(timer); udp.close(); } };
}

module.exports = { startHub, startMachine, importFromSticks, saveResult, listResults, hubCode, PORT };
