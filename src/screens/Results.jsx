import { useEffect, useMemo, useState } from 'react';
import { bridge } from '../lib/bridge.js';
import { Icon, Mark } from '../components/HubPanel.jsx';

// Hub: everything tested, from this PC and from linked laptops (including reports that came in on a USB stick)
const FILTERS = [
  ['today', 'TODAY', (r) => new Date(r.finishedAt || r.savedAt).toDateString() === new Date().toDateString()],
  ['week', 'THIS WEEK', (r) => Date.now() - (r.finishedAt || r.savedAt || 0) < 7 * 86400000],
  ['computers', 'LAPTOPS + MACS', (r) => ['laptop', 'desktop', 'mac'].includes(r.device)],
  ['phones', 'PHONES', (r) => r.device === 'phone' || r.device === 'tablet'],
  ['other', 'EVERYTHING ELSE', (r) => !['laptop', 'desktop', 'mac', 'phone', 'tablet'].includes(r.device)],
  ['all', 'ALL', () => true]
];
const when = (t) => {
  if (!t) return '';
  const d = new Date(t);
  const time = d.toTimeString().slice(0, 5);
  return d.toDateString() === new Date().toDateString() ? time : `${d.getDate()}/${d.getMonth() + 1} ${time}`;
};
const where = (s) => (s === 'laptop' ? 'sent from the laptop' : s === 'usb stick' ? 'from a USB stick' : 'on the hub');

export default function Results({ copy }) {
  const [all, setAll] = useState(null);
  const [filter, setFilter] = useState('today');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const [copied, setCopied] = useState('');
  useEffect(() => {
    const load = () => bridge.results().then(setAll);
    load();
    return bridge.onResultAdded(load);
  }, []);
  const shown = useMemo(() => {
    if (!all) return [];
    const f = FILTERS.find((x) => x[0] === filter)[2];
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter((r) => (words.length ? true : f(r)) && words.every((w) => [r.title, r.serial, r.imei, r.testOrder, r.tester, r.boxId].join(' ').toLowerCase().includes(w)));
  }, [all, filter, q]);

  return (
    <main className="results-page">
      <div className="results-head">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="eyebrow">Hub · everything tested</span>
          <h1 className="title-xl">Results</h1>
        </div>
        <input className="results-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, serial, IMEI or test order" aria-label="Search results" />
      </div>
      <div className="results-filters" role="group" aria-label="Show">
        {FILTERS.map(([id, label]) => (
          <button key={id} type="button" className={'chip button' + (filter === id && !q ? ' on' : '')} onClick={() => { setFilter(id); setQ(''); }}>{label}</button>
        ))}
      </div>
      <div className="results-table">
        <div className="results-row head"><span>TIME</span><span /><span>DEVICE</span><span>RESULT</span><span>TESTER</span><span>TEST ORDER</span><span>WHERE</span></div>
        {all === null && <div className="results-empty">Loading…</div>}
        {all && shown.length === 0 && <div className="results-empty">{q ? 'Nothing matches that.' : 'Nothing tested in this range yet.'}</div>}
        {shown.map((r) => (
          <div key={r.id}>
            <button type="button" className={'results-row' + (open === r.id ? ' open' : '')} onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
              <span className="pixel">{when(r.finishedAt || r.savedAt)}</span>
              <Icon id={r.device} />
              <b>{r.title || r.device}</b>
              <span className={'results-verdict ' + (r.verdict === 'PASS' ? 'pass' : r.verdict === 'FAIL' ? 'fail' : '')}><Mark st={r.verdict === 'PASS' ? 'pass' : r.verdict === 'FAIL' ? 'fail' : 'todo'} />{r.verdict === 'PASS' ? 'PASS' : r.verdict === 'FAIL' ? 'FAIL' : 'NOT DONE'}</span>
              <span>{r.tester || '–'}</span>
              <span className="muted">{r.testOrder || '–'}</span>
              <span className="muted small">{where(r.source)}</span>
            </button>
            {open === r.id && (
              <div className="results-detail">
                <pre className="notes">{r.text || 'No notes saved.'}</pre>
                <div className="tool-row">
                  <button type="button" className="btn" onClick={async () => { await copy(r.text || ''); setCopied(r.id); setTimeout(() => setCopied(''), 1500); }}>{copied === r.id ? 'COPIED ✓' : 'COPY NOTES'}</button>
                  {r.pdf && bridge.inShell && <button type="button" className="btn" onClick={() => bridge.openReport(r.pdf)}>OPEN PDF ↗</button>}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </main>
  );
}
