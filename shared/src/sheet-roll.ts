import { ActionError } from './action-error.ts';
import {
  abilityNames,
  getAbilityModifier,
  getAttackBonus,
  getDamageBonus,
  getSaveBonus,
  getSkillBonus,
  getSpellAttackBonus,
  skills,
  type CharacterSheet,
  type SheetRoll,
} from './character-sheet.ts';
import { parseFormula, type DiceTerm } from './formula.ts';

export type SheetRollPlan = {
  title: string;
  bonus: number;
  dice: 'd20' | DiceTerm[];
};

export function planSheetRoll(
  sheet: CharacterSheet,
  roll: SheetRoll,
): SheetRollPlan {
  switch (roll.kind) {
    case 'ability': {
      const { ability } = roll;
      const bonus = getAbilityModifier(sheet.abilities[ability]);
      return { title: abilityNames[ability], bonus, dice: 'd20' };
    }
    case 'save': {
      const { ability } = roll;
      return {
        title: `Спасбросок, ${abilityNames[ability]}`,
        bonus: getSaveBonus(sheet, ability),
        dice: 'd20',
      };
    }
    case 'skill':
      return {
        title: skills[roll.skill].name,
        bonus: getSkillBonus(sheet, roll.skill),
        dice: 'd20',
      };
    case 'death':
      return { title: 'Спасбросок от смерти', bonus: 0, dice: 'd20' };
    case 'attack':
    case 'damage': {
      const entry =
        roll.list === 'attacks'
          ? sheet.attacks.find(({ id }) => id === roll.entryId)
          : sheet.spells.find(({ id }) => id === roll.entryId);
      if (!entry) throw new ActionError('not-found');
      if (roll.kind === 'attack') {
        const bonus =
          'ability' in entry
            ? getAttackBonus(sheet, entry)
            : getSpellAttackBonus(sheet);
        return { title: `${entry.name}, атака`, bonus, dice: 'd20' };
      }
      const formula = parseFormula(entry.damage);
      if (!formula || entry.damage.trim() === '') {
        throw new ActionError('invalid');
      }
      const details = [
        entry.damageType === 'лечение' ? 'лечение' : 'урон',
        entry.damageType !== 'лечение' && entry.damageType,
        roll.critical && 'крит',
      ].filter(Boolean);
      return {
        title: `${entry.name}, ${details.join(', ')}`,
        bonus: formula.bonus + getDamageBonus(sheet, entry),
        dice: formula.dice.map(({ count, sides }) => ({
          count: roll.critical ? count * 2 : count,
          sides,
        })),
      };
    }
  }
}
