import { useEffect, useRef, useState } from 'react';
import { PASS, expectFor, lastBench, speedVerdict } from '../lib/bench.js';
import { BigScore, ResultStrip, Spark } from '../components/ResultStrip.jsx';
import { SETTINGS } from '../lib/autoChecks.js';

// Graphics card tester, in the spirit of Heaven / 3DMark: a heavy 3D scene (raymarched
// landscape with water, soft shadows and fog) full screen at the screen's own resolution.
// Watches frame rate, freezes, slow-downs from heat and driver crashes (the 3D context
// being lost). The tester watches for artefacts: flickering, coloured dots or tearing shapes.

const VERT = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform float t; uniform vec2 r; uniform float q;
out vec4 o;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p, int oct) {
  float v = 0.0, a = 0.5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 12; i++) { if (i >= oct) break; v += a * noise(p); p = m * p; a *= 0.5; }
  return v;
}
float ground(vec2 p, int oct) { return fbm(p * 0.12, oct) * 9.0 - 2.0; }
float march(vec3 ro, vec3 rd, out vec3 pos) {
  float d = 0.1;
  for (int i = 0; i < 260; i++) {
    pos = ro + rd * d;
    float h = pos.y - ground(pos.xz, int(q));
    if (h < 0.004 * d || d > 140.0) break;
    d += h * 0.45;
  }
  return d;
}
float shadow(vec3 p, vec3 l) {
  float s = 1.0, d = 0.3;
  for (int i = 0; i < 48; i++) {
    vec3 x = p + l * d; float h = x.y - ground(x.xz, 6);
    s = min(s, 10.0 * h / d); d += clamp(h, 0.2, 2.0);
    if (s < 0.01 || d > 40.0) break;
  }
  return clamp(s, 0.0, 1.0);
}
vec3 normalAt(vec3 p) {
  vec2 e = vec2(0.02, 0.0); int oct = int(q);
  return normalize(vec3(ground(p.xz - e.xy, oct) - ground(p.xz + e.xy, oct), 2.0 * e.x, ground(p.xz - e.yx, oct) - ground(p.xz + e.yx, oct)));
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * r) / r.y;
  vec3 ro = vec3(t * 2.2, 0.0, t * 1.4);
  ro.y = max(ground(ro.xz, 6), 0.0) + 3.5;
  vec3 ta = ro + vec3(cos(t * 0.11), -0.25, sin(t * 0.11) + 1.0);
  vec3 f = normalize(ta - ro), s = normalize(cross(f, vec3(0, 1, 0))), u = cross(s, f);
  vec3 rd = normalize(uv.x * s + uv.y * u + 1.6 * f);
  vec3 sun = normalize(vec3(0.6, 0.45, 0.3));
  vec3 sky = mix(vec3(0.75, 0.82, 0.95), vec3(0.18, 0.32, 0.62), clamp(rd.y * 2.0, 0.0, 1.0)) + vec3(1.0, 0.7, 0.4) * pow(max(dot(rd, sun), 0.0), 40.0);
  vec3 pos; float d = march(ro, rd, pos);
  vec3 col = sky;
  if (d < 140.0) {
    vec3 n = normalAt(pos);
    float water = step(pos.y, 0.0);
    vec3 base = mix(mix(vec3(0.25, 0.22, 0.18), vec3(0.2, 0.42, 0.16), smoothstep(0.6, 0.9, n.y)), vec3(0.95), smoothstep(4.0, 5.5, pos.y + n.y));
    float dif = max(dot(n, sun), 0.0) * shadow(pos + n * 0.05, sun);
    col = base * (0.25 + 1.1 * dif * vec3(1.0, 0.92, 0.8));
    if (water > 0.5) {
      vec3 wn = normalize(vec3(noise(pos.xz * 3.0 + t) - 0.5, 4.0, noise(pos.zx * 3.0 - t) - 0.5));
      vec3 rr = reflect(rd, wn);
      col = mix(vec3(0.05, 0.15, 0.25), sky * 0.9, 0.35 + 0.5 * pow(1.0 - max(dot(-rd, wn), 0.0), 3.0));
      col += vec3(1.0, 0.8, 0.6) * pow(max(dot(rr, sun), 0.0), 60.0);
    }
    col = mix(col, sky, 1.0 - exp(-0.0006 * d * d));
  }
  o = vec4(pow(col, vec3(0.4545)), 1.0);
}`;

function setup(canvas, onLost) {
  const gl = canvas.getContext('webgl2', { antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) return null;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); onLost(); }, { once: true });
  const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); return x; };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(p, 'a');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const ut = gl.getUniformLocation(p, 't');
  const ur = gl.getUniformLocation(p, 'r');
  const uq = gl.getUniformLocation(p, 'q');
  const draw = (time, quality, scale = 1) => {
    const cw = Math.round(canvas.clientWidth * devicePixelRatio * scale), ch = Math.round(canvas.clientHeight * devicePixelRatio * scale);
    if (cw && (canvas.width !== cw || canvas.height !== ch)) { canvas.width = cw; canvas.height = ch; }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(ut, time); gl.uniform2f(ur, canvas.width, canvas.height); gl.uniform1f(uq, quality);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  draw.release = () => { try { const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } catch { /* gone */ } };
  return draw;
}

// Which graphics chip the 3D scene is actually running on
export function rendererName() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', { powerPreference: 'high-performance' }) || c.getContext('webgl');
    if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const raw = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    const ext2 = gl.getExtension('WEBGL_lose_context'); if (ext2) ext2.loseContext();
    // "ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 (0x00002484) Direct3D11 vs_5_0 ps_5_0, D3D11)" -> "NVIDIA GeForce RTX 3070"
    const m = raw.match(/ANGLE \([^,]+,\s*([^,(]+?)(?:\s*\(0x[0-9a-f]+\))?(?:\s+Direct3D|\s+OpenGL|\s+Metal|,)/i);
    return (m ? m[1] : raw).replace(/\s+/g, ' ').trim();
  } catch { return ''; }
}

const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };

export default function Gpu({ step, report, info, model, setModel }) {
  const secs = SETTINGS.gpuSeconds;
  const [renderer] = useState(rendererName);
  const [phase, setPhase] = useState('ready'); // ready | running | done
  const [live, setLive] = useState({ fps: 0, s: 0, log: [] });
  const [outcome, setOutcome] = useState(null);
  const [verdict, setVerdict] = useState(null);
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const stopRef = useRef(() => {});
  const [runId, setRunId] = useState(0);

  // Fill the card's name in for the CeX listing, unless the tester typed one
  const autoName = /intel|microsoft basic|swiftshader|llvmpipe|apple/i.test(renderer) ? '' : renderer.replace(/^(NVIDIA|AMD|ATI)\s+/i, '').replace(/^GeForce\s+/i, '');
  useEffect(() => { if (setModel && autoName && !String(model || '').trim()) setModel(autoName); }, [autoName]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onHide = () => stopRef.current();
    window.addEventListener('pagehide', onHide);
    return () => { window.removeEventListener('pagehide', onHide); stopRef.current(); };
  }, []);

  useEffect(() => { if (runId) begin(); }, [runId]); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setPhase('running'); setOutcome(null); setVerdict(null);
    let lost = false;
    const draw = setup(canvas, () => { lost = true; });
    if (!draw) { setPhase('done'); setOutcome({ status: 'fail', detail: '3D graphics couldn’t start (WebGL 2 unavailable or the driver refused)' }); report('fail', '3D graphics couldn’t start'); return; }
    if (wrapRef.current && wrapRef.current.requestFullscreen) wrapRef.current.requestFullscreen().catch(() => {});

    const t0 = performance.now();
    let last = t0, frames = 0, win = t0, raf = 0, stopped = false, freezes = 0, stutters = 0;
    const fpsLog = [];
    const frameTimes = [];
    const stutterAt = new Set(); // which seconds had a hitch (red dots on the line)
    const quality = 9; // terrain detail: high enough to load a good card
    // Weak graphics: render fewer pixels so frames stay under a second (a very slow frame can
    // make Windows reset the driver, which would look like a crash). Settles in the first 6 seconds.
    let scale = 1;
    const settle = 6;

    const stop = () => {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(raf);
      draw.release();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
    stopRef.current = () => { if (!stopped) { stop(); setPhase('ready'); } };

    const finish = async (why) => {
      stop();
      if (why === 'stopped') { setPhase('ready'); return; }
      const series = fpsLog.slice(settle);
      const early = avg(series.slice(0, 10));
      const late = avg(series.slice(-10));
      const keep = early ? late / early : 1;
      const avgFps = avg(series);
      const low1 = 1000 / Math.max(1, pct(frameTimes, 0.99));
      const w = canvas.width, h = canvas.height;
      // Score: frames per second × how many pixels each frame draws (so screen size doesn't matter)
      const score = Math.round(avgFps * ((w * h) / 1e6) * 10);
      const perMin = stutters / (Math.max(1, series.length) / 60);
      // Running flat out at the screen's own limit (60 / 144 Hz…) means the card had more to give
      const refresh = [30, 50, 60, 75, 90, 100, 120, 144, 165, 170, 180, 200, 240, 360].find((r) => Math.abs(avgFps - r) / r < 0.04);
      const capped = !!refresh && pct(series, 0.1) > avgFps * 0.93;
      const exp = renderer ? await expectFor('gpu', renderer).catch(() => null) : null;
      let { pct: speedPct, speedSt } = speedVerdict(score, exp && exp.expected);
      if (capped && speedSt && speedSt !== 'ok') speedSt = 'ok';
      if (renderer && score && !capped) lastBench.gpu = { name: renderer, score };
      const uneven = avgFps > 0 && low1 < avgFps * PASS.lowShare;
      const summary = `Score ${score}${exp && exp.expected ? ` (should do ~${exp.expected}, ${speedPct}%)` : ''} · ${Math.round(avgFps)} fps average · 1% low ${Math.round(low1)} fps · ${w}×${h}${scale < 1 ? ' (scaled down: weak graphics)' : ''} · held ${Math.round(keep * 100)}% speed${renderer ? ' · ' + renderer : ''}`;
      const problems = [];
      if (lost) problems.push('graphics driver crashed (3D stopped)');
      if (freezes) problems.push(`froze ${freezes} time${freezes > 1 ? 's' : ''} for over 2 seconds`);
      if (keep < SETTINGS.gpuThrottleFail) problems.push(`slowed to ${Math.round(keep * 100)}% (overheating?)`);
      if (perMin > PASS.stuttersPerMin) problems.push(`${Math.round(perMin)} stutters a minute`);
      if (uneven) problems.push(`uneven frames (worst ${Math.round(low1)} fps, average ${Math.round(avgFps)})`);
      if (speedSt === 'bad') problems.push(`only ${speedPct}% of what this card should do`);
      const res = problems.length ? { status: 'fail', detail: problems.join(', ') + ' · ' + summary } : { status: 'pass', detail: summary + (speedSt === 'meh' ? ` · a bit under what this card usually does` : '') + (capped ? ` · held the screen’s ${refresh} Hz limit` : '') };
      const word = problems.length ? (speedSt === 'bad' ? 'TOO SLOW' : perMin > PASS.stuttersPerMin || uneven ? 'STUTTERS' : keep < SETTINGS.gpuThrottleFail ? 'OVERHEATING' : 'PROBLEM') : speedSt === 'meh' ? 'OK' : 'GOOD';
      setVerdict({
        word, st: problems.length ? 'bad' : speedSt === 'meh' ? 'meh' : 'ok', pct: capped ? null : speedPct, score, avgFps: Math.round(avgFps), dips: [...stutterAt].map((i) => i - settle).filter((i) => i >= 0),
        right: capped ? <><b>{refresh} fps</b>: the screen’s limit, so fast enough</> : exp && exp.expected ? <><b>{speedPct}%</b> of what it should do (~{exp.expected.toLocaleString('en-GB')})</> : exp && exp.note ? exp.note : '',
        marks: [
          ...(speedSt ? [{ t: capped ? 'Fast enough' : speedSt === 'ok' ? 'Speed OK' : speedSt === 'meh' ? `A bit under (${speedPct}%): passes, noted` : `Too slow (${speedPct}%)`, st: speedSt }] : []),
          { t: perMin > PASS.stuttersPerMin ? `${Math.round(perMin)} stutters a minute (red dots)` : stutters ? `${stutters} stutter${stutters > 1 ? 's' : ''}` : 'No stutters', st: perMin > PASS.stuttersPerMin ? 'bad' : 'ok' },
          { t: uneven ? 'Uneven frames' : 'Smooth', st: uneven ? 'bad' : 'ok' },
          { t: `Held its speed (${Math.round(keep * 100)}%)`, st: keep < SETTINGS.gpuThrottleFail ? 'bad' : 'ok' },
          ...(lost || freezes ? [{ t: 'Crashed or froze', st: 'bad' }] : [])
        ],
        source: exp && exp.expected && !capped ? `pass mark: ${exp.note}` : '',
        why: speedSt === 'bad' ? `Only ${speedPct}% of what this card should do. Often: running on the built-in graphics, power-saving mode on, or overheating.` : ''
      });
      setOutcome(res);
      setPhase('done');
      report(res.status, res.detail);
    };

    const loop = () => {
      if (stopped) return;
      const now = performance.now();
      const gap = now - last;
      const settled = now - t0 > settle * 1000;
      if (settled && gap > 2000) freezes++; else if (settled && gap > 250) { stutters++; stutterAt.add(fpsLog.length); }
      if (settled) frameTimes.push(gap);
      last = now;
      if (lost) { finish(); return; }
      draw((now - t0) / 1000, quality, scale);
      frames++;
      if (now - win >= 1000) {
        const f = (frames * 1000) / (now - win);
        fpsLog.push(f); frames = 0; win = now;
        if (!settled && f < 20 && scale > 0.35) scale = Math.max(0.35, scale * 0.65);
        setLive({ fps: Math.round(f), s: Math.floor((now - t0) / 1000), log: [...fpsLog] });
      }
      if (now - t0 < secs * 1000) raf = requestAnimationFrame(loop);
      else finish();
    };
    raf = requestAnimationFrame(loop);

    const esc = (e) => { if (e.key === 'Escape' && !stopped) { finish('stopped'); window.removeEventListener('keydown', esc, true); } };
    window.addEventListener('keydown', esc, true);
  };

  if (step === 'info') {
    const cards = ((info && info.gpus) || []).map((g) => g.name + (g.vramGB ? ` · ${g.vramGB}GB` : ''));
    return (
      <div className="tool" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <span className="muted" style={{ fontSize: 14, fontWeight: 700, letterSpacing: 2 }}>3D RUNS ON</span>
        <span style={{ fontSize: 20, fontWeight: 800, userSelect: 'text' }}>{renderer || 'Unknown'}</span>
        {cards.length > 0 && <span className="muted" style={{ fontSize: 14 }}>Cards in this PC: {cards.join(' · ')}</span>}
        <span className="muted" style={{ fontSize: 14 }}>Pass if that’s the card being tested (right model and memory). If it shows the built-in graphics, plug the screen into the card instead.</span>
      </div>
    );
  }

  const max = Math.max(30, ...live.log);
  return (
    <div className="tool">
      <div className="tool-top">
        <span>{secs} SECONDS · FULL SCREEN 3D · ESC TO STOP</span>
        <span className="pixel" style={{ fontSize: 8, color: 'var(--text)' }}>{phase === 'ready' ? '--' : `${String(live.s).padStart(3, '0')}/${secs}`}</span>
      </div>
      <div ref={wrapRef} className={'gpu-stage' + (phase === 'running' ? ' running' : '') + (phase === 'done' && verdict ? ' done' : '')}>
        <canvas key={runId} ref={canvasRef} aria-label="3D graphics load" style={{ visibility: phase === 'running' ? 'visible' : 'hidden' }} />
        {phase !== 'running' && <span className="pixel" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 8, color: 'var(--muted)' }}>{phase === 'done' ? '3D TEST DONE' : 'PRESS START · RUNS FULL SCREEN'}</span>}
        {phase === 'running' && (
          <div className="gpu-hud">
            <span className="pixel">{live.fps} FPS</span>
            <span className="pixel">{String(live.s).padStart(3, '0')}/{secs}s</span>
            <span>Watch for flickering, coloured dots or stretched shapes. ESC stops.</span>
          </div>
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
        {phase === 'done' && verdict ? (
          <>
            <div className="gpu-done">
              <BigScore label="SCORE" value={verdict.score.toLocaleString('en-GB')} sub={`${verdict.avgFps} fps avg`} />
              <Spark values={live.log.slice(6)} dips={verdict.dips} tone="muted" height={48} />
            </div>
            <ResultStrip word={verdict.word} st={verdict.st} pct={verdict.pct} right={verdict.right} marks={verdict.marks} source={verdict.source} />
            {verdict.why && <span className="rs-why">{verdict.why}</span>}
            <div className="run-meta"><span>Running on {renderer || 'unknown graphics'}</span><i>·</i><button type="button" className="link-btn" onClick={() => setRunId((n) => n + 1)}>↻ Run again</button></div>
          </>
        ) : (
          <>
            <div className="stress-bars" role="img" aria-label="Frame rate over time">
              {Array.from({ length: secs }, (_, i) => <span key={i} style={{ height: live.log[i] ? `${Math.max(4, (live.log[i] / max) * 100)}%` : 2 }} />)}
            </div>
            <span className="muted" style={{ fontSize: 14 }}>Running on: <b style={{ color: 'var(--text)' }}>{renderer || 'unknown graphics'}</b></span>
            {phase !== 'running' && <button type="button" className="btn primary" onClick={() => setRunId((n) => n + 1)}>{phase === 'done' ? '↻ RUN AGAIN' : '▶ START 3D STRESS TEST'}</button>}
            {outcome && <div className={outcome.status === 'pass' ? 'hint' : 'warn'}>{outcome.status === 'pass' ? '✓ Ran smoothly. ' : '✕ Problem: '}{outcome.detail}</div>}
          </>
        )}
      </div>
    </div>
  );
}
