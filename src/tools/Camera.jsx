import { useEffect, useRef, useState } from 'react';
import { accessHelp, openMedia } from '../lib/media.js';

// Live camera preview. Access is asked for once; switching cameras only
// happens when the tester taps another camera.
// Samples the picture a few times a second: a working camera is neither black nor frozen
function usePictureCheck(videoRef, active) {
  const [state, setState] = useState({ status: 'checking' }); // checking | live | black | frozen
  useEffect(() => {
    setState({ status: 'checking' });
    if (!active) return undefined;
    const c = document.createElement('canvas');
    c.width = 64; c.height = 48;
    const g = c.getContext('2d', { willReadFrequently: true });
    let prev = null, samples = 0, bright = 0, moving = 0;
    const t = setInterval(() => {
      const v = videoRef.current;
      if (!v || v.readyState < 2) return;
      g.drawImage(v, 0, 0, 64, 48);
      const d = g.getImageData(0, 0, 64, 48).data;
      let sum = 0, diff = 0;
      for (let i = 0; i < d.length; i += 4) {
        const y = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
        sum += y;
        if (prev) diff += Math.abs(y - prev[i >> 2]);
      }
      const n = d.length / 4;
      const cur = new Float32Array(n);
      for (let i = 0; i < d.length; i += 4) cur[i >> 2] = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
      if (prev) { samples++; if (sum / n > 14) bright++; if (diff / n > 0.05) moving++; } // a real camera never gives two identical frames (sensor noise)
      prev = cur;
      if (samples >= 8) {
        clearInterval(t);
        setState({ status: bright < 3 ? 'black' : moving < 2 ? 'frozen' : 'live' });
      }
    }, 250);
    return () => clearInterval(t);
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

export default function Camera({ report }) {
  const videoRef = useRef(null);
  const [cams, setCams] = useState([]);
  const [chosen, setChosen] = useState(null); // only changed by the tester
  const [active, setActive] = useState(null); // which camera is showing
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stream = null;
    let cancelled = false;
    setError('');
    const constraints = { video: chosen ? { deviceId: { exact: chosen } } : true };
    openMedia('camera', constraints).then(async (s) => {
      if (cancelled) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s;
      if (videoRef.current) videoRef.current.srcObject = s;
      setActive(s.getVideoTracks()[0]?.getSettings().deviceId || chosen);
      const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
      if (!cancelled) setCams(all);
    }).catch((err) => { if (!cancelled) setError(err.message === 'missing' ? 'No camera found on this machine.' : accessHelp('camera')); });
    return () => { cancelled = true; if (stream) stream.getTracks().forEach((t) => t.stop()); };
  }, [chosen, attempt]);

  const pic = usePictureCheck(videoRef, active);
  useEffect(() => {
    if (!report || pic.status === 'checking') return;
    if (pic.status === 'live') report('pass', 'Live picture detected');
    else report('fail', pic.status === 'black' ? 'Picture is black (covered, privacy shutter closed, or faulty)' : 'Picture is frozen');
  }, [pic.status]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) {
    return (
      <div className="warn">{error}
        <button type="button" className="btn" style={{ alignSelf: 'flex-start', minHeight: 40, marginTop: 6 }} onClick={() => setAttempt((a) => a + 1)}>Try again</button>
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <video ref={videoRef} className="video" autoPlay playsInline muted />
        <span style={{ fontSize: 13, fontWeight: 700, color: pic.status === 'live' ? 'var(--green-text)' : pic.status === 'checking' ? 'var(--muted)' : 'var(--red-text)' }}>
          {pic.status === 'checking' ? '● Checking the picture…' : pic.status === 'live' ? '✓ Live picture. Check it’s sharp and the light is on.' : pic.status === 'black' ? '✕ Picture is black. Open the privacy shutter / uncover it, or pick another camera.' : '✕ Picture is frozen. Wave at it, or pick another camera.'}
        </span>
      </div>
      {cams.length > 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {cams.map((c, i) => (
            <button key={c.deviceId} type="button" className={'btn' + (c.deviceId === active ? ' light' : '')} onClick={() => setChosen(c.deviceId)}>
              {c.label ? c.label.replace(/\(.*\)/, '').trim().slice(0, 24) : 'Camera ' + (i + 1)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
