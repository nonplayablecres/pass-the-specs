import { useEffect, useRef, useState } from 'react';
import CheckIcon from '../components/CheckIcon.jsx';
import { Mark } from '../components/HubPanel.jsx';
import JsBarcode from 'jsbarcode';
import { formatTime } from '../components/Header.jsx';
import { bridge } from '../lib/bridge.js';
import { askConfirm } from '../components/Confirm.jsx';
import Battery from '../components/Battery.jsx';
import Checklist from '../components/Checklist.jsx';
import { WordStamp } from '../components/Logo.jsx';
import { colourName } from '../lib/autoChecks.js';
import { reportHtml, sessionId } from '../lib/report.js';

function Barcode({ value }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current || !value) return;
    try {
      JsBarcode(ref.current, value, { format: 'CODE128', height: 70, margin: 0, fontSize: 14, background: '#ffffff', lineColor: '#111113' });
    } catch { /* invalid characters: leave blank */ }
  }, [value]);
  return value ? <svg ref={ref} role="img" aria-label={`Barcode ${value}`} /> : null;
}

// "…/14"/SB/A" -> "…/14"/Space Black": full colour names, grade shown separately
function prettyName(name) {
  const parts = String(name || '').split('/');
  if (parts.length > 1 && /^[A-C]$/i.test(parts[parts.length - 1].trim())) parts.pop();
  return parts.map((p) => { const n = colourName(p.trim()); return n && n !== p.trim() ? n : p; }).join('/').replace(/(?:,\s*|\s-\s*)[A-C]\s*$/i, '');
}

// One short burst of confetti behind the PASSED stamp (positions fixed so it looks the same every time)
const CONFETTI = Array.from({ length: 28 }, (_, i) => [(i * 37) % 100, 300 + ((i * 53) % 900), ['#22c55e', '#e3121c', '#f4f4f5', '#eab308'][i % 4]]);

const money = (v) => (v == null ? '-' : '£' + Number(v).toFixed(Number(v) % 1 ? 2 : 0));

function ListingPanel({ lookup, title, boxId, setBoxId, chosen }) {
  if (!lookup) return null;
  if (lookup.loading) return <div className="tool listing"><span className="dot wait" style={{ display: 'inline-block' }} /> Finding the CeX listing…</div>;
  if (lookup.status === 'error') return <div className="tool listing"><b className="muted">COULDN’T REACH CEX</b><span className="muted" style={{ fontSize: 14 }}>{lookup.error}. Type the box ID below if you have it.</span></div>;
  if (lookup.status === 'exact') {
    return (
      <div className="tool listing">
        <b style={{ color: 'var(--green-text)' }}>ON CEX ✓{lookup.mock ? ' (EXAMPLE)' : ''}</b>
        <span className="muted" style={{ fontSize: 14 }}>Pick the grade from the till:</span>
        <div className="grade-list" role="group" aria-label="Grades">
          {lookup.exact.map((h) => (
            <button key={h.boxId} type="button" className={'grade-row' + (h.boxId === boxId ? ' on' : '')} onClick={() => setBoxId(h.boxId)} aria-pressed={h.boxId === boxId}>
              <span className="grade-letter">{h.grade}</span>
              <span className="grade-name">{prettyName(h.boxName)}</span>
              <span className="grade-price">
                <b>{money(h.sell)}</b>
                <small>Cash {money(h.cash)} · Exch {money(h.exchange)}</small>
              </span>
            </button>
          ))}
        </div>
        {chosen && <span style={{ fontSize: 14 }}>Sell {money(chosen.sell)} · Cash {money(chosen.cash)} · Exchange {money(chosen.exchange)}</span>}
      </div>
    );
  }
  return (
    <div className="tool listing">
      <span className="price-request">PRICE REQUEST</span>
      <span style={{ fontSize: 14 }}>CeX doesn’t list <b style={{ userSelect: 'text' }}>{title || 'this spec'}</b>.</span>
      {lookup.near.length > 0 && (
        <div className="warn">
          <b>SAME MACHINE, DIFFERENT SPEC</b>
          {lookup.near.map((n) => <span key={n.boxId}>Listed with {n.diffs.join(' + ')} · {money(n.sell)}</span>)}
        </div>
      )}
    </div>
  );
}

// rows: every check with { id, title, status, detail, note, auto }
const SAVED = new Map();

// Laptop app, not linked yet: link from the result page too (not only at the start)
function LinkHere() {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const tidy = (v) => { const c = v.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8); return c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c; };
  const go = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    const r = await bridge.linkCode(code);
    setBusy(false);
    if (!r || !r.ok) setErr((r && r.error) || 'The hub didn’t answer. Check the code.');
  };
  return (
    <form className="link-here" onSubmit={go}>
      <span className="link-here-head"><b>NOT LINKED TO THE HUB</b><span>optional</span></span>
      <span className="link-here-row">
        <input value={code} onChange={(e) => { setCode(tidy(e.target.value)); setErr(''); }} placeholder="HUB CODE" aria-label="Hub code" autoCapitalize="characters" spellCheck={false} maxLength={9} />
        <button type="submit" className="btn" disabled={busy || code.replace('-', '').length < 8}>{busy ? '…' : 'LINK'}</button>
      </span>
      <span className="link-here-note">{err || 'Type the code from the hub’s screen and SAVE sends it there. Without it, the report saves to the USB stick.'}</span>
    </form>
  );
}

export default function Result({ kind, sent, link, onSend, saveKey, extra, onReportData, onEvent, info, colour, deviceType, startedAt, finishedAt, serial, items, results, onRetest, battery, rows, deviceName, listingName, specDiff, title, boxId, setBoxId, testOrder = '', setTestOrder, lookup, elapsed, version, onBack, onNew, onReset, resetAt, reportName, onReportText, copy }) {
  const [copied, setCopied] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  // What was saved (kept if you go back to the checks and return, so it doesn't look unsaved)
  const memoKey = `${saveKey}|${startedAt}`;
  const [saved, setSavedState] = useState(() => SAVED.get(memoKey) || null);
  const setSaved = (v) => { SAVED.set(memoKey, v); setSavedState(v); };
  // Only one listing matches: use its box ID straight away (still changeable)
  const autoPicked = useRef(false);
  useEffect(() => {
    if (autoPicked.current || boxId || !lookup || !lookup.exact || lookup.exact.length !== 1) return;
    autoPicked.current = true;
    setBoxId(lookup.exact[0].boxId);
  }, [lookup]); // eslint-disable-line react-hooks/exhaustive-deps
  // Tester name: remembered on this computer so it's only typed once per shift
  const [tester, setTester] = useState(() => { try { return localStorage.getItem('pts-tester') || ''; } catch { return ''; } });
  const changeTester = (v) => { setTester(v); try { localStorage.setItem('pts-tester', v); } catch { /* not saved */ } };
  const [battReport, setBattReport] = useState(null);

  const fails = rows.filter((r) => r.status === 'fail');
  const passes = rows.filter((r) => r.status === 'pass');
  const nas = rows.filter((r) => r.status === 'na');
  const open = rows.filter((r) => !r.status);
  const verdict = fails.length ? 'FAIL' : open.length ? 'INCOMPLETE' : 'PASS';
  const autos = rows.filter((r) => r.auto && r.status === 'pass');
  const notes = rows.filter((r) => r.note);
  const chosen = lookup && lookup.exact ? lookup.exact.find((h) => h.boxId === boxId) : null;
  const priceRequest = lookup && (lookup.status === 'near' || lookup.status === 'none');
  // Nothing on CeX for it (or no model to look up): it still saves, as a record that it was tested
  const noListing = !boxId && (!lookup || lookup.status === 'none');

  const text = [
    `Pass the Specs v${version}: ${verdict} ${passes.length}/${passes.length + fails.length}${nas.length ? ` (${nas.length} N/A)` : ''}`,
    testOrder ? `Test order: ${testOrder}` : null,
    tester.trim() ? `Tester: ${tester.trim()}` : null,
    title ? `Tested as: ${title}` : deviceName ? `Device: ${deviceName}` : null,
    serial ? `Serial: ${serial}` : null,
    chosen ? `CeX listing: ${chosen.boxName}` : null,
    boxId ? `Box ID: ${boxId}` : null,
    priceRequest ? `PRICE REQUEST: no CeX listing for ${title || 'this spec'}` : null,
    priceRequest && lookup.near.length ? `Closest listings: ${lookup.near.map((n) => n.diffs.join(' + ')).join(', ')}` : null,
    specDiff ? `DIFFERENT LISTING (not a fault): ${specDiff.differences.join(', ')}${listingName ? ` - listing was ${listingName}` : ''}` : null,
    ...fails.map((r) => `FAIL: ${r.title}${r.detail ? ' - ' + r.detail : ''}${r.note ? ' - ' + r.note : ''}`),
    ...open.map((r) => `NOT CHECKED: ${r.title}`),
    ...notes.filter((r) => r.status !== 'fail').map((r) => `Note (${r.title}): ${r.note}`),
    ...rows.filter((r) => r.id === 'm24' && r.detail).map((r) => `Battery: ${r.detail}`),
    ...rows.filter((r) => r.id === 'm11' && r.detail && r.status === 'pass').map((r) => `Stress test: ${r.detail}`),
    `Tested in ${formatTime(elapsed)} · ${new Date(finishedAt || Date.now()).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`,
    resetAt ? `Factory reset started ${new Date(resetAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : null
  ].filter(Boolean).join('\n');

  // Nothing is saved until SAVE is pressed. The report's details are kept ready for it.
  useEffect(() => {
    if (onReportText) onReportText(text);
    if (onReportData) onReportData({ pdfHtml: buildHtml(), tester: tester.trim(), grade: chosen ? chosen.grade : '', sell: chosen ? chosen.sell : null, cash: chosen ? chosen.cash : null, listing: chosen ? chosen.boxName : '' });
  }, [text, reportName, onReportText, tester, boxId]); // eslint-disable-line react-hooks/exhaustive-deps

  // SAVE (+ SEND TO HUB): laptop app saves text + PDF (+ battery report) next to the app and sends
  // it to the hub; the hub saves it into Reports. Pressing it again updates the same report.
  // The time lines move on by themselves (clock, timer), so they don't count as a change
  const signature = [text.split('\n').filter((l) => !/^Tested in |^Factory reset started /.test(l)).join('\n'), boxId, tester.trim(), testOrder].join('|');
  const [saving, setSaving] = useState(false);
  const dirty = !!(saved && saved.signature !== signature);
  const save = async () => {
    if (saving) return saved;
    setSaving(true);
    let local = null;
    if (kind !== 'hub' && bridge.inShell) {
      local = await bridge.saveFinal({ key: saveKey, name: reportName, text, html: buildHtml(), battery: !!(battery && battery.present) });
      if (local && local.battery) setBattReport(local.battery);
    } else if (!bridge.inShell) {
      local = await bridge.saveFinal({ key: saveKey, name: reportName, text, html: '' });
    }
    // Let the report data (grade, PDF layout) reach the app before it's sent
    await new Promise((r) => setTimeout(r, 50));
    const res = onSend ? await onSend({ again: !!saved }) : null;
    const out = { signature, at: Date.now(), local, sent: res };
    setSaved(out);
    setSaving(false);
    return out;
  };

  // Full PDF report (same layout as the store's device reports), saved next to the text one
  const buildHtml = () => reportHtml({
      info: info || { serial }, rows, title, deviceName, deviceType, testOrder, boxId, colour,
      listing: chosen ? chosen.boxName : '', tester: tester.trim(), grade: chosen ? chosen.grade : '', sell: chosen ? chosen.sell : null,
      notes: notes.map((r) => `${r.title}: ${r.note}`).join(' · '), version, finishedAt, elapsedText: formatTime(elapsed),
      session: sessionId(serial, startedAt), fileName: reportName
    });

  const next = async () => {
    if (!saved || dirty) {
      const yes = await askConfirm(saved ? 'You changed the report after saving it. Save the changes before the next test?' : 'This report isn’t saved yet. Save it before the next test?', { ok: saved ? 'SAVE CHANGES + NEXT' : 'SAVE + NEXT', cancel: 'GO BACK' });
      if (!yes) return;
      await save();
    }
    onNew();
  };

  const doCopy = async () => { await copy(text); setCopied(true); setTimeout(() => setCopied(false), 1500); };

  return (
    <>
      <div className={'band ' + verdict.toLowerCase()}>
        {verdict === 'PASS' && (
          <div className="band-confetti" aria-hidden="true">
            {CONFETTI.map(([left, delay, colour], i) => <i key={i} style={{ left: left + '%', animationDelay: delay + 'ms', background: colour }} />)}
          </div>
        )}
        <div className="band-inner">
          <WordStamp word={verdict === 'PASS' ? 'PASSED' : verdict === 'FAIL' ? 'FAILED' : 'NOT DONE'} cross={verdict !== 'PASS'} />
          <div className="band-text">
            <span className="side-label" style={{ paddingTop: 0, color: 'var(--text-2)' }}>RESULT · TESTED IN <span className="pixel" style={{ letterSpacing: 0 }}>{formatTime(elapsed)}</span></span>
            {(title || deviceName) && <span className="band-title">{title || deviceName}</span>}
            <span style={{ color: 'var(--text-2)' }}>
              {verdict === 'PASS' ? 'Everything checked out. Pick the grade and print the label.' : verdict === 'FAIL' ? `${fails.length} thing${fails.length > 1 ? 's' : ''} need${fails.length > 1 ? '' : 's'} fixing before it can go on sale.` : `${open.length} check${open.length > 1 ? 's' : ''} not done yet.`}
            </span>
          </div>
          <div className="scores">
            <div className="score"><span>PASS</span><span>{String(passes.length).padStart(2, '0')}</span></div>
            <div className="score"><span>FAIL</span><span>{String(fails.length).padStart(2, '0')}</span></div>
            <div className="score"><span>N/A</span><span>{String(nas.length).padStart(2, '0')}</span></div>
          </div>
        </div>
      </div>

      <main className="result">
        <section className="result-main">
          {extra}
          {(() => {
            const at = saved ? new Date(saved.at).toTimeString().slice(0, 5) : '';
            const toHub = saved && saved.sent && saved.sent.sent;
            const onStick = saved && saved.sent && saved.sent.waiting;
            const st = saving ? 'now' : !saved ? 'todo' : dirty ? 'warn' : kind === 'machine' && !toHub ? 'warn' : 'pass';
            const head = saving ? 'SAVING…' : !saved ? 'NOT SAVED YET' : dirty ? 'CHANGED SINCE SAVING' : kind !== 'machine' ? `SAVED TO REPORTS · ${at}` : toHub ? `SAVED + SENT TO THE HUB · ${at}` : onStick ? `SAVED TO THE USB STICK · ${at}` : `SAVED · ${at}`;
            const sub = !saved ? (noListing ? `Not on CeX? Press ${kind === 'machine' ? 'SAVE + SEND TO HUB' : 'SAVE TEST RECORD'} anyway: it keeps a record that it was tested, with every result.` : `Pick the grade${setTestOrder ? ', type the test order' : ''}, then press ${kind === 'machine' ? 'SAVE + SEND TO HUB' : 'SAVE REPORT'}.`)
              : dirty ? 'Press SAVE CHANGES to update the same report (it won’t make a second one).'
                : kind !== 'machine' ? 'It’s in Reports on this PC. Saving again updates it.'
                  : toHub ? `${saved.sent.hub || 'The hub'} has the full report. Safe to factory reset this machine.`
                    : onStick ? 'The hub wasn’t reachable. Plug the stick into the hub and it picks the report up by itself.' : 'Saved on this machine.';
            return (
              <div className={'sent-panel ' + (st === 'pass' ? 'ok' : st === 'warn' ? 'wait' : '')} role="status">
                <Mark st={st} size={32} />
                <div className="sent-text"><b>{head}</b><span>{sub}</span></div>
              </div>
            );
          })()}
          <Battery battery={battery} size="big" reportFile={battReport} />
          <ListingPanel lookup={lookup} title={title} boxId={boxId} setBoxId={setBoxId} chosen={chosen} />
          {specDiff && (
            <div className="warn" role="status">
              <b>DIFFERENT LISTING · NOT A FAULT</b>
              <span>{specDiff.differences.join(' · ')}</span>
              <span>This machine is <b style={{ userSelect: 'text' }}>{specDiff.actual}</b></span>
            </div>
          )}

          {(fails.length > 0 || open.length > 0) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span className="eyebrow" style={{ paddingBottom: 8 }}>Needs fixing</span>
              {fails.map((r) => (
                <div className="issue" key={r.id}>
                  <span className="issue-icon"><CheckIcon check={r} size={24} /><b>✕</b></span>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span style={{ fontSize: 18, lineHeight: '28px', fontWeight: 700 }}>{r.title}</span>
                    {(r.detail || r.note) && <span style={{ fontSize: 14, color: '#c4c4cc' }}>{[r.detail, r.note].filter(Boolean).join(' · ')}</span>}
                  </div>
                  {r.auto ? <span className="side-label" style={{ paddingTop: 0 }}>AUTO · RE-SCAN TO RECHECK</span>
                    : <button type="button" className="btn" style={{ minHeight: 'var(--h-sm)' }} onClick={() => onRetest(r.id)}>RE-TEST</button>}
                </div>
              ))}
              {open.map((r) => (
                <div className="issue" key={r.id} style={{ background: 'var(--panel)', borderColor: 'var(--line)', borderLeftColor: 'var(--line-strong)' }}>
                  <span className="issue-icon" style={{ color: 'var(--muted)' }}><CheckIcon check={r} size={24} /><b style={{ color: 'var(--muted)' }}>?</b></span><span style={{ flex: 1, fontSize: 18, lineHeight: '28px', fontWeight: 700 }}>{r.title}</span><button type="button" className="btn" style={{ minHeight: 'var(--h-sm)' }} onClick={() => onRetest(r.id)}>DO IT NOW</button>
                </div>
              ))}
            </div>
          )}

          {autos.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="eyebrow" style={{ color: 'var(--muted)' }}>Checked automatically</span>
              <div className="list2">
                {autos.map((r) => (
                  <div key={r.id}><CheckIcon check={r} size={24} style={{ color: 'var(--green-text)', flex: 'none' }} /><span>{r.title}</span><span className="v">{r.detail}</span></div>
                ))}
              </div>
            </div>
          )}

          {nas.length > 0 && <span className="muted" style={{ fontSize: 14 }}>Not applicable: {nas.map((r) => r.title).join(', ')}</span>}

          <div className="tool" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span className="eyebrow" style={{ color: 'var(--muted)' }}>Notes for MEPoS</span>
            <pre className="notes">{text}</pre>
          </div>
        </section>

        <aside className="result-side">
          <div className="label">
            <Barcode value={boxId} />
            {!boxId && <span style={{ fontSize: 14, lineHeight: '20px', color: '#52525b' }}>{lookup && lookup.status === 'exact' ? 'Pick the grade to make the barcode' : 'No barcode yet'}</span>}
            {chosen ? <span className="name">{chosen.boxName}</span> : (listingName || title) && <span className="name">{listingName || title}</span>}
            <input aria-label="Box ID" placeholder="Or type a box ID" value={boxId} onChange={(e) => setBoxId(e.target.value.toUpperCase())} />
          </div>
          {setTestOrder && (
            <label className="field side-field">Tester
              <input value={tester} onChange={(e) => changeTester(e.target.value)} placeholder="Your name" />
            </label>
          )}
          {setTestOrder && (
            <label className="field side-field">Test order
              <input value={testOrder} onChange={(e) => setTestOrder(e.target.value.toUpperCase().replace(/\s+/g, ''))} placeholder="e.g. ET1011444" />
            </label>
          )}
          {kind === 'machine' && !(link && link.status === 'linked') && <LinkHere />}

          {/* One main action: save. Once saved it turns green and says when. */}
          <button type="button" className={'btn side-save ' + (saved && !dirty ? 'saved' : 'primary')} onClick={save} disabled={saving}>
            {saving ? 'SAVING…' : saved && !dirty ? `✓ SAVED ${new Date(saved.at).toTimeString().slice(0, 5)}` : saved ? 'SAVE CHANGES' : kind === 'machine' ? 'SAVE + SEND TO HUB' : noListing ? 'SAVE TEST RECORD' : 'SAVE REPORT'}
          </button>
          {saved && saved.local && saved.local.ok && (
            <span className="side-saved" title={saved.local.pdf || saved.local.file}>
              {kind === 'hub' ? 'Saved to Reports' : saved.sent && saved.sent.sent ? 'Saved + sent to the Hub' : saved.sent && saved.sent.waiting ? 'Saved to the USB stick' : 'Saved on this machine'}
              {saved.local.pdf && bridge.inShell && <> · <button type="button" className="side-link" onClick={() => bridge.openReport(saved.local.pdf)}>Open PDF ↗</button></>}
            </span>
          )}

          {/* Small actions in one row */}
          <div className="side-row">
            <button type="button" className="side-sm" onClick={doCopy}>{copied ? '✓ Copied' : 'Copy notes'}</button>
            <button type="button" className="side-sm" onClick={() => { window.print(); if (onEvent) onEvent(`Label printed${chosen ? ` (grade ${chosen.grade})` : ''}`); }} disabled={!boxId} title={boxId ? undefined : 'Needs a box ID first'}>Print label</button>
            {items && <button type="button" className="side-sm" onClick={() => setListOpen(true)}>All checks</button>}
          </div>

          {onReset && (
            <>
              <div className="side-rule" />
              <button type="button" className="side-sm side-wide" onClick={onReset} disabled={open.length > 0 || (kind === 'machine' && (!saved || dirty))} title={kind === 'machine' && (!saved || dirty) ? 'Save the report first' : open.length ? 'Answer every check first' : undefined}>
                <span>{resetAt ? 'Factory reset started ✓' : 'Factory reset for sale'}</span><span className="side-hint">{kind === 'machine' && (!saved || dirty) ? 'save first' : '▶'}</span>
              </button>
            </>
          )}

          <span className="side-gap" />
          <div className="side-foot">
            <button type="button" className="side-link quiet" onClick={onBack}>← Back to checks</button>
            <button type="button" className="btn side-next" onClick={next}>NEXT TEST ▶</button>
          </div>
        </aside>
      </main>
      {listOpen && <Checklist items={items} results={results} onPick={(id) => { setListOpen(false); onRetest(id); }} onClose={() => setListOpen(false)} />}
    </>
  );
}
