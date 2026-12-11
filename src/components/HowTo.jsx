import CheckIcon from './CheckIcon.jsx';
import { cexTitle } from '../lib/autoChecks.js';

// Steps checked by hand: a short numbered how-to beside the check's icon, so the screen
// is never just a title. Uses check.steps if written, otherwise the "how" line split into sentences.
export function stepsFor(check) {
  if (check.steps) return check.steps;
  const parts = String(check.how || '').split(/(?<=\.)\s+(?=[A-Z])/).map((s) => s.trim()).filter(Boolean);
  return parts.length ? parts : [check.title];
}

export default function HowTo({ check, icon }) {
  const steps = stepsFor(check);
  return (
    <div className="howto">
      <span className="howto-icon" aria-hidden="true">{icon || <CheckIcon check={check} size={44} />}</span>
      {steps.length > 1 ? <ol>{steps.map((s, i) => <li key={i}>{s}</li>)}</ol> : <p>{steps[0]}</p>}
    </div>
  );
}

// Spec check: the machine's parts in a tidy table (and the test order's, when there is one)
const LABELS = [
  ['Processor', /^(i[3579]|core|ryzen|m[1-9]\b|m[1-9] |xeon|celeron|pentium|athlon|snapdragon|ultra)/i],
  ['Memory', /(ram|ddr)/i],
  ['Storage', /(ssd|hdd|emmc)/i],
  ['Graphics', /(gtx|rtx|radeon|arc |quadro|mx\d)/i],
  ['Screen', /("|hz)/i],
  ['System', /^(w1[01]|macos|chrome)/i]
];
export function SpecTable({ info, deviceType }) {
  const title = info ? cexTitle(info, deviceType) : '';
  if (!title) return null;
  const parts = title.split('/');
  const rows = parts.map((p, i) => [i === 0 ? 'Model' : (LABELS.find(([, re]) => re.test(p)) || ['Other'])[0], p]);
  return (
    <div className="spec-table">
      <div className="spec-head"><span>READ FROM THIS MACHINE</span></div>
      {rows.map(([k, v], i) => (
        <div key={i} className="spec-row"><span className="spec-k">{k}</span><b>{v}</b></div>
      ))}
    </div>
  );
}
