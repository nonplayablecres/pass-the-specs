import { useEffect, useRef, useState } from 'react';
import { SETTINGS, shortCpu } from '../lib/autoChecks.js';
import { PASS, expectFor, lastBench, speedVerdict } from '../lib/bench.js';
import { BigScore, ResultStrip, Spark } from '../components/ResultStrip.jsx';

// Runs on every processor core at once, plus a graphics load and a memory check.
// Stability: no freezes, crashes, memory errors or big slow-down from overheating.
// Speed: the score is compared with what this exact processor should do (src/lib/bench.js):
// under 75% fails, 75-90% passes and is noted.

const WORKER = `
let acc = 0;
onmessage = (e) => {
  if (e.data.type === 'mem') {
    let errors = 0;
    try {
      for (let c = 0; c < e.data.chunks; c++) {
        const a = new Float64Array(8 * 1024 * 1024); // 64MB
        for (let i = 0; i < a.length; i++) a[i] = i * 1.5 + c;
        for (let i = 0; i < a.length; i++) if (a[i] !== i * 1.5 + c) errors++;
      }
      postMessage({ type: 'mem', errors });
    } catch (err) { postMessage({ type: 'mem', errors: -1 }); }
    return;
  }
  const end = performance.now() + e.data.ms;
  let ops = 0, last = performance.now();
  while (performance.now() < end) {
    for (let i = 0; i < 20000; i++) acc += Math.sqrt(i * 1.0001) * Math.sin(i);
    ops += 20000;
    const now = performance.now();
    if (now - last >= 250) { postMessage({ type: 'ops', ops }); ops = 0; last = now; }
  }
  postMessage({ type: 'done', acc });
};`;

const FRAG = `precision highp float;
uniform float t; uniform vec2 r;
void main() {
  vec2 c = (gl_FragCoord.xy / r - 0.5) * 3.0 + vec2(-0.5 + 0.1 * sin(t), 0.0);
  vec2 z = vec2(0.0); float n = 0.0;
  for (int i = 0; i < 400; i++) { z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c; if (dot(z, z) > 4.0) break; n += 1.0; }
  float v = n / 400.0;
  gl_FragColor = vec4(v * 0.9, v * 0.1, v * 0.15, 1.0);
}`;

function startGpu(canvas) {
  const gl = canvas.getContext('webgl');
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }'));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(p);
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(p, 'a');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const ut = gl.getUniformLocation(p, 't');
  gl.uniform2f(gl.getUniformLocation(p, 'r'), canvas.width, canvas.height);
  const draw = (t) => { gl.uniform1f(ut, t); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  // Hand the graphics card back straight away when the test ends or the app closes
  draw.release = () => { try { const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } catch { /* already gone */ } };
  return draw;
}

const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

export default function Stress({ report, info }) {
  const secs = SETTINGS.stressSeconds;
  const threads = navigator.hardwareConcurrency || 4;
  const [phase, setPhase] = useState('ready'); // ready | running | done
  const [elapsed, setElapsed] = useState(0);
  const [cpu, setCpu] = useState([]); // ops per second, per second
  const [fps, setFps] = useState(0);
  const [hitches, setHitches] = useState(0);
  const [outcome, setOutcome] = useState(null);
  const [verdict, setVerdict] = useState(null); // the result strip, once done
  const canvasRef = useRef(null);
  const stopRef = useRef(() => {});

  // Stop everything if the check is left or the app is closed mid-test
  useEffect(() => {
    const onHide = () => stopRef.current();
    window.addEventListener('pagehide', onHide);
    window.addEventListener('beforeunload', onHide);
    return () => { window.removeEventListener('pagehide', onHide); window.removeEventListener('beforeunload', onHide); stopRef.current(); };
  }, []);

  // Each run gets a fresh canvas (the last one's graphics context was handed back)
  const [runId, setRunId] = useState(0);
  const run = () => setRunId((n) => n + 1);
  useEffect(() => { if (runId) begin(); }, [runId]); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = () => {
    setPhase('running'); setCpu([]); setHitches(0); setOutcome(null); setVerdict(null);
    const blob = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }));
    const workers = [];
    const perSecond = Array(secs).fill(0);
    let crashed = false;
    let memErrors = null;
    const t0 = performance.now();

    for (let i = 0; i < threads; i++) {
      const w = new Worker(blob);
      w.onerror = () => { crashed = true; };
      w.onmessage = (e) => {
        if (e.data.type === 'ops') {
          const s = Math.floor((performance.now() - t0) / 1000);
          if (s < secs) perSecond[s] += e.data.ops;
        } else if (e.data.type === 'mem') {
          memErrors = e.data.errors;
          w.postMessage({ type: 'cpu', ms: Math.max(1000, secs * 1000 - (performance.now() - t0)) });
        }
      };
      if (i === 0) w.postMessage({ type: 'mem', chunks: 4 }); // 256MB memory check first
      else w.postMessage({ type: 'cpu', ms: secs * 1000 });
      workers.push(w);
    }

    const draw = canvasRef.current ? startGpu(canvasRef.current) : null;
    let raf = 0;
    let lastFrame = performance.now();
    let frames = 0;
    let frameWindow = performance.now();
    let gaps = 0;
    let freezes = 0;
    const fpsLog = [];

    const loop = () => {
      const now = performance.now();
      const gap = now - lastFrame;
      if (gap > 300) gaps++;
      if (gap > 2000) freezes++;
      lastFrame = now;
      if (draw) draw(now / 1000);
      frames++;
      if (now - frameWindow >= 1000) {
        const f = Math.round((frames * 1000) / (now - frameWindow));
        fpsLog.push(f);
        setFps(f);
        frames = 0;
        frameWindow = now;
        const s = Math.floor((now - t0) / 1000);
        setElapsed(s);
        setCpu(perSecond.slice(0, s));
        setHitches(gaps);
      }
      if (stopped) return;
      if (now - t0 < secs * 1000) raf = requestAnimationFrame(loop);
      else finish();
    };

    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(raf);
      workers.forEach((w) => { w.onmessage = null; w.onerror = null; w.terminate(); });
      URL.revokeObjectURL(blob);
      if (draw && draw.release) draw.release();
    };
    stopRef.current = stop;

    const finish = async () => {
      stop();
      const series = perSecond.filter((v) => v > 0);
      const early = avg(series.slice(2, 12));
      const late = avg(series.slice(-10));
      const keep = early ? late / early : 1;
      const score = Math.round(avg(series.slice(2)) / 1e6);
      const perMin = gaps / (secs / 60);
      const cpuName = shortCpu(info && info.cpu) || (info && info.cpu) || '';
      // What this processor should score here, and how it did against that
      const exp = cpuName ? await expectFor('cpu', cpuName).catch(() => null) : null;
      const { pct, speedSt } = speedVerdict(score, exp && exp.expected);
      if (cpuName && score) lastBench.cpu = { name: cpuName, score };
      const problems = [];
      if (crashed) problems.push('a test process crashed');
      if (freezes) problems.push(`froze ${freezes} time${freezes > 1 ? 's' : ''} for over 2 seconds`);
      if (memErrors > 0) problems.push(`${memErrors} memory errors`);
      if (memErrors === -1) problems.push('couldn’t allocate test memory');
      if (keep < SETTINGS.stressThrottleFail) problems.push(`slowed to ${Math.round(keep * 100)}% under load (overheating?)`);
      if (perMin > PASS.stuttersPerMin) problems.push(`${Math.round(perMin)} stutters a minute`);
      if (speedSt === 'bad') problems.push(`only ${pct}% of what a ${cpuName} should do`);
      const notes = [];
      if (speedSt === 'meh') notes.push(`a bit under what a ${cpuName} usually does (${pct}%)`);
      const st = info && info.stability;
      if (st && (st.bluescreens || st.unexpectedShutdowns)) notes.push(`history: ${st.bluescreens} blue screens, ${st.unexpectedShutdowns} unexpected shutdowns in 30 days`);
      const summary = `CPU score ${score}${exp && exp.expected ? ` (should do ~${exp.expected}, ${pct}%)` : ''} · ${threads} threads · ${Math.round(avg(fpsLog))} fps · held ${Math.round(keep * 100)}% speed`;
      const res = problems.length
        ? { status: 'fail', detail: problems.join(', ') + ' · ' + summary }
        : { status: 'pass', detail: summary + (notes.length ? ' · ' + notes.join(', ') : '') };
      const word = problems.length ? (speedSt === 'bad' ? 'TOO SLOW' : keep < SETTINGS.stressThrottleFail ? 'OVERHEATING' : perMin > PASS.stuttersPerMin ? 'STUTTERS' : 'PROBLEM') : speedSt === 'meh' ? 'OK' : 'GOOD';
      setVerdict({
        word, st: problems.length ? 'bad' : speedSt === 'meh' ? 'meh' : 'ok', pct, score, expected: exp && exp.expected,
        right: exp && exp.expected ? <><b>{pct}%</b> of what it should do (~{exp.expected.toLocaleString('en-GB')})</> : exp && exp.note ? exp.note : '',
        marks: [
          ...(speedSt ? [{ t: speedSt === 'ok' ? 'Speed OK' : speedSt === 'meh' ? `A bit under (${pct}%): passes, noted` : `Too slow (${pct}%)`, st: speedSt }] : []),
          { t: `Held its speed (${Math.round(keep * 100)}%)`, st: keep < SETTINGS.stressThrottleFail ? 'bad' : 'ok' },
          { t: perMin > PASS.stuttersPerMin ? `${Math.round(perMin)} stutters a minute` : gaps ? `${gaps} stutter${gaps > 1 ? 's' : ''}` : 'No stutters', st: perMin > PASS.stuttersPerMin ? 'bad' : 'ok' },
          { t: memErrors ? 'Memory errors' : 'Memory OK', st: memErrors ? 'bad' : 'ok' },
          { t: crashed || freezes ? 'Crashed or froze' : 'No crashes', st: crashed || freezes ? 'bad' : 'ok' }
        ],
        source: exp && exp.expected ? `pass mark: ${exp.note}` : '',
        why: problems.filter((p) => !/stutters a minute|should do|slowed to/.test(p)).join(' · ')
      });
      setOutcome(res);
      setPhase('done');
      report(res.status, res.detail);
    };

    raf = requestAnimationFrame(loop);
  };

  const max = Math.max(1, ...cpu);
  return (
    <div className="tool">
      <div className="tool-top">
        <span>{threads} THREADS · {secs} SECONDS · CPU + GRAPHICS + MEMORY</span>
        <span className="pixel" style={{ fontSize: 8, color: 'var(--text)' }}>{phase === 'ready' ? '--' : phase === 'done' ? 'DONE' : `${String(elapsed).padStart(2, '0')}/${secs}`}</span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'stretch' }}>
        {/* Once the test hands the graphics back, the canvas would show a broken-picture icon: hide it */}
        <div style={{ position: 'relative', width: 320, height: 180, background: '#000', border: '1px solid #232327', borderRadius: 8, overflow: 'hidden', flex: '0 0 auto' }}>
          <canvas key={runId} ref={canvasRef} width="480" height="270" style={{ width: '100%', height: '100%', display: 'block', visibility: phase === 'running' ? 'visible' : 'hidden' }} aria-label="Graphics load" />
          {phase !== 'running' && <span className="pixel" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 8, color: 'var(--muted)' }}>{phase === 'done' ? 'GRAPHICS DONE' : 'GRAPHICS'}</span>}
        </div>
        <div style={{ flex: '1 1 280px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {phase === 'done' && verdict ? (
            <>
              <BigScore label="CPU SCORE" value={verdict.score.toLocaleString('en-GB')} />
              <Spark values={cpu} tone={verdict.st === 'bad' ? 'bad' : 'ok'} />
              <div className="run-meta"><span>{secs} s ✓</span><i>·</i><span>graphics {fps} fps</span><i>·</i><span>{hitches} stutter{hitches === 1 ? '' : 's'}</span><i>·</i><button type="button" className="link-btn" onClick={run}>↻ Run again</button></div>
            </>
          ) : (
          <>
          <div className="stress-bars" role="img" aria-label="Processor speed over time">
            {Array.from({ length: secs }, (_, i) => <span key={i} style={{ height: cpu[i] ? `${Math.max(4, (cpu[i] / max) * 100)}%` : 2 }} />)}
          </div>
          <div className="stats">
            <span className="stat"><small>TIME</small><b>{phase === 'ready' ? '—' : phase === 'done' ? `${secs} s ✓` : `${elapsed} / ${secs} s`}</b></span>
            <span className="stat"><small>GRAPHICS</small><b>{phase === 'ready' ? '—' : `${fps} fps`}</b></span>
            <span className="stat"><small>STUTTERS</small><b style={{ color: phase === 'ready' ? undefined : hitches > 5 ? 'var(--amber)' : 'var(--green-text)' }}>{phase === 'ready' ? '—' : hitches}</b></span>
          </div>
          {phase === 'ready' && <button type="button" className="btn primary" onClick={run}>▶ START STRESS TEST</button>}
          {phase === 'running' && <span className="muted" style={{ fontSize: 14 }}>Running… leave the machine alone. Fans getting loud is normal.</span>}
          {outcome && !verdict && <div className={outcome.status === 'pass' ? 'hint' : 'warn'}>{outcome.status === 'pass' ? '✓ Ran smoothly. ' : '✕ Problem: '}{outcome.detail}</div>}
          {phase === 'done' && !verdict && <button type="button" className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={run}>↻ Run again</button>}
          </>
          )}
        </div>
      </div>
      {phase === 'done' && verdict && (
        <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <ResultStrip word={verdict.word} st={verdict.st} pct={verdict.pct} right={verdict.right} marks={verdict.marks} source={verdict.source} />
          {verdict.why && <span className="rs-why">{verdict.why}</span>}
        </div>
      )}
    </div>
  );
}
