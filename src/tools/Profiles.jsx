import { useState } from 'react';
import { bridge } from '../lib/bridge.js';

// Mac remote management: the three checks from the CeX email, in one go.
//   profiles status -type enrollment · sudo profiles list · sudo profiles show -type enrollment
const ROWS = [
  ['profiles status -type enrollment', 'Enrolled in management'],
  ['sudo profiles list', 'Configuration profiles installed'],
  ['sudo profiles show -type enrollment', 'Registered to a company (Device Enrollment)']
];

export default function Profiles({ report }) {
  const [state, setState] = useState(null); // null | 'running' | result
  if (!bridge.hasMacProfiles) {
    return <div className="tool"><span className="muted" style={{ fontSize: 14 }}>The full check needs the newest Mac app. Run the three commands from the email in Terminal for now.</span></div>;
  }

  const run = async () => {
    setState('running');
    const res = await bridge.macProfiles();
    setState(res);
    if (!res.ok) return;
    const bad = [];
    if (res.enrolledDep) bad.push('Enrolled via DEP');
    if (res.mdm) bad.push('MDM enrolled');
    if (res.profiles.length) bad.push('Profiles: ' + res.profiles.join(', '));
    if (res.depConfig) bad.push('Registered to ' + (res.org || 'a company') + ' (Device Enrollment)');
    if (bad.length) report('fail', bad.join(' · '));
    else if (res.showChecked) report('pass', 'Full profile check clear: not enrolled, no profiles, not registered to a company');
  };

  const res = state && state !== 'running' ? state : null;
  const verdicts = res && res.ok ? [
    res.enrolledDep || res.mdm ? { bad: true, text: [res.enrolledDep && 'Enrolled via DEP', res.mdm && 'MDM enrolled'].filter(Boolean).join(' · ') } : { text: 'Not enrolled' },
    res.profiles.length ? { bad: true, text: res.profiles.join(', ') } : { text: 'None installed' },
    res.depConfig ? { bad: true, text: 'Registered to ' + (res.org || 'a company') + '. It will ask for management after a wipe.' }
      : res.showChecked ? { text: 'Not registered to any company' } : { warn: true, text: res.showNote || 'Couldn’t check. Try again.' }
  ] : null;

  return (
    <div className="tool" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="list2">
        {ROWS.map(([cmd, label], i) => {
          const v = verdicts && verdicts[i];
          return (
            <div key={cmd}>
              <span style={{ fontWeight: 900, color: !v ? 'var(--muted)' : v.bad ? 'var(--red-text)' : v.warn ? 'var(--amber)' : 'var(--green-text)' }}>{!v ? '○' : v.bad ? '✕' : v.warn ? '!' : '✓'}</span>
              <span>{label}<br /><code className="muted" style={{ fontSize: 12 }}>{cmd}</code></span>
              <span className="v">{v ? v.text : ''}</span>
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" className="btn primary" onClick={run} disabled={state === 'running'}>
          {state === 'running' ? 'CHECKING…' : res ? 'RUN AGAIN' : 'RUN FULL CHECK'}
        </button>
        <span className="muted" style={{ fontSize: 13 }}>
          {state === 'running' ? 'Type the Mac’s password in the box that pops up.' : res && !res.ok ? (res.cancelled ? 'Cancelled. It needs the Mac password to look at every profile.' : res.error) : 'Asks for the Mac’s password once. Read-only: nothing is changed.'}
        </span>
      </div>
    </div>
  );
}
