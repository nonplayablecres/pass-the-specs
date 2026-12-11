// USB hubs + docks: works out which physical boxes are plugged into this PC from the live
// port reading (ports.ps1 "tree"). Windows gives every part of one box (its USB 2 and USB 3
// halves, a dock's network socket and sound card) the same container id.
//
// The hub / dock that's always on this PC is never tested: everything plugged in when the
// app starts is remembered as "this PC's own", and only boxes plugged in after that count.

// Built-in parts all share this container id
const BUILT_IN = /^\{?0{8}-0{4}-0{4}-f{4}-f{12}\}?$/i;
const GENERIC = /^(generic |usb ?\d(\.\d)? |superspeed )*(usb )?(hub|composite device|billboard device|root hub)/i;

export function hubBoxes(ports) {
  const tree = (ports && ports.tree) || [];
  const by = new Map();
  for (const d of tree) {
    if (!d.container || BUILT_IN.test(d.container)) continue;
    if (!by.has(d.container)) by.set(d.container, []);
    by.get(d.container).push(d);
  }
  const nets = (ports && ports.netBox) || [];
  const audio = (ports && ports.audioBox) || [];
  const boxes = [];
  for (const [container, parts] of by) {
    const hubs = parts.filter((p) => p.hub);
    if (!hubs.length) continue;
    const net = nets.find((n) => n.container === container) || null;
    const sound = audio.filter((a) => a.container === container);
    // A name worth showing: anything in the box that isn't a generic hub part
    const named = parts.find((p) => !p.hub && p.name && !GENERIC.test(p.name));
    const dock = !!net || sound.length > 0 || /dock/i.test(named ? named.name : '');
    boxes.push({
      container, hubIds: hubs.map((h) => h.id), superSpeed: hubs.some((h) => h.superSpeed),
      name: named ? named.name.replace(/\s*\(.*\)\s*$/, '') : dock ? 'USB-C dock' : hubs.some((h) => h.superSpeed) ? 'USB 3 hub' : 'USB hub',
      dock, net, sound
    });
  }
  return boxes;
}

// Things plugged into a box's ports (not the box's own parts)
export function pluggedInto(ports, box) {
  const tree = (ports && ports.tree) || [];
  const hubs = new Map(tree.filter((d) => box.hubIds.includes(d.id)).map((h) => [h.id, h]));
  return tree.filter((d) => hubs.has(d.parent) && d.container !== box.container)
    .map((d) => ({ ...d, usb3: !!(hubs.get(d.parent) || {}).superSpeed }));
}

// "Same thing" across ports: the device's ID without the part that changes with the port
// (with a serial number it's the same everywhere; without one Windows adds "\5&2B6E1A3&0&3", which changes)
export const deviceKey = (d) => String(d.id || '').replace(/\\\d+&[0-9A-F]+&\d+&\d+$/i, '');

let own = null; // containers already here when the app started
const handled = new Set(); // new boxes whose test has already opened
export function noteBoxes(boxes) {
  if (!own) own = new Set(boxes.map((b) => b.container));
  for (const c of [...handled]) if (!boxes.some((b) => b.container === c)) handled.delete(c); // unplugged: next time it opens again
}
export const isOwn = (container) => !!own && own.has(container);
export const freshBox = (boxes) => (own ? boxes.find((b) => !own.has(b.container) && !handled.has(b.container)) : null);
export const markHandled = (container) => handled.add(container);

// Guess the number of USB ports from the name: "4-port", "7 port", "10-port hub"
export function guessPorts(name) {
  const m = String(name || '').match(/(\d{1,2})\s*-?\s*port/i);
  return m ? Math.min(16, Number(m[1])) : 4;
}
