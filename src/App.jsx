import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Header from './components/Header.jsx';
import Start from './screens/Start.jsx';
import Runner from './screens/Runner.jsx';
import Result from './screens/Result.jsx';
import Reset from './screens/Reset.jsx';
import Splash from './screens/Splash.jsx';
import { InkFilter } from './components/Logo.jsx';
import { ConfirmHost, askConfirm } from './components/Confirm.jsx';
import { loopbackResult } from './lib/loopback.js';
import { usePlugDetect, padName } from './lib/plugDetect.js';
import { DEVICE_TYPES, checksFor } from './data/checklists.js';
import { cexTitle, evaluate, machineName, parseListing } from './lib/autoChecks.js';
import { bridge } from './lib/bridge.js';
import { findByModel, findListing } from './lib/listing.js';
import { resetDriveTest } from './tools/Drive.jsx';

// 'diff' = spec differs from the listing: a warning, not a fault
const DONE = ['pass', 'fail', 'na', 'diff'];

export default function App() {
  const [scan, setScan] = useState({ loading: true, info: null, error: '', mock: false });
  const [appInfo, setAppInfo] = useState({ uiVersion: __APP_VERSION__ });
  const [update, setUpdate] = useState(null);
  const [screen, setScreen] = useState('start');
  const [splash, setSplash] = useState(true);
  const hideSplash = useCallback(() => setSplash(false), []);
  const [device, setDeviceState] = useState('laptop');
  // Once the tester picks a type, or a test has started, the scan must not change it
  const pickedByHand = useRef(false);
  const screenRef = useRef('start');
  const setDevice = useCallback((d) => { pickedByHand.current = true; setDeviceState(d); }, []);
  const autoDevice = (d) => { if (!pickedByHand.current && screenRef.current === 'start') setDeviceState(d); };
  const [listing, setListing] = useState('');
  const [boxId, setBoxId] = useState('');
  const [testOrder, setTestOrder] = useState('');
  const [colour, setColour] = useState('');
  const [jumpTo, setJumpTo] = useState(null);
  const [runId, setRunId] = useState(0); // bumped to restart a test from scratch
  const [notice, setNotice] = useState('');
  useEffect(() => { if (!notice) return undefined; const t = setTimeout(() => setNotice(''), 5000); return () => clearTimeout(t); }, [notice]);
  // Non-computers: the model name (typed, or found by the test) for the CeX lookup
  const [model, setModel] = useState('');
  useEffect(() => { setModel(''); }, [device]);
  const [manual, setManual] = useState({});
  const [startedAt, setStartedAt] = useState(null);
  const [finishedAt, setFinishedAt] = useState(null);

  const runScan = useCallback(async (pickDevice) => {
    setScan((s) => ({ ...s, loading: true, error: '' }));
    const res = await bridge.systemInfo();
    if (res && res.ok) {
      setScan({ loading: false, info: res.info, error: '', mock: !!res.mock });
      if (pickDevice) {
        if (res.info.platform === 'mac') autoDevice('mac');
        else if (res.info.chassis === 'laptop' || res.info.chassis === 'desktop') autoDevice(res.info.chassis);
        else autoDevice(res.info.battery && res.info.battery.present === false ? 'desktop' : 'laptop');
      }
    } else {
      setScan({ loading: false, info: null, error: (res && res.error) || 'Unknown error', mock: false });
    }
  }, []);

  useEffect(() => {
    runScan(true);
    bridge.appInfo().then(setAppInfo).catch(() => {});
    return bridge.onUpdate(setUpdate);
  }, [runScan]);

  screenRef.current = screen;
  const dev = DEVICE_TYPES.find((d) => d.id === device);
  const isComputer = dev && dev.list === 'computer';
  const checks = checksFor(device);
  const expected = useMemo(() => parseListing(listing), [listing]);
  const auto = useMemo(() => (isComputer ? evaluate(device, scan.info, expected) : {}), [isComputer, device, scan.info, expected]);

  const isAuto = (id) => auto[id] && DONE.includes(auto[id].status);
  const manualItems = checks.filter((c) => !c.final && !isAuto(c.id)).map((c) => ({ ...c, hint: auto[c.id] ? auto[c.id].detail : null }));
  const counts = {
    manual: manualItems.length,
    auto: checks.filter((c) => !c.final && isAuto(c.id) && auto[c.id].status !== 'na').length,
    na: checks.filter((c) => isAuto(c.id) && auto[c.id].status === 'na').length
  };
  const autoPass = checks.filter((c) => isAuto(c.id) && auto[c.id].status === 'pass').length;
  const autoFail = checks.filter((c) => isAuto(c.id) && auto[c.id].status === 'fail').length;
  const specDiff = auto.m5 && auto.m5.status === 'diff' ? auto.m5 : null;
  const title = isComputer ? cexTitle(scan.info, device, { colour }) : model;

  const rows = checks.filter((c) => !c.final).map((c) => {
    const a = auto[c.id];
    const m = manual[c.id] || {};
    return { id: c.id, title: c.title, auto: isAuto(c.id), status: isAuto(c.id) ? a.status : m.status || null, detail: isAuto(c.id) ? a.detail || null : m.detail || (a && a.detail && !(a.hintOnly && m.status) ? a.detail : null), note: m.note || '' };
  });
  const hasReset = checks.some((c) => c.final);

  // What the app detected this machine is. Computer types can't be changed by hand once known.
  const detectedType = scan.info ? (scan.info.platform === 'mac' ? 'mac' : ['laptop', 'desktop'].includes(scan.info.chassis) ? scan.info.chassis : null) : null;

  const setResult = useCallback((id, status, detail) => setManual((m) => ({ ...m, [id]: { ...(m[id] || {}), status, ...(detail ? { detail } : {}) } })), []);
  const setNote = useCallback((id, note) => setManual((m) => ({ ...m, [id]: { ...(m[id] || {}), note } })), []);
  const [resetAt, setResetAt] = useState(null);
  const [reportText, setReportText] = useState('');
  const [lookup, setLookup] = useState(null);

  // Look the machine up on CeX in the background once the test starts
  useEffect(() => {
    if (screen === 'start' || isComputer || !model.trim()) return undefined;
    let cancelled = false;
    setLookup({ loading: true });
    const t = setTimeout(() => findByModel(model).then((res) => {
      if (cancelled) return;
      setLookup(res);
      if (res.status === 'exact' && res.exact.length === 1) setBoxId(res.exact[0].boxId);
    }), 400);
    return () => { cancelled = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen === 'start', isComputer, model]);

  useEffect(() => {
    if (screen === 'start' || !isComputer || !scan.info) return;
    let cancelled = false;
    setLookup({ loading: true });
    findListing(scan.info, device, { colour }).then((res) => {
      if (cancelled) return;
      setLookup(res);
      if (res.status === 'exact' && res.exact.length === 1) setBoxId(res.exact[0].boxId);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen === 'start', isComputer, scan.info, device, colour]);

  const start = () => { setManual({}); setStartedAt(Date.now()); setFinishedAt(null); setScreen('run'); };
  const finish = () => { setFinishedAt((f) => f || Date.now()); setScreen('result'); };
  const newTest = () => { resetDriveTest(); loopbackResult.micHeard = false; pickedByHand.current = false; screenRef.current = 'start'; setColour(''); setModel(''); setLookup(null); setResetAt(null); setManual({}); setListing(''); setBoxId(''); setTestOrder(''); setStartedAt(null); setFinishedAt(null); setScreen('start'); runScan(true); };

  // Plug something in on the start screen and its tester opens by itself
  usePlugDetect({
    active: screen === 'start' && !splash,
    onController: (gp) => { setDevice('controller'); setNotice(`${padName(gp.id)} detected: controller test started`); start(); },
    onMidi: (name) => { setDevice('midi'); setNotice(`${name || 'MIDI device'} detected: MIDI / DJ test started`); start(); },
    onHeadphones: (name) => { setDevice('headphones'); setNotice(`${name} detected: Headphones picked`); }
  });

  // Controller unplugged during its test (or on its result page): start fresh for the next one,
  // so one pad's passes and fails never carry over to another
  useEffect(() => {
    if (device !== 'controller' || screen === 'start') return undefined;
    const onGone = () => {
      const left = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter((g) => g && g.connected);
      if (left.length) return;
      setManual({}); setJumpTo(null); setBoxId(''); setModel(''); setLookup(null);
      setStartedAt(Date.now()); setFinishedAt(null); setRunId((n) => n + 1); setScreen('run');
      setNotice('Controller unplugged: test reset. Plug in the next one and press any button.');
    };
    window.addEventListener('gamepaddisconnected', onGone);
    return () => window.removeEventListener('gamepaddisconnected', onGone);
  }, [device, screen]); // eslint-disable-line react-hooks/exhaustive-deps

  // The logo goes back to the start. Mid-test that would lose the answers, so ask first;
  // after the result the report is already saved.
  const goHome = async () => {
    if (screen === 'run' && !(await askConfirm('Leave this test? Results will be lost.', { ok: 'LEAVE TEST', danger: true }))) return;
    newTest();
  };

  const deviceLabel = screen === 'start' ? null
    : isComputer && scan.info ? (machineName(scan.info, device) === 'Custom' ? 'Custom PC' : machineName(scan.info, device))
    : model.trim() ? model.trim() : dev ? dev.name : null;

  const headerRight = screen === 'start' ? null : (
    <>
      {isComputer && (
        <span className="chip" title="Checks done automatically">
          AUTO
          <span className="pixel" style={{ fontSize: 10, color: 'var(--green-text)' }}>{autoPass}✓</span>
          <span className="pixel" style={{ fontSize: 10, color: 'var(--red-text)' }}>{autoFail}✕</span>
          {specDiff && <span className="pixel" style={{ fontSize: 10, color: 'var(--amber)' }} title="Different listing">1!</span>}
        </span>
      )}
      {isComputer && <button type="button" className="link-btn" onClick={() => runScan(false)} disabled={scan.loading}>{scan.loading ? 'Scanning…' : '↻ Re-scan'}</button>}
      {screen === 'run' && <button type="button" className="link-btn" onClick={finish}>Finish</button>}
      <button type="button" className="link-btn" onClick={async () => { if (await askConfirm('Leave this test? Results will be lost.', { ok: 'LEAVE TEST', danger: true })) newTest(); }}>Exit</button>
    </>
  );

  return (
    <div className="app">
      <InkFilter />
      <ConfirmHost />
      {notice && <div className="notice-bar" role="status">{notice}</div>}
      {splash && <Splash done={!scan.loading} version={appInfo.uiVersion} update={update} onFinished={hideSplash} />}
      {update && update.status === 'ready' && screen !== 'start' && (
        <div className="update-bar">
          <span>Update <b>v{update.version}</b> downloaded.{screen !== 'start' ? ' It will load after this test.' : ''}</span>
          {screen === 'start' && <button type="button" className="btn light" style={{ minHeight: 40 }} onClick={() => bridge.reload()}>LOAD IT NOW</button>}
        </div>
      )}
      {update && update.status === 'needs-exe' && (
        <div className="update-bar">
          <span>Version <b>v{update.version}</b> is out and needs the new exe.</span>
          <button type="button" className="btn light" style={{ minHeight: 40 }} onClick={() => bridge.openRelease(update.url)}>GET IT</button>
        </div>
      )}

      {screen !== 'start' && <Header deviceLabel={deviceLabel} startedAt={startedAt} finishedAt={finishedAt} right={headerRight} version={appInfo.uiVersion} onHome={goHome} />}

      {screen === 'start' && (
        <Start colour={colour} setColour={setColour} scan={scan} detectedType={detectedType} title={title} specDiff={specDiff} device={device} setDevice={setDevice} model={model} setModel={setModel} listing={listing} setListing={setListing} boxId={boxId} setBoxId={setBoxId} counts={counts} onStart={start}
          autoRows={rows.filter((r) => r.auto && r.status !== 'na')} version={appInfo.uiVersion} update={update}
          onRescan={() => runScan(false)} onReload={() => bridge.reload()} />
      )}
      {screen === 'run' && (
        <Runner key={(jumpTo || 'run') + runId} startAt={jumpTo} items={manualItems} results={manual} setResult={setResult} setNote={setNote} onFinish={finish} model={model} setModel={setModel} isMac={device === 'mac'} info={isComputer ? scan.info : null} />
      )}
      {screen === 'result' && (
        <Result
          info={isComputer ? scan.info : null}
          colour={colour}
          deviceType={dev ? dev.name : ''}
          startedAt={startedAt}
          finishedAt={finishedAt}
          serial={scan.info && isComputer ? scan.info.serial : null}
          items={manualItems}
          results={manual}
          battery={isComputer && scan.info ? scan.info.battery : null}
          rows={rows}
          deviceName={deviceLabel}
          listingName={expected ? expected.title : ''}
          specDiff={specDiff}
          title={title}
          boxId={boxId}
          testOrder={testOrder}
          setTestOrder={setTestOrder}
          lookup={isComputer || model.trim() ? lookup : null}
          setBoxId={setBoxId}
          elapsed={(finishedAt || Date.now()) - (startedAt || Date.now())}
          version={appInfo.uiVersion}
          onBack={() => { setJumpTo(null); setFinishedAt(null); setScreen('run'); }}
          onRetest={(id) => { setJumpTo(id); setFinishedAt(null); setScreen('run'); }}
          onNew={newTest}
          onReset={hasReset ? () => setScreen('reset') : null}
          resetAt={resetAt}
          reportName={`${testOrder ? testOrder + '_' : ''}${(scan.info && isComputer && scan.info.serial) || (dev ? dev.name : 'device')}_${new Date(startedAt || Date.now()).toISOString().slice(0, 16).replace(/[T:]/g, '-')}`}
          onReportText={setReportText}
          copy={bridge.copy}
        />
      )}
      {screen === 'reset' && (
        <Reset onBack={() => setScreen('result')} onStarted={setResetAt} resetAt={resetAt} onNew={newTest} reportText={reportText} isMac={device === 'mac'} />
      )}
    </div>
  );
}
