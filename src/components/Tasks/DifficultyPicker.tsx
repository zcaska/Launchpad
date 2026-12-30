import type { QuickNote } from '../../types';

export function DifficultyPicker({ value, onChange }: {
  value: QuickNote['difficulty'];
  onChange: (value: QuickNote['difficulty']) => void;
}) {
  return <fieldset className="task-difficulty">
    <legend>Difficulty <span>(optional)</span></legend>
    <div className="task-difficulty-options">
      {(['light', 'moderate', 'demanding'] as const).map(option => <button
        key={option} type="button" aria-pressed={value === option}
        onClick={() => onChange(value === option ? undefined : option)}>
        {option[0].toUpperCase() + option.slice(1)}
      </button>)}
    </div>
  </fieldset>;
}
