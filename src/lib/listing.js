// Finds this machine's listing on CeX from what's actually inside it.
//   exact - same model, CPU, RAM, storage (and graphics card) -> box IDs per grade
//   near  - same model and CPU, but RAM / storage / graphics differ
//   none  - nothing on CeX -> price request
import { bridge } from './bridge.js';
import { colourName, gpuLabel, sameColour, machineName, mainDisk, parseListing, shortCpu, storageLabel } from './autoChecks.js';

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Some CeX listings are retired and point to another box:
//   "Acer Aspire KG271 27" 75Hz LED Monitor ** USE SMONACEKG271B**"
// Swap those for the listing they point to (looked up by its box ID), and drop duplicates.
const USE_RE = /\*\*\s*USE\s+([A-Z0-9][A-Z0-9-]{4,})\s*\*\*/i;
async function followUseCodes(hits) {
  const byId = new Map(hits.map((h) => [String(h.boxId).toUpperCase(), h]));
  const out = [];
  const seen = new Set();
  for (const h of hits) {
    const m = String(h.boxName).match(USE_RE);
    let real = h;
    if (m) {
      const code = m[1].toUpperCase();
      real = byId.get(code) || null;
      if (!real) {
        const res = await bridge.cexSearch(code).catch(() => null);
        real = res && res.ok ? res.hits.find((x) => String(x.boxId).toUpperCase() === code) || null : null;
        if (real) byId.set(code, real);
      }
      // Couldn't look it up: still use the box ID it points to, without the old box's prices
      if (!real) real = { ...h, boxId: code, boxName: String(h.boxName).replace(USE_RE, '').replace(/[\s,]+$/, '').trim(), sell: null, cash: null, exchange: null };
    }
    if (USE_RE.test(real.boxName) || seen.has(real.boxId)) continue;
    seen.add(real.boxId);
    out.push(real);
  }
  return out;
}

export async function findListing(info, deviceType, opts = {}) {
  if (!info) return { status: 'error', error: 'No scan' };
  const name = machineName(info, deviceType);
  const cpu = shortCpu(info.cpu);
  const disk = mainDisk(info);
  const target = {
    name,
    cpu,
    ramGB: info.ramGB || null,
    storageGB: disk ? disk.sizeGB : null,
    gpu: gpuLabel(info)
  };
  const query = [name, cpu].filter(Boolean).join(' ');

  const res = await bridge.cexSearch(query);
  if (!res || !res.ok) return { status: 'error', error: (res && res.error) || 'Search failed', query };
  // CeX writes Mac model numbers both ways ("MacBook Pro 18,3" and "18.3"): search the other way too
  let all = res.hits;
  if (/\d,\d/.test(query) || /\d\.\d/.test(name)) {
    const other = /\d,\d/.test(query) ? query.replace(/(\d),(\d)/g, '$1.$2') : query.replace(/(\d)\.(\d)/g, '$1,$2');
    const res2 = await bridge.cexSearch(other).catch(() => null);
    if (res2 && res2.ok) { const ids = new Set(all.map((h) => h.boxId)); all = [...all, ...res2.hits.filter((h) => !ids.has(h.boxId))]; }
  }

  const exact = [];
  const near = [];
  const hits = await followUseCodes(all);
  for (const hit of hits) {
    const p = parseListing(hit.boxName);
    if (!p || p.unreadable) continue;
    const nameOk = norm(p.name) === norm(name) || (name !== 'Custom' && norm(p.name).includes(norm(name)));
    const cpuOk = p.cpu && cpu ? norm(p.cpu) === norm(cpu) : true;
    if (!nameOk || !cpuOk) continue;

    const diffs = [];
    if (p.ramGB && target.ramGB && p.ramGB !== target.ramGB) diffs.push(`${p.ramGB}GB Ram`);
    if (p.storageGB && target.storageGB && Math.abs(p.storageGB - target.storageGB) / p.storageGB > 0.1) diffs.push(`${storageLabel(p.storageGB)} ${p.storageType || ''}`.trim());
    const gpuOk = target.gpu ? !!p.gpu && norm(target.gpu).includes(norm(p.gpu)) : !p.gpu;
    if (!gpuOk) diffs.push(p.gpu || 'no graphics card');
    // Apple silicon comes in versions with different GPU core counts (e.g. M1 Air 7-core / 8-core): CeX lists them separately
    if (info.gpuCores && p.gpuCores && p.gpuCores !== info.gpuCores) diffs.push(`${p.gpuCores}-core GPU`);
    // Colour (Macs): only the colour picked on the start screen is an exact match
    if (opts.colour && p.colour && !sameColour(p.colour, opts.colour)) diffs.push(colourName(p.colour));

    const item = { ...hit, grade: p.grade || '?', colour: p.colour || null, diffs };
    if (diffs.length) near.push(item); else exact.push(item);
  }

  const byGrade = (a, b) => String(a.grade).localeCompare(String(b.grade));
  exact.sort(byGrade);
  // One row per grade: CeX keeps some old duplicate listings it no longer buys (cash £0).
  // Keep the one CeX is buying; if two are still both live, keep the one with the better cash price.
  const buys = (h) => Number(h.cash) > 0 || Number(h.exchange) > 0;
  const perGrade = new Map();
  for (const h of exact) {
    const was = perGrade.get(h.grade);
    if (!was || (buys(h) && !buys(was)) || (buys(h) === buys(was) && Number(h.cash || 0) > Number(was.cash || 0))) perGrade.set(h.grade, h);
  }
  const oneEach = exact.filter((h) => perGrade.get(h.grade) === h || h.grade === '?');
  exact.length = 0;
  exact.push(...oneEach);
  // One row per different spec for the "close" list
  const seen = new Set();
  const nearUnique = near.filter((n) => { const k = n.diffs.join('|'); if (seen.has(k)) return false; seen.add(k); return true; });

  return {
    status: exact.length ? 'exact' : nearUnique.length ? 'near' : 'none',
    exact,
    near: nearUnique.slice(0, 4),
    query,
    mock: !!res.mock
  };
}

// Monitors, drives, headphones etc: find the listing from a model name / code.
// Exact = listings that contain the model code (the part with numbers in it).
export async function findByModel(model) {
  const query = String(model || '').trim();
  if (!query) return { status: 'none', exact: [], near: [], query };
  const res = await bridge.cexSearch(query);
  if (!res || !res.ok) return { status: 'error', error: (res && res.error) || 'Search failed', query };
  const words = query.split(/\s+/).map(norm).filter(Boolean);
  const codes = words.filter((w) => /\d/.test(w) && w.length >= 4);
  const must = codes.length ? codes : words;
  const hits = await followUseCodes(res.hits);
  const exact = hits
    .filter((h) => must.every((w) => norm(h.boxName).includes(w)))
    .map((h) => {
      const g = String(h.boxName).match(/(?:[,/]|\s-)\s*([A-C])\s*$/i);
      return { ...h, grade: g ? g[1].toUpperCase() : '?', label: h.boxName, diffs: [] };
    })
    .sort((a, b) => String(a.grade).localeCompare(String(b.grade)));
  return { status: exact.length ? 'exact' : 'none', exact: exact.slice(0, 9), near: [], query, mock: !!res.mock };
}
