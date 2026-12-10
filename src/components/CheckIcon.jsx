// One icon per check, so it's obvious at a glance what's being tested.
// Same line style as the device tiles on the start screen: 24-unit grid, 2px square-cap lines.
import { DEVICE_TYPES } from '../data/checklists.js';

const dev = (id) => (DEVICE_TYPES.find((d) => d.id === id) || {}).icon;

const P = {
  id: 'M3 5h18v14H3zM7 9h5M7 13h7M15 9h3v4h-3z',
  key: 'M8 10a4 4 0 100 8 4 4 0 100-8zM11 13l9-9M17 7l3 3M14 10l2 2',
  clipboard: 'M8 3h8v3H8zM6 5H4v16h16V5h-2M8 11h8M8 15h5',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 018 0v4M12 15v2',
  shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8 12l3 3 5-5',
  power: 'M12 3v9M7 6a8 8 0 1010 0',
  unlock: 'M5 11h14v10H5zM8 11V7a4 4 0 017-3M12 15v2',
  pin: 'M12 21s-7-6-7-12a7 7 0 0114 0c0 6-7 12-7 12zM12 6a3 3 0 100 6 3 3 0 100-6z',
  building: 'M4 21V4h10v17M14 9h6v12M2 21h20M7 8h4M7 12h4M7 16h4',
  cpu: 'M7 7h10v10H7zM10 10h4v4h-4zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4',
  trackpad: 'M4 4h16v16H4zM4 15h16M12 15v5',
  finger: 'M12 12.5v2c0 2.5-.6 4.8-1.7 6.8M8.6 19.6c.6-1.6.9-3.3.9-5.1v-2a2.5 2.5 0 015 0v2c0 .9-.1 1.8-.2 2.7M15.8 20.2c.3-1 .5-2 .6-3M5.6 17c.6-1.5.9-3 .9-4.5v-.5a5.5 5.5 0 0111 0v1.5M3.5 13.5V12a8.5 8.5 0 0117 0v.5M6.3 5.3A8.4 8.4 0 0118 5.6',
  touch: 'M10 13V5a2 2 0 014 0v6l5 1a2 2 0 011 3l-2 6h-8l-4-5a2 2 0 013-3z',
  screen: 'M3 4h18v12H3zM12 16v4M8 20h8M10 9h2v2h-2z',
  wifi: 'M2 9a15 15 0 0120 0M5 12a10 10 0 0114 0M8 15a5 5 0 018 0M12 19v.01',
  speaker: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 010 6M19 6a8 8 0 010 12',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3zM12 10a3 3 0 100 6 3 3 0 100-6z',
  usb: 'M7 3h10v7H7zM10 6h1M13 6h1M9 10v4a3 3 0 006 0v-4M12 17v4',
  card: 'M6 3h9l4 4v14H6zM9 6v3M12 6v3M15 8v1',
  eject: 'M12 5l7 8H5zM5 17h14v2H5z',
  battery: 'M3 8h16v8H3zM21 11v2M6 11h8v2H6z',
  drain: 'M3 8h16v8H3zM21 11v2M6 11h2v2H6zM12 10l2 2-2 2',
  disc: 'M12 3a9 9 0 100 18 9 9 0 100-18zM12 10a2 2 0 100 4 2 2 0 100-4z',
  bug: 'M8 8h8v11H8zM12 8v11M8 12H4M20 12h-4M8 16H5M19 16h-3M9 8a3 3 0 016 0M6 4l2 3M18 4l-2 3',
  windows: 'M3 5l8-1v7H3zM13 4l8-1v8h-8zM3 13h8v7l-8-1zM13 13h8v8l-8-1z',
  password: 'M3 7h18v10H3zM7 12v.01M11 12v.01M15 12v.01',
  reset: 'M4 12a8 8 0 102-5M4 4v4h4',
  trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 13l2 2 3-4',
  hdmi: 'M3 8h18v6l-3 3H6l-3-3zM7 11h10',
  fan: 'M12 10a2 2 0 100 4 2 2 0 100-4zM12 10c0-4 1-7 4-7s3 4-2 7M14 12c4 0 7 1 7 4s-4 3-7-2M12 14c0 4-1 7-4 7s-3-4 2-7M10 12c-4 0-7-1-7-4s4-3 7 2',
  account: 'M9 4a4 4 0 100 8 4 4 0 100-8zM2 21a7 7 0 0114 0M16 11h6',
  bolt: 'M13 2L5 14h6l-1 8 8-12h-6z',
  bluetooth: 'M7 7l10 10-5 4V3l5 4L7 17',
  plug: 'M9 2v6M15 2v6M6 8h12v4a6 6 0 01-12 0zM12 18v4',
  sun: 'M12 8a4 4 0 100 8 4 4 0 100-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  stripes: 'M3 4h18v14H3zM8 4v14M13 4v14M18 4v14',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 100-6z',
  pulse: 'M2 12h4l3-8 4 16 3-8h6',
  menu: 'M3 4h18v12H3zM8 20h8M7 8h7M7 12h4',
  stereo: 'M2 9h3l4-3v12l-4-3H2zM22 9h-3l-4-3v12l4-3h3z',
  crackle: 'M2 12h3l2-5 2 10 2-8 2 6 2-9 2 12 2-6h3',
  sectors: 'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18',
  heart: 'M12 20l-8-8a5 5 0 017-7l1 1 1-1a5 5 0 017 7zM7 12h3l1-2 2 4 1-2h3',
  updown: 'M7 20V4M3 8l4-4 4 4M17 4v16M13 16l4 4 4-4',
  eraser: 'M4 17l9-12 7 5-7 9H8zM8 10l7 5M3 21h18',
  cube: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
  glitch: 'M3 4h18v14H3zM6 13l3-4 3 4 3-4 3 4',
  look: 'M10 4a6 6 0 100 12 6 6 0 100-12zM15 15l6 6M10 7v6M7 10h6',
  din: 'M12 3a9 9 0 100 18 9 9 0 100-18zM8 12v.01M16 12v.01M12 8v.01M9 9v.01M15 9v.01M12 16v2',
  faders: 'M6 3v18M12 3v18M18 3v18M4 8h4M10 15h4M16 10h4',
  lights: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM15 15h4v4h-4z',
  check: 'M4 4h16v16H4zM8 12l3 3 5-6',
  phoneKeys: 'M7 2h10v20H7zM19 6v4M19 12v2M11 18h2',
  vibrate: 'M8 3h8v18H8zM4 8v8M20 8v8M2 10v4M22 10v4',
  move: 'M12 2v20M2 12h20M9 5l3-3 3 3M19 9l3 3-3 3M15 19l-3 3-3-3M5 15l-3-3 3-3',
  handset: 'M5 3h4l2 5-3 2a11 11 0 006 6l2-3 5 2v4a2 2 0 01-2 2A18 18 0 013 5a2 2 0 012-2z'
};

// Check id → icon. Anything not listed falls back to its tool, then a plain tick box.
const BY_ID = {
  m1: P.id, m4: P.key, m5: P.clipboard, m6: P.lock, m7: P.shield, m8: P.power, m9: P.unlock, v6: P.pin, m10: P.building,
  m11: P.cpu, m12: P.trackpad, m13: P.finger, m14: dev('keyboard'), m15: P.touch, m16: P.screen, m17: P.wifi, m18: P.speaker,
  m19: P.camera, m20: dev('microphone'), m21: P.usb, m22: P.card, m23: P.eject, m24: P.battery, m31: P.drain, m25: P.disc,
  m26: P.bug, m28: P.windows, m29: P.password, m27: P.reset, m30: P.trash, m32: P.cube, m33: P.heart,
  c4: P.power, c5: dev('controller'), c6: P.disc, c7: P.eject, c8: P.hdmi, c9: P.wifi, c10: P.usb, c11: P.fan, c12: P.account, c13: P.reset,
  p2: dev('controller'), p3: P.bolt, p4: P.bluetooth, p5: dev('headphones'),
  mo1: P.plug, mo2: P.screen, mo3: P.sun, mo4: P.stripes, mo5: P.eye, mo6: P.pulse, mo7: P.menu,
  h1: P.stereo, h2: P.crackle, h3: dev('microphone'), mi1: dev('microphone'), k1: dev('keyboard'), k3: dev('mouse'),
  d2: P.sectors, d1: P.heart, d3: P.updown, d5: P.eraser,
  g1: dev('gpu'), g2: P.cube, g3: P.glitch, g4: P.fan, g5: P.hdmi, g6: P.look,
  x1: P.din, x2: dev('midi'), x3: P.faders, x4: P.lights, x5: P.speaker, x6: P.look,
  p01: P.phoneKeys, p02: P.screen, p03: P.camera, p04: P.vibrate, p05: P.sun, p06: P.speaker, p07: dev('microphone'), p08: P.pulse, p09: P.move, p10: P.handset, p11: P.finger
};
const BY_TOOL = { speaker: P.speaker, mic: dev('microphone'), keys: dev('keyboard'), keysFull: dev('keyboard'), mouse: dev('mouse'), pad: dev('controller'), camera: P.camera, drive: P.sectors, gpu: dev('gpu'), midi: dev('midi'), monitor: P.screen, screen: P.screen };

export function iconFor(check) {
  if (!check) return P.check;
  return BY_ID[check.id] || BY_TOOL[check.tool] || P.check;
}

// size: 16 / 24 / 48 (whole pixels; the lines stay 2px at 24 and scale with the rest)
export default function CheckIcon({ check, size = 24, className = '', style }) {
  const round = iconFor(check) === P.finger;
  return (
    <svg className={'check-icon ' + className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap={round ? 'round' : 'square'} strokeLinejoin={round ? 'round' : 'miter'} aria-hidden="true" style={style}>
      <path d={iconFor(check)} />
    </svg>
  );
}
