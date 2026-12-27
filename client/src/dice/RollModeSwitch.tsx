import { rollModes, type RollMode } from '@dnd/shared';
import styles from './RollModeSwitch.module.css';

export const rollModeNames: Record<RollMode, string> = {
  normal: 'Обычный',
  advantage: 'Преимущество',
  disadvantage: 'Помеха',
};

type RollModeSwitchProps = {
  value: RollMode;
  onChange: (mode: RollMode) => void;
};

export function RollModeSwitch({ value, onChange }: RollModeSwitchProps) {
  return (
    <div className={styles.modes} role="group" aria-label="Как бросать к20">
      {rollModes.map((mode) => (
        <button
          key={mode}
          aria-pressed={mode === value}
          onClick={() => onChange(mode)}
        >
          {rollModeNames[mode]}
        </button>
      ))}
    </div>
  );
}
