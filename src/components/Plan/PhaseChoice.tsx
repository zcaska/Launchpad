import { phases, type Phase } from '../../utils/planning/types';
import { phaseTitle } from '../../utils/planning/phaseClock';

export { phases };

export default function PhaseChoice({ value, onChange, label = 'Phase', name }: {
  value?: Phase;
  onChange: (phase?: Phase) => void;
  label?: string;
  name?: string;
}) {
  return <label className="phase-choice">
    <span>{label}</span>
    <select name={name} value={value ?? ''} onChange={(e) => onChange((e.target.value || undefined) as Phase | undefined)}>
      {!value && <option value="" disabled>Choose phase</option>}
      {phases.map((phase) => <option key={phase} value={phase}>{phaseTitle(phase)}</option>)}
    </select>
  </label>;
}
