import { useEffect, useRef } from 'react';
import { bridge } from './bridge.js';
import { freshBox, hubBoxes, markHandled, noteBoxes } from './hubWatch.js';

// Spots what gets plugged in, so the right tester opens by itself.
// Only listens while `active` (the start screen, after the splash): it never
// interrupts a scan or a test that's already running.
//   - Game controllers: browsers only reveal a pad once a button is pressed,
//     so "plug in, press any button" opens the controller test.
//   - MIDI keyboards / DJ controllers: as soon as they're plugged in.
//   - Headphones / headsets: picks the Headphones tile (doesn't start by itself,
//     since laptops are tested with headphones too).
const HEADSET = /headphone|headset|earphone|earbud|airpods|buds|wh-|wf-|bose|jabra|hyperx|arctis|kraken/i;

//   - Webcams / capture cards: a new camera opens the webcam test.
//   - Speakers: a new sound output that isn't a headset picks the Speakers choice (doesn't start:
//     a monitor with speakers adds one too).
//   - Drawing tablets: the pen touching the screen opens the tablet test.
//   - USB hubs / docks (Hub app only): a new one opens its test. Whatever was plugged in when
//     the app started (the dock that's always on this PC) never does.
export function usePlugDetect({ active, onController, onMidi, onHeadphones, onCamera = () => {}, onSpeakers = () => {}, onPen = () => {}, onHub = null }) {
  const cb = useRef({ onController, onMidi, onHeadphones, onCamera, onSpeakers, onPen, onHub });
  cb.current = { onController, onMidi, onHeadphones, onCamera, onSpeakers, onPen, onHub };

  // USB hubs + docks: a gentle look every 4 s while the start screen is showing
  useEffect(() => {
    if (!active || !onHub) return undefined;
    let stop = false; let t = null;
    const look = async () => {
      const r = await bridge.ports().catch(() => null);
      if (stop) return;
      if (r && r.ok) {
        const boxes = hubBoxes(r.ports);
        noteBoxes(boxes);
        const fresh = freshBox(boxes);
        if (fresh) { markHandled(fresh.container); cb.current.onHub && cb.current.onHub(fresh); return; }
      }
      t = setTimeout(look, 4000);
    };
    look();
    return () => { stop = true; clearTimeout(t); };
  }, [active, !!onHub]); // eslint-disable-line react-hooks/exhaustive-deps

  // Drawing tablet pens
  useEffect(() => {
    if (!active) return undefined;
    const pen = (e) => { if (e.pointerType === 'pen') cb.current.onPen(); };
    window.addEventListener('pointerdown', pen, true);
    return () => window.removeEventListener('pointerdown', pen, true);
  }, [active]);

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
      const outs = all.filter((d) => d.kind === 'audiooutput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications');
      const cams = all.filter((d) => d.kind === 'videoinput' && d.deviceId);
      // Before permission the list has no IDs; when they appear that's not something new being plugged in
      if (all.some((d) => !d.deviceId)) { known = null; return; }
      if (known) {
        const fresh = outs.find((d) => !known.has(d.deviceId));
        if (fresh && HEADSET.test(fresh.label || '')) cb.current.onHeadphones(fresh.label);
        else if (fresh && !/hdmi|displayport|nvidia|amd high definition|intel.*display|monitor/i.test(fresh.label || '')) cb.current.onSpeakers(fresh.label || 'Speakers');
        const cam = cams.find((d) => !known.has(d.deviceId));
        if (cam) cb.current.onCamera(cam.label || 'Camera');
      }
      known = new Set([...outs, ...cams].map((d) => d.deviceId));
    }).catch(() => {});
    check();
    md.addEventListener('devicechange', check);
    return () => md.removeEventListener('devicechange', check);
  }, [active]);
}

// Clean controller names: "Xbox 360 Controller (XInput STANDARD GAMEPAD)" -> "Xbox 360 Controller"
export const padName = (id) => String(id || 'Controller').replace(/\s*\((STANDARD GAMEPAD|XInput[^)]*|Vendor[^)]*)\)/gi, '').replace(/\s*\(.*\)\s*$/, '').trim() || 'Controller';
