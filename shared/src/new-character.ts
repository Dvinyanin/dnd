import {
  getExperienceReward,
  type Character,
  type CharacterTemplate,
  type Role,
} from './character.ts';
import type { Monster } from './monster.ts';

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

export function createCharacter(id: string, role: Role): Character {
  return {
    id,
    name: roleNames[role],
    role,
    color: roleColors[role],
    iconId: null,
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

export function createFromTemplate(
  id: string,
  template: CharacterTemplate,
  names: string[],
): Character {
  return {
    ...template,
    id,
    name: getNextName(template.name, names),
    initiative: null,
    locked: false,
    place: null,
  };
}

export function createFromMonster(
  id: string,
  monster: Monster,
  names: string[],
): Character {
  const { name, iconId, sizeFeet, maxHp, ac, initiativeBonus, notes } = monster;
  return {
    ...createCharacter(id, 'enemy'),
    name: getNextName(name, names),
    iconId,
    sizeFeet,
    hp: maxHp,
    maxHp,
    ac,
    initiativeBonus,
    notes,
    experienceReward: getExperienceReward({ notes }),
  };
}
