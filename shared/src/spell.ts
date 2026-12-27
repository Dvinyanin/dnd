import type { Ability, CharacterSpell } from './character-sheet.ts';
import { hasWords } from './search.ts';

export type Spell = {
  id: string;
  name: string;
  nameEn: string;
  level: number;
  school: string;
  classes: string[];
  castingTime: string;
  range: string;
  duration: string;
  ritual: boolean;
  components: string;
  check: 'attack' | Ability | null;
  damage: string;
  damageType: string;
  addAbility: boolean;
  link: string;
};

export type SpellFilter = {
  query?: string | undefined;
  level?: number | undefined;
  className?: string | undefined;
};

export const formatSpellLevel = (level: number) =>
  level === 0 ? 'Заговор' : `${level} уровень`;

export function findSpells(
  spells: Spell[],
  { query = '', level, className }: SpellFilter,
): Spell[] {
  return spells
    .filter(
      (spell) =>
        hasWords(`${spell.name} ${spell.nameEn}`, query) &&
        (level === undefined || spell.level === level) &&
        (!className || spell.classes.includes(className)),
    )
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, 'ru'));
}

export function describeSpell(spell: Spell): string {
  return [
    spell.school,
    spell.castingTime,
    `дистанция: ${spell.range}`,
    `длительность: ${spell.duration}`,
    spell.components,
    spell.ritual && 'ритуал',
  ]
    .filter(Boolean)
    .join('; ');
}

export const toCharacterSpell = (id: string, spell: Spell): CharacterSpell => ({
  id,
  name: spell.name,
  level: spell.level,
  prepared: false,
  check: spell.check,
  damage: spell.damage,
  addAbility: spell.addAbility,
  damageType: spell.damageType,
  notes: describeSpell(spell),
  link: spell.link,
});
