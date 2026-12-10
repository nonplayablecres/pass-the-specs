import { useEffect, useState } from 'react';
import { bridge } from '../lib/bridge.js';
import { Mark } from './HubPanel.jsx';

// Phone result page: what has to be true before it goes on sale. The account / Google lock are
// re-checked over USB; USB debugging can be turned off from here (the last thing, as the hub loses
// the phone straight after); the factory reset is done on the phone after the label is printed.
export default function PhoneBeforeSale({ phone }) {
  const serial = phone && phone.serial;
  const [locks, setLocks] = useState(phone && phone.details ? phone.details.locks : null);
  const [checking, setChecking] = useState(false);
  const [devOff, setDevOff] = useState(false);
  const recheck = async () => {
    if (!serial) return;
    setChecking(true);
    const r = await bridge.phoneAction(serial, 'locks');
    if (r && r.ok) setLocks(r.details.locks);
    setChecking(false);
  };
  useEffect(() => { recheck(); }, [serial]); // eslint-disable-line react-hooks/exhaustive-deps
  const accountsOff = locks && !locks.some((l) => l.id === 'google' || l.id === 'samsung');
  const others = locks ? locks.filter((l) => l.id !== 'google' && l.id !== 'samsung') : [];
  const row = (st, text, sub) => (
    <div className="sale-row"><Mark st={st} size={20} /><span className="name">{text}</span><span className={'sub sub-' + st}>{sub}</span></div>
  );
  return (
    <div className="sale-panel">
      <span className="side-label" style={{ paddingTop: 0, color: '#f59e0b' }}>BEFORE IT’S SOLD</span>
      {row(locks == null ? 'now' : accountsOff ? 'pass' : 'fail', 'Customer’s accounts signed out (Google lock off)', !serial ? 'phone unplugged' : locks == null ? 'checking…' : accountsOff ? 're-checked just now' : 'still signed in: they sign out on the phone')}
      {others.map((l) => row('fail', l.title, l.detail || ''))}
      {row(devOff ? 'pass' : 'warn', 'USB debugging off', devOff ? 'done' : 'button below, last thing')}
      {row('warn', 'Factory reset', 'on the phone, after the label')}
      <div className="tool-row">
        <button type="button" className="btn" disabled={!serial || checking} onClick={recheck}>{checking ? 'CHECKING…' : '↻ RE-CHECK ACCOUNTS'}</button>
        <button type="button" className="btn" disabled={!serial || devOff} onClick={async () => { await bridge.phoneAction(serial, 'devOff'); setDevOff(true); }}>TURN OFF USB DEBUGGING</button>
      </div>
    </div>
  );
}
