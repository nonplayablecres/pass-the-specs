// Hub: more than one phone at once. A tab per phone; each keeps its own answers, so you can
// leave one mid-test, run the next, and come back. START on a phone brings its tab up.
export default function PhoneTabs({ phones, current, sessions, here, onPick }) {
  const label = (p) => {
    const d = p.details || {};
    return d.name ? (d.guess ? 'iPhone' : [d.brand && !String(d.name).startsWith(d.brand) ? d.brand : '', d.name].filter(Boolean).join(' ')) : p.usbModel || (p.kind === 'ios' ? 'iPhone' : 'Phone');
  };
  const status = (p) => {
    if (p.serial === current) {
      if (here.screen === 'run') return { text: `testing · ${Math.min(here.done + 1, here.total)}/${here.total}`, st: 'now' };
      if (here.screen === 'result') return { text: 'finished', st: 'pass' };
      return { text: 'ready to start', st: 'ready' };
    }
    if (p.state === 'unauthorized') return { text: 'tap Allow on it', st: 'wait' };
    if (!p.details) return { text: 'reading…', st: 'wait' };
    if (p.kind === 'ios' && !p.online) return { text: 'not answering', st: 'wait' };
    const s = sessions[p.serial];
    if (s && s.screen === 'result') return { text: 'finished', st: 'pass' };
    if (s) return { text: `paused · ${Math.min(s.step, s.total)}/${s.total}`, st: 'paused' };
    return { text: 'waiting', st: 'ready' };
  };
  return (
    <nav className="phone-tabs" aria-label="Phones">
      <span className="phone-tabs-label">PHONES · {phones.length}</span>
      {phones.map((p) => {
        const st = status(p);
        return (
          <button key={p.serial} type="button" className={'phone-tab ' + st.st + (p.serial === current ? ' on' : '')} aria-current={p.serial === current ? 'true' : undefined} onClick={() => onPick(p.serial)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></svg>
            <span className="phone-tab-text"><b>{label(p)}</b><small><i className="phone-tab-dot" />{st.text}</small></span>
          </button>
        );
      })}
    </nav>
  );
}
