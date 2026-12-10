import { useEffect, useState } from 'react';
import { Mark } from './HubPanel.jsx';
import QrCode from './QrCode.jsx';
import { bridge } from '../lib/bridge.js';

// iPhones: scan the QR with the camera, Safari opens the test and links with the hub's code
function IphoneJoin({ compact, serial, title }) {
  const [hub, setHub] = useState(null);
  useEffect(() => { bridge.hubInfo().then(setHub); return bridge.onHubInfo(setHub); }, []);
  if (!hub || !hub.phoneUrl) return null;
  const noDriver = hub.iphone && hub.iphone.tools && hub.iphone.driver === false;
  return (
    <div className={'iphone-join' + (compact ? ' compact' : '')}>
      <QrCode text={serial ? `${hub.phoneUrl}&s=${serial}` : hub.phoneUrl} size={compact ? 112 : 160} label="QR code for the iPhone test" />
      <div className="phone-wait-text">
        <b>{title || (compact ? 'Adding an iPhone?' : 'iPhone: plug it in, then scan this with its camera')}</b>
        <span>{serial ? 'Tap the link that pops up: Safari opens the test for this iPhone. Allow the camera and microphone when it asks.' : 'Plugged into this PC, the hub reads its exact model, storage, IMEI and battery (tap Trust on the iPhone). Then scan: Safari opens the test. Wi-Fi or mobile data, either is fine.'}</span>
        {noDriver && !serial && <span className="bad">For the details over USB, install the free “Apple Devices” app from the Microsoft Store on this PC (once). The test still works by QR without it.</span>}
        {!hub.online && <span className="bad">This hub is offline right now, so iPhones can’t link.</span>}
      </div>
    </div>
  );
}

// Hub start screen with "Phone / tablet" picked: plug it in -> tap Allow -> phone found
// (name, details, locks, battery), then START. Also offers to carry on if the same phone
// was unplugged part-way through.
export default function PhoneConnect({ phones, phone, error, resume, onResume, onFresh, history, setModel, model }) {
  if (error && !phones.length) return <div className="warn"><b>PHONE TOOLS</b><span>{error}</span></div>;
  if (!phones.length) {
    return (
      <div className="phone-ways">
        <div className="phone-wait">
          <span className="dot wait" />
          <div className="phone-wait-text">
            <b>Android: plug it in with a USB cable</b>
            <span>Turn on USB debugging first: Settings › About phone › tap Build number 7 times, then Settings › Developer options › USB debugging.</span>
          </div>
        </div>
        <IphoneJoin />
      </div>
    );
  }
  if (phone && phone.kind === 'ios' && phone.details) return <IphoneFound phone={phone} model={model} setModel={setModel} resume={resume} onResume={onResume} onFresh={onFresh} />;
  if (phone && phone.kind === 'ios' && phone.state === 'unauthorized') {
    return (
      <div className="phone-wait">
        <span className="dot wait" />
        <div className="phone-wait-text">
          <b>{phone.trust === 'passcode' ? 'Type the iPhone’s passcode' : 'Tap Trust on the iPhone'}</b>
          <span>{phone.trust === 'passcode' ? 'Unlock it and type the passcode to finish trusting this PC.' : 'It asks “Trust This Computer?”. Unlock it first if nothing shows, tap Trust, then type its passcode.'}</span>
        </div>
      </div>
    );
  }
  if (phone && phone.state === 'unauthorized') {
    return (
      <div className="phone-wait">
        <span className="dot wait" />
        <div className="phone-wait-text">
          <b>Tap Allow on the phone</b>
          <span>It asks “Allow USB debugging?”. Tick <b>Always allow from this computer</b>, then tap <b>Allow</b>. No pop-up? Unplug it and plug it back in with the phone unlocked.</span>
        </div>
      </div>
    );
  }
  if (!phone || !phone.details) {
    return <div className="phone-wait"><span className="dot wait" /><div className="phone-wait-text"><b>Reading the phone…</b><span>{phone && phone.usbModel ? phone.usbModel : ''}</span></div></div>;
  }
  const d = phone.details;
  const locked = d.locks && d.locks.length > 0;
  const tile = (label, big, small, st) => (
    <div className={'phone-tile ' + st}>
      <span className="phone-tile-label">{label}</span>
      <span className="phone-tile-big">{big}</span>
      <span className="phone-tile-small">{small}</span>
    </div>
  );
  const auto = [d.features.wifi && 'Wi-Fi', d.features.bluetooth && 'Bluetooth', d.features.gps && 'GPS', d.features.nfc && 'NFC', 'Charging port', d.sim && 'SIM'].filter(Boolean);
  return (
    <div className="phone-found">
      {resume && (
        <div className="phone-resume">
          <div className="phone-resume-text">
            <b>WELCOME BACK · SAME PHONE</b>
            <span>It was unplugged during step {resume.step} of {resume.total}. Everything already answered is kept.</span>
          </div>
          <button type="button" className="btn primary" onClick={onResume}>CARRY ON FROM STEP {resume.step}</button>
          <button type="button" className="btn" onClick={onFresh}>START AGAIN</button>
        </div>
      )}
      <div className="detected">
        <span className="dot" />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="detected-name">{[d.brand, d.name, d.storage].filter(Boolean).join(' ')}{d.sim ? '' : ''}</span>
          <span className="detected-sub">{d.model} · Android {d.android}{d.imei ? ' · IMEI ' + d.imei : ' · IMEI: dial *#06# on the phone'}</span>
        </div>
        <span className="detected-tag">PHONE FOUND</span>
      </div>
      <div className="phone-tiles">
        {tile('LOCKS', locked ? `${d.locks.length} ON` : 'ALL CLEAR', locked ? d.locks.map((l) => l.title).join(' · ') : 'Google, Samsung, MDM, root, bootloader', locked ? 'bad' : 'ok')}
        {tile('PARTS', d.parts ? (d.parts.ok ? 'ALL GENUINE' : 'REPLACED') : 'NOT REPORTED', d.parts ? d.parts.detail : 'Android doesn’t report this over USB', d.parts ? (d.parts.ok ? 'ok' : 'bad') : 'meh')}
        {tile('BATTERY', `${d.battery.health.toUpperCase()}`, [d.battery.level + '% charged', d.battery.cycles ? d.battery.cycles + ' cycles' : null].filter(Boolean).join(' · '), d.battery.health === 'Good' ? 'ok' : d.battery.health === 'Unknown' ? 'meh' : 'bad')}
        {tile('AUTO CHECKS', `${auto.length}/${auto.length}`, auto.join(', '), 'ok')}
      </div>
      {locked && (
        <div className="warn">
          <b>A LOCK IS ON · DON’T TEST IT YET</b>
          {d.locks.map((l) => <span key={l.id}>{l.title}{l.detail ? `: ${l.detail}` : ''}</span>)}
          <span>Show the customer: they sign out on the phone (Settings › Accounts). The hub re-checks by itself.</span>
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
      <IphoneJoin compact />
    </div>
  );
}

// An iPhone linked over the internet: Safari can't say the exact model or storage, so the tester picks
function IphoneFound({ phone, model, setModel, resume, onResume, onFresh }) {
  const d = phone.details;
  const usb = !!d.usb;
  const options = String(d.name || '').replace(/^iPhone /, '').split(' / ').map((n) => (n.startsWith('iPhone') ? n : 'iPhone ' + n));
  const storage = (String(model || '').match(/\b(64|128|256|512)GB|\b1TB/) || [])[0] || '';
  const name = String(model || '').replace(/\s*\b(64|128|256|512)GB|\s*\b1TB/, '').trim();
  const pick = (n, st) => {
    const m = [n, st].filter(Boolean).join(' ');
    setModel(m);
    bridge.phoneAction(phone.serial, 'edit', { name: n, storage: st });
  };
  const tile = (label, big, small, st) => (
    <div className={'phone-tile ' + st}>
      <span className="phone-tile-label">{label}</span>
      <span className="phone-tile-big">{big}</span>
      <span className="phone-tile-small">{small}</span>
    </div>
  );
  return (
    <div className="phone-found">
      {resume && (
        <div className="phone-resume">
          <div className="phone-resume-text"><b>WELCOME BACK · SAME IPHONE</b><span>It dropped out during step {resume.step} of {resume.total}. Everything already answered is kept.</span></div>
          <button type="button" className="btn primary" onClick={onResume}>CARRY ON FROM STEP {resume.step}</button>
          <button type="button" className="btn" onClick={onFresh}>START AGAIN</button>
        </div>
      )}
      <div className="detected">
        <span className="dot" />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="detected-name">{usb ? [d.name, d.storage].filter(Boolean).join(' ') : model || 'iPhone'}</span>
          <span className="detected-sub">{usb
            ? [d.model, d.ios ? `iOS ${d.ios}` : '', d.imei ? `IMEI ${d.imei}` : '', d.hwSerial ? `Serial ${d.hwSerial}` : ''].filter(Boolean).join(' · ')
            : `${d.ios ? `iOS ${d.ios} · ` : ''}linked with the hub code${phone.online ? '' : ' · not answering: is Safari still open?'}`}</span>
        </div>
        <span className="detected-tag">{usb ? 'IPHONE FOUND' : 'IPHONE LINKED'}</span>
      </div>
      {usb && !phone.opened && <IphoneJoin serial={phone.serial} title="Now scan this with the iPhone’s camera" />}
      {!usb && <div className="iphone-pick">
        <span className="side-label" style={{ paddingTop: 0 }}>WHICH MODEL? <small>Settings › General › About</small></span>
        <div className="chip-row">
          {options.map((n) => <button key={n} type="button" className={'chip button' + (name === n ? ' on' : '')} onClick={() => pick(n, storage)}>{n.toUpperCase()}</button>)}
        </div>
        <div className="chip-row">
          {['64GB', '128GB', '256GB', '512GB', '1TB'].map((g) => <button key={g} type="button" className={'chip button' + (storage === g ? ' on' : '')} onClick={() => pick(name || options[0], g)}>{g}</button>)}
        </div>
      </div>}
      <div className="phone-tiles">
        {usb && d.findMy != null
          ? tile('FIND MY', d.findMy ? 'ON · LOCKED' : 'OFF', d.findMy ? 'The customer turns it off before it’s sold' : 'No Activation Lock', d.findMy ? 'bad' : 'ok')
          : tile('LOCKS', 'CHECK BY HAND', 'Find My and Apple Account: ticked off on the result page', 'meh')}
        {tile('PARTS', 'ON THE PHONE', 'Settings › General › About › Parts and Service History', 'meh')}
        {usb && d.battery && d.battery.healthPct != null
          ? tile('BATTERY', `${d.battery.healthPct}%`, [d.battery.health === 'Good' ? 'Good' : 'Needs service', d.battery.cycles ? d.battery.cycles + ' cycles' : null, d.battery.level ? d.battery.level + '% charged' : null].filter(Boolean).join(' · '), d.battery.health === 'Good' ? 'ok' : 'bad')
          : tile('BATTERY', 'ON THE PHONE', 'Settings › Battery › Battery Health', 'meh')}
        {tile('TEST PAGE', phone.opened ? (phone.online ? 'LIVE' : 'WAITING') : 'NOT OPEN', phone.opened ? 'Over the internet, locked with the hub code' : 'Scan the QR code above with the iPhone', phone.opened && phone.online ? 'ok' : 'meh')}
      </div>
    </div>
  );
}
