import { useEffect, useRef, useState } from 'react';
import { bridge } from '../lib/bridge.js';
import { SETTINGS } from '../lib/autoChecks.js';

// Battery drain test, like the Chromebook one: charger out, sit for a minute, and see
// how much charge went ("drained 0.21% in 60 seconds", about 7h 50m at this rate).
// Uses the battery's own reading (mWh / mAh), which is far finer than the 1% steps on screen.
const fmtH = (h) => (!Number.isFinite(h) || h <= 0 ? '—' : h >= 24 ? '24h+' : `${Math.floor(h)}h ${String(Math.round((h % 1) * 60)).padStart(2, '0')}m`);

export default function Drain({ report }) {
  const secs = SETTINGS.drainSeconds;
  const [now, setNow] = useState(null); // latest reading
  const [phase, setPhase] = useState('wait'); // wait (charger in) | ready | running | done
  const [left, setLeft] = useState(secs);
  const [result, setResult] = useState(null);
  const startRef = useRef(null);
  const rates = useRef([]);

  // Keep reading the battery so we know when the charger comes out
  useEffect(() => {
    let stop = false, timer = 0;
    const poll = async () => {
      const r = await bridge.batteryNow();
      if (stop) return;
      setNow(r);
      if (r && r.ok && r.present) setPhase((p) => (p === 'wait' && !r.plugged ? 'ready' : p === 'ready' && r.plugged ? 'wait' : p));
      timer = setTimeout(poll, 3000);
    };
    poll();
    return () => { stop = true; clearTimeout(timer); };
  }, []);

  const begin = async () => {
    const first = await bridge.batteryNow();
    if (!first || !first.ok || first.plugged) { setPhase('wait'); return; }
    startRef.current = { ...first, t: performance.now() };
    rates.current = first.rate ? [first.rate] : [];
    setResult(null); setPhase('running'); setLeft(secs);
    const t0 = performance.now();
    const tick = setInterval(async () => {
      const gone = (performance.now() - t0) / 1000;
      setLeft(Math.max(0, Math.ceil(secs - gone)));
      if (gone < secs) {
        const mid = await bridge.batteryNow();
        if (mid && mid.ok) { if (mid.rate) rates.current.push(mid.rate); if (mid.plugged) { clearInterval(tick); setPhase('wait'); } }
        return;
      }
      clearInterval(tick);
      const end = await bridge.batteryNow();
      finish(end, (performance.now() - startRef.current.t) / 1000);
    }, 5000);
  };

  const finish = (end, seconds) => {
    const a = startRef.current;
    const full = a.full || end.full;
    let used = a.remaining != null && end.remaining != null ? a.remaining - end.remaining : 0;
    let how = 'measured';
    // Some batteries only update their charge every minute or so: use the drain rate instead
    if (used <= 0 && rates.current.length) {
      const avg = rates.current.reduce((x, y) => x + y, 0) / rates.current.length;
      used = (avg * seconds) / 3600;
      how = 'from drain rate';
    }
    if (!full || used <= 0) {
      setResult({ status: null, text: 'The battery didn’t report any change. Run it again, or check the battery by hand.' });
      setPhase('done');
      return;
    }
    const pct = (used / full) * 100;
    // How long a full charge would last at this rate (fairer than "time left", which depends on today's charge)
    const hours = full / ((used / seconds) * 3600);
    const text = `Drained ${pct.toFixed(2)}% in ${Math.round(seconds)} seconds · a full charge would last about ${fmtH(hours)} at this rate (${how})`;
    const bad = hours < SETTINGS.drainMinHours;
    setResult({ status: bad ? 'fail' : 'pass', text: bad ? text + ` · under ${SETTINGS.drainMinHours}h sitting idle` : text, pct, hours });
    setPhase('done');
    report(bad ? 'fail' : 'pass', text);
  };

  if (!bridge.hasBatteryNow) return <div className="hint">The battery drain test needs the newest app download.</div>;
  if (now && now.ok && now.present === false) return <div className="hint">No battery found on this machine.</div>;
  if (now && !now.ok) return <div className="hint">Couldn’t read the battery ({now.error}). Check it by hand.</div>;

  const pctNow = now && now.full && now.remaining != null ? ((now.remaining / now.full) * 100).toFixed(1) + '%' : now && now.percent != null ? now.percent + '%' : '…';
  return (
    <div className="tool" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tool-top">
        <span>{secs} SECONDS · CHARGER OUT · LEAVE IT IDLE</span>
        <span className="pixel" style={{ fontSize: 11, color: 'var(--text)' }}>{phase === 'running' ? `${String(left).padStart(2, '0')}s` : pctNow}</span>
      </div>
      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', fontSize: 14 }}>
        <span>Charge now: <b className="pixel" style={{ fontSize: 12 }}>{pctNow}</b></span>
        <span>Charger: <b style={{ color: now && now.plugged ? 'var(--amber)' : 'var(--green-text)' }}>{!now ? '…' : now.plugged ? 'PLUGGED IN' : 'UNPLUGGED ✓'}</b></span>
      </div>
      {phase === 'running' && <div className="bar big"><div style={{ width: `${((secs - left) / secs) * 100}%`, background: 'var(--red)' }} /></div>}
      {phase === 'wait' && <div className="warn">Unplug the charger to start. Leave the screen brightness as it is.</div>}
      {phase !== 'running' && (
        <button type="button" className="btn primary" disabled={phase === 'wait'} onClick={begin}>
          {phase === 'done' ? '↻ RUN AGAIN' : `▶ START ${secs}-SECOND DRAIN TEST`}
        </button>
      )}
      {result && <div className={result.status === 'fail' ? 'warn' : 'hint'}>{result.status === 'pass' ? '✓ ' : result.status === 'fail' ? '✕ ' : ''}{result.text}</div>}
    </div>
  );
}
