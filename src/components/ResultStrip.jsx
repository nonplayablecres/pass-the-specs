// The shared result look for the stress, 3D and battery tests: a big number, a thin line of how
// it went, and a slim result strip (verdict, a bar against what it should do with the pass mark
// on it, then small ticks for everything else). Only problems are coloured.

const COL = { ok: 'var(--green)', meh: 'var(--amber)', bad: 'var(--red)' };

export function BigScore({ label, value, sub }) {
  return (
    <div className="big-score">
      <span className="big-score-label">{label}</span>
      <span className="big-score-value">{value}{sub && <small>{sub}</small>}</span>
    </div>
  );
}

// A thin line of a run (e.g. frames per second), with red dots where it hitched
export function Spark({ values, dips = [], tone = 'ok', height = 52 }) {
  const vals = values.filter((v) => Number.isFinite(v));
  if (vals.length < 2) return <div className="spark" style={{ height }} />;
  const w = 600; const mx = Math.max(...vals); const mn = Math.min(...vals) * 0.6;
  const range = Math.max(1e-6, mx - mn);
  const pts = vals.map((v, i) => [(i / (vals.length - 1)) * w, height - 6 - ((v - mn) / range) * (height - 14)]);
  const line = pts.map(([x, y]) => `${x.toFixed(0)},${y.toFixed(0)}`).join(' ');
  const col = tone === 'muted' ? '#a1a1aa' : COL[tone] || COL.ok;
  return (
    <svg className="spark" width="100%" height={height} viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id={`spk-${tone}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={col} stopOpacity="0.22" /><stop offset="1" stopColor={col} stopOpacity="0" /></linearGradient></defs>
      <polygon points={`0,${height} ${line} ${w},${height}`} fill={`url(#spk-${tone})`} />
      <polyline points={line} fill="none" stroke={col} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      {dips.filter((i) => pts[i]).map((i) => <circle key={i} cx={pts[i][0]} cy={pts[i][1]} r="3.5" fill="var(--red)" />)}
    </svg>
  );
}

// word: GOOD / OK / TOO SLOW…   st: ok | meh | bad   pct: % of expected (null = no speed mark)
// markAt: where the pass mark sits on the bar (in the same units as pct)   right: text at the end of the bar
export function ResultStrip({ word, st, pct, markAt = 75, right, marks = [], source }) {
  const scale = 125; // the bar runs to 125% of expected
  return (
    <div className="result-strip" role="status">
      <div className="rs-top">
        <span className={'rs-pill ' + st}>{word}</span>
        {pct != null ? (
          <div className="rs-bar" aria-hidden="true">
            <i className={'rs-fill ' + st} style={{ width: `${Math.min(100, (pct / scale) * 100)}%` }} />
            <i className="rs-mark" style={{ left: `${(markAt / scale) * 100}%` }} title="Pass mark" />
            <i className="rs-expected" style={{ left: `${(100 / scale) * 100}%` }} title="Expected" />
          </div>
        ) : <div className="rs-bar empty" aria-hidden="true" />}
        {right && <span className="rs-right">{right}</span>}
      </div>
      <div className="rs-marks">
        {marks.map((m) => (
          <span key={m.t} className={'rs-m ' + m.st}><b>{m.st === 'ok' ? '✓' : m.st === 'meh' ? '!' : '✕'}</b>{m.t}</span>
        ))}
        {source && <span className="rs-source">{source}</span>}
      </div>
    </div>
  );
}
