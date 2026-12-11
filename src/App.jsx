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
import { hubBoxes, noteBoxes } from './lib/hubWatch.js';
import { forgetSamples, lastBench, resetBench } from './lib/bench.js';
import { DEVICE_TYPES, checksFor } from './data/checklists.js';
import { cexTitle, evaluate, machineName, parseListing } from './lib/autoChecks.js';
import { bridge } from './lib/bridge.js';
import { findByModel, findListing } from './lib/listing.js';
import { resetDriveTest } from './tools/Drive.jsx';
import PhoneBeforeSale from './components/PhoneBeforeSale.jsx';
import PhoneTabs from './components/PhoneTabs.jsx';
import PhoneBar from './components/PhoneBar.jsx';

// This run of the app: lets the hub drop every row from it when the app closes
const SESSION = Math.random().toString(36).slice(2, 10);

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

  // Which app this is: 'hub' (main PC, tests what's plugged in), 'machine' (tests only this
  // laptop / desktop / Mac) or 'both' (copies built before the split)
  const kind = appInfo.kind || 'both';
  const kindRef = useRef(null);
  const runScan = useCallback(async (pickDevice) => {
    // The hub never tests itself, so it doesn't scan itself
    if (kindRef.current === 'hub') { setScan({ loading: false, info: null, error: '', mock: false }); return; }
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
    bridge.appInfo().then((i) => {
      setAppInfo(i);
      kindRef.current = i.kind || 'both';
      if (kindRef.current === 'hub') {
        setDeviceState(null); // nothing picked until something's plugged in
        // Remember the hub / dock that's always on this PC straight away, so it's never tested
        bridge.ports().then((r) => { if (r && r.ok) noteBoxes(hubBoxes(r.ports)); }).catch(() => {});
      }
      runScan(true);
    }).catch(() => { kindRef.current = 'both'; runScan(true); });
    return bridge.onUpdate(setUpdate);
  }, [runScan]);
  useEffect(() => { document.title = kind === 'hub' ? 'Pass the Specs Hub' : 'Pass the Specs'; }, [kind]);

  screenRef.current = screen;
  const dev = DEVICE_TYPES.find((d) => d.id === device);
  const isComputer = dev && dev.list === 'computer';
  // Tablets: an iPad has no vibration motor, proximity sensor or phone calls; a phone or
  // tablet with no SIM slot can't make calls. Those steps are left out, not failed.
  const [phoneShape, setPhoneShape] = useState({ tablet: false, noCalls: false });
  const checks = checksFor(device).filter((c) => !(device === 'phone' && ((phoneShape.tablet && ['p04', 'p05', 'p10'].includes(c.id)) || (phoneShape.noCalls && c.id === 'p10'))));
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
  const [lookup, setLookup] = useState(null);
  // Once CeX's own listing for this exact machine is found, its name is used as written there
  // (CeX isn't always consistent: "18,3" or "18.3", "32GB Ram" or "32GB"), minus the grade
  const cexName = lookup && lookup.status === 'exact' && lookup.exact.length ? String(lookup.exact[0].boxName).replace(/\/[A-C]$/i, '') : '';
  const title = isComputer ? cexName || cexTitle(scan.info, device, { colour }) : model;

  const rows = checks.filter((c) => !c.final).map((c) => {
    const a = auto[c.id];
    const m = manual[c.id] || {};
    const skipped = !isAuto(c.id) && m.status === 'skip';
    return { id: c.id, title: c.title, auto: isAuto(c.id), status: isAuto(c.id) ? a.status : skipped ? null : m.status || null, detail: skipped ? 'Skipped' : isAuto(c.id) ? a.detail || null : m.detail || (a && a.detail && !(a.hintOnly && m.status) ? a.detail : null), note: m.note || '' };
  });
  const hasReset = checks.some((c) => c.final);

  // What the app detected this machine is. Computer types can't be changed by hand once known.
  const detectedType = scan.info ? (scan.info.platform === 'mac' ? 'mac' : ['laptop', 'desktop'].includes(scan.info.chassis) ? scan.info.chassis : null) : null;

  const setResult = useCallback((id, status, detail) => setManual((m) => ({ ...m, [id]: { ...(m[id] || {}), status, ...(detail ? { detail } : {}) } })), []);
  const setNote = useCallback((id, note) => setManual((m) => ({ ...m, [id]: { ...(m[id] || {}), note } })), []);
  const [resetAt, setResetAt] = useState(null);
  // What happened, with times: shown in the hub's Reports ("Started 14:17 … Label printed 14:33")
  const [events, setEvents] = useState([]);
  const addEvent = useCallback((text) => setEvents((ev) => (ev.length && ev[ev.length - 1].text === text ? ev : [...ev, { t: Date.now(), text }])), []);
  const [reportData, setReportData] = useState({});
  const [reportText, setReportText] = useState('');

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

  const start = () => { setManual({}); setStartedAt(Date.now()); setFinishedAt(null); setEvents([{ t: Date.now(), text: 'Test started' }]); setReportData({}); setScreen('run'); };
  const finish = () => { setFinishedAt((f) => f || Date.now()); addEvent('Last check answered'); setScreen('result'); };
  // Left mid-test without saving: the hub drops that row (a saved one stays as done)
  const newTest = () => { resetBench(); if (kind === 'machine' && progressRef.current && !(sent && sent.ok)) sayBye(false); resetDriveTest(); loopbackResult.micHeard = false; pickedByHand.current = false; screenRef.current = 'start'; setColour(''); setModel(''); setLookup(null); setResetAt(null); setManual({}); setListing(''); setBoxId(''); setTestOrder(''); setStartedAt(null); setFinishedAt(null); setScreen('start'); runScan(true); };

  // Plug something in on the start screen and its tester opens by itself
  usePlugDetect({
    active: screen === 'start' && !splash && kind !== 'machine', // the laptop app only tests itself
    onController: (gp) => { setDevice('controller'); setNotice(`${padName(gp.id)} detected: controller test started`); start(); },
    onMidi: (name) => { setDevice('midi'); setNotice(`${name || 'MIDI device'} detected: MIDI / DJ test started`); start(); },
    onHeadphones: (name) => { setDevice('headphones'); setNotice(`${name} detected: Headphones picked`); },
    onSpeakers: (name) => { setDevice('speakers'); setNotice(`${name.replace(/\s*\(.*\)\s*$/, '')} detected: Speakers picked`); },
    onCamera: (name) => { setDevice('webcam'); setNotice(`${name.replace(/\s*\(.*\)\s*$/, '')} detected: camera test started`); start(); },
    onPen: () => { setDevice('tablet'); setNotice('Pen detected: drawing tablet test started'); start(); },
    onHub: kind === 'hub' ? (box) => { setDevice('usbhub'); setNotice(`${box.name} plugged in: ${box.dock ? 'dock' : 'hub'} test started`); start(); } : null
  });

  // Controller unplugged during its test (or on its result page): back to the start screen,
  // so one pad's passes and fails never carry over. Plugging the next one in opens the test again.
  useEffect(() => {
    if (device !== 'controller' || screen === 'start') return undefined;
    const onGone = () => {
      const left = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter((g) => g && g.connected);
      if (left.length) return;
      setJumpTo(null);
      newTest();
      setNotice('Controller unplugged. Plug in the next one and press any button.');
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

  // ---- Phones (Hub) ----
  const [phones, setPhones] = useState([]);
  const [phoneError, setPhoneError] = useState('');
  const phoneSessions = useRef({}); // serial -> answers so far, if it was unplugged part-way
  const [history, setHistory] = useState([]);
  // Several phones at once: each keeps its own answers; the tabs switch between them
  const [pickedSerial, setPickedSerial] = useState(null);
  const phoneSel = phones.find((p) => p.serial === pickedSerial) || phones.find((p) => p.state === 'device') || phones[0] || null;
  const phoneSerial = phoneSel ? phoneSel.serial : null;
  useEffect(() => {
    if (kind !== 'hub') return undefined;
    bridge.phones().then(setPhones);
    const known = new Set();
    const a = bridge.onPhones((list) => {
      setPhones(list);
      // A phone just plugged in on the start screen: pick the Phone / tablet tile
      for (const p of list) if (!known.has(p.serial)) { known.add(p.serial); if (screenRef.current === 'start') { setDevice('phone'); setNotice('Phone plugged in'); } }
      for (const s of [...known]) if (!list.some((p) => p.serial === s)) known.delete(s);
    });
    const b = bridge.onPhonesError(setPhoneError);
    return () => { a(); b(); };
  }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const phoneDetails = phoneSel && phoneSel.details;
  useEffect(() => {
    const d = phoneDetails || {};
    const tablet = !!d.tablet || /\biPad/i.test(d.name || '') || /\biPad/i.test(d.model || '');
    const noCalls = tablet || (d.features && d.features.telephony === false);
    setPhoneShape((was) => (was.tablet === tablet && was.noCalls === !!noCalls ? was : { tablet, noCalls: !!noCalls }));
  }, [phoneDetails]);
  // The CeX listing is looked up from the phone's name and storage
  useEffect(() => {
    if (device === 'phone' && phoneDetails && screenRef.current === 'start') setModel(phoneDetails.guess ? '' : [phoneDetails.name, phoneDetails.storage].filter(Boolean).join(' '));
  }, [device, phoneDetails && phoneDetails.serial]); // eslint-disable-line react-hooks/exhaustive-deps
  // Open the test on the phone as soon as it's ready (it shows "Connected" with a Start button)
  useEffect(() => {
    if (device === 'phone' && phoneDetails && !phoneSel.opened && screen === 'start') bridge.phoneAction(phoneSerial, 'open');
  }, [device, phoneSerial, phoneDetails && phoneDetails.serial, screen]); // eslint-disable-line react-hooks/exhaustive-deps
  // This phone's earlier tests (by serial or IMEI)
  useEffect(() => {
    if (!phoneDetails) { setHistory([]); return; }
    bridge.results().then((all) => setHistory(all.filter((r) => r.device === 'phone' && ((phoneDetails.imei && r.imei === phoneDetails.imei) || r.serial === phoneDetails.hwSerial))));
  }, [phoneDetails && phoneDetails.serial]); // eslint-disable-line react-hooks/exhaustive-deps
  // START pressed on the phone itself
  useEffect(() => {
    if (kind !== 'hub') return undefined;
    return bridge.onPhoneEvent((e) => {
      if (e.type === 'start') switchRef.current(e.serial, true);
      else if (e.type === 'devOff') bridge.phoneAction(e.serial, 'devOff');
      else if (e.type === 'end') dropRef.current(e.serial, 'ended');
    });
  }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps
  // Unplugged part-way: keep the answers so plugging it back in can carry on
  useEffect(() => {
    if (kind !== 'hub') return undefined;
    return bridge.onPhoneGone(({ serial }) => dropRef.current(serial, 'gone'));
  }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps
  // A phone mid-test unplugged, its page closed or quiet, or ✕ End pressed: back to the start,
  // answers kept for 30 minutes. Plugging it back in or scanning again carries on by itself.
  const dropPhone = (serial, why) => {
    if (device !== 'phone' || screenRef.current !== 'run' || serial !== phoneSerial) return;
    const done = Object.keys(manual).length;
    const name = phoneDetails ? [phoneDetails.name, phoneDetails.storage].filter(Boolean).join(' ') : 'Phone';
    phoneSessions.current[serial] = { manual, startedAt, events: [...events, { t: Date.now(), text: why === 'ended' ? 'Ended on the phone' : 'Phone disconnected' }], model, step: done + 1, total: manualItems.length, unplugged: true, name, at: Date.now() };
    if (why === 'ended') bridge.phoneAction(serial, 'goto', null);
    newTest();
    setDevice('phone');
    setNotice(why === 'ended' ? `Test ended at step ${done + 1}. Open it on the phone again to carry on.` : `${name} disconnected at step ${done + 1}. Plug it back in or scan again to carry on.`);
  };
  const dropRef = useRef(dropPhone);
  dropRef.current = dropPhone;
  const resume = phoneSerial && phoneSessions.current[phoneSerial] && phoneSessions.current[phoneSerial].unplugged ? phoneSessions.current[phoneSerial] : null;
  const switchPhone = (serial, andStart) => {
    if (serial === phoneSerial) {
      if (andStart && screenRef.current === 'start') { setDevice('phone'); if (resume) resumePhone(); else start(); }
      return;
    }
    if (device === 'phone' && phoneSerial && startedAt && (screen === 'run' || screen === 'result')) {
      phoneSessions.current[phoneSerial] = { manual, startedAt, finishedAt, events, model, screen, step: Object.keys(manual).length + 1, total: manualItems.length };
    }
    setPickedSerial(serial);
    const r = phoneSessions.current[serial];
    if (r && !r.unplugged) {
      delete phoneSessions.current[serial];
      setDevice('phone'); setManual(r.manual); setStartedAt(r.startedAt); setFinishedAt(r.finishedAt || null); setEvents(r.events || []); setModel(r.model || '');
      setJumpTo(null); setRunId((n) => n + 1); screenRef.current = r.screen; setScreen(r.screen);
    } else {
      newTest(); setDevice('phone');
      if (andStart) start();
    }
  };
  // Back within 30 minutes (plugged in again / scanned again): carry on by itself
  useEffect(() => {
    if (kind !== 'hub' || device !== 'phone' || screen !== 'start' || !phoneDetails || !resume) return;
    if (Date.now() - (resume.at || 0) > 30 * 60 * 1000) { delete phoneSessions.current[phoneSerial]; return; }
    setNotice(`Carrying on from step ${resume.step} of ${resume.total}`);
    resumePhone();
  }, [kind, device, screen, phoneSerial, phoneDetails && phoneDetails.serial]); // eslint-disable-line react-hooks/exhaustive-deps
  const dropped = Object.entries(phoneSessions.current)
    .filter(([sr, v]) => v.unplugged && Date.now() - (v.at || 0) < 30 * 60 * 1000 && !phones.some((p) => p.serial === sr && p.details))
    .map(([sr, v]) => ({ serial: sr, ...v }));
  const discardPhone = (sr) => { delete phoneSessions.current[sr]; setRunId((n) => n + 1); };
  // Phones in the hub's Linked list
  const phoneRows = phones.filter((p) => p.details).map((p) => {
    const name = [p.details.name, p.details.storage].filter(Boolean).join(' ');
    if (p.serial === phoneSerial && device === 'phone' && screen === 'run') {
      const done = Object.keys(manual).length;
      return { serial: p.serial, name, sub: `On the hub · step ${Math.min(done + 1, manualItems.length)} of ${manualItems.length}`, pct: Math.round((done / Math.max(1, manualItems.length)) * 100), st: 'now' };
    }
    if (p.serial === phoneSerial && device === 'phone' && screen === 'result') return { serial: p.serial, name, sub: 'On the hub · finished', pct: 100, st: 'pass' };
    return { serial: p.serial, name, sub: p.opened ? 'Connected · ready' : 'Plugged in', pct: 0, st: 'todo' };
  });
  const phoneBar = kind === 'hub' && device === 'phone' && phoneSel ? (
    <PhoneBar phone={phoneSel} onEnd={async () => { if (await askConfirm('End this phone’s test? The answers so far are kept for 30 minutes.', { ok: 'END TEST' })) dropPhone(phoneSerial, 'ended'); }} />
  ) : null;
  const switchRef = useRef(switchPhone);
  switchRef.current = switchPhone;
  const phoneTabs = kind === 'hub' && device === 'phone' && phones.length > 1 ? (
    <PhoneTabs phones={phones} current={phoneSerial} sessions={phoneSessions.current} here={{ screen, done: Object.keys(manual).length, total: manualItems.length }} onPick={(sr) => switchPhone(sr)} />
  ) : null;
  const resumePhone = () => {
    const r = phoneSessions.current[phoneSerial];
    delete phoneSessions.current[phoneSerial];
    setManual(r.manual); setStartedAt(r.startedAt); setFinishedAt(null); if (r.events) setEvents(r.events); setJumpTo(null); setRunId((n) => n + 1); setScreen('run');
  };
  // Finished: the phone shows its before-sale checklist
  useEffect(() => {
    if (device === 'phone' && phoneSerial && screen === 'result') bridge.phoneAction(phoneSerial, 'goto', 'done');
  }, [device, phoneSerial, screen]);

  // ---- Link to the hub (laptop app) / saving results (hub) ----
  const [link, setLink] = useState(null);
  // Unlinked by hand: stops telling the hub anything until Link is pressed (this run of the app only)
  const [unlinked, setUnlinked] = useState(false);
  const [sent, setSent] = useState(null); // where this test's report went: { sent, hub } or { waiting }
  useEffect(() => {
    if (kind !== 'machine') return undefined;
    bridge.linkStatus().then(setLink);
    return bridge.onLink(setLink);
  }, [kind]);
  const testId = startedAt ? `${(isComputer && scan.info && scan.info.serial) || (device === 'phone' && phoneSerial) || device}-${startedAt}` : null;
  const machineTitle = isComputer && scan.info ? (machineName(scan.info, device) === 'Custom' ? 'Custom PC' : machineName(scan.info, device)) : (model.trim() || (device === 'phone' && phoneDetails && phoneDetails.name) || (dev ? dev.name : ''));
  const tester = (() => { try { return localStorage.getItem('pts-tester') || ''; } catch { return ''; } })();
  const answered = manualItems.filter((c) => manual[c.id] && manual[c.id].status).length;
  // Laptop app: the hub sees how far along this machine is. A heartbeat every 10 s keeps it
  // on the hub's list; closing the app (or Unlink) says goodbye so it leaves straight away.
  const progressRef = useRef(null);
  useEffect(() => {
    // Once the report is saved the hub shows it as done: no more progress for this test
    if (kind !== 'machine' || !testId || screen === 'start' || unlinked || (sent && sent.ok)) { if (!(sent && sent.ok)) progressRef.current = null; return undefined; }
    const next = manualItems.find((c) => !(manual[c.id] && manual[c.id].status));
    const payload = { id: testId, session: SESSION, machine: machineTitle, device, tester, step: answered, total: manualItems.length, current: next ? next.title : '', done: false };
    progressRef.current = payload;
    bridge.linkSend('progress', payload);
    const beat = setInterval(() => bridge.linkSend('progress', { ...payload, beat: Date.now() }), 10000);
    return () => clearInterval(beat);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, testId, screen, answered, unlinked, sent]);
  // all = the whole app is going (closed or unlinked); otherwise just this test (left mid-way)
  const sayBye = useCallback((all) => {
    if (kind !== 'machine' || unlinked) return;
    bridge.linkSend('progress', { ...(progressRef.current || { id: testId || 'machine-' + SESSION }), session: SESSION, closed: true, closedAll: !!all });
  }, [kind, testId, unlinked]);
  useEffect(() => {
    const bye = () => sayBye(true);
    window.addEventListener('beforeunload', bye);
    return () => window.removeEventListener('beforeunload', bye);
  }, [sayBye]);
  const unlink = () => { sayBye(true); setUnlinked(true); };
  // The finished report: only when the tester presses SAVE (+ SEND TO HUB) on the result page.
  // Laptop app: to the hub, or onto the USB stick if the hub can't be reached. Hub: into its own Reports.
  // Saving again updates the same report; the hub replaces an earlier test of the same machine that day.
  const verdict = rows.some((r) => r.status === 'fail') ? 'FAIL' : rows.some((r) => !r.status) ? 'NOT DONE' : 'PASS';
  const sendReport = async (extra = {}) => {
    if (!testId) return { ok: false };
    if (kind === 'machine' && unlinked) { const r = { ok: true, sent: false, local: true }; setSent(r); return r; }
    const fileName = `${new Date(startedAt).toISOString().slice(0, 10)} ${new Date(startedAt).toTimeString().slice(0, 5).replace(':', '')} ${machineTitle || (dev ? dev.name : 'device')}${testOrder ? ' ' + testOrder : ''}`;
    const savedEv = { t: Date.now(), text: extra.again ? 'Report updated' : 'Report saved' };
    const res = await bridge.linkSend('report', {
      id: testId, device, title: title || machineTitle, name: machineTitle, verdict, tester: reportData.tester || tester, testOrder, boxId,
      grade: reportData.grade || '', sell: reportData.sell, cash: reportData.cash, listing: reportData.listing || '', fileName, pdfHtml: reportData.pdfHtml || '',
      checks: rows.map((r) => ({ id: r.id, title: r.title, status: r.status, detail: r.detail || '', auto: !!r.auto, note: r.note || '' })),
      events: [...events, savedEv, ...(kind === 'machine' ? [{ t: Date.now(), text: link && link.status === 'linked' ? 'Sent to the hub' : 'Saved to the USB stick for the hub' }] : [])]
        .filter((e, i, all) => all.findIndex((x) => x.text === e.text) === i),
      serial: isComputer && scan.info ? scan.info.serial || '' : device === 'phone' && phoneDetails ? phoneDetails.hwSerial : '', imei: device === 'phone' && phoneDetails ? phoneDetails.imei || '' : '',
      startedAt, finishedAt, text: reportText,
      // Stress / 3D scores: the Hub learns each model's pass mark from these
      bench: lastBench.cpu || lastBench.gpu ? { cpu: lastBench.cpu, gpu: lastBench.gpu } : undefined,
      counts: { pass: rows.filter((r) => r.status === 'pass').length, fail: rows.filter((r) => r.status === 'fail').length, na: rows.filter((r) => r.status === 'na').length }
    });
    addEvent(savedEv.text);
    setSent(res);
    forgetSamples(); // the next test sees this one's scores too
    return res;
  };
  useEffect(() => { setSent(null); }, [testId]);
  useEffect(() => { if (screen === 'result' && reportData.grade) addEvent(`Grade ${reportData.grade} picked`); }, [reportData.grade]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (resetAt) addEvent('Factory reset started'); }, [resetAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const deviceLabel = screen === 'start' ? null
    : isComputer && scan.info ? (machineName(scan.info, device) === 'Custom' ? 'Custom PC' : machineName(scan.info, device))
    : model.trim() ? model.trim() : device === 'phone' && phoneDetails && phoneDetails.name ? phoneDetails.name : dev ? dev.name : null;

  const headerRight = screen === 'start' ? null : (
    <>
      {isComputer && (
        <span className="chip auto-chip" title="Checks done automatically">
          AUTO
          <span className="pixel" style={{ fontSize: 8, color: 'var(--green-text)' }}>{autoPass}✓</span>
          <span className="pixel" style={{ fontSize: 8, color: 'var(--red-text)' }}>{autoFail}✕</span>
          {specDiff && <span className="pixel" style={{ fontSize: 8, color: 'var(--amber)' }} title="Different listing">1!</span>}
        </span>
      )}
      {kind === 'machine' && (
        <span className={'hub-line ' + (unlinked ? '' : link && link.status === 'linked' ? 'on' : link && (link.status === 'connecting' || link.status === 'searching') ? 'wait' : '')}>
          <i />
          {unlinked ? <>Not linked<span className="sep">·</span><button type="button" onClick={() => setUnlinked(false)}>Link</button></>
            : link && link.status === 'linked' ? <>Linked to the Hub<span className="sep">·</span><button type="button" onClick={unlink}>Unlink</button></>
              : link && (link.status === 'connecting' || link.status === 'searching') ? 'Looking for the Hub…' : 'Not linked'}
        </span>
      )}
      {kind === 'machine' && <span className="header-rule" />}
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
      {splash && <Splash kind={kind} done={!scan.loading} version={appInfo.uiVersion} update={update} onFinished={hideSplash} />}
      {update && update.status === 'ready' && screen !== 'start' && (
        <div className="update-bar">
          <span>Update <b>v{update.version}</b> downloaded.{screen !== 'start' ? ' It will load after this test.' : ''}</span>
          {screen === 'start' && <button type="button" className="btn light" style={{ minHeight: 40 }} onClick={() => bridge.reload()}>LOAD IT NOW</button>}
        </div>
      )}
      {update && update.status === 'needs-exe' && (
        <div className="update-bar">
          <span>Version <b>v{update.version}</b> is out and needs the new download.</span>
          <button type="button" className="btn light" style={{ minHeight: 40 }} onClick={() => bridge.openRelease(update.url)}>GET IT</button>
        </div>
      )}

      {screen !== 'start' && screen !== 'results' && <Header deviceLabel={deviceLabel} startedAt={startedAt} finishedAt={finishedAt} right={headerRight} version={appInfo.uiVersion} onHome={goHome} />}
      {screen !== 'start' && screen !== 'results' && phoneTabs}

      {(screen === 'start' || screen === 'results') && (
        <Start phoneTabs={phoneTabs} dropped={dropped} onDiscard={discardPhone} phoneRows={phoneRows} phones={phones} phone={phoneSel} phoneError={phoneError} resume={device === 'phone' ? resume : null} onResume={resumePhone} onFresh={() => { delete phoneSessions.current[phoneSerial]; setRunId((n) => n + 1); start(); }} history={history} kind={kind} page={screen === 'results' ? 'results' : 'start'} onPage={(p) => setScreen(p === 'results' ? 'results' : 'start')} link={link} copy={bridge.copy} machineLabel={isComputer && scan.info ? (machineName(scan.info, device) === 'Custom' ? 'Custom PC' : machineName(scan.info, device)) : ''} colour={colour} setColour={setColour} scan={scan} detectedType={detectedType} title={title} specDiff={specDiff} device={device} setDevice={setDevice} model={model} setModel={setModel} listing={listing} setListing={setListing} boxId={boxId} setBoxId={setBoxId} counts={counts} onStart={start}
          autoRows={rows.filter((r) => r.auto && r.status !== 'na')} version={appInfo.uiVersion} update={update}
          onRescan={() => runScan(false)} onReload={() => bridge.reload()} />
      )}
      {screen === 'run' && (
        <Runner key={(jumpTo || 'run') + runId} startAt={jumpTo} items={manualItems} results={manual} setResult={setResult} setNote={setNote} onFinish={finish} model={model} setModel={setModel} isMac={device === 'mac'} info={isComputer ? scan.info : null} phone={device === 'phone' ? phoneSel : null} phoneBar={phoneBar} />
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
          reportName={`${new Date(startedAt || Date.now()).toISOString().slice(0, 10)} ${new Date(startedAt || Date.now()).toTimeString().slice(0, 5).replace(':', '')} ${machineTitle || (dev ? dev.name : 'device')}${testOrder ? ' ' + testOrder : ''}`}
          onReportData={setReportData}
          onSend={sendReport}
          saveKey={`${(isComputer && scan.info && scan.info.serial) || (device === 'phone' && phoneDetails && (phoneDetails.imei || phoneDetails.hwSerial)) || testId} ${new Date(startedAt || Date.now()).toDateString()}`}
          onEvent={addEvent}
          onReportText={setReportText}
          extra={device === 'phone' ? <PhoneBeforeSale phone={phoneSel} /> : null}
          kind={kind}
          sent={sent}
          link={link}
          copy={bridge.copy}
        />
      )}
      {screen === 'reset' && (
        <Reset onBack={() => setScreen('result')} onStarted={setResetAt} resetAt={resetAt} onNew={newTest} reportText={reportText} isMac={device === 'mac'} />
      )}
    </div>
  );
}
