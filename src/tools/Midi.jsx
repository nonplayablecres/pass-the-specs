import { useEffect, useRef, useState } from 'react';

// MIDI keyboards, pad controllers and DJ decks, plugged in by USB.
// Listens to everything the device sends:
//   detect   - the device shows up (passes by itself)
//   notes    - every key / pad pressed lights up, with how hard it was hit
//   controls - every knob, fader, jog wheel and button that sends a control, with its range
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const noteName = (n) => NOTE_NAMES[n % 12] + (Math.floor(n / 12) - 1);
const isBlack = (n) => [1, 3, 6, 8, 10].includes(n % 12);

function useMidi() {
  const [state, setState] = useState({ status: 'starting', inputs: [] });
  const [events, setEvents] = useState({ notes: {}, controls: {}, bend: null, last: null, count: 0 });
  const acc = useRef({ notes: {}, controls: {}, bend: null, last: null, count: 0 });

  useEffect(() => {
    if (!navigator.requestMIDIAccess) { setState({ status: 'unsupported', inputs: [] }); return undefined; }
    let access = null;
    let timer = 0;
    const onMessage = (e) => {
      const [st, d1 = 0, d2 = 0] = e.data;
      const type = st & 0xf0;
      const ch = (st & 0x0f) + 1;
      const a = acc.current;
      a.count += 1;
      if (type === 0x90 && d2 > 0) {
        const prev = a.notes[d1] || { hits: 0, max: 0 };
        a.notes[d1] = { hits: prev.hits + 1, max: Math.max(prev.max, d2), on: true };
        a.last = `${noteName(d1)} · velocity ${d2} · ch ${ch}`;
      } else if (type === 0x80 || (type === 0x90 && d2 === 0)) {
        if (a.notes[d1]) a.notes[d1] = { ...a.notes[d1], on: false };
      } else if (type === 0xb0) {
        const key = `${ch}:${d1}`;
        const prev = a.controls[key] || { min: 127, max: 0, moves: 0 };
        a.controls[key] = { ch, cc: d1, value: d2, min: Math.min(prev.min, d2), max: Math.max(prev.max, d2), moves: prev.moves + 1 };
        a.last = `Control ${d1} → ${d2} · ch ${ch}`;
      } else if (type === 0xe0) {
        const v = (d2 << 7) | d1;
        a.bend = { value: v, min: Math.min(a.bend ? a.bend.min : v, v), max: Math.max(a.bend ? a.bend.max : v, v) };
        a.last = `Pitch bend ${v - 8192}`;
      }
    };
    const refresh = () => {
      const inputs = [];
      access.inputs.forEach((inp) => { inp.onmidimessage = onMessage; inputs.push({ id: inp.id, name: inp.name || 'MIDI device', maker: inp.manufacturer || '' }); });
      setState({ status: 'ready', inputs });
    };
    navigator.requestMIDIAccess({ sysex: false }).then((a) => {
      access = a;
      refresh();
      a.onstatechange = refresh;
    }).catch((err) => setState({ status: 'denied', error: err.message, inputs: [] }));
    // Redraw a few times a second (MIDI can send hundreds of messages)
    timer = setInterval(() => { const a = acc.current; setEvents({ notes: { ...a.notes }, controls: { ...a.controls }, bend: a.bend, last: a.last, count: a.count }); }, 120);
    return () => {
      clearInterval(timer);
      if (access) { access.onstatechange = null; access.inputs.forEach((inp) => { inp.onmidimessage = null; }); }
    };
  }, []);

  return { ...state, ...events };
}

export default function Midi({ step, report, model, setModel }) {
  const m = useMidi();
  const reported = useRef(false);
  const name = m.inputs.map((i) => i.name).filter((n, i, a) => a.indexOf(n) === i).join(' + ');

  // Device found: fill in the model for the CeX listing and pass "Connects" by itself
  useEffect(() => {
    if (!m.inputs.length) return;
    if (setModel && !String(model || '').trim()) setModel(m.inputs[0].name.replace(/\s*(MIDI|Port)\s*\d*$/i, '').trim());
    if (step === 'detect' && !reported.current) { reported.current = true; report('pass', 'Detected: ' + name, { advance: true }); }
  }, [m.inputs.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (m.status === 'unsupported' || m.status === 'denied') return <div className="hint">MIDI isn’t available here{m.error ? ` (${m.error})` : ''}. Test the device in its own software and press Pass or Fail.</div>;
  if (!m.inputs.length) {
    return <div className="hint"><span className="dot wait" style={{ display: 'inline-block', marginRight: 10 }} />Waiting for a MIDI device… Plug it in by USB (and switch it on if it has a power button).</div>;
  }

  const top = (
    <div className="tool-top">
      <span>{name.toUpperCase()}</span>
      <span className="pixel" style={{ fontSize: 11, color: 'var(--text)' }}>{m.count} MSG</span>
    </div>
  );

  if (step === 'detect') return <div className="tool">{top}<div className="hint">✓ Connected. Every key, pad and knob is tested on the next steps.</div></div>;

  if (step === 'notes') {
    const played = Object.keys(m.notes).map(Number);
    const lo = Math.min(36, ...played.map((n) => n - (n % 12)));
    const hi = Math.max(96, ...played.map((n) => n - (n % 12) + 11));
    const keys = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
    const soft = played.filter((n) => m.notes[n].max < 20).length;
    return (
      <div className="tool">
        {top}
        <div className="piano" role="img" aria-label={`${played.length} keys or pads registered`}>
          {keys.map((n) => {
            const k = m.notes[n];
            return <span key={n} className={(isBlack(n) ? 'pk black' : 'pk') + (k ? (k.on ? ' on now' : ' on') : '')} title={noteName(n) + (k ? ` · hardest ${k.max}` : '')} />;
          })}
        </div>
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', fontSize: 13, color: 'var(--muted)', marginTop: 10 }}>
          <span>KEYS / PADS <b className="pixel" style={{ color: 'var(--text)', fontSize: 11 }}>{played.length}</b></span>
          {m.bend && <span>PITCH BEND <b className="pixel" style={{ color: 'var(--text)', fontSize: 11 }}>{m.bend.min - 8192}…{m.bend.max - 8192}</b></span>}
          {m.last && <span>LAST: <b style={{ color: 'var(--text)' }}>{m.last}</b></span>}
        </div>
        {soft > 0 && <div className="warn" style={{ marginTop: 10 }}>{soft} key{soft > 1 ? 's' : ''} only registered very softly (velocity under 20). Press {soft > 1 ? 'them' : 'it'} hard: if {soft > 1 ? 'they stay' : 'it stays'} weak, the contact is worn.</div>}
        <div className="muted" style={{ fontSize: 13, marginTop: 10 }}>Press every key and pad, soft then hard. Each one lights up when it registers.</div>
      </div>
    );
  }

  // controls
  const list = Object.values(m.controls).sort((a, b) => a.ch - b.ch || a.cc - b.cc);
  const full = list.filter((c) => c.max - c.min >= 120).length;
  return (
    <div className="tool">
      {top}
      {list.length === 0 && <div className="hint">Move a knob, fader or jog wheel, or press a button…</div>}
      <div className="cc-grid">
        {list.map((c) => {
          const sweep = c.max - c.min >= 120;
          return (
            <div key={`${c.ch}:${c.cc}`} className={'cc' + (sweep ? ' full' : '')} title={`Channel ${c.ch}, control ${c.cc}: ${c.min}–${c.max}`}>
              <span className="pixel">{c.cc}</span>
              <span className="cc-bar"><span style={{ left: `${(c.min / 127) * 100}%`, width: `${((c.max - c.min) / 127) * 100}%` }} /><i style={{ left: `${(c.value / 127) * 100}%` }} /></span>
            </div>
          );
        })}
      </div>
      <div className="muted" style={{ fontSize: 13, marginTop: 10 }}>
        {list.length} control{list.length === 1 ? '' : 's'} seen · {full} moved through their full range. Turn every knob and slide every fader end to end: the bar fills when the whole range works (no dead or jumpy spots). Spin the jog wheels both ways and press every button.
      </div>
    </div>
  );
}
