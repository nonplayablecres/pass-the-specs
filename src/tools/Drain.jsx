import { useEffect, useRef, useState } from 'react';
import { bridge } from '../lib/bridge.js';
import { SETTINGS } from '../lib/autoChecks.js';

// Battery drain test, like the Chromebook one: charger out, sit for a minute, and see
// how much charge went ("drained 0.21% in 60 seconds", about 7h 50m at this rate).
// Uses the battery's own reading (mWh / mAh), which is far finer than the 1% steps on screen.
// The first seconds after unplugging aren't typical (screen and chip settle down), so it waits
// SETTLE seconds before it starts measuring. It stops early once the battery's own power
// reading holds steady (usually about 35 s in all); if it keeps jumping it runs the full time.
const SETTLE = 10;
const STEADY_READINGS = 4; // 4 readings 5 s apart…
const STEADY_SPREAD = 0.1; // …all within 10% of their average
const steady = (list) => {
  if (list.length < STEADY_READINGS) return false;
  const last = list.slice(-STEADY_READINGS);
  const avg = last.reduce((a, b) => a + b, 0) / last.length;
  return avg > 0 && last.every((v) => Math.abs(v - avg) / avg <= STEADY_SPREAD);
};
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
    setResult(null); setPhase('running'); setLeft(secs + SETTLE);
    rates.current = [];
    startRef.current = null;
    const t0 = performance.now();
    const tick = setInterval(async () => {
      const gone = (performance.now() - t0) / 1000;
      setLeft(Math.max(0, Math.ceil(secs + SETTLE - gone)));
      const mid = await bridge.batteryNow();
      if (!mid || !mid.ok) return;
      if (mid.plugged) { clearInterval(tick); setPhase('wait'); return; }
      if (gone < SETTLE) return;
      if (!startRef.current) { startRef.current = { ...mid, t: performance.now() }; return; }
      if (mid.rate) rates.current.push(mid.rate);
      if (gone < secs + SETTLE && !steady(rates.current)) return;
      clearInterval(tick);
      finish(mid, (performance.now() - startRef.current.t) / 1000);
    }, 5000);
  };

  const finish = (end, seconds) => {
    const a = startRef.current;
    const full = end.full || a.full;
    const avgRate = rates.current.length ? rates.current.reduce((x, y) => x + y, 0) / rates.current.length : null;
    const used = a.remaining != null && end.remaining != null ? a.remaining - end.remaining : 0;
    // How long a full charge would last at this rate (fairer than "time left", which depends on today's charge)
    const byRate = full && avgRate ? full / avgRate : null;
    const byDrop = full && used > 0 ? full / ((used / seconds) * 3600) : null;
    const hours = byRate || byDrop;
    // The computer's own estimate, scaled up to a full charge, as a cross-check
    const osHours = end.minutesLeft && end.remaining && full ? (end.minutesLeft / 60) * (full / end.remaining) : null;
    if (!hours) {
      setResult({ status: null, text: 'The battery didn’t report any change. Run it again, or check the battery by hand.' });
      setPhase('done');
      return;
    }
    const unit = end.unit === 'mWh' ? 'W' : 'mA';
    const draw = avgRate ? (unit === 'W' ? `${(avgRate / 1000).toFixed(1)} W` : `${Math.round(avgRate)} mA`) : `${((used / full) * 100).toFixed(2)}% in ${Math.round(seconds)} s`;
    const osText = osHours ? ` (${end.unit === 'mAh' ? 'macOS' : 'Windows'} estimates ${fmtH(osHours)})` : '';
    const text = `Using ${draw} sitting idle · a full charge would last about ${fmtH(hours)}${osText}`;
    // Readings that don't add up never fail a machine: the tester checks by hand instead
    const disagree = osHours && (hours / osHours > 2.5 || osHours / hours > 2.5);
    if (disagree || hours < 0.25) {
      setResult({ status: null, text: `${text}. These readings don’t add up, so it can’t judge the battery: run it again, or watch the charge for a few minutes by hand.` });
      setPhase('done');
      return;
    }
    const bad = hours < SETTINGS.drainMinHours && (!osHours || osHours < SETTINGS.drainMinHours * 1.5);
    setResult({ status: bad ? 'fail' : 'pass', text: bad ? text + ` · under ${SETTINGS.drainMinHours}h sitting idle` : text, hours });
    setPhase('done');
    report(bad ? 'fail' : 'pass', text);
  };

  if (!bridge.hasBatteryNow) return <div className="hint">The battery drain test needs the newest app download.</div>;
  if (now && now.ok && now.present === false) return <div className="hint">No battery found on this machine.</div>;
  if (now && !now.ok) return <div className="hint">Couldn’t read the battery ({now.error}). Check it by hand.</div>;

  const pctNow = now && now.percent != null ? now.percent + '%' : now && now.full && now.remaining != null ? Math.round((now.remaining / now.full) * 100) + '%' : '…';
  return (
    <div className="tool" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tool-top">
        <span>ABOUT 35 SECONDS · CHARGER OUT · LEAVE IT IDLE</span>
        <span className="pixel" style={{ fontSize: 8, color: 'var(--text)' }}>{phase === 'running' ? `${String(left).padStart(2, '0')}s` : pctNow}</span>
      </div>
      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', fontSize: 14 }}>
        <span>Charge now: <b className="pixel" style={{ fontSize: 8 }}>{pctNow}</b></span>
        <span>Charger: <b style={{ color: now && now.plugged ? 'var(--amber)' : 'var(--green-text)' }}>{!now ? '…' : now.plugged ? 'PLUGGED IN' : 'UNPLUGGED ✓'}</b></span>
      </div>
      {phase === 'running' && <div className="bar big"><div style={{ width: `${((secs + SETTLE - left) / (secs + SETTLE)) * 100}%`, background: 'var(--red)' }} /></div>}
      {phase === 'running' && <span className="muted" style={{ fontSize: 14 }}>{left > secs ? 'Letting it settle after unplugging…' : 'Measuring. Don’t touch it.'}</span>}
      {phase === 'wait' && <div className="warn">Unplug the charger to start. Leave the screen brightness as it is.</div>}
      {phase !== 'running' && (
        <button type="button" className="btn primary" disabled={phase === 'wait'} onClick={begin}>
          {phase === 'done' ? '↻ RUN AGAIN' : '▶ START DRAIN TEST (ABOUT 35 SECONDS)'}
        </button>
      )}
      {result && result.hours && result.status && (() => {
        // A plain verdict on how long it lasts sitting idle: GOOD 4h+ · OK 2–4h · WEAK 1–2h · BAD under 1h
        const h = result.hours;
        const v = h >= 4 ? ['GOOD', 'ok', 'Lasts well: normal for this kind of laptop.'] : h >= 2 ? ['OK', 'meh', 'Fine for use on the go, a bit short of new.'] : h >= SETTINGS.drainMinHours ? ['WEAK', 'meh', 'Worn: worth mentioning, still passes.'] : ['BAD', 'bad', 'Runs down too fast: fails.'];
        return (
          <div className={'drain-verdict ' + v[1]} role="status">
            <div className="drain-head"><b>BATTERY · {v[0]}</b><span>{fmtH(h)} sitting idle</span></div>
            <div className="drain-scale" aria-hidden="true">
              <i style={{ width: `${Math.min(100, (h / 8) * 100)}%` }} />
              <span style={{ left: '12.5%' }}>1h</span><span style={{ left: '25%' }}>2h</span><span style={{ left: '50%' }}>4h</span><span style={{ left: '100%' }}>8h+</span>
            </div>
            <span className="drain-why">{v[2]}</span>
          </div>
        );
      })()}
      {result && <div className={result.status === 'fail' ? 'warn' : 'hint'}>{result.status === 'pass' ? '✓ ' : result.status === 'fail' ? '✕ ' : ''}{result.text}</div>}
    </div>
  );
}
