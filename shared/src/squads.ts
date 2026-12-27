import type { Character, Role } from './character.ts';
import { roles } from './character.ts';

export const roleSquadNames: Record<Role, string> = {
  hero: 'Герои',
  ally: 'Союзники',
  neutral: 'Нейтральные',
  enemy: 'Противники',
};

export type Squad = { name: string; characters: Character[] };

export const getSquadName = ({
  squad,
  role,
}: Pick<Character, 'squad' | 'role'>) => squad ?? roleSquadNames[role];

export function getSquads(characters: Character[]): Squad[] {
  const byName = new Map<string, Character[]>(
    roles.map((role) => [roleSquadNames[role], []]),
  );
  for (const character of characters) {
    const name = getSquadName(character);
    const members = byName.get(name);
    if (members) members.push(character);
    else byName.set(name, [character]);
  }
  return [...byName]
    .map(([name, members]) => ({ name, characters: members }))
    .filter((squad) => squad.characters.length > 0);
}
