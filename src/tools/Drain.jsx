import { useEffect, useRef, useState } from 'react';
import { bridge } from '../lib/bridge.js';
import { SETTINGS } from '../lib/autoChecks.js';
import { BigScore, ResultStrip } from '../components/ResultStrip.jsx';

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
  const [slow, setSlow] = useState(false); // waiting longer for a Mac's battery reading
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
    setResult(null); setPhase('running'); setLeft(secs + SETTLE); setSlow(false);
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
      // Nothing to go on yet (a Mac refreshes its battery reading about once a minute):
      // keep going, up to 2½ minutes, until there's a reading
      const nothing = !rates.current.length && !(startRef.current.remaining != null && mid.remaining != null && mid.remaining < startRef.current.remaining) && !mid.minutesLeft;
      if (nothing && gone < 150) { setSlow(true); return; }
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
    // The computer's own estimate, scaled up to a full charge, as a cross-check
    const osHours = end.minutesLeft && end.remaining && full ? (end.minutesLeft / 60) * (full / end.remaining) : null;
    // Macs only refresh the battery numbers about once a minute, so a short test can see no
    // change at all: then macOS's own estimate (averaged over several minutes) is used instead
    const fromOs = !byRate && !byDrop && !!osHours;
    const hours = byRate || byDrop || osHours;
    if (!hours) {
      setResult({ status: null, text: 'The battery didn’t report any change. Run it again, or check the battery by hand.' });
      setPhase('done');
      return;
    }
    const unit = end.unit === 'mWh' ? 'W' : 'mA';
    const draw = avgRate ? (unit === 'W' ? `${(avgRate / 1000).toFixed(1)} W` : `${Math.round(avgRate)} mA`) : `${((used / full) * 100).toFixed(2)}% in ${Math.round(seconds)} s`;
    const osText = osHours ? ` (${end.unit === 'mAh' ? 'macOS' : 'Windows'} estimates ${fmtH(osHours)})` : '';
    const text = fromOs
      ? `A full charge would last about ${fmtH(hours)} sitting idle (macOS’s own estimate, from the last few minutes)`
      : `Using ${draw} sitting idle · a full charge would last about ${fmtH(hours)}${osText}`;
    // Readings that don't add up never fail a machine: the tester checks by hand instead
    const disagree = !fromOs && osHours && (hours / osHours > 2.5 || osHours / hours > 2.5);
    if (disagree || hours < 0.25) {
      setResult({ status: null, text: `${text}. These readings don’t add up, so it can’t judge the battery: run it again, or watch the charge for a few minutes by hand.` });
      setPhase('done');
      return;
    }
    const bad = hours < SETTINGS.drainMinHours && (!osHours || osHours < SETTINGS.drainMinHours * 1.5);
    setResult({ status: bad ? 'fail' : 'pass', text: bad ? text + ` · under ${SETTINGS.drainMinHours}h sitting idle` : text, hours, fromOs, draw: fromOs ? null : draw });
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
      {phase === 'running' && <span className="muted" style={{ fontSize: 14 }}>{slow ? 'This machine only updates its battery reading about once a minute: a little longer…' : left > secs ? 'Letting it settle after unplugging…' : 'Measuring. Don’t touch it.'}</span>}
      {phase === 'wait' && <div className="warn">Unplug the charger to start. Leave the screen brightness as it is.</div>}
      {phase === 'done' && result && result.hours && result.status && <button type="button" className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={begin}>↻ Run again</button>}
      {phase !== 'running' && !(phase === 'done' && result && result.hours && result.status) && (
        <button type="button" className="btn primary" disabled={phase === 'wait'} onClick={begin}>
          {phase === 'done' ? '↻ RUN AGAIN' : '▶ START DRAIN TEST (ABOUT 35 SECONDS)'}
        </button>
      )}
      {result && result.hours && result.status && (() => {
        // A plain verdict on how long it lasts sitting idle: under 2h fails · 2–3h WEAK (passes) · 3–5h OK · 5h+ GOOD
        const h = result.hours;
        const min = SETTINGS.drainMinHours;
        const v = h >= 5 ? ['GOOD', 'ok'] : h >= 3 ? ['OK', 'ok'] : h >= min ? ['WEAK', 'meh'] : ['TOO SHORT', 'bad'];
        return (
          <>
            <BigScore label="LASTS ABOUT" value={fmtH(h)} sub="sitting idle on a full charge" />
            <ResultStrip word={v[0]} st={v[1]} pct={Math.min(125, (h / 8) * 125)} markAt={(min / 8) * 125}
              right={<><b>{fmtH(h)}</b> idle · pass mark {min}h</>}
              marks={[
                { t: h < min ? `Under ${min}h: fails` : h < 3 ? `${min}–3h: passes, noted` : h < 5 ? '3–5h: fine' : '5h+: lasts well', st: v[1] },
                ...(result.draw ? [{ t: `Using ${result.draw}`, st: 'ok' }] : [])
              ]}
              source={result.fromOs ? 'macOS’s own estimate' : ''} />
          </>
        );
      })()}
      {result && !(result.hours && result.status) && <div className={result.status === 'fail' ? 'warn' : 'hint'}>{result.status === 'pass' ? '✓ ' : result.status === 'fail' ? '✕ ' : ''}{result.text}</div>}
    </div>
  );
}
