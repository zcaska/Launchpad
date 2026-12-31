import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from '@phosphor-icons/react';
import type { EnergyEntry, Phase } from '../../utils/planning/types';
import { ENERGY_LABELS, recordEnergy, sanitizeEnergy } from '../../utils/planning/energy';
import { phaseTitle } from '../../utils/planning/phaseClock';
import { canSaveEnergyDraft, energyDraft, energyPromptSeen, markEnergyPromptSeen,
  ENERGY_PROMPT_DELAY, ENERGY_PROMPT_LIFETIME, ENERGY_SUBMIT_DELAY, type EnergyDraft } from './energyPrompt';

function promptStorage(): Storage | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

export function EnergyCheckIn({ entries, date, phase, onChange }: {
  entries: EnergyEntry[];
  date: string;
  phase: Phase;
  onChange: (entries: EnergyEntry[]) => void;
}) {
  const heading = useId();
  const opener = useRef<HTMLButtonElement>(null);
  const banner = useRef<HTMLElement>(null);
  const manualOpen = useRef(false);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<EnergyDraft>();
  const [ready, setReady] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [saved, setSaved] = useState('');
  const current = sanitizeEnergy(entries).find(entry => entry.date === date && entry.phase === phase)?.value;

  useEffect(() => {
    setOpen(false);
    setDraft(undefined);
    setInteracting(false);
    if (current !== undefined || energyPromptSeen(date, phase, promptStorage())) return;
    const timer = window.setTimeout(() => {
      if (energyPromptSeen(date, phase, promptStorage())) return;
      markEnergyPromptSeen(date, phase, promptStorage());
      setOpen(true);
    }, ENERGY_PROMPT_DELAY);
    return () => window.clearTimeout(timer);
  }, [date, phase, current]);

  useEffect(() => { setSaved(''); }, [date, phase]);

  useEffect(() => {
    if (open && manualOpen.current) {
      banner.current?.querySelector<HTMLButtonElement>('[role="group"] button')?.focus();
      manualOpen.current = false;
    }
  }, [open]);

  useEffect(() => {
    if (!open || interacting || draft) return;
    const timer = window.setTimeout(() => setOpen(false), ENERGY_PROMPT_LIFETIME);
    return () => window.clearTimeout(timer);
  }, [open, interacting, draft]);

  useEffect(() => {
    setReady(false);
    if (!draft) return;
    const timer = window.setTimeout(() => setReady(true), ENERGY_SUBMIT_DELAY);
    return () => window.clearTimeout(timer);
  }, [draft]);

  function close() {
    if (banner.current?.contains(document.activeElement)) opener.current?.focus();
    setOpen(false);
    setDraft(undefined);
  }

  return <>
    <button ref={opener} type="button" className="energy-reopen" aria-expanded={open} onClick={() => {
      if (open) { close(); return; }
      markEnergyPromptSeen(date, phase, promptStorage());
      manualOpen.current = true;
      setDraft(undefined);
      setInteracting(true);
      setOpen(true);
    }} aria-label={current === undefined ? `Check in ${phase} energy` : `Change ${phase} energy, currently ${current} out of 5`}>
      Energy{current === undefined ? '' : ` · ${current}/5`}
    </button>
    {open && typeof document !== 'undefined' && createPortal(
      <section ref={banner} className="energy-checkin" aria-labelledby={heading}
        onFocus={() => setInteracting(true)} onPointerEnter={() => setInteracting(true)}
        onPointerLeave={() => { if (!banner.current?.contains(document.activeElement)) setInteracting(false); }}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setInteracting(false); }}
        onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } }}>
        <div className="energy-checkin-heading">
          <div><h3 id={heading}>How’s your energy?</h3><p>{phaseTitle(phase)} · Optional</p></div>
          <button type="button" className="energy-close" onClick={close} aria-label="Dismiss energy check-in"><X size={18} aria-hidden="true" /></button>
        </div>
        <div className="energy-checkin-scale">
          <div role="group" aria-label={`${phaseTitle(phase)} energy, 1 tired to 5 energized`}>
            {ENERGY_LABELS.map((label, index) => (
              <button key={label} type="button" aria-label={`${index + 1}, ${label}`}
                aria-pressed={(draft?.value ?? current) === index + 1}
                onClick={() => { setReady(false); setDraft(energyDraft(index + 1, Date.now())); }}>{index + 1}</button>
            ))}
          </div>
          <div className="energy-checkin-ends" aria-hidden="true"><span>Tired</span><span>Energized</span></div>
        </div>
        <div className="energy-checkin-actions">
          <button type="button" className="energy-cancel" onClick={close}>{draft ? 'Cancel' : 'Skip'}</button>
          <button type="button" className="energy-submit" disabled={!draft || !ready} onClick={() => {
            if (!canSaveEnergyDraft(draft, Date.now())) return;
            onChange(recordEnergy(entries, date, phase, draft.value));
            setSaved(`${phaseTitle(phase)} energy saved, ${draft.value} out of 5.`);
            close();
          }}>Save energy</button>
        </div>
      </section>, opener.current?.closest('dialog') ?? document.body)}
    <span className="sr-only" role="status">{saved}</span>
  </>;
}
