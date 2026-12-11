import { useCallback, useEffect, useRef, useState } from 'react';
import Keyboard from '../tools/Keyboard.jsx';
import ScreenTest from '../tools/ScreenTest.jsx';
import Speakers from '../tools/Speakers.jsx';
import Mic from '../tools/Mic.jsx';
import Camera from '../tools/Camera.jsx';
import Touch from '../tools/Touch.jsx';
import Trackpad from '../tools/Trackpad.jsx';
import Controller from '../tools/Controller.jsx';
import Photo from '../tools/Photo.jsx';
import Stress from '../tools/Stress.jsx';
import Ports from '../tools/Ports.jsx';
import Card from '../tools/Card.jsx';
import Mobicode from '../tools/Mobicode.jsx';
import Fingerprint from '../tools/Fingerprint.jsx';
import Pen from '../tools/Pen.jsx';
import Disc from '../tools/Disc.jsx';
import UsbHub from '../tools/UsbHub.jsx';
import Checklist from '../components/Checklist.jsx';
import CheckIcon from '../components/CheckIcon.jsx';
import HowTo, { SpecTable, stepsFor } from '../components/HowTo.jsx';

const TOOLS = new Set(['keys', 'keysFull', 'monitor', 'media', 'mouse', 'drive', 'screen', 'speaker', 'mic', 'camera', 'touch', 'trackpad', 'pad', 'photo', 'stress', 'ports', 'card', 'gpu', 'midi', 'drain', 'mobicode', 'fingerprint', 'phone', 'pen', 'disc', 'usbhub']);
const isHandCheck = (c, isMac) => !TOOLS.has(c.tool) && !(c.tool === 'profiles' && isMac) && c.id !== 'm5';
import Monitor from '../tools/Monitor.jsx';
import Media from '../tools/Media.jsx';
import Mouse from '../tools/Mouse.jsx';
import Drive from '../tools/Drive.jsx';
import Profiles from '../tools/Profiles.jsx';
import Gpu from '../tools/Gpu.jsx';
import Midi from '../tools/Midi.jsx';
import Drain from '../tools/Drain.jsx';
import PhoneStep from '../tools/PhoneStep.jsx';
import { IOS_PHONE, IPAD } from '../data/checklists.js';

function Tool({ check, isMac, info, report, model, setModel, phone, onBack, progress }) {
  switch (check.tool) {
    case 'keys': return <Keyboard isMac={isMac} report={report} />;
    case 'keysFull': return <Keyboard isMac={isMac} full report={report} />;
    case 'monitor': return <Monitor pages={check.pages} model={model} setModel={setModel} />;
    case 'media': return <Media />;
    case 'mouse': return <Mouse />;
    case 'drive': return <Drive step={check.step} report={report} model={model} setModel={setModel} />;
    case 'screen': return <ScreenTest />;
    case 'speaker': return <Speakers report={report} auto={check.id === 'm18'} />;
    case 'mic': return <Mic report={check.id === 'm20' ? report : undefined} />;
    case 'camera': return <Camera report={report} />;
    case 'usbhub': return <UsbHub report={report} model={model} setModel={setModel} />;
    case 'disc': return <Disc key={check.id} step={check.step} report={report} />;
    case 'pen': return <Pen key={check.id} step={check.id === 'tb2' ? 'buttons' : 'draw'} report={report} />;
    case 'touch': return <Touch report={report} />;
    case 'trackpad': return <Trackpad />;
    case 'pad': return <Controller />;
    case 'photo': return <Photo id={check.id} />;
    case 'stress': return <Stress report={report} info={info} />;
    case 'ports': return <Ports info={info} report={report} />;
    case 'card': return <Card report={report} />;
    case 'gpu': return <Gpu step={check.step} report={report} info={info} model={model} setModel={setModel} />;
    case 'midi': return <Midi step={check.step} report={report} model={model} setModel={setModel} />;
    case 'drain': return <Drain report={report} />;
    case 'profiles': return isMac ? <Profiles report={report} /> : <HowTo check={check} />;
    case 'mobicode': return <Mobicode info={info} />;
    case 'fingerprint': return <Fingerprint report={report} isMac={isMac} />;
    case 'phone': return <PhoneStep key={check.id} check={check} phone={phone} report={report} onBack={onBack} progress={progress} />;
    default:
      // Spec: the parts in a table. Everything else done by hand: a short numbered how-to.
      if (check.id === 'm5' && info) return <SpecTable info={info} deviceType={isMac ? 'mac' : info.chassis === 'laptop' ? 'laptop' : 'desktop'} />;
      return <HowTo check={check} />;
  }
}

// items: the checks that need a person. Anything not applicable was already
// detected and skipped, so the only answers are Pass or Fail.
export default function Runner({ items: rawItems, results, setResult, setNote, onFinish, isMac, info, startAt, model, setModel, phone, phoneBar = null }) {
  const ipad = !!(phone && phone.details && (phone.details.tablet || /\biPad/i.test(phone.details.name || '')));
  const items = phone && phone.kind === 'ios' ? rawItems.map((c) => (ipad && IPAD[c.id] ? { ...c, ...IPAD[c.id] } : IOS_PHONE[c.id] ? { ...c, ...IOS_PHONE[c.id] } : c)) : rawItems;
  const firstOpen = items.findIndex((c) => !results[c.id]);
  const jump = startAt ? items.findIndex((c) => c.id === startAt) : -1;
  const [idx, setIdx] = useState(jump !== -1 ? jump : firstOpen === -1 ? items.length : firstOpen);
  const [listOpen, setListOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const check = items[idx];
  const resultsRef = useRef(results);
  resultsRef.current = results;

  const goNext = useCallback((fromIdx, justAnswered) => {
    const done = [].concat(justAnswered);
    const open = (c) => !done.includes(c.id) && !resultsRef.current[c.id];
    const after = items.findIndex((c, i) => i > fromIdx && open(c));
    const before = items.findIndex((c, i) => i < fromIdx && open(c));
    setIdx(after !== -1 ? after : before !== -1 ? before : items.length);
    setNoteOpen(false);
  }, [items]);

  const answer = (status) => {
    setResult(check.id, status);
    // NOT NEEDED can skip linked checks too (no disc testing = no eject and no reads-discs)
    const also = status === 'na' && check.notNeeded ? check.notNeeded : [];
    also.forEach((id) => setResult(id, 'na', `Not needed (skipped with ${check.title})`));
    goNext(idx, [check.id, ...also]);
  };

  // Built-in tools can record a result themselves (stress test, memory card)
  const checkId = check ? check.id : null;
  const report = useCallback((status, detail, opts) => {
    if (!checkId) return;
    setResult(checkId, status, detail);
    if (opts && opts.advance) setTimeout(() => goNext(idx, checkId), opts.now ? 0 : 900);
  }, [checkId, idx, goNext, setResult]);

  // Shortcuts: Enter = pass, F = fail, Backspace = previous.
  // Turned off on the keyboard test so every key can be tested.
  useEffect(() => {
    if (!check || ['keys', 'keysFull', 'media'].includes(check.tool)) return undefined;
    const onKey = (e) => {
      if (e.target && e.target.tagName === 'INPUT') return;
      if (e.key === 'Enter') { e.preventDefault(); answer('pass'); }
      else if (e.key === 'f' || e.key === 'F') answer('fail');
      else if (e.key === 'Backspace') setIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const r = check ? results[check.id] : null;

  return (
    <>
      {phoneBar}
      <nav className="progress" aria-label="Progress">
        {items.map((c, i) => {
          const res = results[c.id];
          const cls = ['seg', i === idx ? 'current' : res ? res.status : ''].join(' ');
          return <button key={c.id} type="button" className={cls} title={c.title} aria-label={`${c.title}${res ? ', ' + res.status : ''}`} onClick={() => { setIdx(i); setNoteOpen(false); }} />;
        })}
      </nav>

      <main className="runner">
        {check ? (
          <div className="card" key={check.id}>
            <div className="card-head">
              <div className="card-head-text">
                <span className="eyebrow">{check.section} <span className="eyebrow-count">· {String(idx + 1).padStart(2, '0')} / {String(items.length).padStart(2, '0')}</span></span>
                <h1 className="card-title">{check.title}</h1>
                {!(isHandCheck(check, isMac) && stepsFor(check).length > 1) && <p className="card-how">{check.how}</p>}
              </div>
            </div>

            {check.hint && !(check.id === 'm5' && /^(Detected|Matches listing):/.test(check.hint)) && <div className="hint">{check.hint}</div>}
            <Tool check={check} isMac={isMac} info={info} report={report} model={model} setModel={setModel} phone={phone} onBack={() => setIdx((i) => Math.max(0, i - 1))} progress={{ items, results, idx }} />

          </div>
        ) : (
          <div className="card done-card">
            <div className="card-head">
              <div className="card-head-text">
                <span className="done-tag">✓ ALL CLEAR</span>
                <div className="card-title-row">
                  <span className="card-icon done"><CheckIcon size={32} /></span>
                  <h1 className="card-title">Checks done</h1>
                </div>
                <p className="card-how">Every check has an answer. See the result to pick the grade and print the label.</p>
              </div>
              <span className="counter">{String(items.length).padStart(2, '0')}<small>/{String(items.length).padStart(2, '0')}</small></span>
            </div>
            <div className="done-actions">
              <button type="button" className="btn primary big" onClick={onFinish} autoFocus><span>SEE RESULT</span><span className="pixel">▶</span></button>
              <button type="button" className="btn big" style={{ justifyContent: 'center' }} onClick={() => setListOpen(true)}>ALL CHECKS</button>
            </div>
          </div>
        )}
      </main>

      {check && (
        <footer className="answer-bar" aria-label="Answer">
          <button type="button" className="bar-back" onClick={() => { setIdx((i) => Math.max(0, i - 1)); setNoteOpen(false); }} disabled={idx === 0} title="Previous check">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
            <span>{idx > 0 ? items[idx - 1].title : 'First check'}</span>
          </button>
          <button type="button" className="bar-link" onClick={() => setListOpen(true)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>All checks
          </button>
          {noteOpen || (r && r.note) ? (
            <input className="note-input" autoFocus={noteOpen} placeholder="Note, e.g. small scratch on lid" value={(r && r.note) || ''} onChange={(e) => setNote(check.id, e.target.value)} />
          ) : (
            <button type="button" className="bar-link" onClick={() => setNoteOpen(true)}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>Note
            </button>
          )}
          <span className="bar-gap" />
          {idx < items.length - 1 && (
            <button type="button" className="bar-link" onClick={() => { setIdx((i) => Math.min(items.length, i + 1)); setNoteOpen(false); }} title="Move on without answering">
              Skip to {items[idx + 1].title} ›
            </button>
          )}
          <div className="answer-btns">
            {check.tool === 'phone' && <button type="button" className={'a-na' + (r && r.status === 'skip' ? ' on' : '')} onClick={() => answer('skip')}>SKIP</button>}
            {check.notNeeded && <button type="button" className={'a-na' + (r && r.status === 'na' ? ' on' : '')} onClick={() => answer('na')}>NOT NEEDED</button>}
            <button type="button" className={'a-fail' + (r && r.status === 'fail' ? ' on' : '')} onClick={() => answer('fail')}>FAIL <span className="key">F</span></button>
            <button type="button" className={'a-pass' + (r && r.status === 'pass' ? ' on' : '')} onClick={() => answer('pass')}>PASS {['keys', 'keysFull', 'media'].includes(check.tool) ? null : <span className="key">ENTER</span>}</button>
          </div>
        </footer>
      )}

      {listOpen && (
        <Checklist items={items} results={results} currentId={check ? check.id : null}
          onPick={(id) => { setIdx(items.findIndex((c) => c.id === id)); setNoteOpen(false); setListOpen(false); }}
          onClose={() => setListOpen(false)} />
      )}
    </>
  );
}
