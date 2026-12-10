import { useEffect, useRef, useState } from 'react';

// In-app "are you sure?" box. Replaces window.confirm(), which on Windows can leave
// the app unable to take typing afterwards (the boxes look fine but ignore the keyboard).
let show = null;
export function askConfirm(message, { ok = 'YES', cancel = 'CANCEL', danger = false } = {}) {
  if (!show) return Promise.resolve(true);
  return new Promise((resolve) => show({ message, ok, cancel, danger, resolve }));
}

export function ConfirmHost() {
  const [req, setReq] = useState(null);
  const okRef = useRef(null);
  useEffect(() => { show = setReq; return () => { show = null; }; }, []);
  useEffect(() => {
    if (!req) return undefined;
    if (okRef.current) okRef.current.focus();
    const onKey = (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); done(false); }
      if (e.key === 'Enter') { e.preventDefault(); done(true); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [req]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = (v) => { if (req) req.resolve(v); setReq(null); };
  if (!req) return null;
  return (
    <div className="confirm-back" role="dialog" aria-modal="true" onMouseDown={(e) => { if (e.target === e.currentTarget) done(false); }}>
      <div className="confirm-box">
        <p>{req.message}</p>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn" onClick={() => done(false)}>{req.cancel}</button>
          <button ref={okRef} type="button" className={'btn ' + (req.danger ? 'danger' : 'primary')} onClick={() => done(true)}>{req.ok}</button>
        </div>
      </div>
    </div>
  );
}
