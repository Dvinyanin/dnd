import { ActionError } from './action-error.ts';
import type { Action, PartyAction } from './actions.ts';
import { applyAction, type ActionContext } from './apply-action.ts';
import type { Character } from './character.ts';
import { getOpenSheetIds, isSeenByPlayers, type PartyState } from './party.ts';

export type Actor = {
  userId: string;
  name: string;
  isMaster: boolean;
};

const playerFields = new Set([
  'hp',
  'tempHp',
  'name',
  'maxHp',
  'ac',
  'initiativeBonus',
  'experience',
  'conditions',
  'notes',
  'iconId',
  'portraitId',
]);

export function canControl(
  character: Character | undefined,
  { userId, isMaster }: Pick<Actor, 'userId' | 'isMaster'>,
): boolean {
  return isMaster || (character !== undefined && character.playerId === userId);
}

export function canAct(
  { nodes, characters, combat }: PartyState,
  action: Action,
  actor: Pick<Actor, 'userId' | 'isMaster'>,
): boolean {
  if (actor.isMaster) return true;
  const find = (id: string) => characters.find((item) => item.id === id);
  const canControlAll = (ids: string[]) =>
    ids.every((id) => canControl(find(id), actor));

  switch (action.type) {
    case 'dice.roll':
      return true;
    case 'combat.rollInitiative':
      return (
        canControlAll(action.ids) &&
        action.ids.every(
          (id) =>
            combat?.participantIds.includes(id) &&
            find(id)?.initiative === null,
        )
      );
    case 'sheet.create':
    case 'sheet.delete':
    case 'sheet.update':
    case 'sheet.put':
    case 'sheet.remove':
    case 'sheet.roll':
      return canControl(find(action.id), actor);
    case 'character.damage':
      return canControlAll(action.ids);
    case 'character.update':
      return (
        canControlAll(action.ids) &&
        Object.keys(action.changes).every((key) => playerFields.has(key))
      );
    case 'character.place': {
      const openIds = getOpenSheetIds(nodes);
      return (
        openIds.has(action.sheetId) &&
        canControlAll(action.places.map(({ id }) => id)) &&
        action.places.every(({ id }) => {
          const character = find(id);
          const place = character?.place;
          return !character?.locked && (!place || openIds.has(place.sheetId));
        })
      );
    }
    default:
      return false;
  }
}

function withoutClosedPlace(
  character: Character,
  openIds: ReadonlySet<string>,
): Character {
  if (!character.place || openIds.has(character.place.sheetId)) {
    return character;
  }
  const { groupId, ...rest } = character;
  void groupId;
  return { ...rest, place: null };
}

export function getPlayerState(state: PartyState, userId: string): PartyState {
  const openIds = getOpenSheetIds(state.nodes);
  const parents = new Map(
    state.nodes.map(({ id, parentId }) => [id, parentId]),
  );
  const shownIds = new Set<string>();
  for (const openId of openIds) {
    let id: string | null | undefined = openId;
    while (id && !shownIds.has(id)) {
      shownIds.add(id);
      id = parents.get(id);
    }
  }

  const characters = state.characters
    .filter((character) => isSeenByPlayers(state, character))
    .map((character): Character => {
      const { sheet, squad, experienceReward, ...shown } = character;
      void [squad, experienceReward];
      if (sheet && character.playerId === userId) {
        return withoutClosedPlace({ ...shown, sheet }, openIds);
      }
      return withoutClosedPlace(shown, openIds);
    });

  const seenIds = new Set(characters.map(({ id }) => id));
  const { combat } = state;
  const participantIds =
    combat?.participantIds.filter((id) => seenIds.has(id)) ?? [];

  return {
    name: state.name,
    nodes: state.nodes.filter(({ id }) => shownIds.has(id)),
    characters,
    templates: [],
    combat:
      combat && participantIds.length > 0
        ? {
            round: combat.round,
            currentId:
              combat.currentId && seenIds.has(combat.currentId)
                ? combat.currentId
                : null,
            participantIds,
            surprisedIds: combat.surprisedIds.filter((id) => seenIds.has(id)),
          }
        : null,
    log: state.log.filter((entry) => entry.kind === 'roll' || entry.isPublic),
  };
}

export type PartyChanges = Partial<PartyState>;

function getChanges(before: PartyState, after: PartyState): PartyChanges {
  const keys = Object.keys(after) as (keyof PartyState)[];
  return Object.fromEntries(
    keys
      .filter(
        (key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]),
      )
      .map((key) => [key, after[key]]),
  );
}

export function getPlayerChanges(
  before: PartyState,
  after: PartyState,
  action: PartyAction,
  context: ActionContext,
  userId: string,
): PartyChanges | 'same-action' {
  const playerBefore = getPlayerState(before, userId);
  const playerAfter = getPlayerState(after, userId);
  const changes = getChanges(playerBefore, playerAfter);
  if (Object.keys(changes).length === 0) return changes;
  try {
    const applied = applyAction(playerBefore, action, context);
    const missing = getChanges(applied, playerAfter);
    return Object.keys(missing).length === 0 ? 'same-action' : changes;
  } catch (error) {
    if (!(error instanceof ActionError)) throw error;
    return changes;
  }
}
