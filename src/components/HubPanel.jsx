import { useEffect, useState } from 'react';
import { bridge } from '../lib/bridge.js';
import { DEVICE_TYPES } from '../data/checklists.js';

const icon = (id) => (DEVICE_TYPES.find((d) => d.id === id) || DEVICE_TYPES[0]).icon;
const Icon = ({ id, size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true" style={{ flex: 'none' }}><path d={icon(id)} /></svg>
);
export const Mark = ({ st, size = 20 }) => {
  if (st === 'pass' || st === 'fail') {
    return (
      <span className={'mark ' + st} style={{ width: size, height: size }}>
        <svg width={size / 2 + 2} height={size / 2 + 2} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={st === 'pass' ? 'M5 12.5l4.5 4.5L19 7.5' : 'M7 7l10 10M17 7L7 17'} />
        </svg>
      </span>
    );
  }
  if (st === 'warn') return <span className="mark warn" style={{ width: size, height: size }}>!</span>;
  return <span className={'mark ' + (st || 'todo')} style={{ width: size, height: size }} />;
};

const isToday = (t) => t && new Date(t).toDateString() === new Date().toDateString();

// Hub start screen, right-hand side: laptops being tested right now + today's numbers
export default function HubPanel({ phoneRows = [] }) {
  const [linked, setLinked] = useState([]);
  const [results, setResults] = useState([]);
  const [hub, setHub] = useState(null);
  useEffect(() => {
    bridge.linked().then(setLinked);
    bridge.results().then(setResults);
    bridge.hubInfo().then(setHub);
    const a = bridge.onLinked(setLinked);
    const b = bridge.onResultAdded(() => bridge.results().then(setResults));
    const c = bridge.onHubInfo(setHub);
    return () => { a(); b(); c(); };
  }, []);
  const today = results.filter((r) => isToday(r.finishedAt || r.savedAt));
  const passed = today.filter((r) => r.verdict === 'PASS').length;
  const failed = today.filter((r) => r.verdict === 'FAIL').length;
  const [sure, setSure] = useState(false);
  // Laptops leave the list when they close (they say goodbye), when they go quiet for a while
  // (died, lost Wi-Fi: newer apps send a heartbeat every 10 s), or when ✕ is pressed here.
  const [dismissed, setDismissed] = useState(() => new Set());
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 5000); return () => clearInterval(t); }, []);
  const now = Date.now();
  const goneSessions = new Set(linked.filter((m) => m.closedAll && m.session).map((m) => m.session));
  const shown = linked
    .filter((m) => !dismissed.has(m.id) && !m.closed && !(m.session && goneSessions.has(m.session)))
    .map((m) => ({ ...m, quiet: !m.done && m.session && now - m.seen > 35000 }))
    .filter((m) => !(m.quiet && now - m.seen > 120000));
  const dismiss = (id) => setDismissed((d) => new Set([...d, id]));
  return (
    <aside className="home-aside" aria-label="Linked machines">
      {hub && hub.linkCode && (
        <div className="side-card link-card">
          <div className="side-head">
            <span className="side-label" style={{ paddingTop: 0 }}>HUB CODE</span>
            <span className={'online ' + (hub.online ? 'on' : 'off')}><i />{hub.online ? 'ONLINE' : 'OFFLINE'}</span>
          </div>
          <span className="link-code-big" aria-label={'Hub code ' + hub.linkCode.split('').join(' ')}>{hub.linkCode}</span>
          <span className="side-note">{hub.online ? 'Type this on the laptop or Mac being tested. Same network as this PC? It links by itself.' : 'This PC can’t reach the internet right now. Laptops on the same network still link, and reports wait on the USB stick.'}</span>
          {!sure ? (
            <button type="button" className="link-btn small" onClick={() => setSure(true)}>New code…</button>
          ) : (
            <span className="new-code-ask">Only if the code got out: laptops mid-test with the old one stop sending.
              <span style={{ display: 'flex', gap: 12 }}>
                <button type="button" className="link-btn small danger" onClick={async () => { setHub(await bridge.hubNewCode()); setSure(false); }}>Make a new code</button>
                <button type="button" className="link-btn small" onClick={() => setSure(false)}>Keep this one</button>
              </span>
            </span>
          )}
        </div>
      )}
      <div className="side-card">
        <div className="side-head">
          <span className="side-title">LINKED</span>
          <span className="pixel">{shown.length + phoneRows.length}</span>
        </div>
        {shown.length === 0 && phoneRows.length === 0 && <span className="side-note">Nothing right now. Phones on the hub and laptops or Macs with the hub code show up here while they’re tested.</span>}
        {phoneRows.map((m) => (
          <div key={m.serial} className={'linked-row ' + m.st}>
            <div className="linked-top">
              <Icon id="phone" />
              <span className="linked-name"><b>{m.name}</b><span>{m.sub}</span></span>
              <Mark st={m.st} />
            </div>
            <div className="linked-bar"><div style={{ width: m.pct + '%' }} /></div>
          </div>
        ))}
        {shown.map((m) => {
          const pct = m.done ? 100 : m.total ? Math.round((Math.min(m.step || 0, m.total) / m.total) * 100) : 0;
          const st = m.quiet ? 'quiet' : m.done ? (m.verdict === 'FAIL' ? 'fail' : 'pass') : 'now';
          return (
            <div key={m.id} className={'linked-row ' + st}>
              <div className="linked-top">
                <Icon id={m.device || 'laptop'} />
                <span className="linked-name">
                  <b>{m.machine || 'Laptop'}</b>
                  <span>{m.quiet ? 'Closed or offline · leaves the list in a moment' : [m.tester, m.done ? (m.verdict === 'FAIL' ? 'failed · report saved' : 'passed · report saved') : `step ${m.step || 0} of ${m.total || '?'}${m.current ? ' · ' + m.current : ''}`].filter(Boolean).join(' · ')}</span>
                </span>
                {!m.quiet && <Mark st={st} />}
                <button type="button" className="linked-x" onClick={() => dismiss(m.id)} aria-label={`Remove ${m.machine || 'laptop'} from the list`} title="Remove from the list">✕</button>
              </div>
              <div className="linked-bar"><div style={{ width: pct + '%' }} /></div>
            </div>
          );
        })}
      </div>
      <div className="side-card">
        <span className="side-label" style={{ paddingTop: 0 }}>TODAY</span>
        <div className="side-row"><span>Tested</span><b>{today.length}</b></div>
        <div className="side-row"><span>Passed</span><b style={{ color: 'var(--green-text)' }}>{passed}</b></div>
        <div className="side-row"><span>Failed</span><b style={{ color: 'var(--red-text)' }}>{failed}</b></div>
      </div>
    </aside>
  );
}

export { Icon };
