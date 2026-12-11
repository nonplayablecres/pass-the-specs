import { useEffect, useMemo, useRef, useState } from 'react';

// UK (ISO) layouts. Each key: [code, shifted, label, width, part]
// code null = empty space
// "code" is what the browser reports when the key is pressed.
const letters = (s) => s.split('').map((c) => ['Key' + c, '', c, 1]);
const ROWS = [
  [['Escape', '', 'Esc', 1], ...Array.from({ length: 12 }, (_, i) => ['F' + (i + 1), '', 'F' + (i + 1), 1]), ['Delete', '', 'Del', 1]],
  [['Backquote', '¬', '`', 1], ['Digit1', '!', '1', 1], ['Digit2', '"', '2', 1], ['Digit3', '£', '3', 1], ['Digit4', '$', '4', 1], ['Digit5', '%', '5', 1], ['Digit6', '^', '6', 1], ['Digit7', '&', '7', 1], ['Digit8', '*', '8', 1], ['Digit9', '(', '9', 1], ['Digit0', ')', '0', 1], ['Minus', '_', '-', 1], ['Equal', '+', '=', 1], ['Backspace', '', 'Backspace', 2]],
  [['Tab', '', 'Tab', 1.5], ...letters('QWERTYUIOP'), ['BracketLeft', '{', '[', 1], ['BracketRight', '}', ']', 1], ['Enter', '', 'Enter', 1.5, 'top']],
  [['CapsLock', '', 'Caps', 1.75], ...letters('ASDFGHJKL'), ['Semicolon', ':', ';', 1], ['Quote', '@', "'", 1], ['Backslash', '~', '#', 1], ['Enter', '', '', 1.25, 'bot']],
  [['ShiftLeft', '', 'Shift', 1.25], ['IntlBackslash', '|', '\\', 1], ...letters('ZXCVBNM'), ['Comma', '<', ',', 1], ['Period', '>', '.', 1], ['Slash', '?', '/', 1], ['ShiftRight', '', 'Shift', 2.75]],
  [['ControlLeft', '', 'Ctrl', 1.25], ['Fn', '', 'Fn', 1], ['MetaLeft', '', 'Win', 1.25], ['AltLeft', '', 'Alt', 1.25], ['Space', '', '', 3.75], ['AltRight', '', 'Alt Gr', 1.25], ['ControlRight', '', 'Ctrl', 1.25], ['ArrowLeft', '', '←', 1], ['ArrowUp', '', '↑', 1], ['ArrowDown', '', '↓', 1], ['ArrowRight', '', '→', 1]]
];

// Full-size desktop keyboard: main block + navigation keys + number pad
const gap = (w) => [null, '', '', w];
const fnRow = (from) => Array.from({ length: 4 }, (_, i) => ['F' + (from + i), '', 'F' + (from + i), 1]);
const FULL_MAIN = [
  [['Escape', '', 'Esc', 1], gap(1), ...fnRow(1), gap(0.5), ...fnRow(5), gap(0.5), ...fnRow(9)],
  ROWS[1], ROWS[2], ROWS[3], ROWS[4],
  [['ControlLeft', '', 'Ctrl', 1.25], ['MetaLeft', '', 'Win', 1.25], ['AltLeft', '', 'Alt', 1.25], ['Space', '', '', 6.25], ['AltRight', '', 'Alt Gr', 1.25], ['MetaRight', '', 'Win', 1.25], ['ContextMenu', '', 'Menu', 1.25], ['ControlRight', '', 'Ctrl', 1.25]]
];
const FULL_NAV = [
  [['PrintScreen', '', 'PrtSc', 1], ['ScrollLock', '', 'ScrLk', 1], ['Pause', '', 'Pause', 1]],
  [['Insert', '', 'Ins', 1], ['Home', '', 'Home', 1], ['PageUp', '', 'PgUp', 1]],
  [['Delete', '', 'Del', 1], ['End', '', 'End', 1], ['PageDown', '', 'PgDn', 1]],
  [gap(3)],
  [gap(1), ['ArrowUp', '', '↑', 1], gap(1)],
  [['ArrowLeft', '', '←', 1], ['ArrowDown', '', '↓', 1], ['ArrowRight', '', '→', 1]]
];
const FULL_PAD = [
  [gap(4)],
  [['NumLock', '', 'Num', 1], ['NumpadDivide', '', '/', 1], ['NumpadMultiply', '', '*', 1], ['NumpadSubtract', '', '-', 1]],
  [['Numpad7', '', '7', 1], ['Numpad8', '', '8', 1], ['Numpad9', '', '9', 1], ['NumpadAdd', '', '+', 1, 'top']],
  [['Numpad4', '', '4', 1], ['Numpad5', '', '5', 1], ['Numpad6', '', '6', 1], ['NumpadAdd', '', '', 1, 'bot']],
  [['Numpad1', '', '1', 1], ['Numpad2', '', '2', 1], ['Numpad3', '', '3', 1], ['NumpadEnter', '', 'Enter', 1, 'top']],
  [['Numpad0', '', '0', 2], ['NumpadDecimal', '', '.', 1], ['NumpadEnter', '', '', 1, 'bot']]
];
const LAYOUTS = {
  laptop: [{ units: 15, rows: ROWS }],
  // Bigger laptops often have a number pad: shown alongside, counted once any pad key is pressed
  laptopPad: [{ units: 15, rows: ROWS }, { units: 4, rows: FULL_PAD, optional: true }],
  full: [{ units: 15, rows: FULL_MAIN }, { units: 3, rows: FULL_NAV }, { units: 4, rows: FULL_PAD }]
};

// Keys are placed on one exact grid (in key widths), so every row lines up at both ends
// whatever the number of keys. Keys that span two rows (Enter, number pad + and Enter) are one key.
const KGAP = 6;
const ROW_H = (ri) => (ri === 0 ? 32 : 48);
const blockHeight = (rows) => rows.reduce((a, _, ri) => a + ROW_H(ri), 0) + (rows.length - 1) * KGAP;
function placeKeys(block) {
  const out = []; let y = 0;
  const fnScale = (row) => { const sum = row.reduce((a, k) => a + k[3], 0); return sum < block.units ? block.units / sum : 1; };
  block.rows.forEach((row, ri) => {
    let x = 0; const sc = ri === 0 ? fnScale(row) : 1;
    row.forEach(([code, top, text, w0, part], ki) => {
      const w = w0 * sc;
      if (code && part === 'top') {
        // Find its bottom half in the next row
        let bx = 0; let bot = null;
        (block.rows[ri + 1] || []).forEach((k2) => { if (!bot && k2[0] === code && k2[4] === 'bot') bot = { x: bx, w: k2[3] }; bx += k2[3]; });
        const h = ROW_H(ri) + KGAP + ROW_H(ri + 1);
        if (bot && (Math.abs(bot.x - x) > 0.01 || Math.abs(bot.w - w) > 0.01)) out.push({ key: code + ri, code, top, text, x, w, y, h, notch: bot.x - x, topH: ROW_H(ri) });
        else out.push({ key: code + ri, code, top, text, x, w, y, h });
      } else if (code && part !== 'bot') out.push({ key: code + ri + '-' + ki, code, top, text, x, w, y, h: ROW_H(ri), fn: ri === 0 });
      x += w;
    });
    y += ROW_H(ri) + KGAP;
  });
  return out;
}

// Separate keyboards (Hub): not every one has a number pad, nav keys or F-keys.
// Each part can be switched off with one click; pressing any of its keys switches it back on.
const PARTS = [['pad', 'Number pad'], ['nav', 'Nav + arrows'], ['fkeys', 'F-keys']];
const partOf = (code) => (code.startsWith('Numpad') || code === 'NumLock' ? 'pad'
  : /^(PrintScreen|ScrollLock|Pause|Insert|Home|PageUp|Delete|End|PageDown|Arrow)/.test(code) ? 'nav'
    : /^F\d+$/.test(code) ? 'fkeys' : null);

export default function Keyboard({ isMac, full, report }) {
  const [pressed, setPressed] = useState({});
  const [has, setHas] = useState({ pad: true, nav: true, fkeys: true });
  const fullBlocks = useMemo(() => {
    const main = { ...LAYOUTS.full[0], rows: has.fkeys ? FULL_MAIN : [[['Escape', '', 'Esc', 1], gap(14)], ...FULL_MAIN.slice(1)] };
    return [main, ...(has.nav ? [LAYOUTS.full[1]] : []), ...(has.pad ? [LAYOUTS.full[2]] : [])];
  }, [has]);
  const blocks = full ? fullBlocks : LAYOUTS[isMac ? 'laptop' : 'laptopPad'];
  const keysOf = (bs) => [...new Set(bs.flatMap((b) => b.rows.flat().map((k) => k[0])).filter(Boolean))];
  const padUsed = Object.keys(pressed).some((c) => c.startsWith('Numpad') || c === 'NumLock');
  const codes = useMemo(() => keysOf(blocks.filter((b) => !b.optional || padUsed)), [blocks, padUsed]);

  useEffect(() => {
    const down = (e) => {
      if (e.target && e.target.tagName === 'INPUT') return; // let notes be typed
      e.preventDefault();
      e.stopPropagation();
      setPressed((p) => (p[e.code] ? p : { ...p, [e.code]: true }));
      // A key from a part switched off: it has that part after all
      const part = partOf(e.code); if (part) setHas((h) => (h[part] ? h : { ...h, [part]: true }));
    };
    // Print Screen only sends "key up" on Windows
    const up = (e) => { if (e.code === 'PrintScreen') down(e); };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => { window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up, true); };
  }, []);

  const done = codes.filter((c) => pressed[c]).length;
  // Every key pressed: pass and move on by itself
  // (Laptops that might have a number pad get a few seconds to start on it first)
  const reported = useRef(false);
  const padPossible = blocks.some((b) => b.optional) && !padUsed;
  const [countdown, setCountdown] = useState(null);
  const allDone = !!report && codes.length > 0 && done >= codes.length;
  useEffect(() => {
    if (!allDone || reported.current) { setCountdown(null); return undefined; }
    const missing = full ? PARTS.filter(([k]) => !has[k]).map(([, n]) => n.toLowerCase()) : [];
    const finish = () => { reported.current = true; report('pass', `All ${codes.length} keys work${padUsed ? ' (number pad included)' : ''}${missing.length ? ` · no ${missing.join(', no ')}` : ''}`, { advance: true }); };
    if (!padPossible) { finish(); return undefined; }
    let n = 5;
    setCountdown(n);
    const t = setInterval(() => { n -= 1; setCountdown(n); if (n <= 0) { clearInterval(t); finish(); } }, 1000);
    return () => clearInterval(t);
  }, [allDone, padPossible, codes.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const label = (code, text) => {
    if (!isMac) return text;
    if (code === 'MetaLeft' || code === 'MetaRight') return 'Cmd';
    if (code === 'AltLeft') return 'Option';
    return text;
  };

  return (
    <div className="tool">
      <div className="tool-top">
        <span>{full ? 'UK LAYOUT' : 'UK LAYOUT · Fn can’t be detected, click it once you’ve tried it' + (isMac ? '' : ' · Number pad: test it if it has one (turn Num Lock on)')}</span>
        <span className="pixel" style={{ fontSize: 8, color: 'var(--text)' }}>{done}/{codes.length}</span>
      </div>
      {full && (
        <div className="kb-parts" role="group" aria-label="What this keyboard has">
          <span>This keyboard has:</span>
          {PARTS.map(([k, n]) => (
            <button key={k} type="button" className={'kb-part' + (has[k] ? ' on' : '')} aria-pressed={has[k]} onClick={() => setHas((h) => ({ ...h, [k]: !h[k] }))}>
              {has[k] ? '✓' : '✕'} {n}
            </button>
          ))}
          <span className="kb-parts-note">Smaller keyboard? Switch off what it doesn’t have.</span>
        </div>
      )}
      {countdown != null && countdown > 0 && <div className="hint" style={{ marginBottom: 12 }}>✓ Every key works. Passing in {countdown}… Has a number pad? Press one of its keys now to test it too.</div>}
      <div style={{ overflowX: 'auto' }}>
        <div className={"kb-blocks" + (full ? " kb-full" : "")} style={{ minWidth: full ? 860 : blocks.length > 1 ? 900 : 760, gap: full ? 12 : 16 }}>
          {blocks.map((block, bi) => (
            <div className="kb" key={bi} style={{ flex: `${block.units} 1 0`, minWidth: 0, height: blockHeight(block.rows), opacity: block.optional && !padUsed ? 0.45 : 1 }} title={block.optional && !padUsed ? 'Number pad: only counted once you press one of its keys' : undefined}>
              {placeKeys(block).map((k) => {
                const on = !!pressed[k.code];
                const style = { left: `calc(${(k.x / block.units) * 100}% + ${KGAP / 2}px)`, width: `calc(${(k.w / block.units) * 100}% - ${KGAP}px)`, top: k.y, height: k.h };
                const press = () => setPressed((p) => ({ ...p, [k.code]: !p[k.code] }));
                // ISO Enter: one L-shaped key across two rows
                if (k.notch) {
                  const W = 100; const nx = (k.notch / k.w) * W; const H = k.h; const t = k.topH;
                  return (
                    <button key={k.key} type="button" className={'k k-shape' + (on ? ' on' : '')} style={style} aria-pressed={on} aria-label={'Enter' + (on ? ' registered' : ' not pressed')} onClick={press}>
                      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true"><path d={`M1 1 H${W - 1} V${H - 1} H${nx + 1} V${t} H1 Z`} vectorEffect="non-scaling-stroke" /></svg>
                      <span className="main">Enter</span>
                    </button>
                  );
                }
                return (
                  <button key={k.key} type="button" className={['k', k.fn ? 'fn' : '', on ? 'on' : '', k.w <= 1.01 && String(k.text || '').length > 3 ? 'tight' : ''].join(' ')} style={style} aria-pressed={on} aria-label={(k.text || k.code) + (on ? ' registered' : ' not pressed')} onClick={press}>
                    <span className="top">{k.top}</span>
                    <span className="main">{label(k.code, k.text)}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
