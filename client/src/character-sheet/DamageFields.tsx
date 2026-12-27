import type { Attack } from '@dnd/shared';
import { CommitField } from '../CommitField.tsx';
import panelStyles from '../SidePanel.module.css';

type Damage = Pick<Attack, 'damage' | 'addAbility' | 'damageType'>;

type DamageFieldsProps = {
  entry: Damage;
  onChange: (changes: Partial<Damage>) => void;
};

export function DamageFields({ entry, onChange }: DamageFieldsProps) {
  return (
    <>
      <CommitField
        label="Урон, например 2к6 + 1"
        value={entry.damage}
        maxLength={60}
        onCommit={(damage) => onChange({ damage })}
      />
      <CommitField
        label="Тип урона или «лечение»"
        value={entry.damageType}
        maxLength={60}
        onCommit={(damageType) => onChange({ damageType })}
      />
      <label className={panelStyles.check}>
        <input
          type="checkbox"
          checked={entry.addAbility}
          onChange={(event) => onChange({ addAbility: event.target.checked })}
        />
        Прибавлять характеристику к урону
      </label>
    </>
  );
}
