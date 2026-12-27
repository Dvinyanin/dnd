import {
  getDamageBonus,
  type Attack,
  type CharacterSheet,
  type CharacterSpell,
} from '@dnd/shared';
import { withSign } from '../with-sign.ts';

type DamageButtonProps = {
  sheet: CharacterSheet;
  entry: Attack | CharacterSpell;
  onRoll: () => void;
};

export function DamageButton({ sheet, entry, onRoll }: DamageButtonProps) {
  if (entry.damage.trim() === '') return null;
  const bonus = getDamageBonus(sheet, entry);
  return (
    <button aria-label={`Урон: ${entry.name}`} onClick={onRoll}>
      {entry.damage}
      {bonus !== 0 && withSign(bonus)} {entry.damageType}
    </button>
  );
}
