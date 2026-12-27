import { hasWords } from './search.ts';

export type Monster = {
  id: string;
  name: string;
  nameEn: string;
  type: string;
  challenge: number;
  sizeFeet: number;
  maxHp: number;
  ac: number;
  initiativeBonus: number;
  iconId: string;
  notes: string;
  link?: string;
};

export type MonsterFilter = {
  query?: string | undefined;
  type?: string | undefined;
  minChallenge?: number | undefined;
  maxChallenge?: number | undefined;
};

const fractions = new Map([
  [0.125, '1/8'],
  [0.25, '1/4'],
  [0.5, '1/2'],
]);

export const formatChallenge = (challenge: number) =>
  fractions.get(challenge) ?? String(challenge);

export function findMonsters(
  monsters: Monster[],
  {
    query = '',
    type,
    minChallenge = 0,
    maxChallenge = Infinity,
  }: MonsterFilter,
): Monster[] {
  return monsters
    .filter(
      (monster) =>
        hasWords(`${monster.name} ${monster.nameEn}`, query) &&
        (!type || monster.type === type) &&
        monster.challenge >= minChallenge &&
        monster.challenge <= maxChallenge,
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}
