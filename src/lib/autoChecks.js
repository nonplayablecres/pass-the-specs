// Turns the system scan into results for the checklist.
// Each result: { status: 'pass' | 'fail' | 'na' | null, detail }
//   status null = still needs the tester, but shows the detail as a hint.
// Anything not listed here is a normal manual check.

export const SETTINGS = {
  // Mac colours as CeX writes them in listings (picked on the start screen).
  // Only SB is confirmed so far; correct the others if CeX uses different codes.
  macColours: [['SB', 'Space Black'], ['SG', 'Space Grey'], ['SL', 'Silver'], ['MN', 'Midnight'], ['ST', 'Starlight'], ['SKB', 'Sky Blue'],
    // No CeX code known for these yet, so the name is written out (as CeX does for MacBook Neo: …/13"/Blush/A)
    ['Gold', 'Gold'], ['Rose Gold', 'Rose Gold'], ['Blush', 'Blush'], ['Citrus', 'Citrus'], ['Indigo', 'Indigo']],
  // Apple-silicon iMacs: CeX writes the colour out in full (…/24" 4.5K/Silver/B)
  imacColours: ['Silver', 'Blue', 'Green', 'Pink', 'Yellow', 'Orange', 'Purple'],
  // Mobicode check page. Use {serial} where the serial number goes, e.g.
  // 'https://example-mobicode-site/check?serial={serial}'. Leave '' until you have it.
  mobicodeUrl: '',
  stressSeconds: 60, // how long the stress test runs
  stressThrottleFail: 0.7, // fail if it drops below 70% of its starting speed (overheating)
  drainSeconds: 60, // battery drain test length
  drainMinHours: 2, // fail if a full battery would last under this long sitting idle (2–3h: WEAK, passes)
  gpuSeconds: 120, // graphics card 3D test length
  gpuThrottleFail: 0.8, // fail if the frame rate drops below 80% of where it started (overheating)
  // Battery health (% of the capacity it had when new)
  batteryGreen: 80, // 80% and above = green
  batteryAmber: 60, // 60-79% = amber (passes, worth noting). Below 60% = red (fails)
  storageTolerance: 0.08 // 8% either way when comparing drive size to the listing
};

const CPU_RE = /\b(a1[5-9]\s*(?:pro|bionic)?|apple\s*a1[5-9](?:\s*pro)?|i[3579]-?\s?\d{4,5}[a-z0-9]*|ryzen\s*(?:ai\s*)?\d\s*(?:pro\s*|hx\s*)?\d{3,4}[a-z0-9]*|apple\s*m[1-9](?:\s*(?:pro|max|ultra))?|m[1-9](?:\s*(?:pro|max|ultra))?|celeron\s*\w+|pentium\s*\w+|core\s*ultra\s*\d\s*\d{3}[a-z]*)\b/i;

// Reads a CeX-style listing title, e.g.
// "Dell Latitude 5420/i5-1145G7/16GB Ram/256GB SSD/14"/W10/B"
export function parseListing(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  const ram = t.match(/(\d+)\s*GB\s*(?:(?:LP)?DDR\d\w*|RAM)/i);
  const sto = t.match(/(\d+(?:\.\d+)?)\s*(GB|TB)\s*(SSD|HDD|eMMC|NVMe|M\.2|Flash)/i);
  // The processor comes after the model name ("Gigabyte A16 …/Ryz 7 260/…": A16 is the model, not Apple's chip).
  // CeX also writes Ryzen as "Ryz".
  const cpuText = t.replace(/\bryz\b/gi, 'Ryzen');
  const cpu = (t.includes('/') ? cpuText.split('/').slice(1).join('/') : cpuText).match(CPU_RE) || cpuText.match(CPU_RE);
  const gpu = t.match(/\b((?:RTX|GTX|RX|Arc)\s?[A-Z]?\d{3,4}(?:\s?(?:Ti|Super|XT|XTX))?)\b/i);
  const parts = t.split('/').map((s) => s.trim());
  const grade = /^[A-C]$/i.test(parts[parts.length - 1] || '') ? parts[parts.length - 1].toUpperCase() : null;
  const colour = colourOf(grade ? parts.slice(1, -1) : parts.slice(1));
  const out = {
    title: t,
    name: parts[0] || t,
    ramGB: ram ? Number(ram[1]) : null,
    storageGB: sto ? Math.round(Number(sto[1]) * (/TB/i.test(sto[2]) ? 1000 : 1)) : null,
    storageType: sto ? sto[3].toUpperCase() : null,
    cpu: cpu ? cpu[1] : null,
    gpu: gpu ? gpu[1] : null,
    // Apple silicon: "M1 (8-CPU 7-GPU)" or the older "8 Core GPU" style
    gpuCores: (() => { const m = t.match(/(\d{1,2})\s*-?\s*(?:core\s*)?GPU\b/i); return m ? Number(m[1]) : null; })(),
    grade,
    colour
  };
  return out.ramGB || out.storageGB || out.cpu ? out : { ...out, unreadable: true };
}

// Finds a colour in a listing, written as a code (SB) or a name (Space Black / Silver)
export function colourOf(parts) {
  for (const raw of parts) {
    const p = String(raw).trim();
    const hit = SETTINGS.macColours.find(([code, name]) => p.toUpperCase() === code || p.toLowerCase() === name.toLowerCase());
    if (hit) return hit[0];
  }
  for (const raw of parts) {
    const p = String(raw).trim().toLowerCase();
    const name = SETTINGS.imacColours.find((n) => n.toLowerCase() === p);
    if (name) return name;
  }
  for (const raw of parts) {
    const p = String(raw).trim();
    // Other short all-capital codes that aren't Windows versions, e.g. a colour CeX added later
    if (/^[A-Z]{2,3}$/.test(p) && !/^(W\d+|OS|SSD|HDD|RAM)$/.test(p)) return p;
  }
  return null;
}

export function colourName(code) {
  const hit = SETTINGS.macColours.find(([c]) => c === code);
  return hit ? hit[1] : code;
}

// Same colour? Compares by name, so 'SL' (MacBook code) and 'Silver' (iMac) match
export function sameColour(a, b) {
  return String(colourName(a) || '').toLowerCase() === String(colourName(b) || '').toLowerCase();
}

// The colours each MacBook actually came in, by model identifier
const MAC_COLOURS = [
  [/^Mac17,5$/, ['Silver', 'Blush', 'Citrus', 'Indigo']], // MacBook Neo
  [/^Mac(16,1[23]|17,[34])$/, ['Silver', 'Starlight', 'Midnight', 'Sky Blue']], // Air M4 / M5
  [/^Mac(14,(2|15)|15,1[23])$/, ['Silver', 'Space Grey', 'Starlight', 'Midnight']], // Air M2 / M3
  [/^MacBookAir(8,[12]|9,1|10,1)$/, ['Silver', 'Space Grey', 'Gold']], // Air 2018-2020 (Intel + M1)
  [/^MacBookAir\d+,\d+$/, ['Silver']], // older Airs
  [/^MacBook(8|9|10),1$/, ['Silver', 'Space Grey', 'Gold', 'Rose Gold']], // 12" MacBook
  [/^Mac(15,([6-9]|1[01])|16,[15-8]|17,[0-2])$/, ['Silver', 'Space Black']], // Pro M3 Pro/Max, M4, M5
  [/^(MacBookPro(1[3-8]),\d+|Mac14,(5|6|7|9|10)|Mac15,3)$/, ['Silver', 'Space Grey']], // Pro 2016 to M3
  [/^MacBookPro\d+,\d+$/, ['Silver']] // older Pros
];
export function macColoursFor(info) {
  const id = String((info && info.identifier) || (String((info && info.model) || '').match(/(Mac\w*\d+,\d+)$/) || [])[1] || '');
  const hit = MAC_COLOURS.find(([re]) => re.test(id));
  const names = hit ? hit[1] : SETTINGS.macColours.map(([, n]) => n);
  return names.map((n) => SETTINGS.macColours.find(([, name]) => name === n)).filter(Boolean);
}

export const isIMac = (info) => !!info && info.platform === 'mac' && /imac/i.test(info.machineName || info.model || '');
const isAppleSilicon = (info) => /\bm[1-9]\b|apple/i.test(String(info.cpu || ''));
// A-series chips (MacBook Neo): CeX lists them without core counts (MacBook Neo 17,5/A18 Pro/…)
const isASeries = (info) => /\ba1[5-9]\b/i.test(String(info.cpu || ''));

export function shortCpu(name) {
  const m = String(name || '').match(CPU_RE);
  return m ? m[1].replace(/^apple\s*/i, '') : String(name || '').replace(/\(R\)|\(TM\)|CPU|@.*$/gi, '').replace(/\s+/g, ' ').trim();
}

// Every internal drive, biggest first, as CeX writes them: "1TB SSD + 512GB SSD"
export function storageText(info) {
  const disks = (info.disks || []).filter((d) => d.sizeGB > 0).sort((a, b) => b.sizeGB - a.sizeGB);
  return disks.map((d) => `${storageLabel(d.sizeGB)} ${/hdd/i.test(d.type || '') ? 'HDD' : 'SSD'}`).join(' + ') || null;
}
export const totalStorageGB = (info) => (info.disks || []).reduce((a, d) => a + (d.sizeGB || 0), 0);

export function mainDisk(info) {
  const disks = (info.disks || []).filter((d) => d.sizeGB > 0);
  return disks.sort((a, b) => b.sizeGB - a.sizeGB)[0] || null;
}

// ---- CeX-style naming -------------------------------------------------------
// Laptop:  Asus G18 G814FP/Ryzen 9 9955HX/32GB RAM/1TB SSD/RTX 5070/18"240Hz/W11
// Custom:  Custom/Ryzen 7 5700X3D/32GB DDR4/2TB SSD/RTX 4060 Ti/W11
// (the grade on the end comes from the till, so it's left off)

// Marketing words makers put in the model name that CeX leaves out.
// Add to this list if a name comes out too long.
const MODEL_JUNK = /\b(republic of gamers|rog|strix|laptop|notebook|gaming|by hp|computer|pc)\b/gi;

const BOARD_MAKERS = /micro-star|msi|gigabyte|asrock|asustek|biostar|evga|nzxt|to be filled|system manufacturer|default string|o\.e\.m|not applicable/i;
const BRANDS = [[/dell/i, 'Dell'], [/hewlett|^hp/i, 'HP'], [/lenovo/i, 'Lenovo'], [/asus/i, 'Asus'], [/acer/i, 'Acer'], [/microsoft/i, 'Microsoft'],
  [/samsung/i, 'Samsung'], [/toshiba|dynabook/i, 'Toshiba'], [/msi|micro-star/i, 'MSI'], [/razer/i, 'Razer'], [/gigabyte/i, 'Gigabyte'], [/apple/i, 'Apple'], [/huawei/i, 'Huawei'], [/medion/i, 'Medion'], [/fujitsu/i, 'Fujitsu'], [/panasonic/i, 'Panasonic']];

// Companies that build PCs to order from normal parts. CeX lists these as "Custom".
// Add any others you come across.
const SYSTEM_BUILDERS = /\bscan\b|3xs|pc ?specialist|chillblast|cyberpower|overclockers|infinity|fierce|ccl|box\.co|novatech|stormforce|palicomp|aw ?gaming|zoostorm|yoyotech|ebuyer|custom|white ?box|whitebox/i;

export function isCustomBuild(info, deviceType) {
  if (!info || deviceType === 'laptop' || deviceType === 'mac' || info.chassis === 'laptop') return false;
  const who = `${info.manufacturer || ''} ${info.model || ''}`;
  return BOARD_MAKERS.test(who) || SYSTEM_BUILDERS.test(who) || !info.manufacturer;
}

// Mac: "MacBook Pro 17,2" (model name + the numbers from the identifier "Mac17,2")
// MacBook screen sizes by model number, for when macOS reports a scaled resolution
// (so the size can't be worked out from the pixels)
const MAC_LAPTOP_INCHES = {
  'MacBookAir10,1': 13, 'MacBookPro17,1': 13, 'MacBookPro18,1': 16, 'MacBookPro18,2': 16, 'MacBookPro18,3': 14, 'MacBookPro18,4': 14,
  'Mac14,2': 13.6, 'Mac14,15': 15, 'Mac14,7': 13, 'Mac14,5': 14, 'Mac14,9': 14, 'Mac14,6': 16, 'Mac14,10': 16,
  'Mac15,3': 14, 'Mac15,6': 14, 'Mac15,8': 14, 'Mac15,10': 14, 'Mac15,7': 16, 'Mac15,9': 16, 'Mac15,11': 16, 'Mac15,12': 13.6, 'Mac15,13': 15,
  'Mac16,1': 14, 'Mac16,6': 14, 'Mac16,8': 14, 'Mac16,5': 16, 'Mac16,7': 16, 'Mac16,12': 13.6, 'Mac16,13': 15
};
export const macLaptopInches = (info) => MAC_LAPTOP_INCHES[String((info && info.identifier) || '').replace(/^.*?((?:Mac|MacBook\w*)\d+,\d+)$/, '$1')] || null;

function macName(info) {
  let name = info.machineName;
  let id = info.identifier;
  // Older app versions only send "MacBook Pro Mac17,2": split it up
  if (!name || !id) {
    const m = String(info.model || '').match(/^(.*?)\s*((?:Mac|MacBook\w*|iMac\w*)\d+,\d+)$/);
    if (m) { name = name || m[1]; id = id || m[2]; }
  }
  const num = String(id || '').replace(/^[A-Za-z]+/, '');
  // CeX lists older iMacs (2011 and before) as "Apple iMac 12,1"
  const prefix = /imac/i.test(name || '') && parseInt(num, 10) <= 12 ? 'Apple ' : '';
  return prefix + [name || 'Mac', num].filter(Boolean).join(' ');
}

// Apple sells 256GB / 512GB / 1TB..., but the drive reports 251GB / 500GB / 1000GB
function macStorage(gb) {
  const tiers = [128, 256, 512, 1000, 2000, 4000, 8000];
  const t = tiers.reduce((a, b) => (Math.abs(b - gb) < Math.abs(a - gb) ? b : a));
  return t >= 1000 ? t / 1000 + 'TB' : t + 'GB';
}

export function machineName(info, deviceType) {
  if (!info) return '';
  if (info.platform === 'mac') return macName(info);
  if (isCustomBuild(info, deviceType)) return 'Custom';
  const brand = (BRANDS.find(([re]) => re.test(info.manufacturer || '')) || [null, (info.manufacturer || '').split(' ')[0]])[1];
  // Lenovo's real model name lives in productVersion
  let model = /lenovo/i.test(info.manufacturer || '') && info.productVersion ? info.productVersion : info.model || '';
  model = model
    .replace(/_/g, ' ') // Asus: "ROG Strix G18 G814FP_G814FP"
    .replace(MODEL_JUNK, '')
    .replace(new RegExp('\\b' + brand + '\\b', 'gi'), '')
    .replace(/\s+/g, ' ')
    .trim();
  // Gigabyte: CeX lists by the code in the SKU ("A16 3VH", SKU "GA63H…" -> "A16 GA63H")
  const code = brand === 'Gigabyte' && (String(info.sku || '').toUpperCase().match(/\b(G[A-Z]\d{2}[A-Z]?)/) || [])[1];
  if (code && !model.toUpperCase().includes(code)) model = [model.split(' ')[0], code].filter(Boolean).join(' ');
  // Drop repeated words ("G814FP G814FP" -> "G814FP")
  const seen = new Set();
  model = model.split(' ').filter((w) => { const k = w.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).join(' ');
  return [brand, model].filter(Boolean).join(' ');
}

export function storageLabel(gb) {
  if (!gb) return null;
  const sizes = [32, 64, 120, 128, 240, 250, 256, 480, 500, 512, 1000, 2000, 4000, 8000];
  const near = sizes.reduce((a, b) => (Math.abs(b - gb) < Math.abs(a - gb) ? b : a));
  const size = Math.abs(near - gb) / gb < 0.1 ? near : gb;
  return size >= 1000 ? +(size / 1000).toFixed(1) + 'TB' : size + 'GB';
}

export function gpuLabel(info) {
  const gpus = (info.gpus || []).filter((g) => /nvidia|geforce|quadro|rtx|gtx|radeon rx|radeon pro|arc a/i.test(g.name || '') && !/basic|virtual|parsec|remote/i.test(g.name));
  if (!gpus.length) return null;
  const g = gpus.sort((a, b) => (b.vramGB || 0) - (a.vramGB || 0))[0];
  return g.name.replace(/nvidia|geforce|amd|radeon(?= rx)|intel\(r\)|laptop gpu|with max-q design|max-q|\(tm\)|\(r\)/gi, '').replace(/\bSUPER\b/, 'Super').replace(/\bTI\b/, 'Ti').replace(/\s+/g, ' ').trim();
}

function osLabel(info) {
  const n = (info.os && info.os.name) || '';
  if (/Windows 11/i.test(n)) return 'W11';
  if (/Windows 10/i.test(n)) return 'W10';
  if (/macOS/i.test(n)) return 'macOS';
  return null;
}

// Snaps the measured screen size to the sizes CeX lists (14", 15.6", 16", 17.3"...).
// Windows' measurement is a bit rough, so e.g. 15.3 becomes 15 and 15.5 becomes 15.6.
const SCREEN_SIZES = [10, 10.1, 11, 11.6, 12, 12.5, 13, 13.3, 13.5, 13.6, 14, 14.5, 15, 15.6, 16, 17, 17.3, 18];
// Windows only gives the screen in whole cm, so 16" can read as 15.7". The shape settles it:
// 16:10 screens come in 14 / 16 / 18", 16:9 ones in 15.6 / 17.3".
const SIZES_1610 = [10.1, 12.4, 13.3, 13.4, 14, 14.5, 16, 18];
const SIZES_169 = [10.1, 11.6, 12.5, 13.3, 14, 15.6, 16.1, 17.3, 18];
export function screenSize(inches, aspect) {
  if (!inches) return null;
  const list = aspect && Math.abs(aspect - 1.6) < 0.06 ? SIZES_1610 : aspect && Math.abs(aspect - 1.78) < 0.06 ? SIZES_169 : SCREEN_SIZES;
  return list.reduce((best, s) => (Math.abs(s - inches) < Math.abs(best - inches) - 0.001 ? s : best), list[0]);
}

export function cexTitle(info, deviceType, opts = {}) {
  if (!info) return '';
  // Mac:  MacBook Pro 17,2/M5 (10-CPU 10-GPU)/16GB Ram/512GB SSD/14"/SB
  // iMac: iMac 21,1/M1 (8-CPU 8-GPU)/8GB Ram/256GB SSD/24" 4.5K/Silver
  //       iMac 16,2/i5-5575R/8GB Ram/1TB HDD/21"
  //       Apple iMac 12,1/i5-2400S/8GB Ram/500GB HDD/DVD-RW/6750M/21"
  if (info.platform === 'mac') {
    const d = mainDisk(info);
    const silicon = isAppleSilicon(info);
    const cores = silicon && !isASeries(info) && info.cpuCores && info.gpuCores ? ` (${info.cpuCores}-CPU ${info.gpuCores}-GPU)` : '';
    const hdd = d && /hdd/i.test(d.type || '');
    const imac = isIMac(info);
    let screen = null;
    const inchesKnown = info.screenInches || (!isIMac(info) && macLaptopInches(info));
    if (inchesKnown) {
      // iMacs round down (21.5" -> 21") and add 4K / 4.5K / 5K for Retina screens
      const inches = imac ? Math.floor(inchesKnown) : screenSize(inchesKnown);
      const width = parseInt(String(info.screenPx || '').split('x')[0], 10) || 0;
      const res = !imac ? '' : width >= 5000 ? ' 5K' : width >= 4400 ? ' 4.5K' : width >= 4000 ? ' 4K' : '';
      screen = `${inches}"${res}`;
    }
    // Older Intel iMacs show a separate graphics card: "AMD Radeon HD 6750M" -> "6750M"
    const card = !silicon && imac ? (info.gpus || []).find((g) => /radeon|geforce|nvidia|quadro/i.test(g.name || '')) : null;
    const cardLabel = card ? card.name.replace(/\b(amd|ati|nvidia|geforce|radeon hd|radeon)\b/gi, '').replace(/\s+/g, ' ').trim() : null;
    return [
      macName(info),
      shortCpu(info.cpu) + cores,
      info.ramGB ? info.ramGB + 'GB Ram' : null,
      d ? (hdd ? `${storageLabel(d.sizeGB)} HDD` : `${macStorage(d.sizeGB)} SSD`) : null,
      info.optical ? 'DVD-RW' : null,
      cardLabel,
      screen,
      // Colour: MacBooks use the code (SB), Apple-silicon iMacs the name (Silver), older iMacs none
      imac ? (silicon ? colourName(opts.colour) || null : null) : opts.colour || null
    ].filter(Boolean).join('/');
  }
  const d = mainDisk(info);
  const laptop = deviceType === 'laptop' || info.chassis === 'laptop';
  const custom = isCustomBuild(info, deviceType);
  // Refresh rate only shown when it's above a normal 60Hz screen
  const hz = info.maxRefresh && info.maxRefresh >= 90 ? `${info.maxRefresh}Hz` : '';
  const screen = laptop && info.screenInches ? `${screenSize(info.screenInches, info.screenAspect)}"${hz}` : null;
  // Custom PCs show the memory type (32GB DDR4), everything else 32GB RAM
  const ram = info.ramGB ? `${info.ramGB}GB ${custom && info.ramType ? info.ramType : 'RAM'}` : null;
  return [
    machineName(info, deviceType),
    shortCpu(info.cpu),
    ram,
    storageText(info),
    gpuLabel(info),
    screen,
    osLabel(info)
  ].filter(Boolean).join('/');
}

// Green / amber / red battery rating
export function batteryGrade(battery) {
  const b = battery || {};
  if (!b.present || !b.healthPct) return null;
  const pct = b.healthPct;
  const tone = pct >= SETTINGS.batteryGreen ? 'green' : pct >= SETTINGS.batteryAmber ? 'amber' : 'red';
  const label = tone === 'green' ? 'good' : tone === 'amber' ? 'worn' : 'poor';
  return { pct, tone, label, cycles: b.cycles || null };
}

export function describeSpec(info) {
  if (!info) return '';
  const d = mainDisk(info);
  return [shortCpu(info.cpu), info.ramGB ? info.ramGB + 'GB RAM' : null, d ? d.sizeGB + 'GB ' + (d.type && d.type !== 'Unspecified' ? d.type : 'drive') : null]
    .filter(Boolean).join(' · ');
}

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// A spec that doesn't match the listing is NOT a fault. It means the machine
// belongs on a different listing, so it comes back as 'diff' (a warning).
export function specCheck(info, expected, deviceType) {
  const found = cexTitle(info, deviceType) || describeSpec(info);
  if (!expected || expected.unreadable) return { status: null, detail: 'Detected: ' + found };
  const problems = [];
  if (expected.ramGB && info.ramGB && expected.ramGB !== info.ramGB) problems.push(`RAM ${info.ramGB}GB, listing says ${expected.ramGB}GB`);
  const d = mainDisk(info);
  if (expected.storageGB && d) {
    // Matches if the main drive or all the drives together make the listed size
    const diff = Math.min(Math.abs(d.sizeGB - expected.storageGB), Math.abs(totalStorageGB(info) - expected.storageGB)) / expected.storageGB;
    if (diff > SETTINGS.storageTolerance) problems.push(`Storage ${d.sizeGB}GB, listing says ${expected.storageGB}GB`);
  }
  if (expected.cpu && info.cpu && !norm(info.cpu).includes(norm(expected.cpu).replace(/^apple/, ''))) {
    problems.push(`CPU ${shortCpu(info.cpu)}, listing says ${expected.cpu}`);
  }
  if (expected.gpu) {
    const g = gpuLabel(info);
    if (!g || !norm(g).includes(norm(expected.gpu))) problems.push(`Graphics ${g || 'none found'}, listing says ${expected.gpu}`);
  }
  if (problems.length) return { status: 'diff', detail: problems.join(' · '), differences: problems, actual: found };
  return { status: 'pass', detail: 'Matches listing: ' + found };
}

export function evaluate(deviceType, info, expected) {
  const r = {};
  const isMac = deviceType === 'mac' || (info && info.platform === 'mac');
  const isDesktop = deviceType === 'desktop';

  // Rules that don't need the scan
  r.m29 = { status: 'na', detail: 'An operating system is installed' };
  if (!isDesktop) r.m34 = { status: 'na', detail: 'Laptop: the trackpad test covers it' };
  if (!isDesktop) r.m35 = { status: 'na', detail: 'Laptop: its own keyboard is tested' };
  if (!isMac) r.v6 = { status: 'na', detail: 'Not a Mac' };
  if (isDesktop) {
    r.m12 = { status: 'na', detail: 'Desktop: no trackpad' };
    r.m24 = { status: 'na', detail: 'Desktop: no battery' };
    r.m31 = { status: 'na', detail: 'Desktop: no battery' };
    // A desktop has no built-in keyboard, screen, speakers, mic or camera: those are separate
    // items with their own tests on the Hub
    r.m13 = { status: 'na', detail: 'Desktop: no built-in fingerprint reader' };
    r.m14 = { status: 'na', detail: 'Desktop: no built-in keyboard' };
    r.m15 = { status: 'na', detail: 'Desktop: no built-in screen' };
    r.m16 = { status: 'na', detail: 'Desktop: no built-in screen' };
    r.m18 = { status: 'na', detail: 'Desktop: no built-in speakers' };
    r.m19 = { status: 'na', detail: 'Desktop: no built-in camera' };
    r.m20 = { status: 'na', detail: 'Desktop: no built-in microphone' };
  }
  if (isMac) {
    r.m4 = { status: 'na', detail: 'Mac: no licence key' };
    r.m7 = { status: 'na', detail: 'Mac: not applicable' };
    r.m28 = { status: 'na', detail: 'Mac: not applicable' };
    r.m6 = { status: 'na', detail: 'Mac: not checked (can’t be read automatically)' };
  }

  if (!info) return r;

  // It's running the app, so it booted
  r.m8 = { status: 'pass', detail: isMac ? 'Booted to macOS' : 'Booted to Windows' };

  // Spec vs listing
  r.m5 = specCheck(info, expected, deviceType);

  // Encryption
  const enc = info.encryption || {};
  if (enc.state === 'off') r.m9 = { status: 'pass', detail: isMac ? 'FileVault is off' : 'Drive is not encrypted' };
  else if (enc.state === 'on') {
    r.m9 = {
      status: 'fail',
      detail: isMac
        ? 'FileVault is on: the drive is locked to the previous owner’s account. Turn it off in System Settings → Privacy & Security → FileVault, then Re-scan.'
        : `The drive is encrypted (${enc.detail || 'BitLocker on'}), locked to the previous owner’s Microsoft account. If it’s left on, the laptop can ask for a recovery key after a reset. Turn it off: Settings → Privacy & security → Device encryption (or search “Manage BitLocker”), then Re-scan.`
    };
  }
  // Windows 11 turns on device encryption by itself after a reset, but doesn't lock it until
  // someone signs in with a Microsoft account. Nothing to unlock, so it's fine to sell.
  else if (enc.state === 'waiting') r.m9 = { status: 'pass', detail: 'Encrypted by Windows but not locked to anyone (waiting for the next owner’s account). Nothing to do.' };
  else if (enc.state === 'decrypting') r.m9 = { status: null, detail: 'Encryption is being turned off right now. Wait for it to finish, then Re-scan.' };

  // Remote management
  const mg = info.management || {};
  if (mg.known) {
    const found = [];
    if (mg.azureAd) found.push('Azure AD / work account');
    if (mg.enterprise) found.push('Enterprise join');
    if (mg.domain) found.push('Company domain');
    if (mg.mdm && mg.mdm.length) found.push('MDM: ' + mg.mdm.join(', '));
    if (mg.dep) found.push('Apple Business (DEP)');
    if (mg.mdm === true) found.push('MDM profile');
    // Education / Enterprise editions of Windows are licensed to a school or company
    const edition = (String((info.os && info.os.name) || '').match(/\b(Pro Education|Education|Enterprise(?: LTSC| LTSB| N)?|IoT Enterprise)\b/i) || [])[1];
    if (!isMac && edition) found.push(`Windows ${edition} edition (licensed to a school or company: needs a clean Home / Pro install)`);
    if (found.length) r.m10 = { status: 'fail', detail: 'Managed: ' + found.join(' · ') };
    // Macs: the quick check is clear, but the full profile check (needs the password) still has to be done
    else r.m10 = isMac ? { status: null, hintOnly: true, detail: 'Quick check clear (not enrolled). Now run the full profile check.' } : { status: 'pass', detail: 'Not enrolled in any management' };
  }

  // Find My (Mac)
  if (isMac && info.findMy && info.findMy.known) {
    const ic = info.icloud || {};
    const bad = [];
    if (info.findMy.on) bad.push('Activation Lock / Find My is ON');
    if (ic.signedIn) bad.push(`Still signed in to iCloud${ic.account ? ' (' + ic.account + ')' : ''}: sign out in System Settings → Apple Account`);
    r.v6 = bad.length ? { status: 'fail', detail: bad.join(' · ') } : { status: 'pass', detail: 'Activation Lock is off' + (ic.known ? ' · signed out of iCloud' : '') };
  }

  if (!isMac) {
    // Windows 11
    const osName = (info.os && info.os.name) || '';
    const tpm = info.tpm || {};
    if (/Windows 11/i.test(osName)) r.m7 = { status: 'pass', detail: 'Already running Windows 11' };
    else if (tpm.present === false || /^1/.test(tpm.version || '')) r.m7 = { status: 'fail', detail: 'No TPM 2.0 found' };
    else if (/^2/.test(tpm.version || '') && info.secureBoot === true) r.m7 = { status: null, detail: 'TPM 2.0 and Secure Boot OK. Confirm the CPU is supported.' };

    // Activation + licence key
    const act = info.activation || {};
    if (act.known) r.m28 = act.activated ? { status: 'pass', detail: 'Windows is activated' } : { status: 'fail', detail: 'Not activated' };
    if (info.firmwareKey) r.m4 = { status: 'pass', detail: 'Licence key stored in the firmware' };
    else if (act.known && act.activated) r.m4 = { status: 'pass', detail: 'Activated with a digital licence' + (act.channel ? ` (${act.channel})` : '') };
    else if (act.known) r.m4 = { status: 'fail', detail: 'No licence key found and Windows isn’t activated' };

    // BIOS passwords
    const bp = info.biosPassword || {};
    if (bp.known && !bp.set) r.m6 = { status: 'pass', detail: 'No BIOS password set' + (bp.source && bp.source !== 'generic' ? ` (${bp.source} firmware)` : '') };
    else if (bp.known && bp.set && bp.source !== 'generic') r.m6 = { status: 'fail', detail: bp.detail || 'BIOS password set' };
    else if (bp.known && bp.set) r.m6 = { status: 'fail', detail: 'Firmware reports a BIOS password is set' };
    // Can't be read on this machine: skipped rather than asking the tester
    else r.m6 = { status: 'na', detail: 'Not checked: this machine doesn’t report BIOS passwords' };
  }

  // Wireless
  const wifi = info.wifi || {};
  const bt = info.bluetooth || {};
  if (wifi.present && wifi.up && bt.present) r.m17 = { status: 'pass', detail: 'WiFi connected · Bluetooth working' };
  else if (wifi.present || bt.present) r.m17 = { status: null, detail: `WiFi: ${wifi.present ? (wifi.up ? 'connected' : 'found, not connected') : 'not found'} · Bluetooth: ${bt.present ? 'found' : 'not found'}` };

  // Battery
  const b = info.battery || {};
  if (!isDesktop) {
    const g = batteryGrade(b);
    if (g) {
      const d = `${g.pct}% health (${g.label})${b.cycles ? ' · ' + b.cycles + ' charge cycles' : ''}`;
      r.m24 = g.tone === 'red' ? { status: 'fail', detail: d } : { status: 'pass', detail: d };
    } else if (b.present === false && deviceType === 'laptop') {
      r.m24 = { status: 'fail', detail: 'No battery detected' };
    }
  }

  // Drive health
  const disks = info.disks || [];
  if (disks.length) {
    const bad = disks.filter((d) => d.health && !/healthy|verified/i.test(d.health));
    const wear = disks.map((d) => d.wear).filter((w) => w != null);
    r.m26 = bad.length
      ? { status: 'fail', detail: bad.map((d) => `${d.name}: ${d.health}`).join(' · ') }
      : { status: 'pass', detail: 'Drive health good' + (wear.length ? ` · ${Math.max(...wear)}% wear` : '') };
  }

  // Parts this machine doesn't have
  if (info.touch === false) r.m15 = { status: 'na', detail: 'No touchscreen on this machine' };
  if (info.fingerprint === false) r.m13 = { status: 'na', detail: 'No fingerprint reader on this machine' };
  if (info.optical === false) {
    r.m23 = { status: 'na', detail: 'No disc drive' };
    r.m25 = { status: 'na', detail: 'No disc drive' };
  }
  if (info.cameras === 0) r.m19 = { status: 'na', detail: 'No camera on this machine' };
  // Mouse: only on a desktop that has one plugged in (laptops use the trackpad test)
  if (isDesktop && !info.keyboards) r.m35 = { status: 'na', detail: 'No keyboard plugged in (plug one in and Re-scan to test it)' };
  if (isDesktop && !info.mice) r.m34 = { status: 'na', detail: 'No mouse plugged in (plug one in and Re-scan to test it)' };
  if (info.cardReader === false) r.m22 = { status: 'na', detail: 'No memory card reader on this machine' };

  // Crash history, shown on the stress test
  const st = info.stability;
  if (st && (st.bluescreens || st.unexpectedShutdowns)) {
    r.m11 = { status: null, detail: `Heads up: ${st.bluescreens} blue screen${st.bluescreens === 1 ? '' : 's'} and ${st.unexpectedShutdowns} unexpected shutdown${st.unexpectedShutdowns === 1 ? '' : 's'} in the last 30 days.` };
  }

  // Accounts left (rechecked with Re-scan after the reset)
  if (Array.isArray(info.profiles)) {
    r.m30 = { status: null, detail: `User accounts found: ${info.profiles.length ? info.profiles.join(', ') : 'none'}` };
  }

  return r;
}
