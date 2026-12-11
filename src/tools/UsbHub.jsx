import { useEffect, useRef, useState } from 'react';
import { bridge } from '../lib/bridge.js';
import { deviceKey, guessPorts, hubBoxes, isOwn, noteBoxes, pluggedInto } from '../lib/hubWatch.js';

// USB hub / dock tester. Plug a USB stick or mouse into each port in turn: each port ticks by
// itself with its speed. Docks: a screen, network cable and headphones tick the same way.
// Only the hub / dock being tested is watched: the one that's always on this PC is ignored.
// Faults go red on the port: a port that only runs at USB 2 speed on a USB 3 hub (seen when
// the same stick ran at USB 3 in another port), or a port that's never seen anything.

const SOCKETS = {
  a: <><rect x="10" y="16" width="44" height="18" rx="2" fill="none" strokeWidth="2" /><rect x="16" y="20" width="32" height="6" rx="1" opacity="0.7" stroke="none" /></>,
  c: <><rect x="14" y="18" width="36" height="14" rx="7" fill="none" strokeWidth="2" /><rect x="21" y="23" width="22" height="4" rx="2" opacity="0.7" stroke="none" /></>,
  screen: <path d="M10 17 H54 V28 L48 34 H16 L10 28 Z" fill="none" strokeWidth="2" strokeLinejoin="round" />,
  eth: <path d="M14 14 H50 V36 H40 V40 H24 V36 H14 Z" fill="none" strokeWidth="2" strokeLinejoin="round" />,
  jack: <><circle cx="32" cy="25" r="9" fill="none" strokeWidth="2" /><circle cx="32" cy="25" r="3" stroke="none" /></>
};
function Port({ kind, label, st, sub }) {
  return (
    <div className={'hp ' + st}>
      <div className="hp-box">
        <svg width="64" height="50" viewBox="0 0 64 50" aria-hidden="true">{SOCKETS[kind]}</svg>
        {(st === 'ok' || st === 'bad') && <span className="hp-mark">{st === 'ok' ? '✓' : '✕'}</span>}
      </div>
      <b>{label}</b>
      <span>{sub || ' '}</span>
    </div>
  );
}

export default function UsbHub({ report, model, setModel }) {
  const [ports, setPorts] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [count, setCount] = useState(null);
  const seen = useRef({}); // port number -> { usb3, name, key }
  const speeds = useRef({}); // device -> fastest it has run at on this hub
  const startDisplays = useRef(null);
  const reported = useRef(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    let stop = false; let t = null;
    const poll = async () => {
      const r = await bridge.ports();
      if (stop) return;
      if (r && r.ok) {
        if (startDisplays.current == null) startDisplays.current = r.displays || 0;
        setPorts({ ...r.ports, displays: r.displays || 0 });
      }
      t = setTimeout(poll, 2000);
    };
    poll();
    return () => { stop = true; clearTimeout(t); };
  }, []);

  const boxes = ports ? hubBoxes(ports) : [];
  if (ports) noteBoxes(boxes);
  const testable = boxes.filter((b) => !isOwn(b.container));
  const box = testable.find((b) => b.container === chosen) || testable[testable.length - 1] || null;
  const boxKey = box ? box.container : '';

  // A different box: start again (right away, so its first reading isn't lost)
  const lastBox = useRef('');
  const fresh = !!box && lastBox.current !== boxKey;
  if (fresh) { lastBox.current = boxKey; seen.current = {}; speeds.current = {}; reported.current = false; }
  useEffect(() => {
    if (!box) return;
    setCount(guessPorts(box.name + ' ' + (model || '')));
    // Fill in the model for the CeX listing, unless the tester typed their own
    if (setModel && !String(model || '').trim() && !/^(usb 3 hub|usb hub|usb-c dock)$/i.test(box.name)) setModel(box.name);
  }, [boxKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // What's plugged into it right now. Each port is kept by its own number on the hub, with the
  // fastest speed it has managed; a device remembers the fastest it has run anywhere on this hub.
  if (box && ports) {
    for (const d of pluggedInto(ports, box)) {
      const key = deviceKey(d);
      speeds.current[key] = !!speeds.current[key] || d.usb3;
      const n = d.portNo || 100 + Object.keys(seen.current).length;
      const was = seen.current[n] || {};
      seen.current[n] = { usb3: d.usb3 || !!was.usb3, key: was.usb3 ? was.key : key };
    }
    // The same stick ran at USB 3 elsewhere but only USB 2 here = a damaged port
    for (const p of Object.values(seen.current)) p.slow = !p.usb3 && !!speeds.current[p.key] && box.superSpeed;
  }

  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 1000); return () => clearInterval(t); }, []);

  const n = count || 4;
  const nums = Object.keys(seen.current).map(Number).sort((a, b) => a - b);
  // One box per port number on the hub (1…n), plus any extra seen beyond that
  const slots = [...Array.from({ length: n }, (_, i) => i + 1), ...nums.filter((k) => k > n)];
  const firstOpen = slots.find((k) => !seen.current[k]);
  const good = nums.filter((k) => !seen.current[k].slow).length;
  const bad = nums.filter((k) => seen.current[k].slow);
  const screen = box && box.dock && ports && ports.displays > (startDisplays.current || 0);
  const net = box && box.net;
  const jack = box && box.sound.some((a) => /headphone|headset|line out|speakers/i.test(a.name));
  const allUsb = good >= n && !bad.length;
  const extrasDone = !box || !box.dock || ((!net || net.up) && screen);

  useEffect(() => {
    if (reported.current || !box) return;
    if (bad.length) { reported.current = true; report('fail', `${bad.map((k) => `Port ${k}`).join(', ')} only works at USB 2 speed`); return; }
    if (allUsb && extrasDone) { reported.current = true; report('pass', `All ${n} USB ports work${box.superSpeed ? ' at USB 3 speed' : ''}${box.dock ? `${net ? ', network' : ''}, screen output` : ''}`, { advance: true }); }
  }); // runs every reading

  if (!ports) return <div className="hint"><span className="dot wait" style={{ display: 'inline-block' }} /> Looking at the USB ports…</div>;

  const own = boxes.filter((b) => isOwn(b.container));
  return (
    <div className="tool hub-tool">
      {(!box || testable.length > 1) && (
        <div className="picker">
          <span className="eyebrow">Hub / dock to test</span>
          <div className="drive-list">
            {testable.map((b) => (
              <button key={b.container} type="button" className={'drive-row' + (box && b.container === box.container ? ' on' : '')} onClick={() => setChosen(b.container)}>
                <b>{b.name}</b><span>{b.dock ? 'Dock' : 'Hub'} · {b.superSpeed ? 'USB 3' : 'USB 2'}</span>
              </button>
            ))}
            {own.map((b) => (
              <div key={b.container} className="drive-row off" aria-disabled="true"><b>{b.name}</b><span>This PC’s own {b.dock ? 'dock' : 'hub'}: not tested</span></div>
            ))}
          </div>
          {!testable.length && <span className="muted" style={{ fontSize: 13 }}>Plug the hub or dock into this PC. It shows up here by itself.</span>}
        </div>
      )}
      {box && (
        <>
          <div className="hub-found"><i />Testing <b>{box.name}</b> · {box.dock ? 'dock' : 'hub'} · {box.superSpeed ? 'USB 3' : 'USB 2'}{own.length ? <span className="muted"> · this PC’s own {own[0].dock ? 'dock' : 'hub'} is ignored</span> : null}</div>
          <div className="hub-count">
            USB ports on it:
            {[2, 3, 4, 7, 10].map((k) => <button key={k} type="button" className={'which-chip' + (n === k ? ' on' : '')} aria-pressed={n === k} onClick={() => setCount(k)}>{k}</button>)}
            <span className="muted">{count === guessPorts(box.name + ' ' + (model || '')) ? 'Guessed from the name. Wrong? Tap the right number.' : ''}</span>
          </div>
          <div className="hub-strip-wrap">
            <span className="grid-title">USB · {Math.min(good, n)} of {n} working</span>
            <div className="hub-strip">
              {slots.map((k) => {
                const p = seen.current[k] || null;
                const waiting = !p && k === firstOpen;
                return <Port key={k} kind="a" label={k > 99 ? 'Port' : `Port ${k}`} st={!p ? (waiting ? 'now' : 'todo') : p.slow ? 'bad' : 'ok'} sub={!p ? (waiting ? 'plug in now' : '') : p.slow ? 'only USB 2' : p.usb3 ? 'USB 3' : 'USB 2'} />;
              })}
            </div>
          </div>
          {box.dock && (
            <div className="hub-strip-wrap">
              <span className="grid-title">Screens, network + sound</span>
              <div className="hub-strip">
                <Port kind="screen" label="Screen out" st={screen ? 'ok' : 'now'} sub={screen ? 'screen found' : 'plug a screen'} />
                {net && <Port kind="eth" label="Ethernet" st={net.up ? 'ok' : 'todo'} sub={net.up ? net.speed || 'connected' : 'plug a cable'} />}
                {box.sound.length > 0 && <Port kind="jack" label="Audio jack" st={jack ? 'ok' : 'todo'} sub={jack ? 'headphones found' : 'headphones'} />}
              </div>
            </div>
          )}
          <span className={'pad-line' + (bad.length ? ' bad' : allUsb && extrasDone ? ' ok' : '')}>
            {bad.length ? `${bad.map((k) => `Port ${k}`).join(', ')} only work${bad.length > 1 ? '' : 's'} at USB 2 speed: the same stick ran at USB 3 in another port.`
              : allUsb && extrasDone ? 'Every port works. Press PASS.'
                : 'Plug a USB stick or mouse into each port in turn. Use a USB 3 stick to catch slow ports. A port that never ticks doesn’t work.'}
          </span>
        </>
      )}
    </div>
  );
}
