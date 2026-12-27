import type { Character } from './character.ts';

export type Combat = {
  round: number;
  currentId: string | null;
  participantIds: string[];
  surprisedIds: string[];
};

export function getTurnOrder(
  combat: Combat,
  characters: Character[],
): Character[] {
  const byId = new Map(characters.map((item) => [item.id, item]));
  return combat.participantIds.flatMap((id) => byId.get(id) ?? []);
}

export function placeByInitiative(
  combat: Combat,
  characters: Character[],
  ids: string[],
): Combat {
  const initiatives = new Map(
    characters.map(({ id, initiative }) => [id, initiative ?? -Infinity]),
  );
  const get = (id: string) => initiatives.get(id) ?? -Infinity;
  const placed = combat.participantIds.filter((id) => ids.includes(id));
  const order = combat.participantIds.filter((id) => !ids.includes(id));
  for (const id of placed) {
    const index = order.findIndex((other) => get(other) < get(id));
    order.splice(index === -1 ? order.length : index, 0, id);
  }
  return { ...combat, participantIds: order };
}

export function moveParticipant(
  combat: Combat,
  id: string,
  beforeId: string | null,
): Combat | null {
  const order = combat.participantIds.filter((other) => other !== id);
  const index = beforeId === null ? order.length : order.indexOf(beforeId);
  if (index === -1 || order.length === combat.participantIds.length) {
    return null;
  }
  return { ...combat, participantIds: order.toSpliced(index, 0, id) };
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
  const surprisedIds =
    step === 1
      ? combat.surprisedIds.filter((id) => id !== combat.currentId)
      : combat.surprisedIds;
  const wrapped = order.at(next % order.length);
  const round = combat.round + (next < 0 ? -1 : next >= order.length ? 1 : 0);
  return { ...combat, round, currentId: wrapped?.id ?? null, surprisedIds };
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
  const surprisedIds = next.surprisedIds.filter((id) => !ids.has(id));
  return { ...next, participantIds, surprisedIds };
}
