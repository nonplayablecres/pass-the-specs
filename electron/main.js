// Pass the Specs: the desktop "shell".
// It opens a window, runs the system scan, and keeps the app up to date.
// The screens themselves live in /src (React) and are built into /dist.

const { app, BrowserWindow, ipcMain, session, clipboard, shell, Menu, dialog, net } = require('electron');
const os = require('os');

// ---- Crash safety net -------------------------------------------------------
// If anything goes wrong while starting, write it to a log and show a message
// instead of silently doing nothing.
const LOG = require('path').join(os.tmpdir(), 'pass-the-specs-log.txt');
function log(...parts) {
  try { require('fs').appendFileSync(LOG, `[${new Date().toISOString()}] ${parts.join(' ')}\n`); } catch { /* ignore */ }
}
let quitting = false;
let win = null;
function fatal(err) {
  const msg = (err && err.stack) || String(err);
  log('FATAL', msg);
  // While closing, a late message to a window that's already gone isn't worth a pop-up
  if (quitting || (win && win.isDestroyed())) return;
  try { dialog.showErrorBox('Pass the Specs could not start', `${msg}\n\nA copy of this is saved in:\n${LOG}`); } catch { /* ignore */ }
}
process.on('uncaughtException', fatal);
process.on('unhandledRejection', fatal);
log('Starting', process.platform, process.arch, 'exe:', process.execPath);
const path = require('path');
const fs = require('fs');
const pkg = require('../package.json');
const { getSystemInfo, getPorts, run, macProfiles, batteryNow } = require('./systemInfo');
const { checkForUpdate, readVersion, isNewer } = require('./updater');
const { searchCex } = require('./cex');

const isDev = !!process.env.PTS_DEV;
// Laptops with two graphics chips: run 3D on the powerful one (graphics card test, stress test)
app.commandLine.appendSwitch('force_high_performance_gpu');
const SHELL_VERSION = pkg.version;
// Which app this is, baked in when it's built: 'hub' (the main PC: tests everything plugged into it)
// or 'machine' (runs on a laptop / desktop / Mac and only tests that machine). Copies built before
// the split don't say, so they keep the old all-in-one start screen ('both').
const APP_KIND = ['hub', 'machine'].includes(pkg.ptsKind) ? pkg.ptsKind : (process.env.PTS_KIND || 'both');

// Folder the app was started from (e.g. the USB stick), so updates are saved next to it.
function appFolder() {
  if (process.env.PORTABLE_EXECUTABLE_DIR) return process.env.PORTABLE_EXECUTABLE_DIR;
  if (!app.isPackaged) return path.join(__dirname, '..', '.pts-dev');
  if (process.platform === 'darwin') {
    const beside = path.resolve(path.dirname(process.execPath), '..', '..', '..');
    // Started by "Start on Mac" from a USB stick: reports go back to the stick (it left its path here)
    try {
      const stick = fs.readFileSync(path.join(beside, 'pts-data-folder.txt'), 'utf8').trim();
      if (stick && fs.existsSync(stick)) { fs.accessSync(stick, fs.constants.W_OK); return stick; }
    } catch { /* not from a stick, or it's been unplugged */ }
    return beside;
  }
  return path.dirname(process.execPath);
}

// Where downloaded updates are stored. Falls back to the user profile if the folder is read-only.
function dataFolder() {
  const root = stickRoot();
  const preferred = root ? path.join(root, STICK_APP_FILES) : appFolder();
  try {
    fs.mkdirSync(preferred, { recursive: true });
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    return app.getPath('userData');
  }
}

// The USB stick is laid out so staff only see what they need:
//   Start on Windows · Start on Mac · READ ME FIRST · Reports · App files (everything else)
// The app lives in "App files/Windows" (or the Mac app is pointed at "App files"), keeps its own
// bits (updates, the hub's code, reports waiting for the hub) in "App files", and saves the
// finished reports in "Reports" at the top of the stick where they're easy to find.
const STICK_APP_FILES = 'App files';
function stickRoot() {
  const dir = appFolder();
  if (path.basename(dir) === 'Windows' && path.basename(path.dirname(dir)) === STICK_APP_FILES) return path.dirname(path.dirname(dir));
  if (path.basename(dir) === STICK_APP_FILES) return path.dirname(dir);
  return null;
}
function reportsFolder() {
  const root = stickRoot();
  return root ? path.join(root, 'Reports') : path.join(dataFolder(), 'reports');
}

const BUNDLED_UI = path.join(__dirname, '..', 'dist');
function updatedUi() { return path.join(dataFolder(), 'pts-ui'); }

// Use whichever copy of the screens is newer: the one inside the exe, or a downloaded update.
function currentUi() {
  const bundled = readVersion(BUNDLED_UI);
  const downloaded = readVersion(updatedUi());
  if (downloaded && (!bundled || isNewer(downloaded.version, bundled.version)) &&
      !isNewer(downloaded.minShell || '0.0.0', SHELL_VERSION)) {
    return { dir: updatedUi(), version: downloaded.version };
  }
  return { dir: BUNDLED_UI, version: bundled ? bundled.version : SHELL_VERSION };
}

function checksFolder() {
  if (isDev) return path.join(__dirname, '..', 'public', 'checks');
  return path.join(currentUi().dir, 'checks');
}

function loadUi() {
  if (isDev) return win.loadURL('http://localhost:5173');
  return win.loadFile(path.join(currentUi().dir, 'index.html'));
}

function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 680,
    backgroundColor: '#0a0a0b', // same as the splash screen, so there's no flash on start
    title: APP_KIND === 'hub' ? 'Pass the Specs Hub' : 'Pass the Specs',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false // keep the stress test running at full speed
    }
  });

  // Allow camera, microphone and full screen (needed for the hardware tests).
  // window-management: lets the monitor test go full screen on a chosen screen
  const allowed = ['media', 'fullscreen', 'clipboard-sanitized-write', 'window-management', 'window-placement', 'midi', 'midiSysex'];
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(allowed.includes(permission)));
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => allowed.includes(permission));

  // Open any web links in the normal browser, not inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('did-fail-load', (_e, code, desc, url) => log('Page failed to load', code, desc, url));
  win.webContents.on('render-process-gone', (_e, d) => log('Screen process stopped', JSON.stringify(d)));
  win.on('closed', () => { quitting = true; });
  loadUi();
  win.webContents.once('did-finish-load', () => { if (!isDev) runUpdateCheck(); });
}

async function runUpdateCheck() {
  try {
    const result = await checkForUpdate({
      repo: pkg.pts && pkg.pts.githubRepo,
      currentVersion: currentUi().version,
      shellVersion: SHELL_VERSION,
      dataDir: dataFolder()
    });
    if (result && win && !win.isDestroyed()) win.webContents.send('pts:update', result);
  } catch (err) {
    console.log('Update check skipped:', err.message);
  }
}

ipcMain.handle('pts:battery-now', async () => { try { return await batteryNow(checksFolder()); } catch (err) { return { ok: false, error: err.message }; } });
ipcMain.handle('pts:mac-profiles', async () => { try { return await macProfiles(); } catch (err) { return { ok: false, error: err.message }; } });
ipcMain.handle('pts:system-info', async () => getSystemInfo(checksFolder()));
ipcMain.handle('pts:app-info', async () => ({
  uiVersion: currentUi().version,
  shellVersion: SHELL_VERSION,
  platform: process.platform,
  kind: APP_KIND
}));
// Typing safety net: hands the keyboard back to the page (Windows sometimes keeps it after a pop-up)
ipcMain.handle('pts:refocus', async () => { if (win && !win.isDestroyed()) { if (!win.isFocused()) win.focus(); win.webContents.focus(); } return true; });
ipcMain.handle('pts:copy', async (_e, text) => { clipboard.writeText(String(text)); return true; });
ipcMain.handle('pts:reload', async () => { loadUi(); return true; });
ipcMain.handle('pts:open', async (_e, url) => {
  if (typeof url === 'string' && url.startsWith('https://')) await shell.openExternal(url);
  return true;
});

ipcMain.handle('pts:cex-search', async (_e, query) => {
  try {
    return { ok: true, hits: await searchCex(String(query || '').slice(0, 200), SHELL_VERSION) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// Drive tester (see drives.js). Progress is sent back while a scan / speed test runs.
const drives = require('./drives');
ipcMain.handle('pts:drives', async () => drives.listDrives(checksFolder()));
ipcMain.handle('pts:drive-scan', async (e, opts) => {
  try { return await drives.scan(checksFolder(), opts || {}, (p) => { if (!e.sender.isDestroyed()) e.sender.send('pts:drive-progress', p); }); } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('pts:drive-speed', async (e, opts) => {
  try { return await drives.speed(checksFolder(), opts || {}, (p) => { if (!e.sender.isDestroyed()) e.sender.send('pts:drive-progress', p); }); } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('pts:drive-format', async (_e, opts) => {
  try { return await drives.format(checksFolder(), opts || {}); } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('pts:drive-capacity', async (e, opts) => {
  try { return await drives.capacity(checksFolder(), opts || {}, (p) => { if (!e.sender.isDestroyed()) e.sender.send('pts:drive-progress', p); }); } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('pts:drive-stop', async () => drives.stop());

ipcMain.handle('pts:ports', async () => {
  const res = await getPorts(checksFolder());
  // 'screen' can only be loaded once the app has started, so it's required here
  const { screen } = require('electron');
  return { ...res, displays: screen.getAllDisplays().length };
});

// Saves the test report as a text file in a "reports" folder next to the app (on the USB stick)
ipcMain.handle('pts:save-report', async (_e, { name, text, replaces }) => {
  try {
    const dir = reportsFolder();
    fs.mkdirSync(dir, { recursive: true });
    const safe = safeName(name);
    const file = path.join(dir, safe + '.txt');
    fs.writeFileSync(file, String(text), 'utf8');
    // Renamed (e.g. test order number added): remove this test's previous file. Only ever inside the reports folder.
    if (replaces && typeof replaces === 'string' && path.dirname(path.resolve(replaces)) === path.resolve(dir) && path.resolve(replaces) !== path.resolve(file)) {
      try { fs.unlinkSync(replaces); } catch { /* already gone */ }
    }
    return { ok: true, file };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// Camera / microphone access status (the page itself makes the one request)
ipcMain.handle('pts:media-access', async (_e, kind) => {
  const { systemPreferences } = require('electron');
  if (!['camera', 'microphone'].includes(kind)) return { status: 'unknown' };
  try {
    if (process.platform === 'darwin') {
      // Status only. Asking here as well as in the page made macOS prompt twice.
      return { status: systemPreferences.getMediaAccessStatus(kind) };
    }
    if (process.platform === 'win32') return { status: systemPreferences.getMediaAccessStatus(kind) };
  } catch { /* fall through */ }
  return { status: 'unknown' };
});

// Touch ID test on a Mac: asks for a fingerprint, returns whether it worked
ipcMain.handle('pts:touch-id', async (_e, action) => {
  if (process.platform !== 'darwin') return { ok: false, supported: false };
  const { systemPreferences } = require('electron');
  const can = systemPreferences.canPromptTouchID();
  if (action !== 'prompt') return { ok: true, supported: true, ready: can };
  if (!can) return { ok: false, supported: true, ready: false, error: 'No fingerprints set up' };
  try {
    await systemPreferences.promptTouchID('test the fingerprint reader');
    return { ok: true, supported: true, ready: true, passed: true };
  } catch (err) {
    return { ok: false, supported: true, ready: true, passed: false, error: err.message };
  }
});

// Saves the full report page as a PDF in the reports folder, from HTML the screens built
// Report file names: "2026-12-10 1431 Dell Latitude 5420 ET1014002" (dated, readable, safe on any drive)
function safeName(name) {
  return String(name || 'report').replace(/[^a-z0-9 _.()-]+/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'report';
}
async function htmlToPdf(name, html) {
  let pdfWin = null;
  try {
    const dir = reportsFolder();
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, safeName(name) + '.pdf');
    pdfWin = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } });
    await pdfWin.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(String(html)));
    const pdf = await pdfWin.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { marginType: 'none' } });
    fs.writeFileSync(file, pdf);
    return { ok: true, file };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    if (pdfWin && !pdfWin.isDestroyed()) pdfWin.destroy();
  }
}
ipcMain.handle('pts:save-pdf', async (_e, { name, html }) => htmlToPdf(name, html));
// The tester pressed SAVE: the text report, the PDF and (Windows) the battery report, in the
// reports folder. One set per machine per day: saving again, or testing the same machine again
// the same day, replaces the earlier files (remembered in reports/index.json).
ipcMain.handle('pts:save-final', async (_e, { key, name, text, html, battery }) => {
  try {
    const dir = reportsFolder();
    fs.mkdirSync(dir, { recursive: true });
    const indexFile = path.join(dir, 'index.json');
    let index = {};
    try { index = JSON.parse(fs.readFileSync(indexFile, 'utf8')) || {}; } catch { /* first one */ }
    const k = String(key || name).slice(0, 200);
    const old = Array.isArray(index[k]) ? index[k] : [];
    const files = [];
    const txt = path.join(dir, safeName(name) + '.txt');
    fs.writeFileSync(txt, String(text || ''), 'utf8');
    files.push(txt);
    let pdf = null;
    if (html) { const r = await htmlToPdf(name, html); if (r.ok) { pdf = r.file; files.push(r.file); } }
    let batt = null;
    if (battery && process.platform === 'win32') {
      batt = path.join(dir, safeName(name) + ' battery.html');
      try { await run('powercfg.exe', ['/batteryreport', '/output', batt], 30000); if (fs.existsSync(batt)) files.push(batt); else batt = null; } catch { batt = null; }
    }
    // Earlier files for this machine today that weren't just rewritten: removed (only ever inside the reports folder)
    for (const f of old) {
      if (files.includes(f)) continue;
      if (path.dirname(path.resolve(f)) === path.resolve(dir)) { try { fs.unlinkSync(f); } catch { /* gone */ } }
    }
    index[k] = files;
    fs.writeFileSync(indexFile, JSON.stringify(index, null, 1), 'utf8');
    return { ok: true, file: txt, pdf, battery: batt, replaced: old.filter((f) => !files.includes(f)).length };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});
ipcMain.handle('pts:open-folder', async () => {
  const dir = reportsFolder();
  fs.mkdirSync(dir, { recursive: true });
  const err = await shell.openPath(dir);
  return { ok: !err, folder: dir };
});
// Opens a saved report (only files inside the reports folder)
ipcMain.handle('pts:open-report', async (_e, file) => {
  const dir = path.resolve(reportsFolder()); // only ever opens files in the reports folder
  if (typeof file !== 'string' || path.dirname(path.resolve(file)) !== dir) return { ok: false };
  const err = await shell.openPath(file);
  return { ok: !err, error: err || undefined };
});

// Saves Windows' own battery report (an HTML page) into the reports folder on the stick
ipcMain.handle('pts:battery-report', async (_e, name) => {
  if (process.platform !== 'win32') return { ok: false, error: 'Windows only' };
  try {
    const dir = reportsFolder();
    fs.mkdirSync(dir, { recursive: true });
    const safe = String(name || 'device').replace(/[^a-z0-9_.-]+/gi, '_').slice(0, 80);
    const file = path.join(dir, safe + '_battery.html');
    await run('powercfg.exe', ['/batteryreport', '/output', file], 30000);
    return fs.existsSync(file) ? { ok: true, file } : { ok: false, error: 'Report not created' };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// Opens the built-in "reset this computer" screen. The user still confirms inside Windows / macOS.
ipcMain.handle('pts:factory-reset', async () => {
  try {
    if (process.platform === 'win32') {
      const exe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'systemreset.exe');
      await run('cmd.exe', ['/c', 'start', '', exe, '-factoryreset'], 10000);
      return { ok: true };
    }
    if (process.platform === 'darwin') {
      // Erase Assistant only exists on Apple silicon / T2 Macs with macOS 12 or newer.
      // Anything else (or if it won't open) is reset from Recovery instead.
      const silicon = process.arch === 'arm64' || /Apple/i.test(await run('sysctl', ['-n', 'machdep.cpu.brand_string']));
      const t2 = /T2/i.test(await run('system_profiler', ['SPiBridgeDataType'], 20000));
      const major = parseInt(String(await run('sw_vers', ['-productVersion'])).trim(), 10) || 0;
      const app = ['/System/Library/CoreServices/Erase Assistant.app', '/System/Library/CoreServices/Applications/Erase Assistant.app'].find((p) => fs.existsSync(p));
      if (!app || major < 12 || (!silicon && !t2)) return { ok: false, recovery: true, silicon, error: 'Erase Assistant isn’t available on this Mac. Reset it from Recovery (steps below).' };
      const opened = await new Promise((resolve) => require('child_process').execFile('open', [app], { timeout: 10000 }, (err) => resolve(!err)));
      return opened ? { ok: true, silicon } : { ok: false, recovery: true, silicon, error: 'Erase Assistant wouldn’t open. Reset it from Recovery (steps below).' };
    }
    return { ok: false, error: 'Not supported on this system' };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// ---- The link between the two apps (see link.js) -------------------------------
const link = require('./link');
const relay = require('./relay');
let hubCodeNow = '';
let relayUp = false;
const PHONE_PAGE = 'https://nonplayablecres.github.io/pass-the-specs/phone/';
function hubInfo() {
  return { ...link.hubCode(), name: os.hostname(), linkCode: hubCodeNow ? relay.showCode(hubCodeNow) : '', online: relayUp, phoneUrl: hubCodeNow ? `${PHONE_PAGE}#c=${hubCodeNow}` : '', iphone: phones && phones.iphoneStatus ? phones.iphoneStatus() : null };
}
const send = (channel, data) => { if (win && !win.isDestroyed()) win.webContents.send(channel, data); };
function resultsFolder() { return path.join(dataFolder(), 'results'); }
let hubLink = null;
let phones = null;
let machineLink = null;
let linkedNow = [];
let linkNow = { status: 'off', hub: null };
function startLink() {
  if (APP_KIND === 'hub') {
    const saved = relay.hubCode(dataFolder());
    hubCodeNow = saved.code;
    hubLink = link.startHub({
      resultsDir: resultsFolder(), name: os.hostname(), version: SHELL_VERSION, log,
      code: saved.code, since: saved.since || '12h', saveSince: (id) => relay.saveHubSince(dataFolder(), id),
      onRelayState: (up) => { relayUp = up; send('pts:hub-info', hubInfo()); },
      onRelayOther: (msg) => phones && phones.fromRelay(msg),
      onLinked: (list) => { linkedNow = list; send('pts:linked', list); },
      onResult: (rec) => { finishReport(rec, 'Received by the hub').then(() => send('pts:result-added', { id: rec.id })); }
    });
    // Reports that waited on a USB stick: picked up whenever a stick is plugged in. Sticks that
    // carry Pass the Specs also get the hub's code, so laptops run from them link by themselves.
    setInterval(() => {
      const n = link.importFromSticks(resultsFolder(), (rec) => { finishReport(rec, 'Brought to the hub on a USB stick').then(() => send('pts:result-added', { id: rec.id, from: 'usb' })); });
      if (n) log('Imported', n, 'report(s) from a USB stick');
      relay.leaveCodeOnSticks(hubCodeNow, link.stickRoots());
    }, 15000);
    // Phones and tablets: Android on USB, iPhones over the internet with the hub's code
    try {
      phones = require('./phone').startPhones({ resultsDir: resultsFolder(), emit: send, log, relaySend: (obj, opts) => hubLink.relaySend(obj, opts) });
    } catch (err) { log('phones', err.message); }
  } else if (APP_KIND === 'machine') {
    machineLink = link.startMachine({ stickDir: dataFolder(), log, onStatus: (st) => { linkNow = st; send('pts:link', st); } });
  }
}
// A report has arrived (or been saved on the hub): make its PDF here, note when, keep it tidy
const pdfQueue = {};
async function finishReport(rec, arrived) {
  let events = Array.isArray(rec.events) ? rec.events.slice() : [];
  if (arrived && !events.some((e) => e.text === arrived)) events.push({ t: Date.now(), text: arrived });
  // Same machine tested again the same day: this report replaces the earlier one, and the
  // earlier test stays in its timeline
  const day = (r) => new Date(r.startedAt || r.finishedAt || r.savedAt || 0).toDateString();
  const same = (r) => r.id !== rec.id && r.device === rec.device && day(r) === day(rec) && ((rec.serial && r.serial === rec.serial) || (rec.imei && r.imei === rec.imei));
  if (rec.serial || rec.imei) {
    for (const old of link.listResults(resultsFolder()).filter(same)) {
      events = [...(old.events || []).map((e) => ({ ...e, text: /\(earlier test\)$/.test(e.text) ? e.text : `${e.text} (earlier test)` })), { t: rec.startedAt || Date.now(), text: `Tested again (earlier result: ${old.verdict || '?'})` }, ...events];
      link.removeResult(resultsFolder(), old.id);
      if (old.pdf && path.dirname(path.resolve(old.pdf)) === path.resolve(reportsFolder())) { try { fs.unlinkSync(old.pdf); } catch { /* gone */ } }
    }
    events.sort((a, b) => a.t - b.t);
  }
  const out = { ...rec, events };
  if (rec.pdfHtml) {
    // Only the latest version gets made if several arrive close together (grade changed, etc.)
    pdfQueue[rec.id] = (pdfQueue[rec.id] || 0) + 1;
    const mine = pdfQueue[rec.id];
    await new Promise((r) => setTimeout(r, 600));
    if (mine !== pdfQueue[rec.id]) return;
    const res = await htmlToPdf(rec.fileName || rec.id, rec.pdfHtml);
    if (res.ok) {
      if (rec.pdf && rec.pdf !== res.file && path.dirname(rec.pdf) === path.dirname(res.file)) { try { fs.unlinkSync(rec.pdf); } catch { /* gone */ } }
      out.pdf = res.file;
    }
  }
  delete out.pdfHtml;
  link.saveResult(resultsFolder(), out);
}
// Benchmark pass marks: the Hub's saved scores (the Hub reads its own; a laptop asks its Hub)
ipcMain.handle('pts:hub-bench', async () => {
  try {
    if (machineLink) return await machineLink.bench();
    return { ok: true, samples: link.benchSamples(resultsFolder()) };
  } catch (err) { return { ok: false, error: err.message }; }
});
// A chip's online average (PassMark), for one that isn't in the built-in list. Best effort:
// if the page can't be read it says so and the test just has no speed pass mark.
ipcMain.handle('pts:bench-online', async (_e, { kind, name }) => {
  try {
    const q = encodeURIComponent(String(name || '').replace(/\(R\)|\(TM\)/gi, '').trim());
    const url = kind === 'gpu' ? `https://www.videocardbenchmark.net/gpu.php?gpu=${q}` : `https://www.cpubenchmark.net/cpu.php?cpu=${q}`;
    const res = await net.fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 PassTheSpecs' } });
    const html = await res.text();
    const text = html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
    const m = kind === 'gpu' ? text.match(/Average G3D Mark\s*([\d,]{3,7})/i) : text.match(/(?:Multithread Rating|Average CPU Mark)\s*([\d,]{3,7})/i);
    return m ? { ok: true, index: Number(m[1].replace(/,/g, '')) } : { ok: false };
  } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('pts:link-status', async () => (machineLink ? machineLink.status() : linkNow));
ipcMain.handle('pts:link-code', async (_e, code) => (machineLink ? machineLink.useCode(code) : { ok: false }));
ipcMain.handle('pts:link-send', async (_e, { kind, payload }) => {
  // Laptop: to the hub (the report also waits on the stick if the hub can't be reached).
  // Hub / older all-in-one copies: their own tests go straight into their own results.
  if (machineLink) return machineLink.send(kind, payload);
  if (kind === 'report') {
    try {
      const prev = link.listResults(resultsFolder()).find((r) => r.id === payload.id);
      await finishReport({ ...payload, source: 'hub', pdf: prev && prev.pdf }, null);
      send('pts:result-added', { id: payload.id });
      return { ok: true, saved: true };
    } catch (err) { return { ok: false, error: err.message }; }
  }
  return { ok: true };
});
ipcMain.handle('pts:linked', async () => linkedNow);
ipcMain.handle('pts:phones', async () => (phones ? phones.list() : []));
ipcMain.handle('pts:phone-action', async (_e, { serial, what, arg }) => (phones ? phones.action(serial, what, arg) : { ok: false, error: 'Phone tester only runs in the Hub' }));
ipcMain.handle('pts:hub-info', async () => hubInfo());
// A new code, if the old one got out. Laptops linked with the old one stop being able to send.
ipcMain.handle('pts:hub-new-code', async () => {
  if (!hubLink) return hubInfo();
  const s = relay.newHubCode(dataFolder());
  hubCodeNow = s.code;
  hubLink.newCode(s.code);
  return hubInfo();
});
ipcMain.handle('pts:results', async () => link.listResults(resultsFolder()));

app.whenReady().then(() => {
  log('Ready, opening window', 'as', APP_KIND);
  try { createWindow(); } catch (err) { fatal(err); }
  try { startLink(); } catch (err) { log('link', err.message); }
}).catch(fatal);
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { quitting = true; app.quit(); });
