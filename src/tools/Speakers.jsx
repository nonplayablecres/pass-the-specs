import { useEffect, useRef, useState } from 'react';
import DevicePicker from '../components/DevicePicker.jsx';
import { useDevices } from '../lib/media.js';
import { speakerLoopback } from '../lib/loopback.js';

// Plays test tones. Pick the output first when testing headphones or a monitor's speakers.
export default function Speakers({ report, auto = false }) {
  const [check, setCheck] = useState(null); // null | 'running' | result | { error }
  const ctxRef = useRef(null);
  const outputs = useDevices('audiooutput');
  const [sink, setSink] = useState('');
  const [playing, setPlaying] = useState('');

  const ctx = () => {
    if (!ctxRef.current) ctxRef.current = new (window.AudioContext || window.webkitAudioContext)();
    return ctxRef.current;
  };
  useEffect(() => () => { const c = ctxRef.current; ctxRef.current = null; if (c && c.state !== 'closed') c.close().catch(() => {}); }, []);
  useEffect(() => {
    const c = ctx();
    if (c.setSinkId) c.setSinkId(sink || '').catch(() => {});
  }, [sink]);

  const busy = (name, secs) => { setPlaying(name); setTimeout(() => setPlaying((p) => (p === name ? '' : p)), secs * 1000); };

  // pan: -1 = left, 0 = both, 1 = right
  const tone = (pan, name) => {
    const c = ctx();
    const osc = c.createOscillator();
    const gain = c.createGain();
    const panner = c.createStereoPanner();
    osc.frequency.value = 440;
    panner.pan.value = pan;
    gain.gain.setValueAtTime(0.0001, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.22, c.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 1.4);
    osc.connect(gain).connect(panner).connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + 1.5);
    busy(name, 1.5);
  };

  // Low to high sweep: shows up rattles, crackle and blown drivers.
  // Gentle: 60 Hz to 8 kHz (above that it's just piercing), and quieter as it climbs,
  // since ears hear the high end as much louder than the low end.
  const sweep = () => {
    const c = ctx();
    const osc = c.createOscillator();
    const gain = c.createGain();
    const t = c.currentTime;
    osc.frequency.setValueAtTime(60, t);
    osc.frequency.exponentialRampToValueAtTime(8000, t + 8);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.25, t + 0.3);
    gain.gain.setValueAtTime(0.25, t + 3);
    gain.gain.exponentialRampToValueAtTime(0.07, t + 7.6);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 8);
    osc.connect(gain).connect(c.destination);
    osc.start();
    osc.stop(t + 8);
    busy('sweep', 8);
  };

  // Built-in speakers: play each side and listen with the machine's own mic
  const autoCheck = async () => {
    if (checkingRef.current) return;
    checkingRef.current = true;
    setCheck('running');
    try {
      const r = await speakerLoopback({ sinkId: sink });
      setCheck(r);
      const detail = `Auto check with the mic: left ${r.left ? 'heard' : 'NOT heard'} (+${r.leftDb} dB), right ${r.right ? 'heard' : 'NOT heard'} (+${r.rightDb} dB)`;
      // Only passes by itself: a side not heard might just be the volume, so the tester decides
      if (report && r.left && r.right) report('pass', detail);
    } catch (err) {
      setCheck({ error: err.message === 'missing' ? 'No microphone to listen with. Check by ear instead.' : 'Couldn’t use the mic. Check by ear instead.' });
    }
    checkingRef.current = false;
  };

  // Starts by itself a moment after the step opens: the mic check first (built-in speakers),
  // then the sweep, so the tester only has to listen. Every button still works to replay.
  const checkingRef = useRef(false);
  useEffect(() => {
    let gone = false;
    const t = setTimeout(async () => {
      if (auto) await autoCheck();
      if (!gone) sweep();
    }, 800);
    return () => { gone = true; clearTimeout(t); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const b = (name, text, fn) => <button type="button" className={'btn' + (playing === name ? ' light' : '')} onClick={fn}>{playing === name ? '♪ ' : '▶ '}{text}</button>;

  return (
    <div className="tool" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <DevicePicker label="Play through" devices={outputs} value={sink} onChange={setSink} />
      {auto && (
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="btn primary" onClick={autoCheck} disabled={check === 'running'}>{check === 'running' ? 'LISTENING…' : check ? '↻ AUTO CHECK AGAIN' : '▶ AUTO CHECK (USES THE MIC)'}</button>
          {check === 'running' && <span className="muted" style={{ fontSize: 14 }}>Keep the room quiet for 3 seconds…</span>}
          {check && check !== 'running' && (check.error
            ? <span className="warn">{check.error}</span>
            : <span style={{ fontSize: 14, fontWeight: 700 }}>
                <span style={{ color: check.left ? 'var(--green-text)' : 'var(--red-text)' }}>{check.left ? '✓' : '✕'} LEFT</span>{'   '}
                <span style={{ color: check.right ? 'var(--green-text)' : 'var(--red-text)' }}>{check.right ? '✓' : '✕'} RIGHT</span>
                <span className="muted" style={{ fontWeight: 400 }}>{check.left && check.right ? '  Both speakers heard by the mic. Still listen to the sweep for rattles.' : '  Not heard: turn the volume up and try again, then check by ear.'}</span>
              </span>)}
        </div>
      )}
      <div className="tool-row">
        {b('left', 'Left', () => tone(-1, 'left'))}
        {b('right', 'Right', () => tone(1, 'right'))}
        {b('both', 'Both', () => tone(0, 'both'))}
        {b('sweep', 'Sweep (8 sec)', sweep)}
      </div>
    </div>
  );
}
