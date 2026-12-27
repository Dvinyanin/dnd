import { ActionError } from './action-error.ts';
import type { PartyAction } from './actions.ts';
import { changeHp, type Character } from './character.ts';
import {
  createCharacterSheet,
  putSheetEntry,
  updateSheet,
  type CharacterSheet,
} from './character-sheet.ts';
import {
  changeTurn,
  moveParticipant,
  placeByInitiative,
  removeParticipants,
  type Combat,
} from './combat.ts';
import {
  drawingSchema,
  maxDrawings,
  transformDrawing,
  type Drawing,
} from './drawing.ts';
import { maxLogEntries, type LogEvent } from './log.ts';
import { defaultGrid, defaultWidthFeet, type SheetMap } from './map.ts';
import {
  isInside,
  isSeenByPlayers,
  type PartyState,
  type TreeNode,
} from './party.ts';

export const maxNodes = 2000;

export type ActionContext = {
  author: string;
  time: number;
};

function find<T extends { id: string }>(items: T[], id: string): T {
  const item = items.find((candidate) => candidate.id === id);
  if (!item) throw new ActionError('not-found');
  return item;
}

function findSheet(state: PartyState, id: string): TreeNode {
  const sheet = find(state.nodes, id);
  if (sheet.kind !== 'sheet') throw new ActionError('invalid');
  return sheet;
}

function checkNewId(items: { id: string }[], id: string) {
  if (items.some((item) => item.id === id)) throw new ActionError('invalid');
}

function checkParent(nodes: TreeNode[], parentId: string | null) {
  if (parentId !== null && find(nodes, parentId).kind !== 'directory') {
    throw new ActionError('invalid');
  }
}

function insertBefore(
  nodes: TreeNode[],
  node: TreeNode,
  beforeId: string | null,
): TreeNode[] {
  if (beforeId === null) return [...nodes, node];
  const index = nodes.findIndex(
    (item) => item.id === beforeId && item.parentId === node.parentId,
  );
  if (index === -1) throw new ActionError('not-found');
  return nodes.toSpliced(index, 0, node);
}

function replaceNode(state: PartyState, node: TreeNode): PartyState {
  return {
    ...state,
    nodes: state.nodes.map((item) => (item.id === node.id ? node : item)),
  };
}

function updateMap(
  state: PartyState,
  id: string,
  change: (map: SheetMap | undefined) => SheetMap | undefined,
): PartyState {
  const { map, ...rest } = findSheet(state, id);
  const nextMap = change(map);
  return replaceNode(state, nextMap ? { ...rest, map: nextMap } : rest);
}

function updateDrawings(
  state: PartyState,
  sheetId: string,
  change: (drawings: Drawing[]) => Drawing[],
): PartyState {
  const { drawings = [], ...rest } = findSheet(state, sheetId);
  return replaceNode(state, { ...rest, drawings: change(drawings) });
}

function updateCharacters(
  state: PartyState,
  ids: string[],
  change: (character: Character) => Character,
): PartyState {
  const existing = new Set(state.characters.map(({ id }) => id));
  if (!ids.every((id) => existing.has(id))) throw new ActionError('not-found');
  const changed = new Set(ids);
  return {
    ...state,
    characters: state.characters.map((character) =>
      changed.has(character.id) ? change(character) : character,
    ),
  };
}

function updateCharacterSheet(
  state: PartyState,
  id: string,
  change: (sheet: CharacterSheet) => CharacterSheet,
): PartyState {
  return updateCharacters(state, [id], (character) => {
    if (!character.sheet) throw new ActionError('not-found');
    return { ...character, sheet: change(character.sheet) };
  });
}

const maxSheetEntries = { attacks: 100, items: 300, spells: 300 };

function setGroup<T extends { groupId?: string | undefined }>(
  item: T,
  groupId: string | null,
): T {
  const next = { ...item };
  if (groupId) next.groupId = groupId;
  else delete next.groupId;
  return next;
}

function updateCombat(
  state: PartyState,
  change: (combat: Combat) => Combat | null,
): PartyState {
  if (!state.combat) throw new ActionError('not-found');
  return { ...state, combat: change(state.combat) };
}

function reorderCombat(state: PartyState, ids: string[]): PartyState {
  const { combat, characters } = state;
  if (!combat) return state;
  return { ...state, combat: placeByInitiative(combat, characters, ids) };
}

function addToLog(
  state: PartyState,
  events: LogEvent[],
  context: ActionContext,
): PartyState {
  const lastId = state.log.at(-1)?.id ?? 0;
  const entries = events.map((event, index) => ({
    ...event,
    id: lastId + index + 1,
    time: context.time,
    author: context.author,
  }));
  return { ...state, log: [...state.log, ...entries].slice(-maxLogEntries) };
}

const getLogVisibility = (state: PartyState, character: Character) =>
  isSeenByPlayers(state, character) ? { isPublic: true as const } : {};

export function applyAction(
  state: PartyState,
  action: PartyAction,
  context: ActionContext,
): PartyState {
  const { nodes, characters, templates } = state;

  switch (action.type) {
    case 'party.rename':
      return { ...state, name: action.name };

    case 'node.create': {
      const { id, parentId, kind, name } = action;
      if (nodes.length >= maxNodes) throw new ActionError('limit');
      checkNewId(nodes, id);
      checkParent(nodes, parentId);
      return { ...state, nodes: [...nodes, { id, parentId, kind, name }] };
    }

    case 'node.rename':
      return replaceNode(state, {
        ...find(nodes, action.id),
        name: action.name,
      });

    case 'node.move': {
      const { id, parentId, beforeId } = action;
      const node = find(nodes, id);
      checkParent(nodes, parentId);
      if (isInside(nodes, parentId, id)) throw new ActionError('invalid');
      return {
        ...state,
        nodes: insertBefore(
          nodes.filter((item) => item.id !== id),
          { ...node, parentId },
          beforeId,
        ),
      };
    }

    case 'node.delete': {
      find(nodes, action.id);
      const deleted = new Set(
        nodes
          .filter((node) => isInside(nodes, node.id, action.id))
          .map((node) => node.id),
      );
      return {
        ...state,
        nodes: nodes.filter((node) => !deleted.has(node.id)),
        characters: characters.map((character) =>
          character.place && deleted.has(character.place.sheetId)
            ? { ...setGroup(character, null), place: null }
            : character,
        ),
      };
    }

    case 'node.setOpen': {
      const { open, ...sheet } = findSheet(state, action.id);
      void open;
      return replaceNode(state, action.open ? { ...sheet, open: true } : sheet);
    }

    case 'map.setImage':
      return updateMap(state, action.id, (map) => ({
        widthFeet: map?.widthFeet ?? defaultWidthFeet,
        grid: map?.grid ?? defaultGrid,
        image: action.image,
      }));

    case 'map.setPlan':
      return updateMap(state, action.id, (map) => ({
        widthFeet: action.widthFeet,
        grid: map?.plan ? map.grid : defaultGrid,
        plan: action.plan,
      }));

    case 'map.configure':
      return updateMap(state, action.id, (map) => {
        if (!map) throw new ActionError('not-found');
        return {
          ...map,
          widthFeet: action.widthFeet ?? map.widthFeet,
          grid: { ...map.grid, ...action.grid },
        };
      });

    case 'map.remove':
      return updateMap(state, action.id, () => undefined);

    case 'drawing.add':
      return updateDrawings(state, action.sheetId, (drawings) => {
        if (drawings.length >= maxDrawings) throw new ActionError('limit');
        checkNewId(drawings, action.drawing.id);
        return [...drawings, action.drawing];
      });

    case 'drawing.transform': {
      const { map } = findSheet(state, action.sheetId);
      const { cellFeet } = map?.grid ?? defaultGrid;
      return updateDrawings(state, action.sheetId, (drawings) => {
        const changed = new Map(
          action.changes.map((change) => {
            const drawing = find(drawings, change.id);
            const next = transformDrawing(drawing, change, cellFeet);
            if (!drawingSchema.safeParse(next).success) {
              throw new ActionError('invalid');
            }
            return [change.id, next];
          }),
        );
        return drawings.map((item) => changed.get(item.id) ?? item);
      });
    }

    case 'drawing.delete':
      return updateDrawings(state, action.sheetId, (drawings) => {
        const deleted = new Set(action.ids);
        for (const id of deleted) find(drawings, id);
        return drawings.filter((item) => !deleted.has(item.id));
      });

    case 'drawing.clear':
      return updateDrawings(state, action.sheetId, () => []);

    case 'group.set': {
      const { sheetId, groupId } = action;
      const ids = new Set(action.ids);
      const { drawings = [] } = findSheet(state, sheetId);
      const tokens = characters.filter(
        ({ place }) => place?.sheetId === sheetId,
      );
      for (const id of ids) find([...tokens, ...drawings], id);
      const change = <T extends Character | Drawing>(item: T) =>
        ids.has(item.id) ? setGroup(item, groupId) : item;
      return updateDrawings(
        { ...state, characters: characters.map(change) },
        sheetId,
        (items) => items.map(change),
      );
    }

    case 'character.create': {
      const { character } = action;
      checkNewId(characters, character.id);
      if (character.place) findSheet(state, character.place.sheetId);
      return { ...state, characters: [...characters, character] };
    }

    case 'character.update': {
      const { ids, changes } = action;
      const updated = updateCharacters(state, ids, (character) => {
        const next = { ...character, ...changes };
        return { ...next, hp: Math.min(next.hp, next.maxHp) };
      });
      return changes.initiative === undefined
        ? updated
        : reorderCombat(updated, ids);
    }

    case 'character.place': {
      const { sheetId } = action;
      findSheet(state, sheetId);
      const places = new Map(action.places.map((place) => [place.id, place]));
      return updateCharacters(state, [...places.keys()], (character) => {
        const place = places.get(character.id);
        if (!place) return character;
        const sameSheet = character.place?.sheetId === sheetId;
        return {
          ...(sameSheet ? character : setGroup(character, null)),
          place: { sheetId, x: place.x, y: place.y },
        };
      });
    }

    case 'character.unplace':
      return updateCharacters(state, action.ids, (character) => ({
        ...setGroup(character, null),
        place: null,
      }));

    case 'character.damage': {
      const next = updateCharacters(state, action.ids, (character) =>
        changeHp(character, action.amount),
      );
      const changed = new Set(action.ids);
      const events = next.characters
        .filter((character) => changed.has(character.id))
        .map((character): LogEvent => ({
          kind: 'hp',
          characterName: character.name,
          amount: action.amount,
          hp: character.hp,
          tempHp: character.tempHp,
          ...getLogVisibility(next, character),
        }));
      return addToLog(next, events, context);
    }

    case 'character.delete': {
      const deleted = new Set(action.ids);
      const { combat } = updateCharacters(state, action.ids, (item) => item);
      return {
        ...state,
        characters: characters.filter(({ id }) => !deleted.has(id)),
        combat: combat && removeParticipants(combat, characters, deleted),
      };
    }

    case 'character.assign':
      return updateCharacters(
        state,
        action.ids,
        ({ playerId, hidden, ...rest }) => {
          void playerId;
          if (action.playerId) return { ...rest, playerId: action.playerId };
          return hidden ? { ...rest, hidden } : rest;
        },
      );

    case 'character.setHidden':
      return updateCharacters(state, action.ids, ({ hidden, ...rest }) => {
        void hidden;
        return action.hidden && !rest.playerId
          ? { ...rest, hidden: true }
          : rest;
      });

    case 'character.setSquad':
      return updateCharacters(state, action.ids, ({ squad, ...rest }) => {
        void squad;
        return action.squad ? { ...rest, squad: action.squad } : rest;
      });

    case 'character.addExperience': {
      const { ids, amount } = action;
      const next = updateCharacters(state, ids, (character) => ({
        ...character,
        experience: Math.min(
          10_000_000,
          Math.max(0, (character.experience ?? 0) + amount),
        ),
      }));
      const receivers = characters.filter(({ id }) => ids.includes(id));
      const isPublic = receivers.every((item) => isSeenByPlayers(state, item));
      const event: LogEvent = {
        kind: 'experience',
        characterNames: receivers.map(({ name }) => name),
        amount,
        ...(isPublic && { isPublic }),
      };
      return addToLog(next, [event], context);
    }

    case 'sheet.create':
      return updateCharacters(state, [action.id], (character) => {
        if (character.sheet) throw new ActionError('invalid');
        return { ...character, sheet: createCharacterSheet() };
      });

    case 'sheet.delete':
      return updateCharacters(state, [action.id], ({ sheet, ...rest }) => {
        void sheet;
        return rest;
      });

    case 'sheet.update':
      return updateCharacterSheet(state, action.id, (sheet) =>
        updateSheet(sheet, action.changes),
      );

    case 'sheet.put':
      return updateCharacterSheet(state, action.id, (sheet) => {
        const { list } = action.change;
        const next = putSheetEntry(sheet, action.change);
        if (next[list].length > maxSheetEntries[list]) {
          throw new ActionError('limit');
        }
        return next;
      });

    case 'sheet.remove':
      return updateCharacterSheet(state, action.id, (sheet) => {
        const { list, entryId } = action;
        find<{ id: string }>(sheet[list], entryId);
        return {
          ...sheet,
          [list]: sheet[list].filter(({ id }) => id !== entryId),
        };
      });

    case 'sheet.rolled': {
      const { type, id, ...rolled } = action;
      void type;
      const character = find(characters, id);
      if (!character.sheet) throw new ActionError('not-found');
      return addToLog(
        state,
        [
          {
            kind: 'check',
            characterName: character.name,
            ...rolled,
            ...getLogVisibility(state, character),
          },
        ],
        context,
      );
    }

    case 'template.create':
      checkNewId(templates, action.template.id);
      return { ...state, templates: [...templates, action.template] };

    case 'template.delete':
      find(templates, action.id);
      return {
        ...state,
        templates: templates.filter(({ id }) => id !== action.id),
      };

    case 'combat.start': {
      if (state.combat) throw new ActionError('invalid');
      const participantIds = [...new Set(action.ids)];
      const next = updateCharacters(state, participantIds, (character) => ({
        ...character,
        initiative: null,
      }));
      const surprisedIds = participantIds.filter((id) =>
        action.surprisedIds?.includes(id),
      );
      return {
        ...next,
        combat: { round: 0, currentId: null, participantIds, surprisedIds },
      };
    }

    case 'combat.setSurprised':
      return updateCombat(state, (combat) => {
        const { ids, surprised } = action;
        if (!ids.every((id) => combat.participantIds.includes(id))) {
          throw new ActionError('not-found');
        }
        const others = combat.surprisedIds.filter((id) => !ids.includes(id));
        return {
          ...combat,
          surprisedIds: surprised ? [...others, ...new Set(ids)] : others,
        };
      });

    case 'combat.turn':
      return updateCombat(state, (combat) =>
        changeTurn(combat, characters, action.step),
      );

    case 'combat.add': {
      const joined = action.ids.filter(
        (id) => !state.combat?.participantIds.includes(id),
      );
      const next = updateCharacters(state, joined, (character) => ({
        ...character,
        initiative: null,
      }));
      return updateCombat(next, (combat) => ({
        ...combat,
        participantIds: [...new Set([...combat.participantIds, ...joined])],
      }));
    }

    case 'combat.remove':
      return updateCombat(state, (combat) =>
        removeParticipants(combat, characters, new Set(action.ids)),
      );

    case 'combat.move':
      return updateCombat(state, (combat) => {
        const next = moveParticipant(combat, action.id, action.beforeId);
        if (!next) throw new ActionError('not-found');
        return next;
      });

    case 'combat.end':
      return updateCombat(state, () => null);

    case 'combat.initiativeRolled': {
      const results = new Map(action.rolls.map((roll) => [roll.id, roll]));
      const events: LogEvent[] = [];
      const next = updateCharacters(state, [...results.keys()], (character) => {
        const { result = 0, dropped } = results.get(character.id) ?? {};
        const { name, initiativeBonus: bonus } = character;
        events.push({
          kind: 'initiative',
          characterName: name,
          result,
          bonus,
          ...(dropped !== undefined && { dropped }),
          ...getLogVisibility(state, character),
        });
        return { ...character, initiative: result + bonus };
      });
      return addToLog(
        reorderCombat(next, [...results.keys()]),
        events,
        context,
      );
    }

    case 'dice.rolled': {
      const { dice, results } = action;
      return addToLog(state, [{ kind: 'roll', dice, results }], context);
    }
  }
}
