import type { Character } from './character.ts';

export type Combat = {
  round: number;
  currentId: string | null;
  participantIds: string[];
};

export function getTurnOrder(
  combat: Combat,
  characters: Character[],
): Character[] {
  const participants = new Set(combat.participantIds);
  const initiative = (character: Character) =>
    character.initiative ?? Number.NEGATIVE_INFINITY;
  return characters
    .filter((character) => participants.has(character.id))
    .sort((a, b) =>
      initiative(a) === initiative(b) ? 0 : initiative(b) - initiative(a),
    );
}

export function changeTurn(
  combat: Combat,
  characters: Character[],
  step: 1 | -1,
): Combat {
  const order = getTurnOrder(combat, characters);
  const current = order.findIndex(({ id }) => id === combat.currentId);
  if (current === -1) {
    const first = order[0];
    if (!first || step === -1) return combat;
    return { ...combat, round: 1, currentId: first.id };
  }
  const next = current + step;
  if (next < 0 && combat.round === 1) return combat;
  const wrapped = order.at(next % order.length);
  const round = combat.round + (next < 0 ? -1 : next >= order.length ? 1 : 0);
  return { ...combat, round, currentId: wrapped?.id ?? null };
}

export function removeParticipants(
  combat: Combat,
  characters: Character[],
  ids: ReadonlySet<string>,
): Combat | null {
  const participantIds = combat.participantIds.filter((id) => !ids.has(id));
  if (participantIds.length === 0) return null;
  let next = combat;
  while (next.currentId && ids.has(next.currentId)) {
    next = changeTurn(next, characters, 1);
  }
  return { ...next, participantIds };
}
