import { DEVICE_TYPES, HUB_GROUPS, checksFor, groupOf } from '../data/checklists.js';
import { SETTINGS, isIMac, macColoursFor, parseListing } from '../lib/autoChecks.js';
import Battery from '../components/Battery.jsx';
import CheckIcon from '../components/CheckIcon.jsx';
import { Lockup } from '../components/Logo.jsx';
import HubPanel from '../components/HubPanel.jsx';
import LinkBadge from '../components/LinkBadge.jsx';
import Results from './Results.jsx';
import PhoneConnect from '../components/PhoneConnect.jsx';

const MODEL_HINT = {
  monitor: 'Found automatically when you run the screen tests, or type it',
  drive: 'Found automatically when you pick the drive, or type it',
  midi: 'Found automatically when it’s plugged in, or type it (e.g. Pioneer DDJ-400)',
  gpu: 'Found automatically from the card, or type it (e.g. RTX 3070)',
  headphones: 'e.g. Sony WH-1000XM4',
  microphone: 'e.g. Blue Yeti',
  keyboard: 'e.g. Logitech G915',
  mouse: 'e.g. Logitech G502',
  controller: 'e.g. DualSense',
  speakers: 'e.g. JBL Flip 6',
  webcam: 'e.g. Logitech C920 or Elgato HD60 S',
  tablet: 'e.g. Wacom Intuos S',
  usbhub: 'Found automatically when it’s plugged in, or type it (e.g. Dell WD19)'
};

export default function Start({ phoneTabs = null, dropped = [], onDiscard = () => {}, phoneRows = [], phones = [], phone = null, phoneError = '', resume = null, onResume, onFresh, history = [], kind = 'both', machineLabel = '', page = 'start', onPage = () => {}, link, copy, colour, setColour, scan, detectedType, title, specDiff, device, setDevice, model, setModel, listing, setListing, boxId, setBoxId, counts, onStart, autoRows = [], version, update, onRescan, onReload }) {
  const parsed = parseListing(listing);
  const info = scan.info;
  const current = DEVICE_TYPES.find((d) => d.id === device);
  const isComputer = current && current.list === 'computer';

  // MacBooks: CeX colour codes. Apple-silicon iMacs: colour names. Intel iMacs: no colour.
  const imac = isIMac(info);
  const silicon = info && /\bm[1-9]\b|apple/i.test(String(info.cpu || ''));
  const colours = !info || info.platform !== 'mac' ? [] : imac ? (silicon ? SETTINGS.imacColours.map((n) => [n, n]) : []) : macColoursFor(info);
  const autoDone = autoRows.filter((r) => r.status === 'pass').length;
  const autoBad = autoRows.filter((r) => r.status === 'fail').length;
  const showAside = isComputer && info && autoRows.length > 0;

  return (
    <div className="home">
      <nav className="home-nav" aria-label="Main">
        <span className="home-logo"><Lockup />{kind !== 'both' && <span className="app-kind">{kind === 'hub' ? 'HUB' : 'THIS MACHINE ONLY'}</span>}</span>
        <div className="home-links">
          <button type="button" className={'home-link' + (page === 'start' ? ' on' : '')} aria-current={page === 'start' ? 'page' : undefined} onClick={() => onPage('start')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg>
            New test
          </button>
          {kind === 'hub' && (
            <button type="button" className={'home-link' + (page === 'results' ? ' on' : '')} aria-current={page === 'results' ? 'page' : undefined} onClick={() => onPage('results')}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true"><path d="M6 3h9l3 3v15H6zM9 12l2 2 4-4" /></svg>
              Reports
            </button>
          )}
          {isComputer && (
            <button type="button" className="home-link" onClick={onRescan} disabled={scan.loading}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true"><path d="M20 12a8 8 0 11-2.3-5.6M20 4v5h-5" /></svg>
              {scan.loading ? 'Scanning…' : 'Re-scan'}
            </button>
          )}
        </div>
        {kind === 'machine' && <LinkBadge link={link} />}
        <div className="home-status">
          {update && update.status === 'ready'
            ? <button type="button" className="link-btn" onClick={onReload}>● UPDATE V{update.version} READY · LOAD</button>
            : <span style={{ color: 'var(--green-text)' }}>● UP TO DATE</span>}
          <span className="pixel">V{version}</span>
        </div>
      </nav>

    {page === 'results' ? <Results copy={copy} /> : (
    <main className="home-main">
      <div className="home-content">
      <div className="start-inner">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="eyebrow">{kind === 'hub' ? 'Hub · main PC' : kind === 'machine' ? 'This machine · detected automatically' : 'Ready'}</span>
          <h1 className="title-xl">{kind === 'hub' ? 'Plug it in' : kind === 'machine' ? (machineLabel || (scan.loading ? 'Scanning…' : 'This machine')) : 'New test'}</h1>
          {kind === 'hub' && <p className="start-sub">Most things open their test when plugged in. Drives and the rest: pick it.</p>}
        </div>

        {isComputer && (
          <div className="detected" aria-live="polite">
            <span className={'dot' + (scan.loading ? ' wait' : scan.error ? ' bad' : '')} />
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
              {scan.loading && <span className="detected-name">Scanning this machine…</span>}
              {scan.error && <><span className="detected-name">Couldn’t scan this machine</span><span className="detected-sub">{scan.error}. Every check will be manual.</span></>}
              {info && (
                <>
                  <span className="detected-name" style={{ userSelect: 'text' }}>{title || 'This machine'}</span>
                  <span className="detected-sub">CeX format, built from what’s inside{info.serial ? ' · Serial ' + info.serial : ''}</span>
                </>
              )}
            </div>
            {info && !showAside && <Battery battery={info.battery} />}
            {info && <span className="detected-tag">{scan.mock ? 'EXAMPLE DATA' : 'DETECTED'}</span>}
          </div>
        )}

        {kind === 'hub' && (() => {
          const group = groupOf(device);
          return (
            <>
              <div className="types hub groups" role="group" aria-label="What you're testing">
                {HUB_GROUPS.map((g) => (
                  <button key={g.id} type="button" className="type" aria-pressed={!!group && group.id === g.id}
                    onClick={() => setDevice(g.kinds.includes(device) ? device : g.kinds[0])}>
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true"><path d={g.icon} /></svg>
                    <span className="type-name">{g.name}</span>
                    <small className="type-sub">{g.sub}</small>
                  </button>
                ))}
              </div>
              {group && group.kinds.length > 1 && (
                <div className="which" role="group" aria-label="Which one">
                  <span className="which-label">WHICH ONE?</span>
                  <div className="which-row">
                    {group.kinds.map((k) => { const t = DEVICE_TYPES.find((d) => d.id === k); return (
                      <button key={k} type="button" className={'which-chip' + (device === k ? ' on' : '')} aria-pressed={device === k} onClick={() => setDevice(k)}>{t ? t.name : k}</button>
                    ); })}
                  </div>
                </div>
              )}
            </>
          );
        })()}
        {kind === 'both' && (
        <div className="types" role="group" aria-label="Device type">
          {DEVICE_TYPES.filter((t) => t.ready && !t.hubOnly).map((t) => (
            <button key={t.id} type="button" className="type" aria-pressed={device === t.id}
              disabled={!t.ready || (t.list === 'computer' && detectedType && t.id !== detectedType)}
              title={t.list === 'computer' && detectedType && t.id !== detectedType ? `This machine is a ${detectedType}` : undefined}
              onClick={() => setDevice(t.id)}>
              {!t.ready && <span className="soon">SOON</span>}
              {t.id === detectedType && <span className="soon" style={{ color: device === t.id ? 'var(--green)' : 'var(--green-text)' }}>DETECTED</span>}
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true"><path d={t.icon} /></svg>
              <span>{t.name}</span>
            </button>
          ))}
        </div>
        )}

        {isComputer && (
          <div>
            <label className="field">Listing it’s being bought as (optional)
              <input value={listing} onChange={(e) => setListing(e.target.value)} placeholder="e.g. Dell Latitude 5420/i5-1145G7/16GB Ram/256GB SSD/B" />
              {parsed && (
                <span className="parsed">
                  {parsed.unreadable ? <span className="tag">Couldn’t read a spec from that</span> : (
                    <>
                      {parsed.cpu && <span className="tag">{parsed.cpu}</span>}
                      {parsed.ramGB && <span className="tag">{parsed.ramGB}GB RAM</span>}
                      {parsed.storageGB && <span className="tag">{parsed.storageGB >= 1000 ? parsed.storageGB / 1000 + 'TB' : parsed.storageGB + 'GB'} {parsed.storageType}</span>}
                      {parsed.gpu && <span className="tag">{parsed.gpu}</span>}
                      {parsed.grade && <span className="tag">Grade {parsed.grade}</span>}
                    </>
                  )}
                </span>
              )}
            </label>
          </div>
        )}

        {current && current.id === 'phone' && (
          <>
            {phoneTabs}
            <PhoneConnect phones={phones} phone={phone} error={phoneError} history={history} model={model} setModel={setModel} dropped={dropped} onDiscard={onDiscard} />
          </>
        )}

        {!isComputer && current && current.ready && current.id !== 'phone' && (
          <div>
            <label className="field">Model (optional, for the CeX listing)
              <input value={model} onChange={(e) => setModel(e.target.value)} placeholder={MODEL_HINT[device] || 'e.g. the model name on the box or label'} />
            </label>
          </div>
        )}

        {isComputer && info && info.platform === 'mac' && colours.length > 0 && (
          <div className="field">Colour
            <div className="grades colours">
              {colours.map(([code, name]) => (
                <button key={code} type="button" className={'grade' + (colour === code ? ' on' : '')} aria-pressed={colour === code} onClick={() => setColour(colour === code ? '' : code)}>
                  <span>{name}</span>
                  {code !== name && <span className="pixel">{code}</span>}
                </button>
              ))}
            </div>
          </div>
        )}

        {isComputer && specDiff && (
          <div className="warn" role="status">
            <b>DIFFERENT LISTING</b>
            <span>This machine doesn’t match that listing: {specDiff.differences.join(' · ')}.</span>
            <span>It’s actually <b style={{ userSelect: 'text' }}>{specDiff.actual}</b>. Not a fault, just pick the right listing.</span>
          </div>
        )}

        {!(current && current.id === 'phone' && resume) && (
        <button type="button" className="btn primary big" onClick={onStart} disabled={!current || !current.ready || (isComputer && scan.loading) || (current.id === 'phone' && !(phone && phone.details && !(phone.details.locks || []).length))}>
          <span>{!current ? 'PICK WHAT YOU’RE TESTING' : current.id === 'phone' ? (phone && phone.details ? 'START PHONE TEST' : 'WAITING FOR A PHONE') : `START ${current.name.toUpperCase()} TEST`}</span>
          <span className="pixel">▶</span>
        </button>
        )}

        <span className="count-line">
          {checksFor(device).length ? `${counts.manual} quick checks` : ''}
          {counts.auto ? ` · ${counts.auto} done automatically` : ''}
          {counts.na ? ` · ${counts.na} skipped (not on this device)` : ''}
        </span>
      </div>

      {kind === 'hub' && <HubPanel phoneRows={phoneRows} />}
      {showAside && (
        <aside className="home-aside" aria-label="Scan summary">
          <div className="side-card">
            <div className="side-head">
              <span className="side-title">AUTO CHECKS</span>
              <span className="pixel" style={{ color: autoBad ? 'var(--red-text)' : 'var(--green-text)' }}>{autoDone}<small>/{autoRows.length}</small></span>
            </div>
            <div className="bar big"><div style={{ width: `${Math.round((autoDone / autoRows.length) * 100)}%`, background: autoBad ? 'var(--red)' : 'var(--green)' }} /></div>
            {autoRows.map((r, i) => (
              <div key={r.id} className="side-row">
                <span className="side-check" style={{ color: r.status === 'fail' ? 'var(--red-text)' : r.status === 'diff' ? 'var(--amber)' : 'var(--green-text)' }}><CheckIcon check={r} size={16} /><b>{r.status === 'fail' ? '✕' : r.status === 'diff' ? '!' : '✓'}</b></span><span style={{ flex: 1 }}>{r.title}</span>
              </div>
            ))}
          </div>
          <Battery battery={info.battery} size="big" />
        </aside>
      )}
      </div>
    </main>
    )}
    </div>
  );
}
