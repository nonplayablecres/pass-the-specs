// The full test report as one printable page (saved as a PDF next to the text report).
// Layout follows the device reports the store already uses: details, device info,
// every test with PASSED / FAILED, then the grade.
import JsBarcode from 'jsbarcode';
import { colourName } from './autoChecks.js';

const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function barcodeSvg(value) {
  if (!value) return '';
  try {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    JsBarcode(svg, value, { format: 'CODE128', height: 46, margin: 0, fontSize: 12, background: '#ffffff', lineColor: '#111111' });
    return svg.outerHTML;
  } catch { return ''; }
}

// Short reference for this test, e.g. 7F3A-20261204-1356
export function sessionId(serial, startedAt) {
  const t = new Date(startedAt || Date.now());
  let h = 0;
  for (const c of String(serial || '') + t.getTime()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const pad = (n) => String(n).padStart(2, '0');
  return `${h.toString(16).toUpperCase().slice(0, 4).padStart(4, '0')}-${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}-${pad(t.getHours())}${pad(t.getMinutes())}`;
}

const STATUS = { pass: ['PASSED', '#15803d', '✓'], fail: ['FAILED', '#c81e2b', '✕'], na: ['N/A', '#71717a', '–'], null: ['NOT DONE', '#b45309', '?'] };

export function reportHtml(d) {
  const info = d.info || {};
  const disk = (info.disks || [])[0];
  const b = info.battery || {};
  const rows = d.rows || [];
  const count = (s) => rows.filter((r) => r.status === s).length;
  const verdict = count('fail') ? 'FAIL' : rows.some((r) => !r.status) ? 'INCOMPLETE' : 'PASS';
  const vColour = verdict === 'PASS' ? '#15803d' : verdict === 'FAIL' ? '#c81e2b' : '#b45309';
  const when = new Date(d.finishedAt || Date.now()).toLocaleString('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const pair = (k, v) => (v === undefined || v === null || v === '' ? '' : `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`);
  const yes = (v) => (v ? 'Yes' : 'No');

  const details = [
    pair('Test complete', when),
    pair('Serial', info.serial || '-'),
    pair('Make', info.manufacturer),
    pair('Model', d.title || d.deviceName),
    pair('Device type', d.deviceType),
    pair('Test order', d.testOrder || '-'),
    pair('Tester', d.tester || '-'),
    pair('Box ID', d.boxId || '-'),
    pair('CeX listing', d.listing),
    pair('Tested in', d.elapsedText),
    pair('App version', 'Pass the Specs v' + d.version)
  ].join('');

  const deviceInfo = [
    pair('Processor', info.cpu),
    pair('Memory', info.ramGB ? info.ramGB + 'GB' : null),
    pair('Storage', disk ? `${disk.sizeGB}GB ${disk.type || ''}`.trim() : null),
    pair('Operating system', info.os && info.os.name),
    pair('Colour', d.colour ? colourName(d.colour) : null),
    pair('Battery health', b.present ? (b.healthPct != null ? b.healthPct + '%' : 'Unknown') : null),
    pair('Battery cycles', b.present ? b.cycles : null),
    pair('Find My / Activation Lock', info.findMy && info.findMy.known ? (info.findMy.on ? 'ON' : 'Off') : null),
    pair('iCloud signed in', info.icloud && info.icloud.known ? yes(info.icloud.signedIn) : null),
    pair('Drive encryption', info.encryption ? (info.encryption.state === 'on' ? 'On' : info.encryption.state === 'off' ? 'Off' : 'Unknown') : null),
    pair('Wi-Fi', info.wifi ? (info.wifi.present ? 'Present' : 'None') : null),
    pair('Bluetooth', info.bluetooth ? (info.bluetooth.present ? 'Present' : 'None') : null)
  ].filter(Boolean);
  const half = Math.ceil(deviceInfo.length / 2);

  const tests = rows.map((r) => {
    const [label, colour, mark] = STATUS[r.status] || STATUS.null;
    const detail = [r.detail, r.note].filter(Boolean).join(' · ');
    return `<div class="t"><span class="tn">${esc(r.title)}${detail ? `<small>${esc(detail)}</small>` : ''}</span><b style="color:${colour}">${label} ${mark}</b></div>`;
  }).join('');

  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(d.fileName || 'Report')}</title><style>
  @page { size: A4; margin: 10mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 10.5px/1.35 Arial, Helvetica, sans-serif; color: #111; }
  .head { display: flex; align-items: center; gap: 14px; padding-bottom: 8px; }
  .logo { border: 3px solid #e5121f; color: #e5121f; font: 900 20px Arial; padding: 4px 8px; letter-spacing: 0.02em; transform: rotate(-3deg); }
  .logo small { display: block; font-size: 8px; letter-spacing: 0.3em; }
  .bc svg { display: block; height: 58px; width: auto; }
  .title { margin-left: auto; text-align: right; }
  .title h1 { margin: 0; font-size: 18px; }
  .title div { color: #555; }
  .bar { background: #e5121f; color: #fff; font-weight: 700; padding: 4px 8px; margin-top: 10px; letter-spacing: 0.03em; }
  .box { border: 1px solid #ccc; padding: 8px 10px; }
  .row { display: flex; gap: 16px; }
  .row > * { flex: 1; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-weight: 700; padding: 2px 8px 2px 0; width: 42%; vertical-align: top; }
  td { padding: 2px 0; }
  .result { border: 1px solid #ccc; }
  .result th, .result td { border-bottom: 1px solid #ddd; padding: 4px 8px; }
  .verdict { font: 900 26px Arial; color: ${vColour}; }
  .tests { display: grid; grid-template-columns: 1fr 1fr; column-gap: 24px; }
  .t { display: flex; justify-content: space-between; gap: 10px; padding: 3px 0; border-bottom: 1px solid #eee; break-inside: avoid; }
  .t small { display: block; color: #666; font-size: 9px; }
  .t b { white-space: nowrap; }
  .foot { margin-top: 10px; color: #777; font-size: 9px; text-align: center; }
  </style></head><body>
  <div class="head">
    <div class="logo">☑ PASS<small>THE SPECS</small></div>
    <div class="bc">${barcodeSvg(info.serial || d.boxId)}</div>
    <div class="title"><h1>Device Test Report</h1><div>Test session ID: ${esc(d.session)}</div></div>
  </div>
  <div class="row">
    <div class="box"><b style="font-size:13px">Report details</b><table>${details}</table></div>
    <div><table class="result">
      <tr><th>Result</th><td class="verdict">${verdict}</td></tr>
      <tr><th>Passed</th><td>${count('pass')}</td></tr>
      <tr><th>Failed</th><td>${count('fail')}</td></tr>
      <tr><th>Not applicable</th><td>${count('na')}</td></tr>
      <tr><th>Not done</th><td>${rows.filter((r) => !r.status).length}</td></tr>
    </table></div>
  </div>
  <div class="bar">Device information</div>
  <div class="box row"><table>${deviceInfo.slice(0, half).join('')}</table><table>${deviceInfo.slice(half).join('')}</table></div>
  <div class="bar">Tests · ${rows.length} total · ${count('pass')} passed · ${count('fail')} failed · ${count('na')} N/A</div>
  <div class="box tests">${tests}</div>
  <div class="bar">Grade</div>
  <div class="box row">
    <table>${pair('Device test type', 'Buy-in')}${pair('Tester name', d.tester || '-')}${pair('Grade', d.grade || '-')}${pair('Price (sell)', d.sell != null ? '£' + d.sell : null)}</table>
    <table>${pair('Test order', d.testOrder || '-')}${pair('Box ID', d.boxId || '-')}${pair('Notes', d.notes || '-')}</table>
  </div>
  <div class="foot">Pass the Specs · generated ${esc(when)}</div>
  </body></html>`;
}
