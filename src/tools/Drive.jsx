import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { bridge } from '../lib/bridge.js';
import { KIND_NAME, driveKind, driveModel, expectedSpeed, isFlash, judgeHealth, judgeSpeed, sizeLabel } from '../lib/driveRules.js';

// One drive test shared by the drive checks (sectors, health, speed, format),
// so the drive is picked once and every result stays when moving between checks.
let state = { loading: false, error: '', drives: null, picked: null, scan: null, speed: null, fmt: null, cap: null, running: '', progress: null };
const subs = new Set();
let autoModel = '';
const setState = (patch) => { state = { ...state, ...patch }; subs.forEach((f) => f()); };
const useDriveState = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state);
export function resetDriveTest() { autoModel = ''; state = { loading: false, error: '', drives: null, picked: null, scan: null, speed: null, fmt: null, cap: null, running: '', progress: null }; }

async function loadDrives() {
  setState({ loading: true, error: '' });
  const res = await bridge.drives();
  if (!res || !res.ok) setState({ loading: false, error: res && res.error === 'old-app' ? 'old-app' : (res && res.error) || 'Couldn’t list drives' });
  else {
    const picked = state.picked != null && res.drives.some((d) => d.number === state.picked) ? state.picked : null;
    setState({ loading: false, drives: res.drives, picked });
  }
}

// The laptop / desktop's own drives: the one it starts from plus any other fitted inside
// (a second M.2 or SATA drive). USB sticks and card readers are left out.
const isInternal = (d) => d.boot || !/usb|sd|mmc|1394|virtual|file backed/i.test(String(d.bus || ''));

const mbs = (v) => (v == null ? '—' : v >= 1000 ? `${(v / 1000).toFixed(2)} GB/s` : `${Math.round(v)} MB/s`);
const dur = (s) => (s == null ? '' : s > 3600 ? `${Math.floor(s / 3600)}h ${Math.round((s % 3600) / 60)}m` : s > 60 ? `${Math.round(s / 60)} min` : `${Math.round(s)} sec`);

function Picker({ drives, picked, onPick, own }) {
  // own: the laptop app testing its own drive, so show this machine's drive(s) only
  const others = drives.filter((d) => (own ? isInternal(d) : !d.boot));
  const hidden = drives.length - others.length;
  return (
    <div className="picker">
      <span className="eyebrow">{own ? (others.length > 1 ? `This machine’s ${others.length} drives · speed test: pick one` : 'This machine’s drive') : 'Drive to test'}</span>
      {others.length === 0 && own && <div className="hint">Couldn’t find this machine’s drive. Press Refresh.</div>}
      {others.length === 0 && !own && <div className="hint">No other drive found. Connect it (SATA cable, M.2 slot or a USB adapter), then press Refresh.</div>}
      <div className="drive-list">
        {others.map((d) => (
          <button key={d.number} type="button" className={'drive-row' + (picked === d.number ? ' on' : '')} onClick={() => onPick(d)}>
            <b>{d.model}</b>
            <span>{sizeLabel(d.sizeBytes)} · {KIND_NAME[driveKind(d)]}{d.bus ? ' · ' + d.bus : ''}{d.volumes && d.volumes.length ? ' · ' + d.volumes.map((v) => (/^[A-Z]$/i.test(v.letter) ? v.letter + ':' : v.label || v.letter)).join(' ') : ' · no partition'}</span>
          </button>
        ))}
      </div>
      <span className="muted" style={{ fontSize: 12 }}>
        <button type="button" className="link-btn" onClick={loadDrives}>↻ Refresh</button>
        {hidden && !own ? ' · This computer’s own drive is hidden.' : ''}
      </span>
    </div>
  );
}

// Every internal drive's health at once (the laptop app): one fault on any drive fails the check
function OwnHealth({ drives, report, speedRef }) {
  const key = drives.map((d) => d.number).join(',');
  useEffect(() => {
    const js = drives.map((d) => ({ d, h: judgeHealth(d) }));
    const bad = js.filter((x) => x.h.status === 'fail');
    const known = js.filter((x) => x.h.status === 'pass');
    const name = (d) => `${sizeLabel(d.sizeBytes)} ${KIND_NAME[driveKind(d)]}`;
    const healthDetail = bad.length ? bad.map((x) => `${name(x.d)}: ${x.h.bad.join(', ')}`).join(' · ') : known.length ? `${known.length === drives.length ? (drives.length > 1 ? `All ${drives.length} drives healthy` : 'Healthy') : `${known.length} of ${drives.length} drives healthy`}` : '';
    if (!bad.length && !known.length) return;
    speedRef.current = { ...speedRef.current, health: { status: bad.length ? 'fail' : 'pass', detail: healthDetail } };
    const all = Object.values(speedRef.current);
    report(all.some((p) => p.status === 'fail') ? 'fail' : 'pass', all.map((p) => p.detail).filter(Boolean).join(' · '));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (drives.length < 2) return <Health d={drives[0]} report={() => {}} />;
  return (
    <div className="own-drives">
      {drives.map((d) => {
        const h = judgeHealth(d);
        return (
          <div key={d.number} className={'own-drive ' + h.status}>
            <b>{h.status === 'pass' ? '✓' : h.status === 'fail' ? '✕' : '?'}</b>
            <span className="own-name">{d.model}<small>{sizeLabel(d.sizeBytes)} · {KIND_NAME[driveKind(d)]}{d.boot ? ' · starts Windows' : ''}</small></span>
            <span className="own-info">{h.status === 'fail' ? h.bad.join(' · ') : h.status === 'pass' ? ['Healthy', ...h.info].join(' · ') : 'No health report from this drive'}</span>
          </div>
        );
      })}
    </div>
  );
}

function Health({ d, report }) {
  const h = judgeHealth(d);
  const flash = isFlash(d);
  useEffect(() => {
    if (h.status === 'pass' || h.status === 'fail') report(h.status, h.status === 'pass' ? ['Healthy', ...h.info].join(' · ') : h.bad.join(' · '));
    else if (flash) report('na', 'SD cards and USB sticks don’t have a health report');
  }, [d.number]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={'drive-panel ' + h.status}>
      <b className="pixel" style={{ fontSize: 8 }}>{h.status === 'pass' ? 'HEALTHY' : h.status === 'fail' ? 'FAULTY' : 'NO HEALTH REPORT'}</b>
      {h.bad.map((x) => <span key={x} className="bad">✕ {x}</span>)}
      {h.warn.map((x) => <span key={x} className="meh">! {x}</span>)}
      {h.info.map((x) => <span key={x}>{x}</span>)}
      {h.status === 'unknown' && <span>{flash ? `${KIND_NAME[driveKind(d)]}s don’t have a health report. The sector check and read / write check cover it.` : 'This drive (or its USB adapter) doesn’t share a health report. Run the bad sector scan instead.'}</span>}
      {d.serial && <span className="muted">Serial {d.serial}</span>}
    </div>
  );
}

// Technical details of why reading failed, to copy and send for help
function Details({ text }) {
  const [copied, setCopied] = useState(false);
  if (!text) return null;
  return (
    <details className="drive-details">
      <summary>Technical details</summary>
      <pre>{text}</pre>
      <button type="button" className="btn" style={{ minHeight: 40 }} onClick={() => { bridge.copy(text); setCopied(true); }}>{copied ? 'Copied ✓' : 'Copy details'}</button>
    </details>
  );
}

// The whole drive as a grid of squares, start (top left) to end (bottom right):
// grey = not read yet, green = reads fine, amber = slow (weak), red = unreadable
const SCAN_KEY = [['g', 'Good'], ['s', 'Slow'], ['b', 'Bad'], ['.', 'Not read']];
function SectorMap({ map, legend = SCAN_KEY, columns = 40 }) {
  return (
    <div className="sector-wrap">
      <div className="sector-map" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }} role="img" aria-label={`Sector map: ${(map.match(/b/g) || []).length} bad areas, ${(map.match(/s/g) || []).length} slow areas`}>
        {map.split('').map((c, i) => <i key={i} className={'sc ' + c} />)}
      </div>
      <div className="sector-key">
        {legend.map(([c, name]) => <span key={c}><i className={'sc ' + c} /> {name}</span>)}
        <span className="muted">Start of drive top left → end bottom right</span>
      </div>
    </div>
  );
}

function Scan({ d, report }) {
  const s = useDriveState();
  const res = s.scan && s.scan.number === d.number ? s.scan : null;
  const busy = s.running === 'scan';
  const p = busy ? s.progress : null;
  const run = async (mode) => {
    setState({ running: 'scan', progress: null, scan: null });
    const out = await bridge.driveScan({ number: d.number, mode, sizeBytes: d.sizeBytes, media: d.media, volumes: d.volumes, flash: isFlash(d) });
    setState({ running: '', progress: null, scan: { ...out, number: d.number } });
    if (out.ok && !out.stopped) {
      const bad = out.badBytes > 0;
      const weak = out.slow > 10;
      report(bad || weak ? 'fail' : 'pass', bad ? `${Math.round(out.badBytes / 1024)} KB unreadable (${mode} scan)` : weak ? `${out.slow} weak / slow areas (${mode} scan)` : `No bad sectors (${mode} scan)`);
    }
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tool-row">
        <button type="button" className="btn primary" disabled={busy} onClick={() => run('quick')}>{res ? '↻ QUICK SCAN' : '▶ START QUICK SCAN'}</button>
        <button type="button" className="btn" disabled={busy} onClick={() => run('full')}>▶ FULL SCAN</button>
        {busy && <button type="button" className="btn" onClick={() => bridge.driveStop()}>■ Stop</button>}
        <span className="muted" style={{ fontSize: 14, marginLeft: 8 }}>Quick: {isFlash(d) ? 'about 10 seconds' : 'under a minute'}, checks spots across the whole drive. Full: reads every sector{d.sizeBytes ? `, roughly ${dur(d.sizeBytes / 1e6 / (expectedSpeed(d).hdd ? 140 : expectedSpeed(d).flash ? 60 : 1500))}` : ''}.</span>
      </div>
      {busy && !p && <div className="hint"><span className="dot wait" style={{ display: 'inline-block' }} /> Opening the drive…</div>}
      {(p || res) && (() => {
        const r = p || res;
        const pct = r.total ? Math.min(100, (r.done / r.total) * 100) : 0;
        return (
          <div className={'drive-panel ' + (busy ? '' : r.error ? 'fail' : r.badBytes > 0 || r.slow > 10 ? 'fail' : r.stopped ? '' : 'pass')}>
            {r.error ? <><span className="bad">{r.error}</span><Details text={r.details} /></> : (
              <>
                {r.map && <SectorMap map={r.map} />}
                <div className="bar big"><div style={{ width: `${pct}%` }} /></div>
                <span>
                  <b className="pixel" style={{ fontSize: 8 }}>{Math.floor(pct)}%</b>
                  {' · '}{mbs(r.speed)}{busy && r.eta != null ? ` · ${dur(r.eta)} left` : ''}{!busy && r.stopped ? ' · stopped' : ''}
                </span>
                <span className={r.badBytes > 0 ? 'bad' : ''}>{r.badBytes > 0 ? `✕ ${Math.round(r.badBytes / 1024)} KB unreadable, around ${r.badSpots.map((m) => (m / 1000).toFixed(1) + ' GB').join(', ')}` : '✓ No unreadable sectors'}</span>
                <span className={r.slow > 10 ? 'bad' : r.slow ? 'meh' : ''}>{r.slow ? `${r.slow} slow areas (weak sectors)` : 'No slow areas'}</span>
                {r.note && <span className="muted">{r.note}</span>}
              </>
            )}
          </div>
        );
      })()}
    </div>
  );
}

function Speed({ d, report }) {
  const s = useDriveState();
  const res = s.speed && s.speed.number === d.number ? s.speed : null;
  const busy = s.running === 'speed';
  const e = expectedSpeed(d);
  const run = async () => {
    setState({ running: 'speed', progress: null, speed: null });
    const out = await bridge.driveSpeed({ number: d.number, sizeBytes: d.sizeBytes, volumes: d.volumes, flash: e.flash, boot: !!d.boot });
    setState({ running: '', progress: null, speed: { ...out, number: d.number } });
    if (out.ok) {
      const j = judgeSpeed(d, out);
      if (j.status !== 'unknown') report(j.status, `Read ${mbs(out.read)} · Write ${mbs(out.write)}${j.level ? ` (${j.level})` : ` (expected about ${mbs(j.wantRead)} / ${mbs(j.wantWrite)})`}`);
    }
  };
  const j = res && res.ok ? judgeSpeed(d, res) : null;
  const row = (name, val, want, ok) => (
    <div className="speed-row">
      <span>{name}</span>
      <div className="bar big"><div className={ok === false ? 'bad' : ''} style={{ width: `${Math.min(100, ((val || 0) / (want * 1.2)) * 100)}%` }} /><i style={{ left: `${(1 / 1.2) * 100}%` }} title="Expected" /></div>
      <b>{mbs(val)}</b>
      <span className="muted">{e.minimum ? 'minimum ' : 'expected ~'}{mbs(want)}</span>
    </div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tool-row">
        <button type="button" className="btn primary" disabled={busy} onClick={run}>{busy ? (s.progress && s.progress.phase === 'write' ? 'Testing write…' : 'Testing read…') : res ? '↻ RUN AGAIN' : '▶ RUN SPEED TEST'}</button>
        <span className="muted" style={{ fontSize: 14, marginLeft: 8 }}>
          {e.kind}{e.minimum ? ' (minimum speeds)' : e.rated ? ' (rated speeds)' : ' (typical for this type)'}. Takes about 10 seconds. The write test uses a temporary file and deletes it.
        </span>
      </div>
      {busy && (
        <div className="drive-live" role="status">
          <div className={'bar big' + (s.progress && s.progress.done != null ? '' : ' busy')}><div style={{ width: s.progress && s.progress.done != null ? `${Math.round(s.progress.done * 100)}%` : '30%', background: 'var(--red)', transition: 'width 250ms linear' }} /></div>
          <span className="muted" style={{ fontSize: 14 }}>
            {!s.progress ? 'Starting…' : s.progress.finishing ? 'Finishing: making sure everything reached the drive…' : s.progress.phase === 'write' ? `Writing a test file${s.progress.mbs ? ` · ${Math.round(s.progress.mbs).toLocaleString('en-GB')} MB/s so far` : ''}` : 'Reading the drive…'}
          </span>
        </div>
      )}
      {e.usb && !e.flash && <div className="warn">Connected by USB, so the adapter limits the speed. Fit it inside a PC to see its real speed.</div>}
      {res && !res.ok && <div className="warn">{res.error}</div>}
      {j && (
        <div className={'drive-panel ' + j.status}>
          {row('READ', res.read, j.wantRead, j.readOk)}
          {row('WRITE', res.write, j.wantWrite, j.writeOk)}
          {j.level && <span><b>Speed class:</b> {j.level} (from the measured write speed)</span>}
          {res.notes.map((n) => <span key={n} className="muted">{n}</span>)}
          <Details text={res.details} />
        </div>
      )}
    </div>
  );
}

// Real capacity (sticks + cards): catches fakes. Wipes the card, so only after a confirm;
// it's formatted again afterwards. Shown as the same kind of square map as the sector check.
function Capacity({ d, report }) {
  const s = useDriveState();
  const res = s.cap && s.cap.number === d.number ? s.cap : null;
  const busy = s.running === 'cap';
  const [confirm, setConfirm] = useState(false);
  const flash = isFlash(d);
  useEffect(() => { if (!flash) report('na', 'Only needed for USB sticks and memory cards'); }, [d.number]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!flash) return <div className="drive-panel"><span>Only needed for USB sticks and memory cards: {KIND_NAME[driveKind(d)]}s can’t be faked this way. Skipped by itself.</span></div>;
  const run = async () => {
    setConfirm(false);
    setState({ running: 'cap', progress: null, cap: null });
    const out = await bridge.driveCapacity({ number: d.number, sizeBytes: d.sizeBytes });
    setState({ running: '', progress: null, cap: { ...out, number: d.number } });
    if (out.ok) { report(out.fake ? 'fail' : 'pass', out.fake ? `Fake: says ${sizeLabel(out.size)}, only about ${sizeLabel(out.real)} really works` : `Holds its full ${sizeLabel(out.size)}`); loadDrives(); }
  };
  const p = busy ? s.progress : null;
  const map = res && res.ok ? (res.fake ? 'g'.repeat(Math.round((res.real / res.size) * 64)).padEnd(64, 'b') : 'g'.repeat(64)) : p && p.done != null ? 'g'.repeat(Math.floor(p.done * 64)).padEnd(64, '.') : null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {!confirm ? (
        <div className="tool-row">
          <button type="button" className="btn primary" disabled={busy} onClick={() => setConfirm(true)}>{busy ? 'Checking…' : res ? '↻ CHECK AGAIN' : '▶ CHECK REAL CAPACITY'}</button>
          <span className="muted" style={{ fontSize: 14, marginLeft: 8 }}>Writes markers from start to end and reads them back, to catch fake cards. About a minute. Wipes it, then formats it ready to sell.</span>
        </div>
      ) : (
        <div className="warn">
          <b>WIPE THIS {KIND_NAME[driveKind(d)].toUpperCase()}?</b>
          <span>Everything on <b>{d.model}</b> ({sizeLabel(d.sizeBytes)}) will be deleted. It’s formatted again afterwards.</span>
          <div className="tool-row" style={{ marginTop: 8 }}>
            <button type="button" className="btn primary" onClick={run}>YES, WIPE + CHECK</button>
            <button type="button" className="btn" onClick={() => setConfirm(false)}>Cancel</button>
          </div>
        </div>
      )}
      {(busy || res) && (
        <div className={'drive-panel ' + (busy ? '' : !res.ok ? 'fail' : res.fake ? 'fail' : 'pass')}>
          {res && !res.ok ? <><span className="bad">{res.error}</span><Details text={res.details} /></> : (
            <>
              {map && <SectorMap map={map} columns={32} legend={[['g', 'Holds data'], ['b', 'Lost (fake space)'], ['.', 'Not checked yet']]} />}
              {busy && <span className="muted">{!p ? 'Preparing the card…' : p.phase === 'read' ? 'Reading the markers back…' : p.phase === 'format' ? 'Formatting…' : 'Writing markers…'}</span>}
              {res && res.ok && (res.fake
                ? <span className="bad">✕ Fake: says {sizeLabel(res.size)}, only about {sizeLabel(res.real)} really holds data</span>
                : <span>✓ Holds its full {sizeLabel(res.size)}</span>)}
              {res && res.ok && <span className="muted">{res.formatted ? `Formatted as ${res.formatted}, ready to use.` : 'Couldn’t format it afterwards: use the Format step.'}</span>}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// Format: only when the tester presses it and confirms
function Format({ d, report }) {
  const s = useDriveState();
  const res = s.fmt && s.fmt.number === d.number ? s.fmt : null;
  const busy = s.running === 'fmt';
  const [confirm, setConfirm] = useState(false);
  const flash = isFlash(d);
  const fsType = flash ? (d.sizeBytes <= 32 * 1e9 ? 'fat32' : 'exfat') : 'ntfs';
  const run = async () => {
    setConfirm(false);
    setState({ running: 'fmt', fmt: null });
    const out = await bridge.driveFormat({ number: d.number, sizeBytes: d.sizeBytes, fsType });
    setState({ running: '', fmt: { ...out, number: d.number } });
    if (out.ok) { report('pass', `Formatted as ${out.fsType}`); loadDrives(); }
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {!confirm ? (
        <div className="tool-row">
          <button type="button" className="btn primary" disabled={busy} onClick={() => setConfirm(true)}>{busy ? 'Formatting…' : res && res.ok ? '↻ FORMAT AGAIN' : '▶ FORMAT'}</button>
          <span className="muted" style={{ fontSize: 14, marginLeft: 8 }}>Formats as {fsType.toUpperCase()}{flash ? ' (works on cameras, phones and PCs)' : ''}. Not needed? Just press PASS.</span>
        </div>
      ) : (
        <div className="warn">
          <b>WIPE THIS DRIVE?</b>
          <span>Everything on <b>{d.model}</b> ({sizeLabel(d.sizeBytes)}) will be deleted and it will be formatted as {fsType.toUpperCase()}.</span>
          <div className="tool-row" style={{ marginTop: 8 }}>
            <button type="button" className="btn primary" onClick={run}>YES, FORMAT IT</button>
            <button type="button" className="btn" onClick={() => setConfirm(false)}>Cancel</button>
          </div>
        </div>
      )}
      {busy && <div className="hint"><span className="dot wait" style={{ display: 'inline-block' }} /> Formatting… (a few seconds)</div>}
      {res && (
        <div className={'drive-panel ' + (res.ok ? 'pass' : 'fail')}>
          {res.ok ? <span>✓ Formatted as {res.fsType}, ready to use.</span> : <><span className="bad">{res.error}</span><Details text={res.details} /></>}
        </div>
      )}
    </div>
  );
}

// The scan / speed test changed in app 0.1.18; older app copies can't run them
const older = (v, than) => {
  const a = String(v || '0').split('.').map(Number);
  const b = than.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== b[i]) return (a[i] || 0) < b[i];
  return false;
};
let shellVersion = null;

export default function Drive({ step, report: reportStep, model, setModel }) {
  const s = useDriveState();
  // On the laptop's own drive, health and speed share one step: keep the worse of the two
  const parts = useRef({});
  const report = useCallback((status, detail) => {
    if (step !== 'own') { reportStep(status, detail); return; }
    parts.current = { ...parts.current, [/^Read |^Write /.test(detail || '') ? 'speed' : 'health']: { status, detail } };
    const all = Object.values(parts.current);
    const worst = all.some((p) => p.status === 'fail') ? 'fail' : all.some((p) => p.status === 'pass') ? 'pass' : status;
    reportStep(worst, all.map((p) => p.detail).filter(Boolean).join(' · '));
  }, [step, reportStep]);
  const [shell, setShell] = useState(shellVersion);
  useEffect(() => { if (!shellVersion && bridge.inShell) bridge.appInfo().then((i) => { shellVersion = i.shellVersion || '0'; setShell(shellVersion); }).catch(() => {}); }, []);
  useEffect(() => {
    if (!state.drives && !state.loading) loadDrives();
    return bridge.onDriveProgress((p) => setState({ progress: p }));
  }, []);

  if (!bridge.hasDrives || s.error === 'old-app') {
    return <div className="warn">The drive tester needs the newest app. Download it once from the latest release, then it keeps itself up to date.</div>;
  }
  if (s.error) return <div className="warn">{s.error}<button type="button" className="btn" style={{ alignSelf: 'flex-start', minHeight: 40 }} onClick={loadDrives}>Try again</button></div>;
  if (!s.drives) return <div className="hint"><span className="dot wait" style={{ display: 'inline-block' }} /> Looking for drives…</div>;

  const d = s.drives.find((x) => x.number === s.picked);
  const own = step === 'own';
  const candidates = s.drives.filter((x) => (own ? isInternal(x) : !x.boot));
  const pick = (drive) => {
    setState({ picked: drive.number });
    // Fill in the model for the CeX listing, unless the tester typed their own
    if (setModel && (!String(model || '').trim() || model === autoModel)) { autoModel = driveModel(drive); setModel(autoModel); }
  };
  // Only one drive plugged in (or this machine's own drives): pick it straight away
  const first = own ? candidates.find((x) => x.boot) || candidates[0] : candidates.length === 1 ? candidates[0] : null;
  if (!d && first) setTimeout(() => { if (state.picked == null) pick(first); }, 0);
  return (
    <div className="tool" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Picker drives={s.drives} picked={s.picked} onPick={pick} own={own} />
      {d && step === 'health' && <Health d={d} report={report} />}
      {own && candidates.length > 0 && <OwnHealth drives={candidates} report={reportStep} speedRef={parts} />}
      {d && own && <Speed d={d} report={report} />}
      {d && step !== 'health' && shell && older(shell, '0.1.18') && <div className="warn">This test needs the newest app (v0.1.18 or later). Download it once from the latest release, then it keeps itself up to date.</div>}
      {d && step === 'scan' && !(shell && older(shell, '0.1.18')) && (typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform)
        ? <div className="hint">macOS doesn’t let apps read every sector, so the bad sector scan needs a Windows PC. On a Mac, rely on the health check and speed test.</div>
        : <Scan d={d} report={report} />)}
      {d && step === 'speed' && !(shell && older(shell, '0.1.18')) && <Speed d={d} report={report} />}
      {d && step === 'format' && !(shell && older(shell, '0.1.18')) && <Format d={d} report={report} />}
      {d && step === 'capacity' && <Capacity d={d} report={report} />}
      {!d && candidates.length > 0 && <span className="muted">Pick the drive above.</span>}
    </div>
  );
}
