import { useEffect, useRef, useState } from 'react';

// Controller tester.
// - Draws the controller with labels for its brand (PlayStation, Xbox, Nintendo).
// - Each button turns red while held and green once it has been tested.
// - Sticks: moving them is fine. Drift is only judged when the stick is let go
//   and has settled. "Full range" ticks once the stick reaches all four edges.

const DRIFT = 0.1; // resting further than this from centre = drift
const EDGE = 0.85; // how far counts as reaching the edge

const LABELS = {
  ps: { 0: '✕', 1: '○', 2: '□', 3: '△', 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2', 8: 'Create', 9: 'Options', 10: 'L3', 11: 'R3', 16: 'PS', 17: 'Touchpad' },
  xbox: { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 8: 'View', 9: 'Menu', 10: 'LS', 11: 'RS', 16: '⊗', 17: 'Share' },
  nintendo: { 0: 'B', 1: 'A', 2: 'Y', 3: 'X', 4: 'L', 5: 'R', 6: 'ZL', 7: 'ZR', 8: '−', 9: '+', 10: 'LS', 11: 'RS', 16: '⌂', 17: 'Capture' }
};
const DPAD = { 12: '▲', 13: '▼', 14: '◀', 15: '▶' };

function brandOf(id) {
  const s = String(id || '').toLowerCase();
  // Xbox first: an Xbox pad calls itself "Xbox Wireless Controller", which also matches Sony's name
  if (/xbox|xinput|045e/.test(s)) return 'xbox';
  if (/054c|sony|playstation|dualsense|dualshock|wireless controller/.test(s)) return 'ps';
  if (/057e|nintendo|pro controller|joy-con/.test(s)) return 'nintendo';
  return 'xbox';
}

// Pick the controller that's actually live: some pads (PlayStation especially)
// show up in two slots, and the stale one never changes.
function livePad() {
  const pads = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter((g) => g && g.connected);
  if (!pads.length) return null;
  return pads.sort((a, b) => b.timestamp - a.timestamp)[0];
}

function newStick() {
  return { x: 0, y: 0, still: 0, lastX: 0, lastY: 0, rest: null, moved: false, edges: {}, trail: [] };
}

function updateStick(s, x, y, now) {
  const moving = Math.abs(x - s.lastX) > 0.01 || Math.abs(y - s.lastY) > 0.01;
  if (moving) { s.still = now; if (Math.hypot(x, y) > 0.3) s.moved = true; }
  // Settled near the middle for 0.5s = let go, so measure where it rests
  if (now - s.still > 500 && Math.hypot(x, y) < 0.5) s.rest = Math.hypot(x, y);
  if (x < -EDGE) s.edges.left = true;
  if (x > EDGE) s.edges.right = true;
  if (y < -EDGE) s.edges.up = true;
  if (y > EDGE) s.edges.down = true;
  if (moving) { s.trail.push([x, y]); if (s.trail.length > 160) s.trail.shift(); }
  s.x = x; s.y = y; s.lastX = x; s.lastY = y;
}

// Plain-words state of a stick for the chip under the drawing
function stickState(s) {
  const full = ['up', 'down', 'left', 'right'].every((k) => s.edges[k]);
  const drift = s.rest != null && s.rest > DRIFT;
  if (drift) return { st: 'bad', text: `drifts (rests at ${s.rest.toFixed(2)})` };
  if (full && s.rest != null) return { st: 'ok', text: 'no drift, full range' };
  if (!full) return { st: '', text: 'push to every edge' };
  return { st: '', text: 'let go to check drift' };
}

export default function Controller() {
  const [, setFrame] = useState(0);
  const pad = useRef(null);
  const seen = useRef({});
  const sticks = useRef({ left: newStick(), right: newStick() });
  const raf = useRef(0);

  useEffect(() => {
    const loop = () => {
      const gp = livePad();
      const now = performance.now();
      if (gp) {
        const buttons = gp.buttons.map((b) => (b.pressed || b.value > 0.3 ? Math.max(b.value, 1) : b.value));
        buttons.forEach((v, i) => { if (v > 0.3) seen.current[i] = true; });
        updateStick(sticks.current.left, gp.axes[0] || 0, gp.axes[1] || 0, now);
        updateStick(sticks.current.right, gp.axes[2] || 0, gp.axes[3] || 0, now);
        pad.current = { id: gp.id, buttons, values: gp.buttons.map((b) => b.value), gp };
      } else {
        pad.current = null;
      }
      setFrame((f) => (f + 1) % 1e6);
      raf.current = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf.current);
  }, []);

  const p = pad.current;
  if (!p) {
    return (
      <div className="howto">
        <span className="howto-icon" aria-hidden="true">🎮</span>
        <ol>
          <li>Plug the controller into this computer with a USB cable.</li>
          <li>Press any button to wake it up. It shows up here by itself.</li>
          <li>Wireless only? Pair it over Bluetooth in Windows settings first.</li>
        </ol>
      </div>
    );
  }

  const brand = brandOf(p.id);
  const labels = { ...LABELS[brand], ...DPAD };
  const count = Math.min(18, p.buttons.length);
  const ids = Object.keys(labels).map(Number).filter((i) => i < count && i !== 6 && i !== 7);
  const allIds = [...ids, ...[6, 7].filter((i) => i < count)];
  const done = allIds.filter((i) => seen.current[i]).length;
  const L = sticks.current.left;
  const R = sticks.current.right;
  const ls = stickState(L);
  const rs = stickState(R);
  // Each button: dark until pressed, white while held, green once it's worked
  const state = (i) => (i >= count ? null : p.buttons[i] > 0.3 ? 'held' : seen.current[i] ? 'done' : 'todo');
  const round = (i, x, y, r = 16) => {
    const st = state(i);
    if (!st) return null;
    return (
      <g key={i} className={'pb2 ' + st}>
        <circle cx={x} cy={y} r={r} />
        <text x={x} y={y + 4.5} textAnchor="middle">{labels[i]}</text>
      </g>
    );
  };
  const pill = (i, x, y, w = 44) => {
    const st = state(i);
    if (!st) return null;
    return (
      <g key={i} className={'pb2 small ' + st}>
        <rect x={x - w / 2} y={y - 10} width={w} height={20} rx={10} />
        <text x={x} y={y + 3.5} textAnchor="middle">{String(labels[i]).toUpperCase()}</text>
      </g>
    );
  };
  const shoulder = (bi, ti, x) => {
    const st = state(bi);
    const v = ti < count ? Math.min(1, p.values[ti] || 0) : 0;
    return (
      <g>
        {ti < count && <>
          <text x={x - 8} y={12} textAnchor="end" className={'trig-label' + (seen.current[ti] ? ' done' : '')}>{labels[ti]}</text>
          <rect x={x} y={4} width={116} height={8} rx={4} className="trig-bg" />
          <rect x={x} y={4} width={116 * v} height={8} rx={4} className={'trig-fill' + (seen.current[ti] ? ' done' : '')} />
        </>}
        {st && <g className={'pb2 small ' + st}><rect x={x} y={22} width={116} height={20} rx={10} /><text x={x + 58} y={36} textAnchor="middle">{labels[bi]}</text></g>}
      </g>
    );
  };
  const stick = (s, x, y, click) => {
    const info = stickState(s);
    return (
      <g className={'stk ' + info.st + (p.buttons[click] > 0.3 ? ' held' : '')}>
        <circle cx={x} cy={y} r={34} className="stk-ring" />
        <circle cx={x} cy={y} r={34 * DRIFT + 1} className="stk-zone" />
        <circle cx={x + s.x * 24} cy={y + s.y * 24} r={10} className="stk-dot" />
        {click < count && <text x={x} y={y + 52} textAnchor="middle" className={'stk-click' + (seen.current[click] ? ' done' : '')}>{seen.current[click] ? `${labels[click]} click ✓` : `${labels[click]} click`}</text>}
      </g>
    );
  };
  const rumble = () => p.gp.vibrationActuator?.playEffect?.('dual-rumble', { duration: 800, strongMagnitude: 1, weakMagnitude: 1 }).catch(() => {});
  const body = 'M170 58 C126 58 96 84 86 128 L58 270 C50 318 80 346 114 330 C142 316 160 282 186 262 L414 262 C440 282 458 316 486 330 C520 346 550 318 542 270 L514 128 C504 84 474 58 430 58 Z';
  const name = p.id.replace(/\(.*?\)/g, '').replace(/STANDARD GAMEPAD|Vendor:.*$/gi, '').trim().slice(0, 40) || ({ ps: 'PlayStation controller', xbox: 'Xbox controller', nintendo: 'Nintendo controller' })[brand];
  const allDone = done === allIds.length && ls.st === 'ok' && rs.st === 'ok';

  return (
    <div className="tool pad-tool">
      <div className="tool-top">
        <span>{name.toUpperCase()}</span>
        {p.gp.vibrationActuator && <button type="button" className="btn" onClick={rumble}>∿ Rumble</button>}
      </div>
      <svg className="pad-svg" viewBox="0 0 600 362" role="img" aria-label={`Controller: ${done} of ${allIds.length} buttons pressed`}>
        {shoulder(4, 6, 112)}{shoulder(5, 7, 372)}
        <path d={body} className="pad-body" />
        {round(12, 160, 120, 13)}{round(14, 134, 146, 13)}{round(15, 186, 146, 13)}{round(13, 160, 172, 13)}
        {pill(8, 250, 120)}{round(16, 300, 120, 13)}{pill(9, 350, 120)}{pill(17, 300, 152, 64)}
        {round(3, 440, 104)}{round(2, 410, 134)}{round(1, 470, 134)}{round(0, 440, 164)}
        {stick(L, 232, 214, 10)}{stick(R, 368, 214, 11)}
      </svg>
      <div className="pad-chips">
        <span className={'pchip' + (done === allIds.length ? ' ok' : '')}>{done === allIds.length ? '✓' : '○'} Buttons {done} of {allIds.length}</span>
        <span className={'pchip ' + ls.st}>{ls.st === 'ok' ? '✓' : ls.st === 'bad' ? '✕' : '○'} Left stick: {ls.text}</span>
        <span className={'pchip ' + rs.st}>{rs.st === 'ok' ? '✓' : rs.st === 'bad' ? '✕' : '○'} Right stick: {rs.text}</span>
      </div>
      {allDone && <span className="pad-done">Everything works. Press PASS.</span>}
    </div>
  );
}