// Benchmark pass marks: "what should this exact chip score in OUR test?"
//
// Where the answer comes from, best first:
//   1. hub   - this Hub's own saved results for the same model (3 or more)
//   2. list  - the built-in list below (typical online averages: PassMark G3D Mark for graphics,
//              CPU Mark for processors), turned into our test's score
//   3. online - the model's online average, looked up live, turned the same way
// "Turned into our test's score": our test isn't PassMark, so the Hub learns the ratio between
// the two from every machine it has tested (any model). Until 3 machines are in, the speed mark
// is shown but can't fail anything. Stutters, smoothness and held speed work from the first test.

import { bridge } from './bridge.js';

export const PASS = { fail: 75, note: 90, stuttersPerMin: 5, lowShare: 1 / 3, gpuHeld: 0.8, cpuHeld: 0.7, learnFrom: 3, sameModel: 3 };

// ---- Built-in list (typical online averages) -------------------------------------------------
// Laptop versions are separate ("... laptop"): they're much slower than the desktop cards.
const GPU = {
  'rtx 5090': 39000, 'rtx 5080': 36000, 'rtx 5070 ti': 32500, 'rtx 5070': 28500, 'rtx 5060 ti': 23500, 'rtx 5060': 20800, 'rtx 5050': 16500,
  'rtx 4090': 38500, 'rtx 4080 super': 35000, 'rtx 4080': 34500, 'rtx 4070 ti super': 32000, 'rtx 4070 ti': 31500, 'rtx 4070 super': 30000, 'rtx 4070': 26800, 'rtx 4060 ti': 22500, 'rtx 4060': 19500,
  'rtx 3090 ti': 29500, 'rtx 3090': 26800, 'rtx 3080 ti': 27000, 'rtx 3080': 25000, 'rtx 3070 ti': 23200, 'rtx 3070': 22300, 'rtx 3060 ti': 20200, 'rtx 3060': 16900, 'rtx 3050': 12800,
  'rtx 2080 ti': 21700, 'rtx 2080 super': 19500, 'rtx 2080': 18700, 'rtx 2070 super': 18000, 'rtx 2070': 16200, 'rtx 2060 super': 16300, 'rtx 2060': 14100,
  'gtx 1660 ti': 11700, 'gtx 1660 super': 11800, 'gtx 1660': 11500, 'gtx 1650 super': 10000, 'gtx 1650': 7800, 'gtx 1080 ti': 18500, 'gtx 1080': 15400, 'gtx 1070 ti': 14400, 'gtx 1070': 13500, 'gtx 1060': 10000, 'gtx 1050 ti': 6000, 'gtx 1050': 5000, 'gtx 970': 9600, 'gtx 960': 6000,
  'rx 9070 xt': 30000, 'rx 9070': 27500, 'rx 7900 xtx': 31000, 'rx 7900 xt': 28500, 'rx 7900 gre': 26000, 'rx 7800 xt': 24000, 'rx 7700 xt': 22000, 'rx 7600 xt': 16500, 'rx 7600': 16000,
  'rx 6950 xt': 26000, 'rx 6900 xt': 25000, 'rx 6800 xt': 24000, 'rx 6800': 21500, 'rx 6750 xt': 19500, 'rx 6700 xt': 19000, 'rx 6700': 17500, 'rx 6650 xt': 16000, 'rx 6600 xt': 15500, 'rx 6600': 13800, 'rx 6500 xt': 9000, 'rx 6400': 7000,
  'rx 5700 xt': 15000, 'rx 5700': 14000, 'rx 5600 xt': 13200, 'rx 5500 xt': 9500, 'rx 590': 9300, 'rx 580': 8800, 'rx 570': 7300, 'rx 480': 8400,
  'arc b580': 15000, 'arc b570': 13500, 'arc a770': 14000, 'arc a750': 13000, 'arc a580': 11500, 'arc a380': 5500,
  // Laptops
  'rtx 5090 laptop': 29000, 'rtx 5080 laptop': 26000, 'rtx 5070 ti laptop': 22000, 'rtx 5070 laptop': 19500, 'rtx 5060 laptop': 18000, 'rtx 5050 laptop': 15000,
  'rtx 4090 laptop': 28000, 'rtx 4080 laptop': 25500, 'rtx 4070 laptop': 19000, 'rtx 4060 laptop': 17500, 'rtx 4050 laptop': 14500,
  'rtx 3080 ti laptop': 21000, 'rtx 3080 laptop': 19000, 'rtx 3070 ti laptop': 18000, 'rtx 3070 laptop': 16500, 'rtx 3060 laptop': 14000, 'rtx 3050 ti laptop': 9000, 'rtx 3050 laptop': 8500,
  'rtx 2080 laptop': 14500, 'rtx 2070 laptop': 13000, 'rtx 2060 laptop': 11000, 'gtx 1660 ti laptop': 9500, 'gtx 1650 ti laptop': 7300, 'gtx 1650 laptop': 7000, 'gtx 1060 laptop': 8500, 'gtx 1050 ti laptop': 5300,
  // Built-in graphics
  'radeon 890m': 8500, 'radeon 880m': 7800, 'radeon 780m': 7300, 'radeon 760m': 6000, 'radeon 680m': 6000, 'radeon 660m': 4300, 'radeon vega 8': 2000, 'radeon graphics': 2500,
  'iris xe': 2800, 'arc graphics': 6000, 'uhd graphics 770': 1900, 'uhd graphics 630': 1400, 'uhd graphics 620': 1000, 'uhd graphics': 1200, 'hd graphics 620': 1000,
  'apple m1 max': 16500, 'apple m1 pro': 10500, 'apple m1': 5800, 'apple m2 max': 21000, 'apple m2 pro': 12500, 'apple m2': 7000, 'apple m3 max': 22000, 'apple m3 pro': 14000, 'apple m3': 9000, 'apple m4 max': 26000, 'apple m4 pro': 17000, 'apple m4': 10500
};
const CPU = {
  // Intel desktop
  'ultra 9 285k': 67000, 'ultra 7 265k': 59000, 'ultra 7 265kf': 59000, 'ultra 5 245k': 42000, 'ultra 5 245kf': 42000,
  'i9-14900k': 60000, 'i9-14900kf': 60000, 'i9-13900k': 59000, 'i9-13900kf': 59000, 'i7-14700k': 53000, 'i7-14700kf': 53000, 'i7-14700': 48000, 'i7-13700k': 46500, 'i7-13700kf': 46500, 'i7-13700': 42000,
  'i5-14600k': 39000, 'i5-14600kf': 39000, 'i5-13600k': 38000, 'i5-13600kf': 38000, 'i5-14400f': 25500, 'i5-14400': 25500, 'i5-13400f': 25000, 'i5-13400': 25000,
  'i9-12900k': 41000, 'i7-12700k': 34500, 'i7-12700kf': 34500, 'i7-12700': 31000, 'i5-12600k': 27500, 'i5-12600kf': 27500, 'i5-12400f': 19500, 'i5-12400': 19500, 'i3-12100f': 14200, 'i3-12100': 14200,
  'i9-11900k': 25500, 'i7-11700k': 24500, 'i7-11700': 22000, 'i5-11400f': 17200, 'i5-11400': 17200, 'i9-10900k': 23500, 'i7-10700k': 19500, 'i7-10700': 17500, 'i5-10600k': 14500, 'i5-10400f': 12200, 'i5-10400': 12200,
  'i9-9900k': 18000, 'i7-9700k': 14500, 'i7-9700': 13500, 'i5-9600k': 10800, 'i5-9400f': 9500, 'i5-9400': 9500, 'i7-8700k': 13700, 'i7-8700': 13000, 'i5-8400': 9200, 'i5-8500': 9500, 'i7-7700k': 9700, 'i7-7700': 8600, 'i5-7500': 6600, 'i7-6700k': 8800, 'i7-6700': 8000, 'i5-6500': 5600, 'i7-4790k': 8000, 'i7-4790': 7200, 'i5-4590': 5400,
  // AMD desktop
  'ryzen 9 9950x': 66000, 'ryzen 9 9900x': 54000, 'ryzen 7 9800x3d': 40000, 'ryzen 7 9700x': 37000, 'ryzen 5 9600x': 30000,
  'ryzen 9 7950x': 63000, 'ryzen 9 7950x3d': 62000, 'ryzen 9 7900x': 52000, 'ryzen 9 7900': 49000, 'ryzen 7 7800x3d': 34500, 'ryzen 7 7700x': 36000, 'ryzen 7 7700': 35000, 'ryzen 5 7600x': 28700, 'ryzen 5 7600': 27000,
  'ryzen 9 5950x': 46000, 'ryzen 9 5900x': 39000, 'ryzen 7 5800x3d': 28000, 'ryzen 7 5800x': 28000, 'ryzen 7 5700x3d': 26500, 'ryzen 7 5700x': 26800, 'ryzen 7 5700g': 24500, 'ryzen 5 5600x': 22000, 'ryzen 5 5600': 21500, 'ryzen 5 5600g': 19800, 'ryzen 5 5500': 19500,
  'ryzen 9 3900x': 32500, 'ryzen 7 3700x': 22500, 'ryzen 5 3600x': 18200, 'ryzen 5 3600': 17800, 'ryzen 7 2700x': 17500, 'ryzen 5 2600': 13200, 'ryzen 5 1600': 12300,
  // Intel laptop
  'i9-14900hx': 48000, 'i7-14650hx': 34000, 'i7-14700hx': 40000, 'i9-13900hx': 46000, 'i7-13650hx': 32000, 'i7-13700hx': 37000, 'i5-13450hx': 25000, 'i7-13700h': 28500, 'i7-13620h': 25000, 'i5-13500h': 24000, 'i5-13420h': 18000,
  'i7-12700h': 26500, 'i7-12650h': 23000, 'i5-12500h': 21500, 'i5-12450h': 16700, 'i7-1365u': 15500, 'i7-1355u': 15000, 'i5-1345u': 14700, 'i5-1335u': 14500, 'i7-1265u': 13800, 'i7-1255u': 13600, 'i5-1245u': 13400, 'i5-1235u': 13300,
  'i7-1185g7': 10700, 'i7-1165g7': 10400, 'i5-1145g7': 10000, 'i5-1135g7': 10000, 'i7-11800h': 21000, 'i5-11400h': 17000, 'i7-10750h': 12400, 'i7-10850h': 13000, 'i5-10300h': 8800, 'i7-9750h': 11200, 'i7-8750h': 10200,
  'i7-10610u': 6700, 'i5-10310u': 6600, 'i5-10210u': 6400, 'i7-10510u': 6800, 'i7-8665u': 6700, 'i7-8650u': 6700, 'i5-8365u': 6300, 'i5-8350u': 6200, 'i7-8550u': 6300, 'i5-8250u': 5900,
  'ultra 9 185h': 29000, 'ultra 7 165h': 26500, 'ultra 7 155h': 25000, 'ultra 5 125h': 21500, 'ultra 7 155u': 17000, 'ultra 5 125u': 15500, 'ultra 7 258v': 20000, 'ultra 5 226v': 17500,
  // AMD laptop
  'ryzen 9 8945hx': 55000, 'ryzen 9 7945hx': 55000, 'ryzen 9 7940hs': 30000, 'ryzen 7 8845hs': 29000, 'ryzen 7 7840hs': 28500, 'ryzen 7 8840hs': 26500, 'ryzen 7 7735hs': 24500, 'ryzen 5 7640hs': 23500, 'ryzen 5 7535hs': 18500,
  'ryzen 9 6900hx': 25000, 'ryzen 7 6800h': 23500, 'ryzen 9 5900hx': 23000, 'ryzen 7 5800h': 21000, 'ryzen 7 5800hs': 20500, 'ryzen 5 5600h': 17500, 'ryzen 7 4800h': 19000, 'ryzen 5 4600h': 14800,
  'ryzen 7 7730u': 18500, 'ryzen 5 7530u': 15000, 'ryzen 7 5700u': 15500, 'ryzen 5 5500u': 13000, 'ryzen 7 5825u': 17500, 'ryzen 5 5625u': 14500,
  'ryzen ai 9 hx 370': 35000, 'ryzen ai 9 365': 31000, 'ryzen ai 7 350': 28000, 'ryzen 7 260': 28000, 'ryzen 7 255': 27500, 'ryzen 5 220': 22000,
  // Apple
  'm1': 14200, 'm1 pro': 22000, 'm1 max': 22500, 'm1 ultra': 40000, 'm2': 15500, 'm2 pro': 26000, 'm2 max': 27000, 'm3': 19000, 'm3 pro': 27000, 'm3 max': 38000, 'm4': 23500, 'm4 pro': 35000, 'm4 max': 41000
};

const clean = (s) => String(s || '').toLowerCase().replace(/\(r\)|\(tm\)|nvidia|geforce|amd|intel|core\b|processor|graphics card|gpu\b/g, ' ').replace(/[^a-z0-9.+-]+/g, ' ').replace(/\s+/g, ' ').trim();
const LAPTOP = /laptop|mobile|max-q|max q/;

// The list's name for a chip (its model key), or null
export function modelKey(kind, name) {
  const n = ' ' + clean(name).replace(/(\d)\s+(ti|xt|super|xtx|gre)\b/g, '$1 $2') + ' ';
  const laptop = LAPTOP.test(n);
  const table = kind === 'gpu' ? GPU : CPU;
  let best = null;
  for (const k of Object.keys(table)) {
    const isLaptopKey = / laptop$/.test(k);
    const core = k.replace(/ laptop$/, '');
    if (kind === 'gpu' && isLaptopKey !== laptop) continue;
    // Whole words only: "rtx 3060" mustn't match "rtx 3060 ti"
    const re = new RegExp(`(^|[^a-z0-9])${core.replace(/[.+]/g, '\\$&')}($|[^a-z0-9])`);
    if (re.test(n) && (!best || core.length > best.replace(/ laptop$/, '').length)) best = k;
  }
  // A laptop card not in the list as a laptop: fall back to the desktop one at 80% (still a fair guess)
  if (!best && kind === 'gpu' && laptop) { const d = modelKey('gpu', String(name).replace(/laptop|mobile|max-?\s?q/gi, '')); return d ? d + ' ~laptop' : null; }
  return best;
}
export function listIndex(kind, key) {
  if (!key) return null;
  if (/ ~laptop$/.test(key)) return Math.round((GPU[key.replace(/ ~laptop$/, '')] || 0) * 0.8) || null;
  return (kind === 'gpu' ? GPU : CPU)[key] || null;
}
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// ---- Saved results (the Hub's reports, or the Hub's answer to a laptop) ------------------------
const ONLINE_KEY = 'pts-bench-online';
let cache = null;
export async function loadSamples() {
  if (cache) return cache;
  let samples = [];
  try {
    if (bridge.hubBench) { const r = await bridge.hubBench(); if (r && r.ok) samples = r.samples || []; }
    if (!samples.length) {
      const all = await bridge.results();
      for (const r of all || []) for (const kind of ['cpu', 'gpu']) if (r.bench && r.bench[kind] && r.bench[kind].score) samples.push({ kind, name: r.bench[kind].name, score: r.bench[kind].score });
    }
  } catch { /* none */ }
  cache = samples;
  return samples;
}
export const forgetSamples = () => { cache = null; };

// The online average for a chip not in the list (looked up once, remembered)
export async function onlineIndex(kind, name) {
  let memo = {};
  try { memo = JSON.parse(localStorage.getItem(ONLINE_KEY) || '{}'); } catch { /* none */ }
  const k = kind + ':' + clean(name);
  if (memo[k] !== undefined) return memo[k];
  if (!bridge.benchOnline) return null;
  const r = await bridge.benchOnline({ kind, name }).catch(() => null);
  const v = r && r.ok && r.index ? r.index : null;
  if (v) { memo[k] = v; try { localStorage.setItem(ONLINE_KEY, JSON.stringify(memo)); } catch { /* full */ } }
  return v;
}

// What should this chip score here? -> { expected, source, note, learning }
export async function expectFor(kind, name, opts = {}) {
  const samples = (opts.samples || await loadSamples()).filter((s) => s.kind === kind && s.score > 0);
  const key = modelKey(kind, name);
  const same = samples.filter((s) => (key ? modelKey(kind, s.name) === key : clean(s.name) === clean(name)));
  if (same.length >= PASS.sameModel) {
    return { expected: Math.round(median(same.map((s) => s.score))), source: 'hub', note: `${same.length} of this model tested on this Hub` };
  }
  // The ratio between our score and the online scale, from every machine tested here
  const ratios = samples.map((s) => { const i = listIndex(kind, modelKey(kind, s.name)); return i ? s.score / i : null; }).filter(Boolean);
  let index = listIndex(kind, key);
  let source = index ? 'list' : null;
  if (!index && opts.online !== false) { index = await onlineIndex(kind, name); if (index) source = 'online'; }
  if (!index) return { expected: null, source: null, note: 'No pass mark for this one yet: saved as the first', learning: null };
  if (ratios.length < PASS.learnFrom) return { expected: null, source, note: `Speed pass mark still learning: ${ratios.length} of ${PASS.learnFrom} machines tested on the Hub`, learning: { have: ratios.length, need: PASS.learnFrom } };
  return { expected: Math.round(index * median(ratios)), source, note: source === 'list' ? 'built-in list' : 'its online average' };
}

// The verdict for a score: { pct, speedSt }   ok | meh | bad | null (can't judge)
export function speedVerdict(score, expected) {
  if (!expected || !score) return { pct: null, speedSt: null };
  const pct = Math.round((score / expected) * 100);
  return { pct, speedSt: pct < PASS.fail ? 'bad' : pct < PASS.note ? 'meh' : 'ok' };
}

// What the last stress / 3D test measured, sent with the report so the Hub learns from it
export const lastBench = { cpu: null, gpu: null };
export const resetBench = () => { lastBench.cpu = null; lastBench.gpu = null; };
