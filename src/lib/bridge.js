// Talks to the desktop shell (Electron). When you run the screens in a normal
// browser with "npm run dev:web", it falls back to example data so you can
// still click through everything.

const MOCK = {
  platform: 'windows',
  manufacturer: 'Dell Inc.',
  model: 'Latitude 5420',
  productVersion: '',
  chassis: 'laptop',
  screenInches: 14,
  gpus: [{ name: 'Intel(R) Iris(R) Xe Graphics', vramGB: 1 }],
  serial: 'ABC1234',
  os: { name: 'Microsoft Windows 11 Pro', version: '10.0.22631', build: '22631' },
  cpu: '11th Gen Intel(R) Core(TM) i5-1145G7 @ 2.60GHz',
  ramGB: 8,
  disks: [{ name: 'KXG60ZNV256G', sizeGB: 256, type: 'SSD', bus: 'NVMe', health: 'Healthy', wear: 4 }],
  encryption: { state: 'on', detail: 'BitLocker on' },
  management: { known: true, azureAd: false, enterprise: false, domain: false, mdm: [] },
  activation: { known: true, activated: true },
  firmwareKey: true,
  tpm: { present: true, version: '2.0' },
  secureBoot: true,
  battery: { present: true, healthPct: 71, cycles: 412, charging: true, pluggedIn: true },
  wifi: { present: true, up: true },
  bluetooth: { present: true },
  touch: false,
  fingerprint: true,
  optical: false,
  cardReader: true,
  cameras: 1,
  profiles: ['Store'],
  biosPassword: { known: true, set: false, source: 'Dell', detail: '' },
  stability: { unexpectedShutdowns: 0, bluescreens: 0, appHangs: 2, uptimeHours: 3.2 }
};

// Open the browser preview with ?asus to see a gaming laptop
const MOCK_ASUS = {
  ...MOCK,
  manufacturer: 'ASUSTeK COMPUTER INC.',
  model: 'ROG Strix G18 G814FP_G814FP',
  screenInches: 18,
  maxRefresh: 240,
  cpu: 'AMD Ryzen 9 9955HX 16-Core Processor',
  ramGB: 32,
  ramType: 'DDR5',
  disks: [{ name: 'Micron 2400 1TB', sizeGB: 1000, type: 'SSD', bus: 'NVMe', health: 'Healthy', wear: 1 }],
  gpus: [{ name: 'AMD Radeon(TM) 610M', vramGB: 1 }, { name: 'NVIDIA GeForce RTX 5070 Laptop GPU', vramGB: 8 }],
  encryption: { state: 'off', detail: 'BitLocker off' }
};

// ?mac in the preview address shows a MacBook
const MOCK_MAC = {
  ...MOCK, platform: 'mac', manufacturer: 'Apple', machineName: 'MacBook Pro', identifier: 'Mac17,2', model: 'MacBook Pro Mac17,2',
  cpu: 'Apple M5', cpuCores: 10, gpuCores: 10, ramGB: 16, screenInches: 14.2, gpus: [],
  disks: [{ name: 'APPLE SSD', sizeGB: 500, type: 'SSD', health: 'Healthy' }], os: { name: 'macOS 26.1', version: '26.1' },
  encryption: { state: 'off', detail: 'FileVault is Off.' }, management: { known: true, mdm: false, dep: false },
  findMy: { known: true, on: false }, battery: { present: true, healthPct: 100, cycles: 12 }, fingerprint: true, cardReader: true, biosPassword: undefined
};

// Open the browser preview with ?custom on the end to see a custom-built desktop
const MOCK_CUSTOM = {
  ...MOCK,
  manufacturer: 'Micro-Star International Co., Ltd.',
  model: 'MS-7C02',
  chassis: 'desktop',
  screenInches: null,
  cpu: 'AMD Ryzen 7 5700X3D 8-Core Processor',
  ramGB: 32,
  ramType: 'DDR4',
  disks: [{ name: 'Samsung SSD 990 PRO 2TB', sizeGB: 2000, type: 'SSD', bus: 'NVMe', health: 'Healthy', wear: 2 }],
  gpus: [{ name: 'NVIDIA GeForce RTX 4060 Ti', vramGB: 8 }],
  encryption: { state: 'off', detail: 'BitLocker off' },
  battery: { present: false },
  fingerprint: false,
  cameras: 0
};

let mockPoll = 0;
const hasShell = typeof window !== 'undefined' && !!window.pts;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let mockStop = false;
const mockProgress = new Set();
const MOCK_DRIVES = [
  { number: 3, model: 'Generic- SD/MMC', media: 'Unspecified', bus: 'USB', sizeBytes: 63864569856, health: 'Unknown', boot: false, smart: {}, volumes: [{ letter: 'G', label: 'CARD', fs: 'exFAT', size: 63850000000, free: 63000000000 }] },
  { number: 0, model: 'KXG60ZNV256G NVMe TOSHIBA 256GB', media: 'SSD', bus: 'NVMe', sizeBytes: 256060514304, health: 'Healthy', boot: true, volumes: [], smart: {} },
  { number: 1, model: 'Samsung SSD 970 EVO Plus 1TB', serial: 'S4EWNX0R123456', media: 'SSD', bus: 'NVMe', sizeBytes: 1000204886016, health: 'Healthy', boot: false, temp: 38, wear: 3, hours: 4120, readErrors: 0, writeErrors: 0, predictFail: false, smart: {}, volumes: [{ letter: 'E', label: 'Data', fs: 'NTFS', size: 1000202833920, free: 812345678901 }] },
  { number: 2, model: 'ST1000DM010-2EP102', serial: 'Z9A1B2C3', media: 'HDD', bus: 'SATA', spindle: 7200, sizeBytes: 1000204886016, health: 'Healthy', boot: false, temp: 34, wear: null, hours: 21877, readErrors: 0, writeErrors: 0, predictFail: false, smart: { 5: { raw: 8 }, 197: { raw: 0 }, 198: { raw: 0 }, 9: { raw: 21877 } }, volumes: [{ letter: 'F', label: '', fs: 'NTFS', size: 1000202833920, free: 999000000000 }] }
];

const MOCK_PHONE = {
  ok: true, serial: 'R5CW30GSGNV', brand: 'Samsung', model: 'SM-S911B', name: 'Galaxy S23', android: '16', storage: '256GB', ram: '8GB',
  imei: '351234567890123', hwSerial: 'R5CW30GSGNV', sim: 'Vodafone UK',
  battery: { level: 78, health: 'Good', cycles: 312, charging: true }, locks: [], accounts: 0,
  features: { wifi: true, wifiOn: true, bluetooth: true, bluetoothOn: true, nfc: true, nfcOn: true, gps: true, fingerprint: true, face: true, telephony: true, fingerprintsEnrolled: 0 },
  parts: null
};
let mockDrain = 0;
export const bridge = {
  inShell: hasShell,
  async systemInfo() {
    if (hasShell) return window.pts.systemInfo();
    await new Promise((r) => setTimeout(r, 700));
    const q = window.location.search;
    const info = /custom/.test(q) ? MOCK_CUSTOM : /asus/.test(q) ? MOCK_ASUS : /[?&]mac(&|$)/.test(q) ? MOCK_MAC : MOCK;
    return { ok: true, info: { ...info, ...(/touch/.test(q) ? { touch: true } : {}), ...(/optical/.test(q) ? { optical: true } : {}), ...(/mouse/.test(q) ? { mice: 1 } : {}), ...(/keyboard/.test(q) ? { keyboards: 1 } : {}) }, mock: true };
  },
  async appInfo() {
    if (hasShell) return window.pts.appInfo();
    // Preview: add ?hub or ?machine to the address to see each app
    const q = window.location.search;
    return { uiVersion: __APP_VERSION__, shellVersion: 'browser', platform: 'browser', kind: /[?&]hub(&|$)/.test(q) ? 'hub' : /[?&]machine(&|$)/.test(q) ? 'machine' : 'both' };
  },
  async copy(text) {
    if (hasShell) return window.pts.copy(text);
    try { await navigator.clipboard.writeText(text); } catch { /* ignore */ }
    return true;
  },
  async ports() {
    if (hasShell) return window.pts.ports();
    // Example: a USB device appears after a few polls, then a memory card
    mockPoll += 1;
    const usb = [{ id: 'USB\\VID_1', name: 'Integrated Webcam', port: 'Port_#0005.Hub_#0001' }];
    if (mockPoll > 2) usb.push({ id: 'USB\\VID_2', name: 'USB Mass Storage', port: 'Port_#0001.Hub_#0001' });
    if (mockPoll > 4) usb.push({ id: 'USB\\VID_3', name: 'USB Mouse', port: 'Port_#0002.Hub_#0001' });
    // Disc: put in, then ejected + closed a few times
    const loaded = mockPoll > 1 && ![3, 5, 7].includes(mockPoll);
    const discs = [{ name: 'HL-DT-ST DVDRAM GH24NSD1 ATA Device', drive: 'E:', loaded, label: loaded ? 'FIFA 23' : '', sizeMB: loaded ? 7800 : 0 }];
    // USB hubs: this PC's own dock is always there; add ?usbhub to plug a test hub in, then a stick
    // into each port (the third port only manages USB 2 with the same stick: a slow port)
    const OWN = '{11111111-0000-0000-0000-000000000001}'; const T = '{22222222-0000-0000-0000-000000000002}';
    const tree = [
      { id: 'USB\\VID_0BDA&PID_5411\\OWN2', name: 'Generic USB Hub', cls: 'USB', parent: 'ROOT', container: OWN, hub: true, superSpeed: false, portNo: 1 },
      { id: 'USB\\VID_0BDA&PID_0411\\OWN3', name: 'Generic SuperSpeed USB Hub', cls: 'USB', parent: 'ROOT', container: OWN, hub: true, superSpeed: true, portNo: 1 },
      { id: 'USB\\VID_413C&PID_B06E\\OWNDOCK', name: 'Dell WD19 Dock', cls: 'USB', parent: 'USB\\VID_0BDA&PID_5411\\OWN2', container: OWN, hub: false, superSpeed: false, portNo: 5 },
      { id: 'USB\\VID_046D&PID_C52B\\5&1&0&1', name: 'USB Receiver', cls: 'HIDClass', parent: 'USB\\VID_0BDA&PID_5411\\OWN2', container: '{33333333-0000-0000-0000-000000000003}', hub: false, superSpeed: false, portNo: 2 }
    ];
    if (/usbhub/.test(window.location.search) && mockPoll > 1) {
      const H2 = 'USB\\VID_2109&PID_2817\\T2'; const H3 = 'USB\\VID_2109&PID_0817\\T3';
      tree.push({ id: H2, name: 'USB2.0 Hub', cls: 'USB', parent: 'ROOT', container: T, hub: true, superSpeed: false, portNo: 3 }, { id: H3, name: 'USB3.0 Hub', cls: 'USB', parent: 'ROOT', container: T, hub: true, superSpeed: true, portNo: 3 },
        { id: 'USB\\VID_2109&PID_0102\\TB', name: 'Anker 7-in-1 USB-C Hub', cls: 'USB', parent: H2, container: T, hub: false, superSpeed: false, portNo: 5 });
      const stick = (port, usb3) => ({ id: 'USB\\VID_0781&PID_5581\\4C530001231018', name: 'USB Mass Storage Device', cls: 'USB', parent: usb3 ? H3 : H2, container: '{44444444-0000-0000-0000-000000000004}', hub: false, superSpeed: false, portNo: port });
      // The stick moves to the next port every 2.5 s
      if (!window.__hubT0) window.__hubT0 = Date.now();
      const step = Math.floor((Date.now() - window.__hubT0) / 2500);
      if (step >= 1) tree.push(step === 1 ? stick(1, true) : step === 2 ? stick(2, true) : step === 3 ? stick(3, false) : stick(4, true));
    }
    return { ok: true, displays: mockPoll > 3 ? 2 : 1, ports: { tree, netBox: [], audioBox: [], usb, card: { present: mockPoll > 3, name: 'SD Card 32GB' }, ethernet: { present: true, up: mockPoll > 5 }, audio: mockPoll > 6 ? ['Headphones (Realtek Audio)'] : [], discs } };
  },
  async cexSearch(query) {
    if (hasShell) return window.pts.cexSearch(query);
    await new Promise((r) => setTimeout(r, 600));
    // Example results for the browser preview
    const dell = [['8GB', '256GB', 'A', 380], ['8GB', '256GB', 'B', 340], ['8GB', '256GB', 'C', 300], ['16GB', '256GB', 'B', 400], ['16GB', '512GB', 'B', 440]]
      .map(([ram, ssd, g, sell]) => ({ boxId: `SLAPDELLAT5420${ram === '8GB' ? '8' : '16'}${ssd === '256GB' ? '25' : '51'}${g}`, boxName: `Dell Latitude 5420/i5-1145G7/${ram} Ram/${ssd} SSD/14"/W11/${g}`, category: 'Laptops - Windows', sell, cash: Math.round(sell * 0.45), exchange: Math.round(sell * 0.6) }));
    const custom = [{ boxId: 'SDESCUSR75700X3D322TB4060TIB', boxName: 'Custom/Ryzen 7 5700X3D/32GB DDR4/2TB SSD/RTX 4060 Ti/W11/B', category: 'Desktops - Custom', sell: 750, cash: 340, exchange: 450 }];
    const mac = [['SB', 'A', 1400], ['SB', 'B', 1300], ['Silver', 'B', 1290]].map(([c, g, sell], i) => ({ boxId: `SLAPAPPMBP172M5${i}${g}`, boxName: `MacBook Pro 17,2/M5 (10-CPU 10-GPU)/16GB Ram/512GB SSD/14"/${c}/${g}`, category: 'Apple Laptops', sell, cash: Math.round(sell * 0.45), exchange: Math.round(sell * 0.6) }));
    if (/macbook/i.test(query)) return { ok: true, hits: mac, mock: true };
    // add ?near or ?none to the preview address to see the price-request cases
    const q = window.location.search;
    const hits = /custom/i.test(query) ? custom : /none/.test(q) ? [] : /near/.test(q) ? dell.filter((d) => !d.boxName.includes('/8GB')) : dell;
    return { ok: true, hits, mock: true };
  },
  // 'granted' | 'denied' | 'restricted' | 'unknown' (older app copies: always 'unknown')
  async mediaAccess(kind) {
    if (hasShell && window.pts.mediaAccess) return window.pts.mediaAccess(kind);
    return { status: 'unknown' };
  },
  async touchId(action) {
    if (hasShell && window.pts.touchId) return window.pts.touchId(action);
    return { ok: false, supported: false };
  },
  async batteryReport(name) {
    if (hasShell && window.pts.batteryReport) return window.pts.batteryReport(name);
    return { ok: false };
  },
  async saveReport(name, text, replaces) {
    if (hasShell) return window.pts.saveReport(name, text, replaces);
    return { ok: false, error: 'Saving only works in the app' };
  },
  // Mac: full remote-management check (asks for the Mac password once)
  get hasMacProfiles() { return !hasShell || !!window.pts.macProfiles; },
  async macProfiles() {
    if (hasShell) return window.pts.macProfiles ? window.pts.macProfiles() : { ok: false, error: 'old-app' };
    await wait(1200);
    return { ok: true, enrolledDep: false, mdm: false, profiles: [], depConfig: false, org: null, showChecked: true, showNote: null };
  },
  // Full PDF report. Old app copies can't make PDFs: the preview opens it in a new tab instead.
  // The tester pressed SAVE (text + PDF + battery report, replacing earlier copies for this machine today)
  async saveFinal(opts) {
    if (hasShell && window.pts.saveFinal) return window.pts.saveFinal(opts);
    if (hasShell) { const r = await window.pts.saveReport(opts.name, opts.text, null); if (window.pts.savePdf && opts.html) { const p = await window.pts.savePdf(opts.name, opts.html); return { ...r, pdf: p && p.ok ? p.file : null }; } return r; }
    await new Promise((r) => setTimeout(r, 500));
    return { ok: true, file: `E:\\PassTheSpecs\\reports\\${opts.name}.txt`, pdf: `E:\\PassTheSpecs\\reports\\${opts.name}.pdf` };
  },
  get hasPdf() { return !hasShell || !!window.pts.savePdf; },
  async savePdf(name, html) {
    if (hasShell) return window.pts.savePdf ? window.pts.savePdf(name, html) : { ok: false, error: 'Needs the newest app' };
    const w = window.open('', '_blank'); if (w) { w.document.write(html); w.document.close(); }
    return { ok: true, file: name + '.pdf (preview opened)' };
  },
  openReport(file) { return hasShell && window.pts.openReport ? window.pts.openReport(file) : Promise.resolve({ ok: false }); },
  openFolder() { return hasShell && window.pts.openFolder ? window.pts.openFolder() : Promise.resolve({ ok: false }); },
  // Battery charge right now (drain test). Old app copies: falls back to the browser's battery reading.
  get hasBatteryNow() { return !hasShell || !!window.pts.batteryNow; },
  async batteryNow() {
    if (hasShell) return window.pts.batteryNow ? window.pts.batteryNow() : { ok: false, error: 'old-app' };
    mockDrain = (mockDrain || 0) + 1;
    return { ok: true, present: true, plugged: mockDrain < 3, remaining: 41230 - mockDrain * 9, full: 52000, rate: 6200, unit: 'mWh' };
  },
  refocus() { if (hasShell && window.pts.refocus) window.pts.refocus(); },
  async factoryReset() {
    if (hasShell) return window.pts.factoryReset();
    console.log('In the real app this opens the Windows "Reset this PC" screen.');
    return { ok: true };
  },
  // Drive tester. hasDrives = false on older app copies (needs the new exe / Mac app).
  get hasDrives() { return !hasShell || !!window.pts.drives; },
  async drives() {
    if (hasShell) return window.pts.drives ? window.pts.drives() : { ok: false, error: 'old-app' };
    await wait(600);
    return { ok: true, mock: true, drives: MOCK_DRIVES };
  },
  async driveScan(opts) {
    if (hasShell) return window.pts.driveScan(opts);
    // Pretend scan for the browser preview
    mockStop = false;
    const total = opts.mode === 'full' ? 4000 : 2300;
    const res = { mode: opts.mode, done: 0, total: total * 1048576, badBytes: 0, badSpots: [], slow: 0, blocks: 0, startedAt: Date.now() };
    for (let i = 1; i <= 20 && !mockStop; i++) {
      await wait(150);
      res.done = (res.total * i) / 20; res.blocks = Math.round((total * i) / 20);
      if (i === 12 && opts.number === 2) { res.badBytes = 196608; res.badSpots = [81234]; res.slow = 3; }
      const filled = Math.round((600 * i) / 20);
      res.map = Array.from({ length: 600 }, (_, c) => (c >= filled ? '.' : opts.number === 2 && c === 290 ? 'b' : opts.number === 2 && (c === 120 || c === 121 || c === 455) ? 's' : 'g')).join('');
      mockProgress.forEach((fn) => fn({ ...res, speed: 1850, eta: (20 - i) * 0.15 }));
    }
    return { ok: true, ...res, stopped: mockStop, speed: 1850, seconds: 3 };
  },
  async driveSpeed(opts) {
    if (hasShell) return window.pts.driveSpeed(opts);
    mockProgress.forEach((fn) => fn({ phase: 'read' }));
    await wait(1200);
    mockProgress.forEach((fn) => fn({ phase: 'write' }));
    await wait(900);
    return opts.number === 3 ? { ok: true, read: 88.4, write: 41.7, notes: [] } : opts.number === 2 ? { ok: true, read: 141.2, write: 128.4, notes: [] } : { ok: true, read: 3290.5, write: 2810.2, notes: [] };
  },
  async driveFormat(opts) {
    if (hasShell) return window.pts.driveFormat ? window.pts.driveFormat(opts) : { ok: false, error: 'Needs the newest app' };
    await wait(1500);
    return { ok: true, fsType: String(opts.fsType || 'exfat').toUpperCase() };
  },
  // Benchmark pass marks: the Hub's saved scores / a chip's online average (newer app downloads only)
  hubBench: hasShell ? (window.pts.hubBench ? () => window.pts.hubBench() : null) : async () => ({ ok: true, samples: [
    { kind: 'cpu', name: 'i7-14700KF', score: 1320 }, { kind: 'cpu', name: 'i7-14700KF', score: 1290 }, { kind: 'cpu', name: 'i7-14700KF', score: 1360 },
    { kind: 'cpu', name: 'i5-1145G7', score: 260 }, { kind: 'gpu', name: 'NVIDIA GeForce RTX 3060', score: 1700 }, { kind: 'gpu', name: 'AMD Radeon RX 6700 XT', score: 1900 },
    { kind: 'gpu', name: 'NVIDIA GeForce RTX 4070', score: 2700 }, { kind: 'cpu', name: 'Ryzen 5 5600X', score: 560 }] }),
  benchOnline: hasShell ? (window.pts.benchOnline ? (o) => window.pts.benchOnline(o) : null) : async () => ({ ok: false }),
  async driveCapacity(opts) {
    if (hasShell) return window.pts.driveCapacity ? window.pts.driveCapacity(opts) : { ok: false, old: true, error: 'The real capacity check needs the newest Hub download.' };
    for (let i = 1; i <= 8; i++) { await wait(250); mockProgress.forEach((fn) => fn({ phase: i <= 4 ? 'write' : 'read', done: i / 8 })); }
    const size = Number(opts.sizeBytes) || 64e9;
    return opts.number === 3 ? { ok: true, size, real: size, fake: false, badPoints: 0, points: 64, formatted: 'EXFAT' } : { ok: true, size, real: size, fake: false, badPoints: 0, points: 64, formatted: 'EXFAT' };
  },
  async driveStop() { if (hasShell) return window.pts.driveStop(); mockStop = true; return { ok: true }; },
  onDriveProgress(fn) {
    if (hasShell) return window.pts.onDriveProgress ? window.pts.onDriveProgress(fn) : () => {};
    mockProgress.add(fn);
    return () => mockProgress.delete(fn);
  },
  openUrl(url) { return hasShell ? window.pts.openUrl(url) : window.open(url, '_blank'); },
  reload() { return hasShell ? window.pts.reload() : window.location.reload(); },
  // ---- Link between the Hub and Pass the Specs (laptops) ----
  // The browser preview fakes it: ?machine shows "linked" (add &nohub for "not found"),
  // ?hub shows two laptops being tested and keeps preview results in this browser.
  async linkStatus() {
    if (hasShell && window.pts.linkStatus) return window.pts.linkStatus();
    const q = window.location.search;
    return /machine/.test(q) ? (/nohub/.test(q) ? { status: 'not-found', hub: null } : /bycode/.test(q) ? { status: 'linked', hub: { name: 'MAIN-PC', via: 'code' } } : { status: 'linked', hub: { name: 'MAIN-PC', address: '192.168.1.20' } }) : { status: 'off', hub: null };
  },
  async linkCode(code) {
    if (hasShell && window.pts.linkCode) return window.pts.linkCode(code);
    await new Promise((r) => setTimeout(r, 900));
    return String(code).replace(/[^0-9a-z]/gi, '').length === 8 ? { ok: true, hub: { name: 'MAIN-PC', via: 'code' } } : { ok: false, error: 'The hub didn’t answer. Check the code, and that the hub app is open and online.' };
  },
  async linkSend(kind, payload) {
    if (hasShell && window.pts.linkSend) return window.pts.linkSend(kind, payload);
    if (kind === 'report') {
      try { const all = JSON.parse(localStorage.getItem('pts-preview-results') || '{}'); all[payload.id] = { ...payload, savedAt: Date.now(), source: /machine/.test(window.location.search) ? 'laptop' : 'hub' }; localStorage.setItem('pts-preview-results', JSON.stringify(all)); } catch { /* ignore */ }
      return /nohub/.test(window.location.search) ? { ok: true, sent: false, waiting: 'E:\\PassTheSpecs\\pts-for-hub' } : { ok: true, sent: true, hub: 'MAIN-PC' };
    }
    return { ok: true };
  },
  async linked() {
    if (hasShell && window.pts.linked) return window.pts.linked();
    const now = Date.now();
    return [
      { id: 'a', machine: 'Dell Latitude 5420', tester: 'Ashley', step: 6, total: 13, current: 'Speakers', device: 'laptop', seen: now },
      { id: 'b', machine: 'MacBook Air M2 13"', tester: 'Chris', step: 16, total: 16, device: 'mac', done: true, verdict: 'PASS', seen: now - 60000 }
    ];
  },
  async hubInfo() {
    if (hasShell && window.pts.hubInfo) return window.pts.hubInfo();
    return { code: '20', address: '192.168.1.20', name: 'MAIN-PC', linkCode: 'K7P4-9XQ2', online: !/offline/.test(window.location.search), phoneUrl: 'https://nonplayablecres.github.io/pass-the-specs/phone/#c=K7P49XQ2', iphone: /nodriver/.test(window.location.search) ? { tools: true, driver: false, error: 'ERROR: Unable to retrieve device list!' } : { tools: true, driver: true } };
  },
  async hubNewCode() {
    if (hasShell && window.pts.hubNewCode) return window.pts.hubNewCode();
    return { code: '20', address: '192.168.1.20', name: 'MAIN-PC', linkCode: 'W3MD-8RTA', online: true, phoneUrl: 'https://nonplayablecres.github.io/pass-the-specs/phone/#c=W3MD8RTA' };
  },
  onHubInfo(fn) { return hasShell && window.pts.onHubInfo ? window.pts.onHubInfo(fn) : () => {}; },
  async results() {
    if (hasShell && window.pts.results) return window.pts.results();
    let mine = [];
    try { mine = Object.values(JSON.parse(localStorage.getItem('pts-preview-results') || '{}')); } catch { /* ignore */ }
    const t = Date.now();
    const sample = [
      { id: 's1', device: 'laptop', name: 'Dell Latitude 5420', title: 'Dell Latitude 5420/i5-1145G7/8GB Ram/256GB SSD/14"/W11', verdict: 'FAIL', tester: 'Ashley', testOrder: 'ET1014002', startedAt: t - 34 * 60000, finishedAt: t - 20 * 60000, source: 'laptop', serial: 'ABC1234',
        grade: 'B', sell: 340, cash: 153, boxId: 'SLAPDELLAT54208B', text: 'Pass the Specs v0.2.0: FAIL 21/22\nEncryption / BitLocker removed: FAIL',
        checks: [['m1', 'Mobicode check', 'pass', 'clear'], ['m5', 'Spec matches quote', 'pass', 'i5-1145G7 · 8GB · 256GB'], ['m11', 'Functionality (stress test)', 'pass', '60 s, no throttling'], ['m32', 'Graphics (3D test)', 'pass', '58 fps, no stutters'], ['m33', 'Drive health', 'pass', 'Healthy · read 2,950 MB/s'], ['m14', 'Keyboard', 'pass', '79/79 keys'], ['m16', 'Screen', 'pass', ''], ['m18', 'Speakers', 'pass', 'both sides heard'], ['m19', 'Camera', 'pass', 'live picture'], ['m21', 'Ports', 'pass', 'USB-A ×2, USB-C, HDMI, jack']]
          .map(([id, title, status, detail]) => ({ id, title, status, detail, auto: false }))
          .concat([['m4', 'Licence key intact', 'pass'], ['m6', 'BIOS passwords', 'pass'], ['m7', 'Windows 11 PC Health Check', 'pass'], ['m9', 'Encryption / BitLocker removed', 'fail', 'BitLocker is on'], ['m10', 'Remote management', 'pass'], ['m24', 'Battery', 'pass']].map(([id, title, status, detail]) => ({ id, title, status, detail: detail || '', auto: true }))),
        events: [[34, 'Test started'], [22, 'Last check answered'], [20, 'Sent to the hub'], [20, 'Received by the hub'], [18, 'Grade B picked'], [18, 'Label printed (grade B)'], [11, 'Factory reset started']].map(([m, text]) => ({ t: t - m * 60000, text })) },
      { id: 's2', device: 'mac', title: 'MacBook Air M2 13" 8GB 256GB', verdict: 'PASS', tester: 'Chris', testOrder: 'ET1013998', finishedAt: t - 45 * 60000, source: 'laptop', text: 'Pass the Specs v0.2.0: PASS 16/16' },
      { id: 's3', device: 'controller', title: 'Xbox Wireless Controller', verdict: 'PASS', tester: 'Chris', finishedAt: t - 70 * 60000, source: 'hub', text: 'Pass the Specs v0.2.0: PASS 4/4' },
      { id: 's4', device: 'drive', title: 'Samsung 970 EVO Plus 1TB', verdict: 'PASS', tester: 'Ashley', testOrder: 'ET1013990', finishedAt: t - 26 * 3600000, source: 'hub', text: 'Pass the Specs v0.2.0: PASS 4/4' }
    ];
    return [...mine, ...sample].sort((a, b) => (b.finishedAt || b.savedAt || 0) - (a.finishedAt || a.savedAt || 0));
  },
  // ---- Phones (Hub) ----
  // Preview: add &phone to ?hub to pretend a Galaxy S23 is plugged in (and &allow for "tap Allow")
  async phones() {
    if (hasShell && window.pts.phones) return window.pts.phones();
    const q = window.location.search;
    if (!/[?&]phone/.test(q)) return [];
    if (/allow/.test(q)) return [{ serial: 'R5CW30GSGNV', state: 'unauthorized', usbModel: 'SM S911B', details: null }];
    const iphone = { serial: 'iphone-k2j9x0aa', state: 'device', kind: 'ios', online: true, opened: true, details: { ok: true, brand: 'Apple', name: 'iPhone 14 Pro / 15 / 15 Pro / 16', model: 'iPhone 14 Pro / 15 / 15 Pro / 16', guess: true, ios: '18.6', storage: '', imei: '', hwSerial: 'iphone-k2j9x0aa', locks: [], features: {}, battery: null } };
    if (/iphoneusb/.test(q)) {
      if (/trust/.test(q)) return [{ serial: 'iphone-00008110001e2d', state: 'unauthorized', kind: 'ios', usb: true, trust: 'trust', usbModel: 'iPhone', details: null }];
      return [{ serial: 'iphone-00008110001e2d', state: 'device', kind: 'ios', usb: true, online: true, opened: /opened/.test(q), details: { ok: true, usb: true, brand: 'Apple', name: 'iPhone 13', model: 'iPhone14,5 · MLPF3B/A', ios: '18.6', storage: '128GB', imei: '356789101234567', hwSerial: 'F2LXK0QZPLJN', findMy: true, battery: { level: 64, cycles: 412, healthPct: 86, health: 'Good' }, locks: [{ id: 'findmy', title: 'Find My is on (Activation Lock)' }], features: { face: true } } }];
    }
    if (/iphone/.test(q) && !/two/.test(q)) return [iphone];
    const android = { serial: 'R5CW30GSGNV', state: 'device', usbModel: 'SM S911B', opened: true, kind: 'android', online: true, details: MOCK_PHONE };
    return /two/.test(q) ? [android, iphone] : [android];
  },
  async phoneAction(serial, what, arg) {
    if (hasShell && window.pts.phoneAction) return window.pts.phoneAction(serial, what, arg);
    if (what === 'lux') return { ok: true, lux: 120 + Math.round(Math.random() * 40), proximity: null };
    if (what === 'callState') return { ok: true, state: 'idle' };
    if (what === 'fpCount') return { ok: true, count: 0 };
    if (what === 'locks' || what === 'details') return { ok: true, details: MOCK_PHONE };
    return { ok: true };
  },
  onPhones(fn) { return hasShell && window.pts.onPhones ? window.pts.onPhones(fn) : () => {}; },
  onPhoneEvent(fn) { return hasShell && window.pts.onPhoneEvent ? window.pts.onPhoneEvent(fn) : () => {}; },
  onPhoneGone(fn) { return hasShell && window.pts.onPhoneGone ? window.pts.onPhoneGone(fn) : () => {}; },
  onPhonesError(fn) { return hasShell && window.pts.onPhonesError ? window.pts.onPhonesError(fn) : () => {}; },
  onLink(fn) { return hasShell && window.pts.onLink ? window.pts.onLink(fn) : () => {}; },
  onLinked(fn) { return hasShell && window.pts.onLinked ? window.pts.onLinked(fn) : () => {}; },
  onResultAdded(fn) { return hasShell && window.pts.onResultAdded ? window.pts.onResultAdded(fn) : () => {}; },
  openRelease(url) { return hasShell ? window.pts.openRelease(url) : window.open(url, '_blank'); },
  onUpdate(fn) { return hasShell ? window.pts.onUpdate(fn) : () => {}; }
};
