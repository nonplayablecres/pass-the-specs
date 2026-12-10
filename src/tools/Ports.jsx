import { useEffect, useRef, useState } from 'react';
import { bridge } from '../lib/bridge.js';

const portName = (loc) => {
  const m = String(loc || '').match(/Port_#0*(\d+)\.Hub_#0*(\d+)/i);
  if (m) return `Port ${m[1]} (hub ${m[2]})`;
  const u = String(loc || '').match(/USB\((\d+)\)(?!.*USB\()/i);
  return u ? `Port ${u[1]}` : 'USB port';
};

// Polls the machine every few seconds and ticks off each port as something is plugged in:
// USB-A and USB-C (any device), a screen, a network cable, headphones and a memory card.
export default function Ports({ info, report }) {
  const [state, setState] = useState({ loading: true });
  const baseline = useRef(null);
  const seen = useRef(new Map());
  const flags = useRef({ jack: false, card: false, eth: false, screen: false });

  useEffect(() => {
    let stop = false;
    let timer = 0;
    const poll = async () => {
      const res = await bridge.ports();
      if (stop) return;
      if (!res || !res.ok) { setState({ error: (res && res.error) || 'Couldn’t read the ports' }); return; }
      const p = res.ports || {};
      const usb = p.usb || [];
      const audio = p.audio || [];
      if (!baseline.current) {
        baseline.current = { ports: new Set(usb.map((u) => u.port)), displays: res.displays, audio: new Set(audio), card: !!(p.card && p.card.present), eth: !!(p.ethernet && p.ethernet.up) };
      }
      const b = baseline.current;
      usb.forEach((u) => {
        if (u.port && !b.ports.has(u.port) && !seen.current.has(u.port)) seen.current.set(u.port, { name: u.name, usbc: !!u.usbc });
      });
      const f = flags.current;
      if (audio.some((a) => !b.audio.has(a))) f.jack = true;
      if (p.card && p.card.present && !b.card) f.card = p.card.name || 'Memory card';
      if (p.ethernet && p.ethernet.up) f.eth = true;
      if (res.displays > b.displays || res.displays > 1) f.screen = true;
      setState({ usb: [...seen.current.entries()], eth: p.ethernet || {}, hasAudio: Array.isArray(p.audio), hasCard: !!p.card });
      timer = setTimeout(poll, 2000);
    };
    poll();
    return () => { stop = true; clearTimeout(timer); };
  }, []);

  // Everything on the list has ticked (and at least one more USB port than the stick's): pass.
  // Doesn't move on by itself, in case there are more USB ports still to try.
  const f0 = flags.current;
  const allTicked = !state.loading && !state.error && (state.usb || []).length >= 1 && f0.screen
    && (!state.eth || !state.eth.present || f0.eth) && (!state.hasAudio || f0.jack) && (!state.hasCard || !info || info.cardReader === false || !!f0.card);
  const reported = useRef(false);
  useEffect(() => {
    if (!allTicked || reported.current || !report) return;
    reported.current = true;
    report('pass', `All ports detected: ${(state.usb || []).length + 1} USB, screen${f0.eth ? ', Ethernet' : ''}${f0.jack ? ', headphone jack' : ''}${f0.card ? ', SD card' : ''}`);
  }, [allTicked]); // eslint-disable-line react-hooks/exhaustive-deps

  if (state.error) return <div className="hint">{state.error}. Test the ports by hand.</div>;
  if (state.loading) return <div className="hint">Reading ports…</div>;
  const f = flags.current;
  const Badge = ({ on, children }) => <span className={'badge' + (on ? ' on' : '')}>{on ? '✓ ' : '○ '}{children}</span>;
  return (
    <div className="tool">
      <div className="tool-top"><span>PLUG SOMETHING INTO EACH PORT · TICKS OFF AUTOMATICALLY</span><span className="pixel" style={{ fontSize: 11, color: 'var(--text)' }}>{state.usb.length + 1} USB</span></div>
      <div className="badges" style={{ marginTop: 0 }}>
        <Badge on>USB port this stick is in</Badge>
        {state.usb.map(([port, d]) => <Badge key={port} on>{d.usbc ? 'USB-C · ' : ''}{portName(port)} · {d.name || 'device'}</Badge>)}
        <Badge on={f.screen}>HDMI / DisplayPort screen</Badge>
        {(state.eth.present || f.eth) && <Badge on={f.eth}>Ethernet (live network cable)</Badge>}
        {state.hasAudio && <Badge on={f.jack}>Headphone jack</Badge>}
        {state.hasCard && info && info.cardReader !== false && <Badge on={!!f.card}>SD card{typeof f.card === 'string' ? ' · ' + f.card : ''}</Badge>}
      </div>
      <div className="muted" style={{ fontSize: 13, marginTop: 12 }}>
        {allTicked && <b style={{ color: 'var(--green-text)' }}>✓ Everything on the list ticked. Try any USB ports left, then press PASS. </b>}
        USB-C: plug a USB stick or phone cable into each one (a charger alone won’t show). Charging port: check by hand. Anything that doesn’t tick but works by hand, press Pass.
      </div>
    </div>
  );
}
