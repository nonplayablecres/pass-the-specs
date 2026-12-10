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
  const [bad, setBad] = useState('');
  const st = (link && link.status) || 'searching';
  const viaCode = link && link.hub && link.hub.via === 'code';
  // Typed as K7P49XQ2 or k7p4 9xq2: shown as K7P4-9XQ2
  const tidy = (v) => { const c = v.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8); return c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c; };
  const tryCode = async (e) => {
    e.preventDefault();
    if (!code.trim()) return;
    setTrying(true); setBad('');
    const r = await bridge.linkCode(code.trim());
    setTrying(false);
    if (!r.ok) setBad(r.error || 'Not found. The code is on the hub’s start screen.');
  };
  return (
    <div className="link-badge-wrap">
      <span className={'link-badge ' + st}>
        <LinkIcon />{st === 'linked' ? 'LINKED TO HUB' : st === 'connecting' || trying ? 'LINKING…' : st === 'searching' ? 'LOOKING FOR HUB…' : 'NOT LINKED'}
      </span>
      <span className="link-sub">{st === 'linked' ? `${(link.hub && link.hub.name) || 'Hub'} · ${viaCode ? 'linked with the code' : 'same network'} · results go there` : 'Type the code from the hub’s screen. Until then, results save to the USB stick.'}</span>
      {st !== 'linked' && (
        <form className="link-code" onSubmit={tryCode}>
          <input value={code} onChange={(e) => { setCode(tidy(e.target.value)); setBad(''); }} placeholder="HUB CODE" aria-label="Hub code" autoCapitalize="characters" spellCheck={false} maxLength={9} />
          <button type="submit" className="btn primary" disabled={trying || code.replace('-', '').length < 8}>{trying ? '…' : 'LINK'}</button>
          {bad && <span className="link-sub bad">{bad}</span>}
        </form>
      )}
    </div>
  );
}
