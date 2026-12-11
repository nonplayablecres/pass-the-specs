import { useEffect, useRef, useState } from 'react';

// Controller tester.
// - Pads (Xbox, PlayStation, Switch Pro): drawn in their own shape with their own labels.
//   Each button is dark until pressed, white while held and green once it has worked.
//   Faults go red on the drawing itself: a trigger that doesn't press all the way,
//   or a stick that doesn't come back to the middle (drift).
// - Wheels, fight sticks, flight sticks and single Joy-Cons: their own simple views
//   (steering + pedals, lever + buttons, stick + twist + throttle), same colours.

const DRIFT = 0.1; // resting further than this from centre = drift
const EDGE = 0.85; // how far counts as reaching the edge
const FULL = 0.9; // a trigger or pedal has to reach this to count as pressed all the way

// ---------- What's plugged in ----------
export function kindOf(id, mapping) {
  const s = String(id || '').toLowerCase();
  if (/wheel|racing|driving force|g29|g920|g923|g27|g25|t300|t150|t248|t128|tmx|t80|t-gt|thrustmaster.*(t\d|ts-)|fanatec|csl|clubsport|moza|logitech.*g9|sim/.test(s)) return 'wheel';
  if (/flight|hotas|joystick|t\.16000|t16000|x52|x56|extreme 3d|sidewinder|warthog|t\.flight|airbus|yoke/.test(s)) return 'flight';
  if (/fight|arcade|hori.*(rap|fighting)|qanba|panthera|kitsune|victrix|mayflash.*f\d|8bitdo arcade|hit ?box|snack ?box/.test(s)) return 'fight';
  if (/joy-con \(l\)|joy-con \(r\)|joy-con l|joy-con r/.test(s) && !/joy-con \(l\/r\)|l\+r|dual/.test(s)) return 'joycon';
  return mapping === 'standard' || /xbox|xinput|054c|sony|playstation|dualsense|dualshock|wireless controller|057e|nintendo|pro controller|8bitdo|gamepad|controller/.test(s) ? 'pad' : 'other';
}

function brandOf(id) {
  const s = String(id || '').toLowerCase();
  // Xbox first: an Xbox pad calls itself "Xbox Wireless Controller", which also matches Sony's name
  if (/xbox|xinput|045e/.test(s)) return 'xbox';
  if (/054c|sony|playstation|dualsense|dualshock|wireless controller/.test(s)) return 'ps';
  if (/057e|nintendo|pro controller|joy-con/.test(s)) return 'ns';
  return 'xbox';
}

// Pick the controller that's actually live: some pads (PlayStation especially)
// show up in two slots, and the stale one never changes.
function livePad() {
  const pads = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter((g) => g && g.connected);
  if (!pads.length) return null;
  return pads.sort((a, b) => b.timestamp - a.timestamp)[0];
}

const newStick = () => ({ x: 0, y: 0, still: 0, lastX: 0, lastY: 0, rest: null, edges: {} });
function updateStick(s, x, y, now) {
  const moving = Math.abs(x - s.lastX) > 0.01 || Math.abs(y - s.lastY) > 0.01;
  if (moving) s.still = now;
  // Settled near the middle for 0.5 s = let go, so measure where it rests
  if (now - s.still > 500 && Math.hypot(x, y) < 0.5) s.rest = Math.hypot(x, y);
  if (x < -EDGE) s.edges.left = true;
  if (x > EDGE) s.edges.right = true;
  if (y < -EDGE) s.edges.up = true;
  if (y > EDGE) s.edges.down = true;
  s.x = x; s.y = y; s.lastX = x; s.lastY = y;
}
// ok = full range and no drift · bad = drifts · todo = not finished yet
const stickState = (s) => {
  if (s.rest != null && s.rest > DRIFT) return 'bad';
  return ['up', 'down', 'left', 'right'].every((k) => s.edges[k]) && s.rest != null ? 'ok' : 'todo';
};
const stickWord = (s) => {
  if (s.rest != null && s.rest > DRIFT) return `drifts when let go (rests at ${s.rest.toFixed(2)})`;
  if (!['up', 'down', 'left', 'right'].every((k) => s.edges[k])) return 'push it to every edge';
  return s.rest == null ? 'let go of it' : '';
};

// An axis that has to travel its whole range (wheel, pedals, twist, throttle)
const newAxis = () => ({ min: null, max: null, rest: null, v: 0 });
function updateAxis(a, v) {
  a.v = v; if (a.rest == null) a.rest = v;
  a.min = a.min == null ? v : Math.min(a.min, v);
  a.max = a.max == null ? v : Math.max(a.max, v);
}
const axisFull = (a) => a.min != null && a.min < -FULL && a.max > FULL;
const axisMoved = (a) => a.min != null && a.max - a.min > 0.2;

// ---------- Pad drawings (from the mockups) ----------
const OUTLINE = {
  xbox: 'M300 56 C350 58 395 54 432 56 C470 58 496 72 508 98 C524 134 534 214 544 276 C552 318 520 344 486 330 C458 318 440 286 414 264 C390 258 340 258 300 258 C260 258 210 258 186 264 C160 286 142 318 114 330 C80 344 48 318 56 276 C66 214 76 134 92 98 C104 72 130 58 168 56 C205 54 250 58 300 56 Z',
  ps: 'M300 64 C350 66 395 54 432 56 C470 58 496 72 508 98 C524 134 542 214 552 290 C560 332 528 358 490.8 344 C461.2 332 440 286 414 270 C390 264 340 264 300 264 C260 264 210 264 186 270 C160 286 138.8 332 109.2 344 C72 358 40 332 48 290 C58 214 76 134 92 98 C104 72 130 58 168 56 C205 54 250 66 300 64 Z',
  ns: 'M300 62 C350 64 395 54 432 56 C470 58 496 72 508 98 C524 134 528 214 538 266 C546 308 514 334 482.4 320 C455.6 308 440 286 414 268 C390 262 340 262 300 262 C260 262 210 262 186 268 C160 286 144.4 308 117.6 320 C86 334 54 308 62 266 C72 214 76 134 92 98 C104 72 130 58 168 56 C205 54 250 64 300 62 Z'
};
// [index, x, y, kind, label, extra]   kinds: face (round, coloured letter or symbol), dpad, pill, home, square, touch
const LAYOUT = {
  xbox: {
    trig: [175, 425], names: { 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 10: 'LS', 11: 'RS' }, sticks: [[186, 138], [364, 216]], dpad: [240, 216],
    btn: [[3, 440, 106, 'face', 'Y', '#facc15'], [2, 410, 136, 'face', 'X', '#60a5fa'], [1, 470, 136, 'face', 'B', '#f87171'], [0, 440, 166, 'face', 'A', '#4ade80'],
      [8, 254, 110, 'pill', 'VIEW'], [16, 300, 104, 'home', 'xbox'], [9, 346, 110, 'pill', 'MENU'], [17, 300, 140, 'pill', 'SHARE']]
  },
  ps: {
    trig: [170, 430], names: { 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2', 10: 'L3', 11: 'R3' }, sticks: [[232, 226], [368, 226]], dpad: [150, 150],
    btn: [[3, 450, 120, 'face', 'tri', '#4ade80'], [2, 420, 150, 'face', 'sq', '#f472b6'], [1, 480, 150, 'face', 'circ', '#f87171'], [0, 450, 180, 'face', 'cross', '#60a5fa'],
      [8, 190, 92, 'pill', 'CREATE'], [9, 410, 92, 'pill', 'OPTIONS'], [16, 300, 182, 'home', 'PS'], [17, 300, 114, 'touch', 'TOUCHPAD']]
  },
  ns: {
    trig: [175, 425], names: { 4: 'L', 5: 'R', 6: 'ZL', 7: 'ZR', 10: 'LS', 11: 'RS' }, sticks: [[186, 136], [364, 212]], dpad: [240, 212],
    btn: [[3, 440, 104, 'face', 'X'], [2, 410, 134, 'face', 'Y'], [1, 470, 134, 'face', 'A'], [0, 440, 164, 'face', 'B'],
      [8, 262, 104, 'face', 'minus', null, 11], [9, 338, 104, 'face', 'plus', null, 11], [17, 276, 140, 'square', 'cap'], [16, 324, 140, 'face', 'home', null, 12]]
  }
};

// Colours for each state: [fill, stroke, text]
const COL = { todo: ['#1c1c20', '#3a3a40', '#a1a1aa'], done: ['#12351f', '#22c55e', '#86efac'], held: ['#f4f4f5', '#ffffff', '#111111'], bad: ['#3a1013', '#ef4444', '#fca5a5'] };

function Glyph({ kind, x, y, c }) {
  const k = 5;
  switch (kind) {
    case 'up': return <path d={`M${x} ${y - k} L${x + k} ${y + k * 0.7} L${x - k} ${y + k * 0.7} Z`} fill={c} />;
    case 'down': return <path d={`M${x} ${y + k} L${x + k} ${y - k * 0.7} L${x - k} ${y - k * 0.7} Z`} fill={c} />;
    case 'left': return <path d={`M${x - k} ${y} L${x + k * 0.7} ${y - k} L${x + k * 0.7} ${y + k} Z`} fill={c} />;
    case 'right': return <path d={`M${x + k} ${y} L${x - k * 0.7} ${y - k} L${x - k * 0.7} ${y + k} Z`} fill={c} />;
    case 'tri': return <path d={`M${x} ${y - 6} L${x + 6} ${y + 4.5} L${x - 6} ${y + 4.5} Z`} fill="none" stroke={c} strokeWidth="2" strokeLinejoin="round" />;
    case 'circ': return <circle cx={x} cy={y} r="5.5" fill="none" stroke={c} strokeWidth="2" />;
    case 'sq': return <rect x={x - 5} y={y - 5} width="10" height="10" rx="1" fill="none" stroke={c} strokeWidth="2" />;
    case 'cross': return <path d={`M${x - 5} ${y - 5} L${x + 5} ${y + 5} M${x + 5} ${y - 5} L${x - 5} ${y + 5}`} stroke={c} strokeWidth="2" strokeLinecap="round" />;
    case 'minus': return <path d={`M${x - 5} ${y} L${x + 5} ${y}`} stroke={c} strokeWidth="2" strokeLinecap="round" />;
    case 'plus': return <path d={`M${x - 5} ${y} L${x + 5} ${y} M${x} ${y - 5} L${x} ${y + 5}`} stroke={c} strokeWidth="2" strokeLinecap="round" />;
    case 'home': return <path d={`M${x - 5} ${y + 4} L${x - 5} ${y - 1} L${x} ${y - 5} L${x + 5} ${y - 1} L${x + 5} ${y + 4} Z`} fill="none" stroke={c} strokeWidth="1.8" strokeLinejoin="round" />;
    case 'xbox': return <g><circle cx={x} cy={y} r="6.5" fill="none" stroke={c} strokeWidth="1.8" /><path d={`M${x - 3.5} ${y - 3.5} L${x + 3.5} ${y + 3.5} M${x + 3.5} ${y - 3.5} L${x - 3.5} ${y + 3.5}`} stroke={c} strokeWidth="1.8" strokeLinecap="round" /></g>;
    case 'cap': return <circle cx={x} cy={y} r="4" fill="none" stroke={c} strokeWidth="1.8" />;
    default: return null;
  }
}
const Txt = ({ x, y, t, c, fs = 12, ls = 0 }) => <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={fs} fontWeight="800" letterSpacing={ls} fill={c} className="pad-txt">{t}</text>;
const GLYPHS = ['up', 'down', 'left', 'right', 'tri', 'circ', 'sq', 'cross', 'minus', 'plus', 'home', 'xbox', 'cap'];

function Round({ x, y, st, label, col, r = 15 }) {
  const [f, s, c0] = COL[st];
  const c = col && st === 'todo' ? col : c0;
  return <g><circle cx={x} cy={y} r={r} fill={f} stroke={s} strokeWidth="1.5" />{GLYPHS.includes(label) ? <Glyph kind={label} x={x} y={y} c={c} /> : <Txt x={x} y={y} t={label} c={c} fs={label.length === 1 ? 13 : 10} />}</g>;
}
function Pill({ x, y, st, label, w, h = 20 }) {
  const [f, s, c] = COL[st]; const ww = w || label.length * 7 + 22;
  return <g><rect x={x - ww / 2} y={y - h / 2} width={ww} height={h} rx={h / 2} fill={f} stroke={s} strokeWidth="1.5" /><Txt x={x} y={y} t={label} c={c} fs={9} ls={1} /></g>;
}
function Trig({ x, y, label, v, st }) {
  const [f, s, c] = COL[st === 'held' ? 'todo' : st];
  const fill = st === 'done' ? '#22c55e' : st === 'bad' ? '#ef4444' : '#e4e4e7';
  const id = `tg${x}`;
  return (
    <g>
      <clipPath id={id}><rect x={x - 50} y={y - 10} width="100" height="20" rx="10" /></clipPath>
      <rect x={x - 50} y={y - 10} width="100" height="20" rx="10" fill={f} />
      <rect x={x - 50} y={y - 10} width={100 * Math.max(0, Math.min(1, v))} height="20" fill={fill} opacity="0.3" clipPath={`url(#${id})`} />
      <rect x={x - 50} y={y - 10} width="100" height="20" rx="10" fill="none" stroke={s} strokeWidth="1.5" />
      <Txt x={x} y={y} t={label} c={c} fs={9} ls={1} />
    </g>
  );
}
function Stick({ x, y, s, click }) {
  const st = stickState(s);
  const ring = st === 'ok' ? '#22c55e' : st === 'bad' ? '#ef4444' : '#3a3a40';
  return (
    <g>
      <circle cx={x} cy={y} r="29" fill="#0f0f11" stroke={ring} strokeWidth="2" />
      <circle cx={x} cy={y} r={29 * DRIFT + 0.5} fill="none" stroke="#52525b" strokeDasharray="2 2" />
      <circle cx={x + s.x * 19} cy={y + s.y * 19} r="10" fill={click === 'held' ? '#ffffff' : click === 'done' ? '#22c55e' : '#e4e4e7'} stroke={click === 'done' ? '#86efac' : 'none'} strokeWidth="1.5" />
    </g>
  );
}

function PadView({ p, brand, seen, maxv, sticks }) {
  const L = LAYOUT[brand];
  const count = p.buttons.length;
  const st = (i) => (i >= count ? null : p.buttons[i] > 0.3 ? 'held' : seen[i] ? 'done' : 'todo');
  // Triggers: pressed but never all the way (and let go) = red
  const trigSt = (i) => {
    if (i >= count) return null;
    if (p.values[i] > 0.3) return 'held';
    if (seen[i] && (maxv[i] || 0) < FULL) return 'bad';
    return seen[i] ? 'done' : 'todo';
  };
  const btn = ([i, x, y, kind, label, col, r]) => {
    const s = st(i); if (!s) return null;
    if (kind === 'pill') return <Pill key={i} x={x} y={y} st={s} label={label} />;
    if (kind === 'home') return <Round key={i} x={x} y={y} st={s} label={label} r={14} />;
    if (kind === 'square') { const [f, sk, c] = COL[s]; return <g key={i}><rect x={x - 11} y={y - 11} width="22" height="22" rx="5" fill={f} stroke={sk} strokeWidth="1.5" /><Glyph kind="cap" x={x} y={y} c={c} /></g>; }
    if (kind === 'touch') { const [f, sk, c] = COL[s]; return <g key={i}><rect x={238} y={78} width="124" height="72" rx="12" fill={f} stroke={sk} strokeWidth="1.5" /><Txt x={300} y={114} t="TOUCHPAD" c={c} fs={9} ls={1} /></g>; }
    return <Round key={i} x={x} y={y} st={s} label={label} col={col} r={r || 15} />;
  };
  const [dx, dy] = L.dpad;
  const dpad = [[12, 'up', 0, -24], [14, 'left', -24, 0], [15, 'right', 24, 0], [13, 'down', 0, 24]].map(([i, k, ox, oy]) => { const s = st(i); return s ? <Round key={i} x={dx + ox} y={dy + oy} st={s} label={k} r={12} /> : null; });
  const [tl, tr] = L.trig;
  return (
    <svg className="pad-svg" viewBox="0 0 600 378" role="img" aria-label="Controller">
      {trigSt(6) && <Trig x={tl} y={14} label={L.names[6]} v={p.values[6] || 0} st={trigSt(6)} />}
      {trigSt(7) && <Trig x={tr} y={14} label={L.names[7]} v={p.values[7] || 0} st={trigSt(7)} />}
      {st(4) && <Pill x={tl} y={46} st={st(4)} label={L.names[4]} w={100} />}
      {st(5) && <Pill x={tr} y={46} st={st(5)} label={L.names[5]} w={100} />}
      <g transform="translate(0 14)">
        <defs><linearGradient id="padg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#232327" /><stop offset="1" stopColor="#161618" /></linearGradient></defs>
        <path d={OUTLINE[brand]} transform="translate(0 6)" fill="#000" opacity="0.35" />
        <path d={OUTLINE[brand]} fill="url(#padg)" stroke="#33333a" strokeWidth="1.5" />
        {brand === 'ps' && (
          <>
            <clipPath id="psbody"><path d={OUTLINE.ps} /></clipPath>
            <path d="M214 40 L386 40 L398 206 C382 244 218 244 202 206 Z" fill="#121214" opacity="0.9" clipPath="url(#psbody)" />
            <path d="M228 80 L228 148 M372 80 L372 148" stroke="#3b82f6" strokeOpacity="0.45" strokeWidth="3" strokeLinecap="round" />
          </>
        )}
        {L.btn.map(btn)}
        {dpad}
        <Stick x={L.sticks[0][0]} y={L.sticks[0][1]} s={sticks.left} click={st(10)} />
        <Stick x={L.sticks[1][0]} y={L.sticks[1][1]} s={sticks.right} click={st(11)} />
      </g>
    </svg>
  );
}

// ---------- Wheels, sticks and the rest: one tidy view each ----------
function AxisBar({ label, a, kind = 'both', note }) {
  // kind 'both' = has to reach both ends (steering, twist) · 'pedal' = one full press
  const full = kind === 'pedal' ? a.min != null && a.max - a.min > 2 * FULL - 0.1 : axisFull(a);
  const st = full ? 'done' : axisMoved(a) ? 'held' : 'todo';
  const pos = ((a.v + 1) / 2) * 100;
  return (
    <div className={'axis-row ' + st}>
      <span className="axis-name">{label}</span>
      <span className="axis-track">
        {a.min != null && <i className="axis-span" style={{ left: `${((a.min + 1) / 2) * 100}%`, width: `${((a.max - a.min) / 2) * 100}%` }} />}
        <b style={{ left: `${pos}%` }} />
      </span>
      <span className="axis-note">{full ? '✓ full travel' : note || (kind === 'pedal' ? 'press it all the way' : 'both ends')}</span>
    </div>
  );
}
function ButtonGrid({ p, seen, from = 0, names = {} }) {
  const ids = []; for (let i = from; i < p.buttons.length; i++) ids.push(i);
  return (
    <div className="btn-grid">
      {ids.map((i) => <span key={i} className={'gb ' + (p.buttons[i] > 0.3 ? 'held' : seen[i] ? 'done' : 'todo')}>{names[i] || i + 1}</span>)}
    </div>
  );
}

function WheelView({ p, seen, axes }) {
  const steer = axes[0];
  const deg = Math.round((steer.v || 0) * 450);
  const pedals = [1, 2, 3, 5].filter((i) => i < p.axes.length).slice(0, 3);
  return (
    <div className="other-view">
      <div className="wheel-row">
        <svg className="wheel-svg" viewBox="0 0 200 200" aria-label="Steering">
          <circle cx="100" cy="100" r="84" fill="none" stroke={axisFull(steer) ? '#22c55e' : '#3a3a40'} strokeWidth="14" />
          <g transform={`rotate(${Math.max(-180, Math.min(180, deg))} 100 100)`}>
            <path d="M24 100 L176 100 M100 100 L100 176" stroke="#2c2c31" strokeWidth="14" strokeLinecap="round" />
            <circle cx="100" cy="100" r="22" fill="#1c1c20" stroke="#3a3a40" strokeWidth="2" />
            <rect x="96" y="12" width="8" height="18" rx="2" fill="#e4e4e7" />
          </g>
        </svg>
        <div className="axis-list">
          <AxisBar label="Steering" a={steer} note="turn to full lock both ways" />
          {pedals.map((i, n) => <AxisBar key={i} label={['Pedal 1', 'Pedal 2', 'Pedal 3'][n]} a={axes[i]} kind="pedal" />)}
          <span className="axis-hint">Pedals that don’t show here are plugged into the wheel base: press them anyway.</span>
        </div>
      </div>
      <span className="grid-title">Buttons + paddles + shifter</span>
      <ButtonGrid p={p} seen={seen} />
    </div>
  );
}

function FlightView({ p, seen, axes }) {
  const x = axes[0].v || 0; const y = axes[1].v || 0;
  const xy = axisFull(axes[0]) && axisFull(axes[1]);
  const extra = [2, 3, 5, 6].filter((i) => i < p.axes.length);
  return (
    <div className="other-view">
      <div className="wheel-row">
        <svg className="wheel-svg" viewBox="0 0 200 200" aria-label="Stick">
          <rect x="12" y="12" width="176" height="176" rx="12" fill="#0f0f11" stroke={xy ? '#22c55e' : '#3a3a40'} strokeWidth="2" />
          <path d="M100 20 L100 180 M20 100 L180 100" stroke="#26262b" strokeWidth="1.5" />
          <circle cx={100 + x * 76} cy={100 + y * 76} r="12" fill="#e4e4e7" />
        </svg>
        <div className="axis-list">
          <AxisBar label="Left / right" a={axes[0]} />
          <AxisBar label="Forward / back" a={axes[1]} />
          {extra.map((i, n) => <AxisBar key={i} label={['Twist', 'Throttle', 'Slider', 'Extra'][n] || `Axis ${i + 1}`} a={axes[i]} />)}
        </div>
      </div>
      <span className="grid-title">Buttons + hat switch</span>
      <ButtonGrid p={p} seen={seen} />
    </div>
  );
}

function FightView({ p, seen, sticks }) {
  // Lever: the d-pad (12-15) on most sticks, or the left stick on some
  const dir = (i) => (p.buttons[i] > 0.3 ? 'held' : seen[i] ? 'done' : 'todo');
  const lever = [12, 13, 14, 15].filter((i) => i < p.buttons.length);
  const usesAxes = !lever.length;
  const face = [[2, 'P1'], [3, 'P2'], [5, 'P3'], [4, 'P4'], [0, 'K1'], [1, 'K2'], [7, 'K3'], [6, 'K4']];
  return (
    <div className="other-view">
      <svg className="pad-svg fight" viewBox="0 0 600 240" aria-label="Fight stick">
        <rect x="8" y="8" width="584" height="224" rx="24" fill="#18181b" stroke="#33333a" strokeWidth="1.5" />
        <circle cx="130" cy="120" r="56" fill="#0f0f11" stroke="#3a3a40" strokeWidth="2" />
        {usesAxes
          ? <circle cx={130 + sticks.left.x * 30} cy={120 + sticks.left.y * 30} r="22" fill="#ef4444" />
          : <>
            {[[12, 0, -36, 'up'], [13, 0, 36, 'down'], [14, -36, 0, 'left'], [15, 36, 0, 'right']].map(([i, ox, oy, k]) => <Round key={i} x={130 + ox} y={120 + oy} st={dir(i)} label={k} r={12} />)}
            <circle cx={130 + ((p.buttons[15] > 0.3) - (p.buttons[14] > 0.3)) * 18} cy={120 + ((p.buttons[13] > 0.3) - (p.buttons[12] > 0.3)) * 18} r="16" fill="#ef4444" />
          </>}
        {face.map(([i, t], n) => { const s = i < p.buttons.length ? dir(i) : null; const k = n % 4; return s ? <Round key={i} x={330 + k * 64} y={(n < 4 ? 84 : 148) + [8, -4, -4, 4][k]} st={s} label={t} r={22} /> : null; })}
        {[[8, 'SELECT'], [9, 'START'], [16, 'HOME']].map(([i, t], n) => (i < p.buttons.length ? <Pill key={i} x={250 + n * 96} y={204} st={dir(i)} label={t} w={80} /> : null))}
      </svg>
    </div>
  );
}

function JoyConView({ p, seen, sticks }) {
  const left = /\(l\)|joy-con l/i.test(p.id);
  const st = (i) => (i >= p.buttons.length ? null : p.buttons[i] > 0.3 ? 'held' : seen[i] ? 'done' : 'todo');
  return (
    <div className="other-view">
      <svg className="pad-svg joycon" viewBox="0 0 600 260" aria-label="Joy-Con held sideways">
        <rect x="70" y="40" width="460" height="180" rx="90" fill="#18181b" stroke="#33333a" strokeWidth="1.5" />
        <rect x="150" y="20" width="300" height="16" rx="8" fill="#1c1c20" stroke="#3a3a40" strokeWidth="1.5" />
        <Stick x={190} y={130} s={sticks.left} click={st(10) || st(11)} />
        {[[0, 410, 160], [1, 450, 130], [2, 370, 130], [3, 410, 100]].map(([i, x, y]) => (st(i) ? <Round key={i} x={x} y={y} st={st(i)} label={['↓', '→', '←', '↑'][i]} /> : null))}
        {st(4) && <Pill x={230} y={28} st={st(4)} label="SL" w={70} />}
        {st(5) && <Pill x={370} y={28} st={st(5)} label="SR" w={70} />}
        {st(left ? 8 : 9) && <Round x={300} y={90} st={st(left ? 8 : 9)} label={left ? 'minus' : 'plus'} r={11} />}
        {st(16) && <Round x={300} y={170} st={st(16)} label={left ? 'cap' : 'home'} r={12} />}
      </svg>
      <span className="grid-title">Every button (L / ZL or R / ZR are on the back)</span>
      <ButtonGrid p={p} seen={seen} />
    </div>
  );
}

// ---------- The tool ----------
export default function Controller() {
  const [, setFrame] = useState(0);
  const pad = useRef(null);
  const seen = useRef({});
  const maxv = useRef({});
  const sticks = useRef({ left: newStick(), right: newStick() });
  const axes = useRef([]);
  const lastId = useRef('');
  const raf = useRef(0);

  useEffect(() => {
    const loop = () => {
      const gp = livePad();
      const now = performance.now();
      if (gp) {
        // A different controller: start its own count
        if (gp.id !== lastId.current) { lastId.current = gp.id; seen.current = {}; maxv.current = {}; sticks.current = { left: newStick(), right: newStick() }; axes.current = []; }
        const buttons = gp.buttons.map((b) => (b.pressed ? Math.max(b.value, 1) : b.value));
        buttons.forEach((v, i) => { if (v > 0.3) seen.current[i] = true; });
        gp.buttons.forEach((b, i) => { maxv.current[i] = Math.max(maxv.current[i] || 0, b.pressed && b.value === 0 ? 1 : b.value); });
        updateStick(sticks.current.left, gp.axes[0] || 0, gp.axes[1] || 0, now);
        updateStick(sticks.current.right, gp.axes[2] || 0, gp.axes[3] || 0, now);
        gp.axes.forEach((v, i) => { if (!axes.current[i]) axes.current[i] = newAxis(); updateAxis(axes.current[i], v || 0); });
        pad.current = { id: gp.id, mapping: gp.mapping, buttons, values: gp.buttons.map((b) => b.value), axes: gp.axes, gp };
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
          <li>Plug the controller, wheel or stick into this computer with a USB cable.</li>
          <li>Press any button to wake it up. It shows up here by itself.</li>
          <li>Wireless only? Pair it over Bluetooth in Windows settings first.</li>
        </ol>
      </div>
    );
  }

  const kind = kindOf(p.id, p.mapping);
  const brand = brandOf(p.id);
  const sk = sticks.current;
  const s = seen.current;
  const name = p.id.replace(/\(.*?\)/g, '').replace(/STANDARD GAMEPAD|Vendor:.*$/gi, '').trim().slice(0, 48)
    || ({ wheel: 'Racing wheel', flight: 'Flight stick', fight: 'Fight stick', joycon: 'Joy-Con' })[kind]
    || ({ ps: 'PlayStation controller', xbox: 'Xbox controller', ns: 'Nintendo controller' })[brand];

  // What's still to do, and what's wrong (shown in red under the drawing)
  const faults = []; let todo = 0; let total = 0;
  if (kind === 'pad') {
    const L = LAYOUT[brand];
    const want = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].filter((i) => i < p.buttons.length);
    total = want.length + 2;
    want.forEach((i) => { if (!s[i]) todo += 1; });
    [6, 7].forEach((i) => { if (i < p.buttons.length && s[i] && (maxv.current[i] || 0) < FULL && p.values[i] <= 0.3) faults.push(`${L.names[i]} doesn’t press all the way`); });
    if (stickState(sk.left) === 'bad') faults.push(`left stick ${stickWord(sk.left)}`); else if (stickState(sk.left) !== 'ok') todo += 1;
    if (stickState(sk.right) === 'bad') faults.push(`right stick ${stickWord(sk.right)}`); else if (stickState(sk.right) !== 'ok') todo += 1;
  } else {
    total = p.buttons.length;
    for (let i = 0; i < p.buttons.length; i++) if (!s[i]) todo += 1;
    if (kind === 'wheel' && axes.current[0] && !axisFull(axes.current[0])) todo += 1;
  }
  const rumble = () => p.gp.vibrationActuator?.playEffect?.('dual-rumble', { duration: 800, strongMagnitude: 1, weakMagnitude: 1 }).catch(() => {});
  const allDone = todo === 0 && !faults.length;
  const hint = {
    pad: 'Press every button and push each stick to every edge, then let go. Anything that doesn’t work fully turns red.',
    wheel: 'Turn to full lock both ways, press each pedal all the way, then every button, paddle and gear.',
    flight: 'Move the stick to every edge, twist it and run the throttle end to end, then press every button.',
    fight: 'Move the lever every way and press every button.',
    joycon: 'Push the stick to every edge and press every button, including SL and SR on the rail.',
    other: 'Press every button and move every stick or lever end to end.'
  }[kind];

  return (
    <div className="tool pad-tool">
      <div className="tool-top">
         <span>{name.toUpperCase()}{kind !== 'pad' && kind !== 'other' && !name.toUpperCase().includes(({ wheel: 'WHEEL', flight: 'FLIGHT', fight: 'FIGHT', joycon: 'JOY-CON' })[kind]) ? ` · ${({ wheel: 'WHEEL', flight: 'FLIGHT STICK', fight: 'FIGHT STICK', joycon: 'JOY-CON' })[kind]}` : ''}</span>
        {p.gp.vibrationActuator && <button type="button" className="btn" onClick={rumble}>∿ {kind === 'wheel' ? 'Force feedback' : 'Rumble'}</button>}
      </div>
      {kind === 'pad' && <PadView p={p} brand={brand} seen={s} maxv={maxv.current} sticks={sk} />}
      {kind === 'wheel' && <WheelView p={p} seen={s} axes={axes.current.length ? axes.current : [newAxis()]} />}
      {kind === 'flight' && <FlightView p={p} seen={s} axes={axes.current.length > 1 ? axes.current : [newAxis(), newAxis()]} />}
      {kind === 'fight' && <FightView p={p} seen={s} sticks={sk} />}
      {kind === 'joycon' && <JoyConView p={p} seen={s} sticks={sk} />}
      {kind === 'other' && <div className="other-view"><span className="grid-title">Buttons</span><ButtonGrid p={p} seen={s} />{axes.current.length > 0 && <div className="axis-list">{axes.current.map((a, i) => <AxisBar key={i} label={`Axis ${i + 1}`} a={a} />)}</div>}</div>}
      <span className={'pad-line' + (faults.length ? ' bad' : allDone ? ' ok' : '')}>
        {faults.length ? faults.map((f) => f[0].toUpperCase() + f.slice(1)).join(' · ') : allDone ? 'Everything works. Press PASS.' : `${hint} ${todo} of ${total} to go.`}
      </span>
    </div>
  );
}
