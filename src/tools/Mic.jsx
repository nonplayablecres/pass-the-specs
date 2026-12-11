import { useEffect, useRef, useState } from 'react';
import DevicePicker from '../components/DevicePicker.jsx';
import { accessHelp, openMedia, useDevices } from '../lib/media.js';
import { loopbackResult } from '../lib/loopback.js';

// Level meter, record + play back, and the "quiet level" (background hiss).
const toDb = (rms) => (rms > 0 ? Math.max(-90, 20 * Math.log10(rms)) : -90);
const QUIET_OK = -60; // quieter than this = clean
const QUIET_BAD = -45; // louder than this when silent = hiss / hum

export default function Mic({ report }) {
  // The speaker auto-check already heard its tones through this machine's mic
  const proven = !!(report && loopbackResult.micHeard);
  useEffect(() => { if (proven) report('pass', 'Mic heard the speaker test tones (auto check)'); }, [proven]); // eslint-disable-line react-hooks/exhaustive-deps
  const [level, setLevel] = useState(0);
  const [quiet, setQuiet] = useState(null);
  const [error, setError] = useState('');
  const [state, setState] = useState('idle'); // idle | recording | playing
  const [attempt, setAttempt] = useState(0);
  const [input, setInput] = useState('');
  const inputs = useDevices('audioinput');
  const streamRef = useRef(null);
  const dbRef = useRef(-90); // the level right now, in dB
  const [ready, setReady] = useState(0);
  const openedAt = useRef(0);
  const [auto, setAuto] = useState(null); // null | 'saying' | { heard }

  // Something plugged in while this is open (a headset in the jack, a USB mic):
  // switch to it straight away, so the test isn't still listening to the built-in mic.
  // Left on "System default"? Re-open it too, as Windows may have moved the default.
  const [switched, setSwitched] = useState('');
  const knownInputs = useRef(null);
  useEffect(() => {
    // Only compare once the list is real (names show after mic access, and IDs can change then)
    if (!inputs.length || !inputs.every((d) => d.label)) { knownInputs.current = null; return; }
    const ids = inputs.map((d) => d.deviceId);
    if (knownInputs.current) {
      const fresh = inputs.find((d) => !knownInputs.current.has(d.deviceId));
      if (fresh) { setInput(fresh.deviceId); setSwitched(fresh.label || 'the new microphone'); }
      else if (!input && ids.length !== knownInputs.current.size) setAttempt((a) => a + 1);
    }
    knownInputs.current = new Set(ids);
  }, [inputs]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let raf = 0;
    let ctx = null;
    let stopped = false;
    const history = [];
    setError('');
    setQuiet(null);
    const audio = input ? { deviceId: { exact: input }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } : { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    openMedia('microphone', { audio }).then((stream) => {
      if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
      streamRef.current = stream;
      openedAt.current = Date.now();
      ctx = new AudioContext();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      let frame = 0;
      const tick = () => {
        analyser.getFloatTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
        const rms = Math.sqrt(sum / data.length);
        setLevel(Math.min(1, rms * 6));
        dbRef.current = toDb(rms);
        // Quiet level = the quietest moments over the last ~4 seconds
        history.push(toDb(rms));
        if (history.length > 240) history.shift();
        if (++frame % 15 === 0 && history.length > 60) {
          const sorted = [...history].sort((a, b) => a - b);
          setQuiet(sorted[Math.floor(sorted.length * 0.1)]);
        }
        raf = requestAnimationFrame(tick);
      };
      tick();
      setReady((n) => n + 1);
    }).catch((err) => { if (!stopped) setError(err.message === 'missing' ? 'No microphone found. Plug it in and press Try again.' : accessHelp('microphone')); });
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [attempt, input]);

  // By itself, a second after the step opens: the laptop says "Microphone test, one, two, three"
  // through its speakers while it records, then plays the recording back. Heard clearly = PASS.
  // (A headset plays it in the ears, so the mic can't hear it: then the tester speaks instead.)
  const runningRef = useRef(false);
  const autoRan = useRef(false);
  const runAuto = async () => {
    if (runningRef.current || !streamRef.current || !window.speechSynthesis || !window.MediaRecorder) return;
    runningRef.current = true;
    setAuto('saying');
    // Background level over half a second first
    const bg = [];
    for (let i = 0; i < 10; i++) { bg.push(dbRef.current); await new Promise((r) => setTimeout(r, 50)); }
    const base = bg.sort((a, b) => a - b)[5];
    const rec = new MediaRecorder(streamRef.current);
    const chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    let peak = -90;
    const watch = setInterval(() => { peak = Math.max(peak, dbRef.current); }, 40);
    rec.start();
    await new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance('Microphone test. One, two, three.');
      u.rate = 1; u.volume = 1;
      const done = () => setTimeout(resolve, 400);
      u.onend = done; u.onerror = done;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
      setTimeout(resolve, 6000);
    });
    clearInterval(watch);
    await new Promise((r) => { rec.onstop = r; rec.stop(); });
    const heard = peak > -50 && peak - base > 15;
    runningRef.current = false;
    setAuto({ heard });
    if (heard && report) report('pass', 'Heard the spoken test phrase clearly (auto)');
    const a = new Audio(URL.createObjectURL(new Blob(chunks)));
    setState('playing');
    a.onended = () => setState('idle');
    a.play().catch(() => setState('idle'));
  };
  // Only once per visit: the first time the mic is allowed, Windows can re-list the
  // devices and the stream re-opens, which used to start the phrase a second time.
  useEffect(() => {
    if (!ready || autoRan.current) return undefined;
    const t = setTimeout(() => { autoRan.current = true; runAuto(); }, 1000);
    return () => clearTimeout(t);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (window.speechSynthesis) window.speechSynthesis.cancel(); }, []);

  const record = () => {
    if (!streamRef.current) return;
    const rec = new MediaRecorder(streamRef.current);
    const chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = () => {
      const a = new Audio(URL.createObjectURL(new Blob(chunks)));
      setState('playing');
      a.onended = () => setState('idle');
      a.play();
    };
    setState('recording');
    rec.start();
    setTimeout(() => rec.stop(), 3000);
  };

  const picker = <DevicePicker label="Microphone" devices={inputs} value={input} onChange={setInput} />;
  if (error) {
    return (
      <div className="tool" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {picker}
        <div className="warn">{error}<button type="button" className="btn" style={{ alignSelf: 'flex-start', minHeight: 40, marginTop: 8 }} onClick={() => setAttempt((a) => a + 1)}>Try again</button></div>
      </div>
    );
  }
  const lit = Math.round(level * 20);
  // Nothing at all coming in for a few seconds: muted or not working. (A fresh mic sends
  // pure silence for its first moments, so don't judge straight away.)
  const silent = quiet != null && quiet <= -89 && level < 0.01 && auto !== 'saying' && state === 'idle' && Date.now() - openedAt.current > 4000;
  const quietCls = quiet == null ? '' : silent ? 'bad' : quiet <= QUIET_OK ? 'ok' : quiet >= QUIET_BAD ? 'bad' : 'meh';
  return (
    <div className="tool" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {picker}
      {switched && <div className="hint">✓ Switched to <b>{switched}</b> (just plugged in).</div>}
      {(
        <div className={!auto || auto === 'saying' ? 'hint' : auto.heard ? 'hint ok' : 'warn'} role="status">
          {!auto ? 'Getting the microphone ready…' : auto === 'saying' ? '🔊 Saying “Microphone test, one, two, three” and recording…'
            : auto.heard ? '✓ Heard it clearly. Listen to the playback for crackle or muffling.'
              : 'Didn’t hear the spoken phrase (a headset plays it in the ears). Press Record and say something yourself.'}
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
        <div className="meter" role="img" aria-label={`Microphone level ${Math.round(level * 100)}%`}>
          {Array.from({ length: 20 }, (_, i) => <span key={i} className={i < lit ? (i < 14 ? 'g' : i < 17 ? 'y' : 'r') : ''} />)}
        </div>
        <button type="button" className="btn" onClick={runAuto} disabled={state !== 'idle' || auto === 'saying'}>↻ SAY IT AGAIN</button>
        <button type="button" className="btn" onClick={record} disabled={state !== 'idle' || auto === 'saying'}>
          {state === 'recording' ? '● Recording…' : state === 'playing' ? '▶ Playing back' : '● Record 3 sec + play back'}
        </button>
        <span className={'quiet ' + quietCls} style={{ minWidth: 168 }} title="How loud it is when nobody is talking. Lower is better.">
          QUIET LEVEL <b className="pixel">{quiet == null ? '…' : Math.round(quiet) + ' dB'}</b>
          <small>{quiet == null ? 'measuring' : silent ? 'no sound at all (muted?)' : quietCls === 'ok' ? 'clean' : quietCls === 'bad' ? 'hiss / hum' : 'a little noisy'}</small>
        </span>
      </div>
      {silent && (
        <div className="warn" style={{ marginTop: 12 }}>
          No sound coming in. Headset in a laptop’s headphone jack? If Windows asks what you plugged in, pick <b>Headset</b>, not Headphones.
          A headset mic needs a plug with 3 black rings (4-pole). Computers with separate pink and green sockets need a splitter.
        </div>
      )}
      {proven && <div className="hint" style={{ marginTop: 12 }}>✓ Already passed: the mic heard the speaker check’s tones. Still worth a quick talk to check it’s clear.</div>}
    </div>
  );
}
