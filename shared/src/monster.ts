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

const normalize = (text: string) => text.toLowerCase().replaceAll('ё', 'е');

export function findMonsters(
  monsters: Monster[],
  {
    query = '',
    type,
    minChallenge = 0,
    maxChallenge = Infinity,
  }: MonsterFilter,
): Monster[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return monsters
    .filter((monster) => {
      const names = normalize(`${monster.name} ${monster.nameEn}`);
      return (
        words.every((word) => names.includes(word)) &&
        (!type || monster.type === type) &&
        monster.challenge >= minChallenge &&
        monster.challenge <= maxChallenge
      );
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}
