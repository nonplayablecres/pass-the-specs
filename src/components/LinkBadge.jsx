import { useState } from 'react';
import { bridge } from '../lib/bridge.js';

const LinkIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1" />
  </svg>
);

// Pass the Specs (laptop app): is the hub linked? Bottom of the menu.
export default function LinkBadge({ link }) {
  const [code, setCode] = useState('');
  const [trying, setTrying] = useState(false);
  const [bad, setBad] = useState(false);
  const st = (link && link.status) || 'searching';
  const tryCode = async (e) => {
    e.preventDefault();
    if (!code.trim()) return;
    setTrying(true); setBad(false);
    const r = await bridge.linkCode(code.trim());
    setTrying(false);
    if (!r.ok) setBad(true);
  };
  return (
    <div className="link-badge-wrap">
      <span className={'link-badge ' + st}>
        <LinkIcon />{st === 'linked' ? 'LINKED TO HUB' : st === 'searching' ? 'LOOKING FOR HUB…' : 'HUB NOT FOUND'}
      </span>
      <span className="link-sub">{st === 'linked' ? `${(link.hub && link.hub.name) || 'Hub'} · results go there` : st === 'searching' ? 'On the shop network' : 'Results save to the USB stick instead'}</span>
      {st === 'not-found' && (
        <form className="link-code" onSubmit={tryCode}>
          <input value={code} onChange={(e) => { setCode(e.target.value); setBad(false); }} placeholder="Hub code" aria-label="Hub code" inputMode="numeric" />
          <button type="submit" className="btn" disabled={trying}>{trying ? '…' : 'LINK'}</button>
          {bad && <span className="link-sub bad">Not found. The code is on the hub’s start screen.</span>}
        </form>
      )}
    </div>
  );
}
