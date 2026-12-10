import { askConfirm } from '../components/Confirm.jsx';
import { useState } from 'react';
import { bridge } from '../lib/bridge.js';

// The very last step: wipe the machine so it's ready for sale.
export default function Reset({ onBack, onStarted, resetAt, onNew, reportText, isMac }) {
  const [error, setError] = useState('');
  const [recovery, setRecovery] = useState(null); // null | { silicon }

  const start = async () => {
    if (!(await askConfirm('This will wipe EVERYTHING on this machine and reinstall the system. Carry on?', { ok: 'WIPE IT', danger: true }))) return;
    setError('');
    const t = Date.now();
    onStarted(t);
    const stamp = new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    await bridge.saveReport('LAST-RESET_' + new Date(t).toISOString().slice(0, 16).replace(/[T:]/g, '-'), reportText + `\nFactory reset started ${stamp}`);
    const res = await bridge.factoryReset();
    if (res && res.recovery) setRecovery({ silicon: !!res.silicon });
    if (!res || !res.ok) setError((res && res.error) || 'Couldn’t open the reset screen. Start it from Settings instead.');
  };

  // Macs without Erase Assistant (or when it misbehaves): the Recovery way
  const recoverySteps = !isMac ? null : [
    'Shut the Mac down.',
    'Apple chip: hold the power button until “Loading startup options”, pick Options, Continue. Intel: turn it on holding Cmd + R (or Option + Cmd + R for Internet Recovery).',
    'Apple chip: from the menu bar choose Recovery Assistant → Erase Mac and follow it through.',
    'Intel: open Disk Utility → View → Show All Devices. Select the top drive, Erase it as APFS (GUID Partition Map). Quit Disk Utility.',
    'Choose Reinstall macOS and let it finish. It should end on the “Hello” setup screen.'
  ];
  const steps = isMac
    ? ['Erase Assistant opens. Follow it through and choose to erase all content and settings.', 'It restarts to the "Hello" setup screen when it’s done.']
    : ['The "Reset this PC" screen opens. Choose Remove everything, then Local reinstall.', 'Pick Clean the drive if it asks (slower, but nothing can be recovered).', 'Take the USB stick out once the reset is under way.'];

  return (
    <main className="runner">
      <div className="card">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span className="eyebrow">Last step</span>
          <h1 className="card-title">Factory reset</h1>
          <p className="card-how">Everything’s been checked. Wipe the machine so it’s ready for sale.</p>
        </div>

        <div className="tool" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span>✓ Test report saved to the USB stick (reports folder)</span>
          {steps.map((s, i) => <span key={i} className="muted">{i + 1}. {s}</span>)}
          <span className="muted">Verify data deleted: it should boot to the first-time setup screen. That’s your confirmation.</span>
        </div>

        {error && <div className="warn">{error}</div>}

        {isMac && (
          <details className="tool" open={!!recovery} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <summary style={{ cursor: 'pointer', fontWeight: 800 }}>Reset from Recovery instead (Cmd + R / Internet Recovery)</summary>
            {recoverySteps
              .filter((s) => !recovery || !(recovery.silicon ? /^Intel:/ : /^Apple chip: from/).test(s))
              .map((s, i) => <span key={i} className="muted" style={{ display: 'block', marginTop: 8 }}>{i + 1}. {s}</span>)}
          </details>
        )}

        <div className="answer">
          <button type="button" className="a-fail" onClick={onBack}>← BACK</button>
          <button type="button" className="a-pass" onClick={start} style={{ background: 'var(--red)', borderColor: 'var(--red)' }}>
            {resetAt ? 'OPEN RESET AGAIN' : 'START FACTORY RESET'}
          </button>
        </div>
        {resetAt && <button type="button" className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={onNew}>Done. Start the next test ▶</button>}
      </div>
    </main>
  );
}
