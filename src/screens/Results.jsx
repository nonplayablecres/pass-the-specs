import { useEffect, useMemo, useState } from 'react';
import { bridge } from '../lib/bridge.js';
import { Icon, Mark } from '../components/HubPanel.jsx';
import { WordStamp } from '../components/Logo.jsx';
import CheckIcon from '../components/CheckIcon.jsx';

// Hub: Reports. Every test (tested on the hub, sent from a laptop / Mac, or brought on a USB stick),
// newest first, grouped by day. Click one for the readable report.

const DAY = 86400000;
const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const when = (r) => r.finishedAt || r.startedAt || r.savedAt || 0;
const hhmm = (t) => (t ? new Date(t).toTimeString().slice(0, 5) : '');
const mins = (r) => (r.startedAt && r.finishedAt ? Math.max(1, Math.round((r.finishedAt - r.startedAt) / 60000)) : null);
const RANGES = [['today', 'TODAY', 1], ['week', 'THIS WEEK', 7], ['month', 'THIS MONTH', 31], ['all', 'ALL', null]];
const KINDS = [['all', 'ALL DEVICES'], ['computers', 'COMPUTERS'], ['phones', 'PHONES'], ['other', 'OTHER']];
const VERDICTS = [['all', 'ANY RESULT'], ['PASS', 'PASSED'], ['FAIL', 'FAILED']];
const isComputer = (d) => ['laptop', 'desktop', 'mac'].includes(d);
const isPhone = (d) => d === 'phone' || d === 'tablet';
const WHERE = { hub: ['desktop', 'On the hub'], laptop: ['laptop', 'From the laptop'], 'usb stick': ['drive', 'From a USB stick'] };
const where = (r) => (r.source === 'laptop' && r.device === 'mac' ? ['mac', 'From the Mac'] : WHERE[r.source] || WHERE.hub);
const TESTER_COLOURS = ['#3b82f6', '#a855f7', '#f59e0b', '#14b8a6', '#ec4899', '#84cc16'];
const testerColour = (name) => TESTER_COLOURS[[...String(name || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % TESTER_COLOURS.length];
export const Tester = ({ name }) => (name
  ? <span className="tester"><span className="tester-dot" style={{ background: testerColour(name) }}>{name.trim()[0].toUpperCase()}</span>{name}</span>
  : <span className="muted">–</span>);
const dayTitle = (t) => {
  const d = startOfDay(t);
  const today = startOfDay(Date.now());
  return d === today ? 'TODAY' : d === today - DAY ? 'YESTERDAY' : new Date(t).toLocaleDateString('en-GB', { weekday: 'long' }).toUpperCase();
};
const Verdict = ({ v }) => (
  <span className={'results-verdict ' + (v === 'PASS' ? 'pass' : v === 'FAIL' ? 'fail' : '')}>
    <Mark st={v === 'PASS' ? 'pass' : v === 'FAIL' ? 'fail' : 'todo'} />{v === 'PASS' ? 'PASS' : v === 'FAIL' ? 'FAIL' : 'NOT DONE'}
  </span>
);

export default function Results({ copy }) {
  const [all, setAll] = useState(null);
  const [range, setRange] = useState('week');
  const [tester, setTester] = useState('all');
  const [kind, setKind] = useState('all');
  const [verdict, setVerdict] = useState('all');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(null);
  useEffect(() => {
    const load = () => bridge.results().then(setAll);
    load();
    return bridge.onResultAdded(load);
  }, []);

  const testers = useMemo(() => [...new Set((all || []).map((r) => r.tester).filter(Boolean))].sort(), [all]);
  const shown = useMemo(() => {
    if (!all) return [];
    const days = RANGES.find((x) => x[0] === range)[2];
    const from = days ? startOfDay(Date.now()) - (days - 1) * DAY : 0;
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter((r) => (words.length || when(r) >= from)
      && (tester === 'all' || r.tester === tester)
      && (kind === 'all' || (kind === 'computers' ? isComputer(r.device) : kind === 'phones' ? isPhone(r.device) : !isComputer(r.device) && !isPhone(r.device)))
      && (verdict === 'all' || r.verdict === verdict)
      && words.every((w) => [r.title, r.name, r.serial, r.imei, r.testOrder, r.tester, r.boxId].join(' ').toLowerCase().includes(w)));
  }, [all, range, tester, kind, verdict, q]);

  // Grouped by day
  const groups = [];
  for (const r of shown) {
    const d = startOfDay(when(r));
    if (!groups.length || groups[groups.length - 1].day !== d) groups.push({ day: d, items: [] });
    groups[groups.length - 1].items.push(r);
  }
  const week = (all || []).filter((r) => when(r) >= startOfDay(Date.now()) - 6 * DAY);
  const byTester = testers.map((n) => [n, week.filter((r) => r.tester === n).length]).filter(([, c]) => c).sort((a, b) => b[1] - a[1]);

  const openIdx = shown.findIndex((r) => r.id === openId);
  if (openId && openIdx !== -1) {
    return (
      <ReportView
        r={shown[openIdx]}
        copy={copy}
        onBack={() => setOpenId(null)}
        prev={openIdx > 0 ? shown[openIdx - 1] : null}
        next={openIdx < shown.length - 1 ? shown[openIdx + 1] : null}
        onGo={(r) => setOpenId(r.id)}
      />
    );
  }

  const select = (value, set, options, label) => (
    <label className="select-chip">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => set(e.target.value)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
    </label>
  );
  return (
    <main className="results-page">
      <div className="results-cols">
        <div className="results-mainCol">
          <div className="results-head">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="eyebrow">Hub · newest first</span>
              <h1 className="title-xl">Reports</h1>
            </div>
            <input className="results-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, serial, IMEI, order" aria-label="Search reports" />
          </div>
          <div className="results-filters" role="group" aria-label="Show">
            {RANGES.map(([id, label]) => <button key={id} type="button" className={'chip button' + (range === id && !q ? ' on' : '')} onClick={() => { setRange(id); setQ(''); }}>{label}</button>)}
            {select(tester, setTester, [['all', 'ANYONE'], ...testers.map((t) => [t, t.toUpperCase()])], 'Tested by')}
            {select(kind, setKind, KINDS, 'Device type')}
            {select(verdict, setVerdict, VERDICTS, 'Result')}
          </div>
          <div className="results-table">
            <div className="results-row head"><span>TIME</span><span /><span>DEVICE · WHERE</span><span>RESULT</span><span>TESTED BY</span><span>ORDER</span></div>
            {all === null && <div className="results-empty">Loading…</div>}
            {all && shown.length === 0 && <div className="results-empty">{q ? 'Nothing matches that.' : 'Nothing tested in this range yet.'}</div>}
            {groups.map((g) => (
              <div key={g.day}>
                <div className="results-day"><b>{dayTitle(g.day)}</b><span>{new Date(g.day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} · {g.items.length} test{g.items.length === 1 ? '' : 's'}</span></div>
                {g.items.map((r) => {
                  const [wIcon, wText] = where(r);
                  const fixes = (r.checks || []).filter((c) => c.status === 'fail').map((c) => c.title);
                  return (
                    <button key={r.id} type="button" className="results-row" onClick={() => setOpenId(r.id)}>
                      <span className="results-time">{hhmm(when(r))}</span>
                      <Icon id={r.device} />
                      <span className="results-device">
                        <b>{r.name || r.title || r.device}</b>
                        <span><span className="results-where"><Icon id={wIcon} size={16} />{wText}</span>{[mins(r) ? `${mins(r)} min` : '', fixes.slice(0, 2).join(', ')].filter(Boolean).join(' · ')}</span>
                      </span>
                      <Verdict v={r.verdict} />
                      <Tester name={r.tester} />
                      <span className="muted">{r.testOrder || '–'}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        <aside className="results-side">
          <div className="side-card">
            <span className="side-title">THIS WEEK</span>
            <div className="side-row"><span>Tested</span><b>{week.length}</b></div>
            <div className="side-row"><span>Passed</span><b style={{ color: 'var(--green-text)' }}>{week.filter((r) => r.verdict === 'PASS').length}</b></div>
            <div className="side-row"><span>Failed</span><b style={{ color: 'var(--red-text)' }}>{week.filter((r) => r.verdict === 'FAIL').length}</b></div>
          </div>
          {byTester.length > 0 && (
            <div className="side-card">
              <span className="side-label" style={{ paddingTop: 0 }}>BY TESTER</span>
              {byTester.map(([n, c]) => <div key={n} className="side-row"><Tester name={n} /><b>{c}</b></div>)}
            </div>
          )}
          <div className="side-card">
            <span className="side-label" style={{ paddingTop: 0 }}>SAVED ON THIS PC</span>
            <span className="side-note">A PDF for every test in the reports folder, named by date, device and test order.</span>
            {bridge.inShell && <button type="button" className="link-btn" style={{ color: 'var(--red-text)', minHeight: 0, justifyContent: 'flex-start' }} onClick={() => bridge.openFolder()}>OPEN THE FOLDER ↗</button>}
          </div>
        </aside>
      </div>
    </main>
  );
}

// One report, readable
function ReportView({ r, copy, onBack, prev, next, onGo }) {
  const [copied, setCopied] = useState(false);
  const checks = r.checks || [];
  const byHand = checks.filter((c) => !c.auto && c.status !== 'na');
  const auto = checks.filter((c) => c.auto && c.status !== 'na');
  const fixes = checks.filter((c) => c.status === 'fail');
  const notDone = checks.filter((c) => !c.status);
  const v = r.verdict;
  const date = r.startedAt || when(r);
  const took = mins(r);
  const events = (r.events || []).slice().sort((a, b) => a.t - b.t);
  const [wIcon, wText] = where(r);
  const meta = (icon, text) => <span className="report-meta-item">{icon}{text}</span>;
  return (
    <div className="report-view">
      <div className={'band ' + (v === 'PASS' ? 'pass' : v === 'FAIL' ? 'fail' : 'incomplete')}>
        <div className="band-inner">
          <WordStamp word={v === 'PASS' ? 'PASSED' : v === 'FAIL' ? 'FAILED' : 'NOT DONE'} cross={v !== 'PASS'} />
          <div className="band-text">
            <span className="band-title">{r.name || r.title}</span>
            <div className="report-meta">
              {meta(<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 3a9 9 0 100 18 9 9 0 100-18zM12 7v5l3 2" /></svg>,
                `${new Date(date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · ${hhmm(date)}${took ? `, took ${took} min` : ''}`)}
              {r.tester && meta(<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 4a4 4 0 100 8 4 4 0 100-8zM4 21a8 8 0 0116 0" /></svg>, r.tester)}
              {r.testOrder && meta(<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" /></svg>, r.testOrder)}
            </div>
          </div>
          <PrevNext prev={prev} next={next} onGo={onGo} onBack={onBack} />
        </div>
      </div>
      <main className="report-body">
        <div className="report-main">
          {fixes.map((c) => (
            <div key={c.id} className="issue"><Mark st="fail" size={24} /><span style={{ flex: 1 }}><b style={{ color: 'var(--text)' }}>{c.title}</b>{c.detail ? <span className="muted"> · {c.detail}</span> : null}</span></div>
          ))}
          {notDone.map((c) => (
            <div key={c.id} className="issue" style={{ background: 'var(--panel)', borderColor: 'var(--line)', borderLeftColor: '#f59e0b' }}><Mark st="warn" size={24} /><span style={{ flex: 1 }}><b style={{ color: 'var(--text)' }}>{c.title}</b><span className="muted"> · not done{c.detail === 'Skipped' ? ' (skipped)' : ''}</span></span></div>
          ))}
          <div className="report-cols">
            {byHand.length > 0 && (
              <div className="report-card grow">
                <span className="side-label" style={{ paddingTop: 0 }}>CHECKED BY HAND · {byHand.length}</span>
                {byHand.map((c) => (
                  <div key={c.id} className="report-check">
                    <Mark st={c.status === 'pass' ? 'pass' : c.status === 'fail' ? 'fail' : 'todo'} size={20} />
                    <CheckIcon check={c} size={16} className="report-check-icon" />
                    <span className="name">{c.title}{c.note ? <small> · {c.note}</small> : null}</span>
                    <span className="val">{c.detail}</span>
                  </div>
                ))}
              </div>
            )}
            {auto.length > 0 && (
              <div className="report-card side">
                <span className="side-label" style={{ paddingTop: 0 }}>CHECKED BY ITSELF · {auto.length}</span>
                {auto.map((c) => (
                  <div key={c.id} className="report-check small">
                    <Mark st={c.status === 'fail' ? 'fail' : c.status === 'diff' ? 'warn' : 'pass'} size={16} />
                    <span className="name">{c.title}</span>
                  </div>
                ))}
              </div>
            )}
            {!checks.length && <pre className="notes report-card grow">{r.text || 'No details saved.'}</pre>}
          </div>
        </div>
        <aside className="report-side">
          {(r.grade || r.sell != null) && (
            <div className="side-card">
              <span className="side-label" style={{ paddingTop: 0 }}>SOLD AS</span>
              <span className="sold-as"><b>{r.grade ? `GRADE ${r.grade}` : 'NO GRADE'}</b>{r.sell != null && <b className="price">£{r.sell}</b>}</span>
              <span className="side-note">{[r.boxId, r.cash != null ? `cash £${r.cash}` : ''].filter(Boolean).join(' · ')}</span>
            </div>
          )}
          {r.pdf && bridge.inShell && <button type="button" className="btn primary" onClick={() => bridge.openReport(r.pdf)}>OPEN PDF REPORT</button>}
          <button type="button" className="btn" onClick={async () => { await copy(r.text || ''); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'COPIED ✓' : 'COPY NOTES FOR MEPOS'}</button>
          <div className="side-card">
            <span className="side-label" style={{ paddingTop: 0 }}>WHAT HAPPENED</span>
            <div className="timeline">
              {events.length === 0 && <span className="side-note">No timeline saved for this one.</span>}
              {events.map((e, i) => (
                <div key={i} className="timeline-row"><span className="results-time">{hhmm(e.t)}</span><span>{e.text}{i === 0 && (r.serial || r.imei) ? ` (${r.imei ? 'IMEI ' + r.imei : 'serial ' + r.serial})` : ''}</span></div>
              ))}
            </div>
            <span className="results-where" style={{ paddingTop: 4 }}><Icon id={wIcon} size={16} />{wText}</span>
          </div>
        </aside>
      </main>
    </div>
  );
}

// Previous / next report (in the list's order) and back to the list
function PrevNext({ prev, next, onGo, onBack }) {
  const label = (r) => (r ? `${hhmm(when(r))} · ${r.name || r.title || r.device}` : '');
  return (
    <nav className="step-nav report-nav" aria-label="Other reports">
      <button type="button" className="step-nav-btn" onClick={onBack}>
        <span className="step-nav-arrow" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </span>
        <span className="step-nav-text"><small>BACK TO</small><b>ALL REPORTS</b></span>
      </button>
      <div className="report-nav-pair">
        <button type="button" className="step-nav-btn" onClick={() => onGo(prev)} disabled={!prev} title={label(prev)}>
          <span className="step-nav-arrow" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg></span>
          <span className="step-nav-text"><small>NEWER</small><b>{prev ? hhmm(when(prev)) : '–'}</b></span>
        </button>
        <button type="button" className="step-nav-btn next" onClick={() => onGo(next)} disabled={!next} title={label(next)}>
          <span className="step-nav-text"><small>OLDER</small><b>{next ? hhmm(when(next)) : '–'}</b></span>
          <span className="step-nav-arrow" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 5l7 7-7 7" /></svg></span>
        </button>
      </div>
    </nav>
  );
}
