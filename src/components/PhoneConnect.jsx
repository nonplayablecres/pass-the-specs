import { useEffect, useState } from 'react';
import { Mark } from './HubPanel.jsx';
import QrCode from './QrCode.jsx';
import { bridge } from '../lib/bridge.js';

// Hub start screen with "Phone / tablet" picked. One waiting screen (plug in any phone, or scan
// with an iPhone), then the phone itself as soon as it's connected. No separate "tap Allow" /
// "tap Trust" screens: a line says so while it waits.

function useHub() {
  const [hub, setHub] = useState(null);
  useEffect(() => { bridge.hubInfo().then(setHub); return bridge.onHubInfo(setHub); }, []);
  return hub;
}

// The QR an iPhone scans: the general one, or one for a phone that's plugged in
export function IphoneJoin({ compact, serial, title, sub }) {
  const hub = useHub();
  if (!hub || !hub.phoneUrl) return null;
  return (
    <div className={'iphone-join' + (compact ? ' compact' : '')}>
      <QrCode text={serial ? `${hub.phoneUrl}&s=${serial}` : hub.phoneUrl} size={compact ? 104 : 168} label="QR code for the iPhone test" />
      <div className="phone-wait-text">
        <span className="side-label" style={{ paddingTop: 0 }}>{serial ? 'LAST STEP' : compact ? 'ANOTHER PHONE?' : 'NO CABLE?'}</span>
        <b>{title || (serial ? 'Scan this with the iPhone' : 'iPhone: scan this')}</b>
        <span>{sub || (serial ? 'Camera app › point at the code › tap the link. The test opens on the phone and this screen follows it.' : 'Opens the test in Safari, over Wi-Fi or mobile data.')}</span>
        {!hub.online && <span className="bad">This hub is offline right now, so a scanned iPhone can’t link.</span>}
      </div>
    </div>
  );
}

function Light({ ok, text, sub }) {
  return <div className="ready-line"><span className={'ready-dot ' + (ok === true ? 'ok' : ok === false ? 'bad' : 'meh')} /><span><b>{text}</b> <span className="muted">{sub}</span></span></div>;
}

function Waiting({ phones, error, dropped, onDiscard }) {
  const hub = useHub();
  const ip = hub && hub.iphone;
  const asking = phones.find((p) => p.state === 'unauthorized');
  const iphoneLight = !ip ? [null, 'checking…'] : !ip.tools ? [false, 'needs the newest Hub download'] : ip.driver === false ? [false, `Apple’s iPhone driver isn’t answering${ip.error ? ` (${ip.error})` : ''}. Try installing iTunes from apple.com, then restart the hub.`] : [true, 'ready'];
  return (
    <div className="phone-waiting">
      {dropped.map((d) => (
        <div key={d.serial} className="dropped" role="status">
          <Mark st="warn" size={28} />
          <div className="dropped-text"><b>{d.name} disconnected at step {d.step} of {d.total}</b><span>Plug it back in, or scan again: it carries on from there by itself. Answers are kept for 30 minutes.</span></div>
          <button type="button" className="btn" onClick={() => onDiscard(d.serial)}>START AGAIN</button>
        </div>
      ))}
      <div className="phone-ways">
        <div className="phone-way">
          <span className="side-label" style={{ paddingTop: 0 }}>PLUG IT IN</span>
          <b className="phone-way-title">Any phone, USB cable</b>
          <span className="muted">The hub reads the exact model, storage, IMEI and battery.</span>
          <div className="ready-lines">
            <Light ok={error ? false : true} text="Android" sub={error ? 'the phone tools didn’t start' : 'ready'} />
            <Light ok={iphoneLight[0]} text="iPhone" sub={iphoneLight[1]} />
          </div>
        </div>
        <IphoneJoin />
      </div>
      <div className="phone-wait" role="status">
        <span className="dot wait" />
        <span>{asking ? `${asking.kind === 'ios' ? 'iPhone' : 'Phone'} plugged in: tap ${asking.kind === 'ios' ? 'Trust' : 'Allow'} on it${asking.trust === 'passcode' ? ', then type its passcode' : ''}.`
          : 'Waiting for a phone… plug one in or scan the code. If the phone asks to Allow or Trust this PC, tap yes.'}</span>
      </div>
    </div>
  );
}

export default function PhoneConnect({ phones, phone, error, history, setModel, model, dropped = [], onDiscard = () => {} }) {
  const ready = phone && phone.state === 'device' && phone.details;
  if (!ready) return <Waiting phones={phones} error={error} dropped={dropped} onDiscard={onDiscard} />;
  const d = phone.details;
  const ios = phone.kind === 'ios';
  const locked = d.locks && d.locks.length > 0;
  const bits = ios
    ? [d.model && d.usb ? d.model : '', d.ios ? `iOS ${d.ios}` : '', d.imei ? `IMEI ${d.imei}` : '', d.battery && d.battery.healthPct != null ? `battery ${d.battery.healthPct}%${d.battery.cycles ? `, ${d.battery.cycles} cycles` : ''}` : '', d.findMy === false ? 'Find My off' : '']
    : [d.model, d.android ? `Android ${d.android}` : '', d.imei ? `IMEI ${d.imei}` : 'IMEI: dial *#06#', d.battery ? `battery ${d.battery.health}${d.battery.cycles ? `, ${d.battery.cycles} cycles` : ''}` : '', locked ? '' : 'no account locks'];
  return (
    <div className="phone-found">
      <div className="found-line">
        <Mark st={locked ? 'warn' : 'pass'} size={32} />
        <div className="found-text">
          <b>{ios && !d.usb ? (model || 'iPhone') : [d.brand && !String(d.name).startsWith(d.brand) ? d.brand : '', d.name, d.storage, d.ram].filter(Boolean).join(' · ')}</b>
          <span>{bits.filter(Boolean).join(' · ')}</span>
        </div>
      </div>
      {locked && (
        <div className="warn">
          <b>A LOCK IS ON · DON’T TEST IT YET</b>
          {d.locks.map((l) => <span key={l.id}>{l.title}{l.detail ? `: ${l.detail}` : ''}</span>)}
          <span>The customer signs out / turns it off on the phone. The hub re-checks by itself.</span>
        </div>
      )}
      {ios && !d.usb && <IphonePick phone={phone} model={model} setModel={setModel} />}
      {ios && !phone.opened ? (
        <IphoneJoin serial={phone.serial} />
      ) : (
        <div className="phone-open-note">
          <span className="side-label" style={{ paddingTop: 0 }}>THE TEST IS OPEN ON THE PHONE</span>
          <b>Press START on the phone, or here</b>
        </div>
      )}
      {history && history.length > 0 && (
        <div className="phone-history">
          <span className="side-label" style={{ paddingTop: 0 }}>THIS PHONE BEFORE</span>
          {history.slice(0, 3).map((r) => (
            <div key={r.id} className="phone-history-row">
              <Mark st={r.verdict === 'PASS' ? 'pass' : r.verdict === 'FAIL' ? 'fail' : 'todo'} size={16} />
              <span>{new Date(r.finishedAt || r.savedAt).toLocaleDateString('en-GB')} · {r.verdict} · {r.tester || 'unknown tester'}{r.testOrder ? ' · ' + r.testOrder : ''}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Linked by QR only (no cable): Safari can't say the exact model or storage, so the tester picks
function IphonePick({ phone, model, setModel }) {
  const d = phone.details;
  const options = String(d.name || '').replace(/^iPhone /, '').split(' / ').map((n) => (n.startsWith('iPhone') ? n : 'iPhone ' + n));
  const storage = (String(model || '').match(/\b(64|128|256|512)GB|\b1TB/) || [])[0] || '';
  const name = String(model || '').replace(/\s*\b(64|128|256|512)GB|\s*\b1TB/, '').trim();
  const pick = (n, st) => {
    setModel([n, st].filter(Boolean).join(' '));
    bridge.phoneAction(phone.serial, 'edit', { name: n, storage: st });
  };
  return (
    <div className="iphone-pick">
      <span className="side-label" style={{ paddingTop: 0 }}>WHICH MODEL? <small>Settings › General › About</small></span>
      <div className="chip-row">{options.map((n) => <button key={n} type="button" className={'chip button' + (name === n ? ' on' : '')} onClick={() => pick(n, storage)}>{n.toUpperCase()}</button>)}</div>
      <div className="chip-row">{['64GB', '128GB', '256GB', '512GB', '1TB'].map((g) => <button key={g} type="button" className={'chip button' + (storage === g ? ' on' : '')} onClick={() => pick(name || options[0], g)}>{g}</button>)}</div>
    </div>
  );
}
