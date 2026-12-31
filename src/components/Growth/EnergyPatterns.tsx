import { useId, useMemo, useState } from 'react';
import { Moon, Sun, SunHorizon } from '@phosphor-icons/react';
import type { EnergyEntry, Phase } from '../../utils/planning/types';
import { EnergyCheckIn } from '../Dashboard/EnergyCheckIn';
import { energyPatterns, sanitizeEnergy } from '../../utils/planning/energy';
import { phaseTitle } from '../../utils/planning/phaseClock';

const phaseIcons = { morning: SunHorizon, noon: Sun, evening: SunHorizon, night: Moon };
const patternLabel = (value?: number) => value === undefined ? 'No clear pattern' : value < 3 ? 'Lower energy' : value > 3 ? 'Higher energy' : 'Steady energy';

export function EnergyPatterns({ entries, today, energyDate = today, phase, onChange }: {
  entries: EnergyEntry[];
  today: string;
  energyDate?: string;
  phase?: Phase;
  onChange?: (entries: EnergyEntry[]) => void;
}) {
  const title = useId();
  const clean = useMemo(() => sanitizeEnergy(entries), [entries]);
  const patterns = useMemo(() => energyPatterns(clean, today), [clean, today]);
  const clearPattern = patterns.some(pattern => pattern.value !== undefined);
  const [confirmReset, setConfirmReset] = useState(false);
  const [undo, setUndo] = useState<EnergyEntry[]>();
  const [notice, setNotice] = useState('');

  return (
    <section className="energy-patterns" aria-labelledby={title}>
      <header className="energy-patterns-header">
        <h2 id={title}>Energy patterns</h2>
        <p>{clearPattern ? 'Your recent check-ins by part of the day.' : clean.length ? 'No consistent pattern yet.' : 'Check in to see your energy patterns here.'}</p>
      </header>
      {phase && onChange && <EnergyCheckIn key={energyDate + phase} entries={entries} date={energyDate} phase={phase} onChange={onChange} />}
      {clearPattern && <div className="energy-phases">
        {patterns.map(({ phase: id, value }) => {
          const Icon = phaseIcons[id];
          return (
            <div key={id} className="energy-phase" data-level={value === undefined ? 'unknown' : value < 3 ? 'low' : value > 3 ? 'high' : 'steady'}>
              <Icon size={22} aria-hidden="true" weight="light" />
              <h3>{phaseTitle(id)}</h3>
              <strong>{patternLabel(value)}</strong>
            </div>
          );
        })}
      </div>}
      {onChange && clean.length > 0 && <div className="energy-reset">
        {confirmReset ? <>
          <p>Clear all energy check-ins?</p>
          <div className="energy-reset-actions">
            <button type="button" className="energy-reset-confirm" onClick={() => {
              setUndo(clean);
              onChange([]);
              setConfirmReset(false);
              setNotice('Energy history cleared.');
            }}>Clear history</button>
            <button type="button" onClick={() => setConfirmReset(false)}>Cancel</button>
          </div>
        </> : <button type="button" onClick={() => setConfirmReset(true)}>Reset energy history</button>}
      </div>}
      {notice && <div className="energy-reset-notice" role="status">
        <span>{notice}</span>
        {undo && onChange && <button type="button" onClick={() => {
          // Preserve any check-ins recorded after the reset; their newer values win.
          onChange(sanitizeEnergy([...undo, ...clean]));
          setUndo(undefined);
          setNotice('Energy history restored.');
        }}>Undo</button>}
      </div>}
    </section>
  );
}
