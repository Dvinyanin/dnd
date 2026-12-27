import {
  createCharacter as create,
  createFromTemplate,
  getNextName,
  roleColors,
  type Character,
  type CharacterTemplate,
  type Combat,
  type Role,
} from '@dnd/shared';
import { createId } from '../create-id.ts';

export const colors = [
  ...Object.values(roleColors),
  '#a77be0',
  '#6fbf5f',
  '#e08a3c',
  '#d9dde2',
];

export const createCharacter = (role: Role) => create(createId(), role);

export function copyCharacter(source: Character, names: string[]): Character {
  const { groupId, playerId, ...rest } = source;
  void [groupId, playerId];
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
  const {
    initiative,
    locked,
    place,
    groupId,
    playerId,
    hidden,
    squad,
    experience,
    ...profile
  } = character;
  void [initiative, locked, place, groupId, playerId];
  void [hidden, squad, experience];
  return {
    ...profile,
    id: createId(),
    name: character.name.replace(/ \d+$/, ''),
    hp: character.maxHp,
    tempHp: 0,
    conditions: [],
  };
}

export const fromTemplate = (template: CharacterTemplate, names: string[]) =>
  createFromTemplate(createId(), template, names);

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
