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

// Laptops often have two cameras: the normal one and an infrared one for face unlock
// (Windows Hello), whose picture is a grey or green pattern. The normal one goes first.
const IR = /\bir\b|infrared|hello|depth|face ?(auth|unlock)/i;
const VIRTUAL = /virtual|obs|snap ?camera|droidcam|broadcast|manycam|xsplit|iriun|epoccam/i;
const camScore = (c, all) => {
  const n = c.label || '';
  if (VIRTUAL.test(n)) return 0;
  if (IR.test(n)) return 1;
  // A plain "Camera" next to a named one is usually the infrared one
  if (/^(integrated )?camera$/i.test(n.replace(/\(.*\)/, '').trim()) && all.some((o) => o !== c && /\b(fhd|hd|uhd|webcam|integrated|front|facetime|usb|\d{3,4}p)\b/i.test(o.label || ''))) return 2;
  return /\b(fhd|hd|uhd|webcam|front|facetime|\d{3,4}p)\b/i.test(n) ? 4 : 3;
};
const camKind = (c, all) => { const sc = camScore(c, all); return sc === 0 ? 'Virtual camera' : sc <= 2 ? 'Face unlock (infrared)' : 'Main camera'; };

export default function Camera({ report }) {
  const videoRef = useRef(null);
  const [cams, setCams] = useState([]);
  const [chosen, setChosen] = useState(null); // picked by the tester
  const [autoId, setAutoId] = useState(null); // picked by the test itself (best camera first, then the next if the picture looks wrong)
  const tried = useRef(new Set());
  const [active, setActive] = useState(null); // which camera is showing
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stream = null;
    let cancelled = false;
    setError('');
    const want = chosen || autoId;
    const constraints = { video: want ? { deviceId: { exact: want } } : true };
    openMedia('camera', constraints).then(async (s) => {
      if (cancelled) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s;
      if (videoRef.current) videoRef.current.srcObject = s;
      const id = s.getVideoTracks()[0]?.getSettings().deviceId || want;
      const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
      if (cancelled) return;
      setCams(all);
      tried.current.add(id);
      // First open: if a better camera exists, switch to it straight away
      if (!chosen && !autoId && all.length > 1) {
        const best = [...all].sort((a, b) => camScore(b, all) - camScore(a, all))[0];
        if (best && best.deviceId !== id && camScore(best, all) > camScore(all.find((c) => c.deviceId === id) || {}, all)) { setAutoId(best.deviceId); return; }
      }
      setActive(id);
    }).catch((err) => { if (!cancelled) setError(err.message === 'missing' ? 'No camera found on this machine.' : accessHelp('camera')); });
    return () => { cancelled = true; if (stream) stream.getTracks().forEach((t) => t.stop()); };
  }, [chosen, autoId, attempt]);

  const pic = usePictureCheck(videoRef, active);
  // Picture looks wrong and the tester hasn't picked one: try the next camera by itself
  useEffect(() => {
    if (chosen || (pic.status !== 'black' && pic.status !== 'frozen')) return;
    const next = [...cams].sort((a, b) => camScore(b, cams) - camScore(a, cams)).find((c) => !tried.current.has(c.deviceId) && camScore(c, cams) >= 3);
    if (next) setAutoId(next.deviceId);
  }, [pic.status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!report || pic.status === 'checking') return;
    // Only judge the main camera: an infrared picture always looks "wrong"
    const cur = cams.find((c) => c.deviceId === active);
    if (cur && cams.length > 1 && camScore(cur, cams) <= 2) return;
    if (pic.status === 'live') report('pass', 'Live picture detected');
    else report('fail', pic.status === 'black' ? 'Picture is black (covered, privacy shutter closed, or faulty)' : 'Picture is frozen');
  }, [pic.status]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) {
    return (
      <div className="warn">{error}
        <button type="button" className="btn" style={{ alignSelf: 'flex-start', minHeight: 40, marginTop: 8 }} onClick={() => setAttempt((a) => a + 1)}>Try again</button>
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <video ref={videoRef} className="video" autoPlay playsInline muted />
        <span style={{ fontSize: 14, fontWeight: 700, color: pic.status === 'live' ? 'var(--green-text)' : pic.status === 'checking' ? 'var(--muted)' : 'var(--red-text)' }}>
          {pic.status === 'checking' ? '● Checking the picture…' : pic.status === 'live' ? '✓ Live picture. Check it’s sharp and the light is on.' : pic.status === 'black' ? '✕ Picture is black. Open the privacy shutter / uncover it, or pick another camera.' : '✕ Picture is frozen. Wave at it, or pick another camera.'}
        </span>
      </div>
      {cams.length > 1 && (
        <div className="cam-list">
          <span className="cam-list-title">{cams.length} CAMERAS ON THIS MACHINE</span>
          {[...cams].sort((a, b) => camScore(b, cams) - camScore(a, cams)).map((c, i) => (
            <button key={c.deviceId} type="button" className={'cam-pick' + (c.deviceId === active ? ' on' : '')} aria-pressed={c.deviceId === active} onClick={() => setChosen(c.deviceId)}>
              <b>{c.label ? c.label.replace(/\(.*\)/, '').trim().slice(0, 28) : 'Camera ' + (i + 1)}</b>
              <span>{camKind(c, cams)}</span>
            </button>
          ))}
          <span className="cam-list-note">The face-unlock camera shows a grey or green pattern: that’s normal. Test it by setting up Windows Hello face sign-in, if you need to.</span>
        </div>
      )}
    </div>
  );
}
