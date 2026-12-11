import { useEffect, useRef, useState } from 'react';
import { bridge } from '../lib/bridge.js';

// Disc drive checks, watched live (every 2 s, read-only):
// - 'eject': with a disc in, each eject + close is seen as the disc going away and coming
//   back. Three of those passes by itself. (An empty tray can't be seen opening, so with no
//   disc it's PASS by hand.)
// - 'read': passes by itself once a disc is in and Windows can read it.
const TIMES = 3;

export default function Disc({ step, report }) {
  const [drive, setDrive] = useState(null); // latest reading of the first disc drive
  const [none, setNone] = useState(false);
  const [cycles, setCycles] = useState(0);
  const last = useRef(null);
  const out = useRef(false);
  const reported = useRef(false);

  useEffect(() => {
    let stop = false; let t = null;
    const poll = async () => {
      const r = await bridge.ports();
      if (stop) return;
      const discs = (r && r.ok && r.ports && r.ports.discs) || null;
      if (discs && !discs.length) setNone(true);
      const d = discs && discs[0];
      if (d) {
        setDrive(d);
        // Disc gone = tray opened; back again = closed with the disc: one full eject
        if (last.current === true && !d.loaded) out.current = true;
        if (out.current && d.loaded) { out.current = false; setCycles((c) => c + 1); }
        last.current = d.loaded;
      }
      t = setTimeout(poll, 2000);
    };
    poll();
    return () => { stop = true; clearTimeout(t); };
  }, []);

  const read = drive && drive.loaded && (drive.sizeMB > 0 || drive.label);
  useEffect(() => {
    if (reported.current) return;
    if (step === 'eject' && cycles >= TIMES) { reported.current = true; report('pass', `Ejected and closed ${TIMES} times, cleanly`, { advance: true }); }
    if (step === 'read' && read) { reported.current = true; report('pass', `Read the disc${drive.label ? ` “${drive.label}”` : ''}${drive.sizeMB ? ` (${drive.sizeMB >= 1000 ? (drive.sizeMB / 1000).toFixed(1) + ' GB' : drive.sizeMB + ' MB'})` : ''}`, { advance: true }); }
  }, [cycles, read]); // eslint-disable-line react-hooks/exhaustive-deps

  const name = drive ? drive.name.replace(/\s*(ATA|SCSI|CdRom) Device$/i, '').trim() : '';
  return (
    <div className="tool disc-tool">
      <div className="tool-top">
        <span>{drive ? `${name.toUpperCase()}${drive.drive ? ' · ' + drive.drive : ''}` : none ? 'NO DISC DRIVE FOUND' : 'LOOKING FOR THE DISC DRIVE…'}</span>
        <span className={'disc-state' + (drive && drive.loaded ? ' on' : '')}>{!drive ? '' : drive.loaded ? '● DISC IN' : '○ NO DISC'}</span>
      </div>
      {none && <div className="hint">Windows can’t see a disc drive. External one? Plug it in. None at all? Press NOT NEEDED.</div>}
      {drive && step === 'eject' && (
        <div className="disc-row">
          <div className="disc-dots" aria-label={`${Math.min(cycles, TIMES)} of ${TIMES} ejects`}>
            {Array.from({ length: TIMES }, (_, i) => <i key={i} className={i < cycles ? 'on' : ''}>{i < cycles ? '✓' : i + 1}</i>)}
          </div>
          <span className="disc-note">{cycles >= TIMES ? 'Ejected and closed cleanly three times.' : drive.loaded ? 'Eject it, then close it with the disc still in. Each one ticks by itself.' : out.current ? 'Close the tray with the disc in.' : 'Put a disc in first, so each eject can be seen. No disc to hand? Eject it three times and press PASS.'}</span>
        </div>
      )}
      {drive && step === 'read' && (
        <div className={'disc-row' + (read ? ' ok' : '')}>
          <span className="disc-big">{read ? '✓' : '○'}</span>
          <span className="disc-note">{read ? `Read ${drive.label ? `“${drive.label}”` : 'the disc'}${drive.sizeMB ? ` · ${drive.sizeMB >= 1000 ? (drive.sizeMB / 1000).toFixed(1) + ' GB' : drive.sizeMB + ' MB'}` : ''}. Loaded first time.` : drive.loaded ? 'Disc in: reading it…' : 'Put a DVD or CD in. It passes by itself once it’s read.'}</span>
        </div>
      )}
    </div>
  );
}
