import { useEffect, useRef } from 'react';

// Spots what gets plugged in, so the right tester opens by itself.
// Only listens while `active` (the start screen, after the splash): it never
// interrupts a scan or a test that's already running.
//   - Game controllers: browsers only reveal a pad once a button is pressed,
//     so "plug in, press any button" opens the controller test.
//   - MIDI keyboards / DJ controllers: as soon as they're plugged in.
//   - Headphones / headsets: picks the Headphones tile (doesn't start by itself,
//     since laptops are tested with headphones too).
const HEADSET = /headphone|headset|earphone|earbud|airpods|buds|wh-|wf-|bose|jabra|hyperx|arctis|kraken/i;

export function usePlugDetect({ active, onController, onMidi, onHeadphones }) {
  const cb = useRef({ onController, onMidi, onHeadphones });
  cb.current = { onController, onMidi, onHeadphones };

  // Controllers
  useEffect(() => {
    if (!active) return undefined;
    const onPad = (e) => cb.current.onController(e.gamepad);
    window.addEventListener('gamepadconnected', onPad);
    // Already connected and a button pressed before we started listening
    const id = setTimeout(() => {
      const pads = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean);
      if (pads.length && pads.some((p) => p.buttons.some((b) => b.pressed))) cb.current.onController(pads[0]);
    }, 300);
    return () => { window.removeEventListener('gamepadconnected', onPad); clearTimeout(id); };
  }, [active]);

  // MIDI: only new devices count (one left plugged in from last time doesn't reopen the test)
  useEffect(() => {
    if (!active || !navigator.requestMIDIAccess) return undefined;
    let access = null;
    let known = null;
    const check = () => {
      const ids = [];
      access.inputs.forEach((i) => ids.push(i.id));
      if (known) {
        const fresh = ids.find((id) => !known.has(id));
        if (fresh) { let name = ''; access.inputs.forEach((i) => { if (i.id === fresh) name = i.name; }); cb.current.onMidi(name); }
      }
      known = new Set(ids);
    };
    navigator.requestMIDIAccess({ sysex: false }).then((a) => { access = a; check(); a.onstatechange = check; }).catch(() => {});
    return () => { if (access) access.onstatechange = null; };
  }, [active]);

  // Headphones / headsets (new sound output whose name says so)
  useEffect(() => {
    const md = navigator.mediaDevices;
    if (!active || !md || !md.enumerateDevices) return undefined;
    let known = null;
    const check = () => md.enumerateDevices().then((all) => {
      const outs = all.filter((d) => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications');
      if (known) {
        const fresh = outs.find((d) => !known.has(d.deviceId) && HEADSET.test(d.label || ''));
        if (fresh) cb.current.onHeadphones(fresh.label);
      }
      known = new Set(outs.map((d) => d.deviceId));
    }).catch(() => {});
    check();
    md.addEventListener('devicechange', check);
    return () => md.removeEventListener('devicechange', check);
  }, [active]);
}

// Clean controller names: "Xbox 360 Controller (XInput STANDARD GAMEPAD)" -> "Xbox 360 Controller"
export const padName = (id) => String(id || 'Controller').replace(/\s*\((STANDARD GAMEPAD|XInput[^)]*|Vendor[^)]*)\)/gi, '').replace(/\s*\(.*\)\s*$/, '').trim() || 'Controller';
