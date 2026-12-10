import { useCallback, useEffect, useRef, useState } from 'react';

// Touchscreen: fills the whole screen with small squares (about 1.5 cm each) so every
// part of the panel gets tested, edges and corners included. Goes full screen by itself
// and comes back once every square has been touched.
const TARGET = 56; // square size in pixels (roughly fingertip size)

export default function Touch({ report }) {
  const wrapRef = useRef(null);
  const [full, setFull] = useState(false);
  const [size, setSize] = useState({ cols: 0, rows: 0 });
  const [on, setOn] = useState(() => new Set());
  const last = useRef(null);
  const total = size.cols * size.rows;

  const measure = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setSize({ cols: Math.max(4, Math.round(r.width / TARGET)), rows: Math.max(3, Math.round(r.height / TARGET)) });
  }, []);

  const start = useCallback(() => {
    setOn(new Set());
    const el = wrapRef.current;
    if (el && el.requestFullscreen) el.requestFullscreen().catch(() => {});
  }, []);

  // Straight into full screen (the PASS tap that brought us here counts as the go-ahead)
  useEffect(() => {
    const onFs = () => { setFull(document.fullscreenElement === wrapRef.current); setTimeout(measure, 60); };
    document.addEventListener('fullscreenchange', onFs);
    window.addEventListener('resize', measure);
    measure();
    start();
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('resize', measure);
      if (document.fullscreenElement === wrapRef.current) document.exitFullscreen().catch(() => {});
    };
  }, [measure, start]);

  // The grid changed shape (went full screen): start the count again
  useEffect(() => { setOn(new Set()); }, [size.cols, size.rows]);

  // Every square done: leave full screen and pass
  useEffect(() => {
    if (!total || on.size < total) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (report) report('pass', `All ${total} squares responded`);
  }, [on.size, total]); // eslint-disable-line react-hooks/exhaustive-deps

  // Marks every square between the last point and this one, so a quick swipe doesn't skip any
  const hit = (e) => {
    const el = wrapRef.current;
    if (!el || !size.cols) return;
    const r = el.getBoundingClientRect();
    const cw = r.width / size.cols, ch = r.height / size.rows;
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const from = last.current && last.current.id === e.pointerId ? last.current : { x, y };
    const steps = Math.max(1, Math.ceil(Math.hypot(x - from.x, y - from.y) / (Math.min(cw, ch) / 2)));
    const add = [];
    for (let i = 0; i <= steps; i++) {
      const px = from.x + ((x - from.x) * i) / steps, py = from.y + ((y - from.y) * i) / steps;
      const c = Math.floor(px / cw), rr = Math.floor(py / ch);
      if (c >= 0 && rr >= 0 && c < size.cols && rr < size.rows) add.push(rr * size.cols + c);
    }
    last.current = { id: e.pointerId, x, y };
    if (add.some((i) => !on.has(i))) setOn((s) => { const n = new Set(s); add.forEach((i) => n.add(i)); return n; });
  };

  return (
    <div className="tool">
      <div className="tool-top">
        <span>{full ? 'FULL SCREEN' : 'DRAG ACROSS EVERY SQUARE'}</span>
        <span className="pixel" style={{ fontSize: 11, color: 'var(--text)' }}>{on.size}/{total}</span>
      </div>
      <div
        ref={wrapRef}
        className={'touch-full' + (full ? ' is-full' : '')}
        style={{ gridTemplateColumns: `repeat(${size.cols || 1}, 1fr)`, gridTemplateRows: `repeat(${size.rows || 1}, 1fr)` }}
        onPointerDown={(e) => { last.current = null; hit(e); }}
        onPointerMove={(e) => { if (e.buttons || e.pointerType === 'touch') hit(e); }}
        onPointerUp={() => { last.current = null; }}
      >
        {Array.from({ length: total }, (_, i) => <div key={i} className={on.has(i) ? 'on' : ''} />)}
        {full && (
          <div className="touch-hud">
            <span className="pixel">{on.size}/{total}</span>
            <button type="button" className="btn" onPointerDown={(e) => e.stopPropagation()} onClick={() => document.exitFullscreen().catch(() => {})}>EXIT</button>
          </div>
        )}
      </div>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 12, flexWrap: 'wrap' }}>
        {!full && <button type="button" className="btn primary" onClick={start}>{on.size ? '↻ START AGAIN FULL SCREEN' : '▶ START FULL SCREEN'}</button>}
        <span className="muted" style={{ fontSize: 13 }}>Every square turns red when it’s touched. Any that won’t go red = dead spot, press Fail. Comes back here by itself when they’re all done.</span>
      </div>
    </div>
  );
}
