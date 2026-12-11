import { useEffect, useRef, useState } from 'react';

// Drawing tablet pen test. Draw in the box: the line follows the pen's pressure.
// - Pressure: passes once a light and a hard stroke have both been seen.
// - Surface: the box is split into squares; each one ticks when the pen crosses it, so a
//   dead patch on the tablet shows up as a square that never ticks.
// - Buttons: the barrel buttons and the eraser end each tick when used.
// It passes by itself once its part is done (step 'draw' = pressure + surface, 'buttons' = buttons).

const COLS = 8;
const ROWS = 5;

export default function Pen({ step = 'draw', report }) {
  const canvas = useRef(null);
  const [state, setState] = useState({ pen: false, min: 1, max: 0, cells: {}, side: false, top: false, eraser: false, hover: false, mouse: false });
  const reported = useRef(false);
  const last = useRef(null);

  useEffect(() => {
    const c = canvas.current; if (!c) return undefined;
    const fit = () => { const r = c.getBoundingClientRect(); c.width = Math.round(r.width * devicePixelRatio); c.height = Math.round(r.height * devicePixelRatio); };
    fit();
    const g = c.getContext('2d');
    const at = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    const move = (e) => {
      const isPen = e.pointerType === 'pen';
      const eraser = isPen && (e.button === 5 || (e.buttons & 32) === 32);
      const [x, y] = at(e);
      if (x < 0 || x > 1 || y < 0 || y > 1) return;
      setState((s) => {
        const n = { ...s };
        if (!isPen) { if (e.buttons) n.mouse = true; return n.mouse === s.mouse ? s : n; }
        n.pen = true;
        if (!e.buttons && !s.hover) n.hover = true;
        if (e.buttons & 2) n.side = true; // lower barrel button
        if (e.buttons & 4) n.top = true; // upper barrel button (on pens that have two)
        if (eraser) n.eraser = true;
        if (e.buttons && e.pressure > 0) {
          n.min = Math.min(s.min, e.pressure); n.max = Math.max(s.max, e.pressure);
          const k = `${Math.min(COLS - 1, Math.floor(x * COLS))},${Math.min(ROWS - 1, Math.floor(y * ROWS))}`;
          if (!s.cells[k]) n.cells = { ...s.cells, [k]: true };
        }
        return n;
      });
      // Draw: width follows pressure (mouse = thin grey line, so a mouse can't pass it)
      if (e.buttons) {
        const px = x * c.width; const py = y * c.height;
        const w = isPen ? 1 + e.pressure * 14 * devicePixelRatio : 1.5 * devicePixelRatio;
        g.strokeStyle = eraser ? '#ef4444' : isPen ? '#f4f4f5' : '#52525b';
        g.lineCap = 'round'; g.lineWidth = w;
        g.beginPath();
        const [lx, ly] = last.current || [px, py];
        g.moveTo(lx, ly); g.lineTo(px, py); g.stroke();
        last.current = [px, py];
      } else last.current = null;
    };
    const up = () => { last.current = null; };
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerdown', move);
    window.addEventListener('pointerup', up);
    const stopMenu = (e) => e.preventDefault(); // the pen's side button would open the right-click menu
    c.addEventListener('contextmenu', stopMenu);
    window.addEventListener('resize', fit);
    return () => { c.removeEventListener('pointermove', move); c.removeEventListener('pointerdown', move); window.removeEventListener('pointerup', up); c.removeEventListener('contextmenu', stopMenu); window.removeEventListener('resize', fit); };
  }, []);

  const pressure = state.pen && state.min < 0.25 && state.max > 0.7;
  const covered = Object.keys(state.cells).length;
  const surface = covered >= COLS * ROWS;
  const done = step === 'buttons' ? state.side : pressure && surface;
  useEffect(() => {
    if (!done || reported.current || !report) return;
    reported.current = true;
    report('pass', step === 'buttons' ? `Pen button works${state.top ? ', both buttons' : ''}${state.eraser ? ', eraser works' : ''}` : 'Pressure works, every part of the surface responds');
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps

  const clear = () => { const c = canvas.current; c.getContext('2d').clearRect(0, 0, c.width, c.height); setState((s) => ({ ...s, cells: {}, min: 1, max: 0 })); };
  const rows = step === 'buttons'
    ? [['Pen found', state.pen], ['Side button', state.side], ['Second button (if it has one)', state.top], ['Eraser end (if it has one)', state.eraser]]
    : [['Pen found', state.pen], [`Pressure: light + hard${state.pen ? ` (${Math.round(state.min * 100)}–${Math.round(state.max * 100)}%)` : ''}`, pressure], [`Surface: ${covered} of ${COLS * ROWS} squares`, surface], ['Hover (pen near, not touching)', state.hover]];

  return (
    <div className="tool pen-tool">
      <div className="tool-top">
        <span>{step === 'buttons' ? 'HOLD EACH PEN BUTTON WHILE TOUCHING THE BOX' : 'DRAW IN THE BOX · LIGHT, THEN HARD · COVER EVERY SQUARE'}</span>
        <button type="button" className="btn" onClick={clear}>Clear</button>
      </div>
      <div className="pen-wrap">
        <div className="pen-area">
          <div className="pen-grid" aria-hidden="true">
            {Array.from({ length: COLS * ROWS }, (_, i) => <i key={i} className={state.cells[`${i % COLS},${Math.floor(i / COLS)}`] ? 'on' : ''} />)}
          </div>
          <canvas ref={canvas} className="pen-canvas" aria-label="Drawing area" />
          {!state.pen && <span className="pen-wait">{state.mouse ? 'That’s the mouse: use the tablet’s pen' : 'Touch the box with the pen'}</span>}
        </div>
        <div className="pen-rows">
          {rows.map(([t, ok]) => <div key={t} className={'pen-row' + (ok ? ' ok' : '')}><b>{ok ? '✓' : '○'}</b>{t}</div>)}
          {state.pen && step !== 'buttons' && <span className="pen-note">The line should get thicker as you press harder. Squares that never tick = a dead patch.</span>}
          {step === 'buttons' && <span className="pen-note">The side button normally right-clicks: it’s caught here so no menu opens.</span>}
        </div>
      </div>
    </div>
  );
}
