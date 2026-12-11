import { useEffect, useRef, useState } from 'react';
import { bridge } from '../lib/bridge.js';
import { Mark } from '../components/HubPanel.jsx';

// One phone step on the PC. The phone shows the step itself; this mirrors it, shows what the
// hub reads over USB (buttons, light level, the call, fingerprint) and passes answers along.
// PASS / FAIL on the phone arrive here and move the test on; the PC's own PASS / FAIL buttons
// (in the runner) move the phone on.
const KEY_NAMES = { volup: 'Volume up', voldown: 'Volume down', power: 'Power / side key' };

export default function PhoneStep({ check, phone, report, onBack = () => {}, progress = null }) {
  const serial = phone && phone.serial;
  const step = check.step;
  const [keys, setKeys] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [live, setLive] = useState({});
  const [screen, setScreen] = useState(null);
  const [lux, setLux] = useState(null);
  const [call, setCall] = useState('idle');
  const luxRange = useRef({ min: null, max: null });

  // Show this step on the phone
  useEffect(() => {
    if (!serial) return undefined;
    bridge.phoneAction(serial, 'goto', step);
    return undefined;
  }, [serial, step]);

  // Answers and readings from the phone
  useEffect(() => {
    if (!serial) return undefined;
    return bridge.onPhoneEvent((e) => {
      if (e.serial !== serial) return;
      if (e.type === 'answer' && e.step === step) {
        const extra = [e.detail, photos.length ? `${photos.length} photo(s)` : ''].filter(Boolean).join(' · ');
        report(e.status === 'skip' ? 'skip' : e.status, extra || (e.status === 'skip' ? 'Skipped on the phone' : `Answered on the phone`), { advance: true, now: true });
      } else if (e.type === 'key') setKeys((k) => (k.includes(e.key) ? k : [...k, e.key]));
      else if (e.type === 'photo') setPhotos((p) => [...p, { lens: e.lens, src: e.dataUrl, dark: e.dark }]);
      else if (e.type === 'live') setLive((l) => ({ ...l, ...e.data }));
      else if (e.type === 'back') onBack();
      else if (e.type === 'call') bridge.phoneAction(serial, 'call');
      else if (e.type === 'fingerprint') bridge.phoneAction(serial, 'fingerprint');
    });
  }, [serial, step, report, photos.length, onBack]);

  // What the hub reads over USB for some steps
  useEffect(() => {
    if (!serial) return undefined;
    let t = null;
    let stop = false;
    if (step === 'light') {
      luxRange.current = { min: null, max: null, dipped: false };
      // One reading at a time (a slow phone could pile them up), about every 700 ms
      const poll = async () => {
        if (stop) return;
        const r = await bridge.phoneAction(serial, 'lux');
        if (stop) return;
        if (r && r.lux != null) {
          const g = luxRange.current;
          g.max = g.max == null ? r.lux : Math.max(g.max, r.lux);
          g.min = g.min == null ? r.lux : Math.min(g.min, r.lux);
          // Covered = it fell to under half of the brightest reading (works in a dim shop too)
          if (g.max >= 4 && r.lux <= g.max * 0.5) g.dipped = true;
          const changed = g.dipped && r.lux > g.min * 1.5 + 1;
          setLux({ now: r.lux, changed, dipped: g.dipped });
          bridge.phoneAction(serial, 'tell', { type: 'lux', lux: r.lux, changed, dipped: g.dipped });
        } else { setLux((l) => l || { none: true }); bridge.phoneAction(serial, 'tell', { type: 'lux', lux: null }); }
        t = setTimeout(poll, 700);
      };
      poll();
      return () => { stop = true; clearTimeout(t); bridge.phoneAction(serial, 'luxDone'); };
    } else if (step === 'call') {
      t = setInterval(async () => {
        const r = await bridge.phoneAction(serial, 'callState');
        if (r && r.state) { setCall(r.state); bridge.phoneAction(serial, 'tell', { type: 'callState', state: r.state }); }
        if (r && r.state && r.state !== 'idle') {
          const pr = await bridge.phoneAction(serial, 'prox');
          if (pr && pr.near != null) { setLive((l) => ({ ...l, prox: pr.near || l.prox })); bridge.phoneAction(serial, 'tell', { type: 'prox', near: pr.near, now: pr.now }); }
        }
      }, 1500);
    } else if (step === 'unlock') {
      t = setInterval(async () => {
        const r = await bridge.phoneAction(serial, 'fpCount');
        if (r && r.count != null) { setLive((l) => ({ ...l, fingers: r.count })); bridge.phoneAction(serial, 'tell', { type: 'fp', count: r.count }); }
      }, 2000);
    }
    return () => { stop = true; clearInterval(t); };
  }, [serial, step]);

  // A picture of the phone's screen, refreshed every few seconds
  useEffect(() => {
    if (!serial || !bridge.inShell) return undefined;
    let alive = true;
    const grab = async () => {
      const r = await bridge.phoneAction(serial, 'screen');
      if (alive && r && r.ok) setScreen(r.dataUrl);
      if (alive) setTimeout(grab, 2500);
    };
    grab();
    return () => { alive = false; };
  }, [serial]);

  if (!serial) return <div className="warn">The phone isn’t connected any more. Plug it back in to carry on.</div>;

  const readings = [];
  if (step === 'buttons') ['volup', 'voldown', 'power'].forEach((k) => readings.push([KEY_NAMES[k], keys.includes(k) ? 'works' : 'press it', keys.includes(k) ? 'pass' : 'todo']));
  if (step === 'display') readings.push(['Touch grid', live.touch ? `${live.touch}/${live.total} squares` : 'on the phone', live.touch ? 'pass' : 'todo']);
  if (step === 'camera') { photos.forEach((p) => readings.push([p.lens, p.dark ? 'very dark photo' : 'photo taken', p.dark ? 'warn' : 'pass'])); if (live.flash != null) readings.push(['Flash', live.flash ? 'fired' : 'couldn’t control it', live.flash ? 'pass' : 'warn']); }
  if (step === 'light') readings.push(['Light sensor', !lux ? 'reading…' : lux.none ? 'no reading: check it dims by eye' : `${lux.now} lux · ${lux.changed ? 'covered + uncovered ✓' : lux.dipped ? 'covered ✓ · now take your hand away' : 'cover the top'}`, lux && lux.changed ? 'pass' : 'now']);
  if (step === 'speakers' && live.heard != null) readings.push(['Bottom speaker', live.heard ? 'heard by the mic' : 'not heard', live.heard ? 'pass' : 'warn']);
  if (step === 'speakers' && live.played) readings.push(['Speakers', 'played: listen for crackle', 'now']);
  if (step === 'mic' && live.level != null) readings.push(['Microphone', live.level > 6 ? 'picked up sound' : 'silent', live.level > 6 ? 'pass' : 'warn']);
  if (step === 'frequency' && live.heard != null) readings.push(['Tones heard', `${live.heard} of ${live.of}`, live.heard >= 3 ? 'pass' : 'warn']);
  if (step === 'movement' && live.tilt) readings.push(['Tilt, gyro, compass', 'all working', 'pass']);
  if (step === 'call') readings.push(['Call', call === 'connected' ? 'connected' : call === 'ringing' ? 'ringing…' : 'tap CALL 123 on the phone', call === 'connected' ? 'pass' : call === 'ringing' ? 'now' : 'todo']);
  if (step === 'call' && live.prox != null) readings.push(['Proximity', live.prox ? 'covered: screen went black ✓' : 'cover the top while it rings', live.prox ? 'pass' : 'now']);
  if (step === 'unlock') readings.push(['Fingerprints added', live.fingers ? String(live.fingers) : 'none yet', live.fingers ? 'pass' : 'todo']);

  return (
    <div className="phone-step">
      <div className="phone-step-main">
        <div className="phone-waiting-line" role="status"><span className="dot wait" />Waiting for the answer on the phone… or answer here.</div>
        {readings.length > 0 && (
          <div className="phone-readings">
            {readings.map(([name, val, st]) => (
              <div key={name} className="phone-reading">
                <span className={'mark ' + st} style={{ width: 20, height: 20 }}>{st === 'warn' ? '!' : null}</span>
                <span className="name">{name}</span>
                <span className="val">{val}</span>
              </div>
            ))}
          </div>
        )}
        {step === 'camera' && photos.length > 0 && (
          <div className="phone-photos">{photos.map((p, i) => <figure key={i}><img src={p.src} alt={`${p.lens} camera photo`} /><figcaption>{p.lens}</figcaption></figure>)}</div>
        )}
        {step === 'call' && call !== 'idle' && <button type="button" className="btn" onClick={() => bridge.phoneAction(serial, 'hangup')}>HANG UP + BACK TO THE TEST</button>}
        {step === 'unlock' && <button type="button" className="btn" onClick={() => bridge.phoneAction(serial, 'back')}>BACK TO THE TEST ON THE PHONE</button>}
      </div>
      <div className="phone-side">
        {progress && (
          <div className="phone-progress" aria-label="Progress">
            <span className="side-label" style={{ paddingTop: 0 }}>PROGRESS</span>
            {progress.items.map((c, i) => {
              const r = progress.results[c.id];
              const st = r && r.status === 'pass' ? 'pass' : r && r.status === 'fail' ? 'fail' : r && r.status === 'skip' ? 'skip' : i === progress.idx ? 'now' : 'todo';
              return (
                <div key={c.id} className={'phone-progress-row ' + st}>
                  <Mark st={st === 'skip' ? 'warn' : st} size={20} />
                  <span className="name">{c.title}</span>
                  <span className="val">{st === 'pass' ? 'passed' : st === 'fail' ? 'failed' : st === 'skip' ? 'skipped' : st === 'now' ? 'now' : ''}</span>
                </div>
              );
            })}
          </div>
        )}
        {phone.kind !== 'ios' && screen && (
          <div className="phone-mirror" aria-label="The phone's screen">
            <span className="side-label" style={{ paddingTop: 0 }}>LIVE FROM THE PHONE</span>
            <div className="phone-mirror-frame"><img src={screen} alt="" /></div>
          </div>
        )}
      </div>
    </div>
  );
}
