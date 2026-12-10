import { useState } from 'react';
import { IphoneJoin } from './PhoneConnect.jsx';

// Hub, testing a phone: which phone, is it live, add another, or end this test
export default function PhoneBar({ phone, onEnd }) {
  const [adding, setAdding] = useState(false);
  const d = phone.details || {};
  const live = phone.kind === 'ios' ? phone.online !== false : true;
  return (
    <>
      <div className="phone-bar">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></svg>
        <b>{[d.name, d.storage].filter(Boolean).join(' ') || 'Phone'}</b>
        <span className={'phone-bar-live ' + (live ? 'on' : 'off')}><i />{live ? 'LIVE ON THE PHONE' : 'WAITING FOR THE PHONE'}</span>
        <span style={{ flex: 1 }} />
        <button type="button" className="btn small" onClick={() => setAdding(true)}>+ LINK ANOTHER PHONE</button>
        <button type="button" className="btn small" onClick={onEnd}>✕ END TEST</button>
      </div>
      {adding && (
        <div className="modal-wrap" role="dialog" aria-label="Link another phone" onClick={(e) => { if (e.target === e.currentTarget) setAdding(false); }}>
          <div className="modal-card">
            <IphoneJoin title="Link another phone" sub="Plug it in (any phone), or scan this with an iPhone. It gets its own tab, and this test keeps its answers." />
            <button type="button" className="btn" onClick={() => setAdding(false)}>CLOSE</button>
          </div>
        </div>
      )}
    </>
  );
}
