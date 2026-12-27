import type { Character, CharacterTemplate, Combat, Role } from '@dnd/shared';
import { createId } from '../create-id.ts';

export const roleNames: Record<Role, string> = {
  hero: 'Герой',
  ally: 'Союзник',
  neutral: 'Нейтральный',
  enemy: 'Противник',
};

export const roleColors: Record<Role, string> = {
  hero: '#43b9ae',
  ally: '#619ff0',
  neutral: '#d3ac68',
  enemy: '#e36467',
};

export const colors = [
  ...Object.values(roleColors),
  '#a77be0',
  '#6fbf5f',
  '#e08a3c',
  '#d9dde2',
];

export const sizes = [
  { feet: 2.5, name: 'Крошечный' },
  { feet: 5, name: 'Средний или маленький' },
  { feet: 10, name: 'Большой' },
  { feet: 15, name: 'Огромный' },
  { feet: 20, name: 'Исполинский' },
];

export const standardConditions = [
  'Без сознания',
  'Испуган',
  'Истощён',
  'Невидим',
  'Недееспособен',
  'Оглох',
  'Окаменел',
  'Опутан',
  'Ослеплён',
  'Отравлен',
  'Очарован',
  'Ошеломлён',
  'Парализован',
  'Сбит с ног',
  'Схвачен',
];

export function createCharacter(role: Role): Character {
  return {
    id: createId(),
    name: roleNames[role],
    role,
    color: roleColors[role],
    portraitId: null,
    sizeFeet: 5,
    hp: 10,
    maxHp: 10,
    tempHp: 0,
    ac: 10,
    initiativeBonus: 0,
    conditions: [],
    notes: '',
    initiative: null,
    locked: false,
    place: null,
  };
}

export function getNextName(name: string, names: string[]): string {
  const base = name.replace(/ \d+$/, '');
  const used = new Set(names);
  let number = 1;
  while (used.has(`${base} ${number}`)) number += 1;
  return `${base} ${number}`;
}

export function copyCharacter(source: Character, names: string[]): Character {
  const { groupId, ...rest } = source;
  void groupId;
  return {
    ...rest,
    id: createId(),
    name: getNextName(source.name, names),
    initiative: null,
    place: source.place && {
      ...source.place,
      x: source.place.x + source.sizeFeet,
    },
  };
}

export function toTemplate(character: Character): CharacterTemplate {
  const { initiative, locked, place, groupId, ...profile } = character;
  void [initiative, locked, place, groupId];
  return {
    ...profile,
    id: createId(),
    name: character.name.replace(/ \d+$/, ''),
    hp: character.maxHp,
    tempHp: 0,
    conditions: [],
  };
}

export function fromTemplate(
  template: CharacterTemplate,
  names: string[],
): Character {
  return {
    ...template,
    id: createId(),
    name: getNextName(template.name, names),
    initiative: null,
    locked: false,
    place: null,
  };
}

export function getStats(character: Character, combat: Combat | null): string {
  const { id, role, ac, initiative, initiativeBonus: bonus } = character;
  const inCombat = combat?.participantIds.includes(id) ?? false;
  const parts: string[] = [];
  if (role !== 'neutral') parts.push(`КД ${ac}`);
  if (inCombat && initiative !== null) parts.push(`Ин. ${initiative}`);
  if (!inCombat && role !== 'neutral') {
    parts.push(`Ин. ${bonus < 0 ? '−' : '+'}${Math.abs(bonus)}`);
  }
  return parts.join('  ');
}
