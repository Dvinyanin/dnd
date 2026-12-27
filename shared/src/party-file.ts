import { z } from 'zod';
import { maxNodes } from './apply-action.ts';
import { characterSchema, nameSchema, templateSchema } from './character.ts';
import { drawingSchema, maxDrawings } from './drawing.ts';
import { idSchema } from './ids.ts';
import { diceSchema, maxLogEntries } from './log.ts';
import { gridSchema, mapImageSchema, widthFeetSchema } from './map.ts';
import { restorePartyState, type PartyState, type TreeNode } from './party.ts';
import { planSchema } from './plan.ts';

const format = 'dnd-party';

const version = 1;

const mapSettings = { widthFeet: widthFeetSchema, grid: gridSchema };

const nodeSchema = z.strictObject({
  id: idSchema,
  parentId: idSchema.nullable(),
  kind: z.enum(['directory', 'sheet']),
  name: nameSchema,
  open: z.literal(true).optional(),
  map: z
    .union([
      z.strictObject({ ...mapSettings, image: mapImageSchema }),
      z.strictObject({ ...mapSettings, plan: planSchema }),
    ])
    .optional(),
  drawings: z.array(drawingSchema).max(maxDrawings).optional(),
});

const combatSchema = z.strictObject({
  round: z.int().min(0),
  currentId: idSchema.nullable(),
  participantIds: z.array(idSchema),
  surprisedIds: z.array(idSchema),
});

const logEntryShape = {
  id: z.int(),
  time: z.number(),
  author: z.string().max(100),
};

const logEntrySchema = z.discriminatedUnion('kind', [
  z.strictObject({
    ...logEntryShape,
    kind: z.literal('roll'),
    dice: diceSchema,
    results: z.array(z.int()).max(50),
  }),
  z.strictObject({
    ...logEntryShape,
    kind: z.literal('hp'),
    characterName: z.string().max(100),
    amount: z.int(),
    hp: z.int(),
    tempHp: z.int(),
    isPublic: z.literal(true).optional(),
  }),
  z.strictObject({
    ...logEntryShape,
    kind: z.literal('check'),
    characterName: z.string().max(100),
    title: z.string().max(200),
    dice: z.array(
      z.strictObject({
        sides: z.int(),
        results: z.array(z.int()).max(100),
      }),
    ),
    bonus: z.int(),
    dropped: z.int().optional(),
    isPublic: z.literal(true).optional(),
  }),
  z.strictObject({
    ...logEntryShape,
    kind: z.literal('experience'),
    characterNames: z.array(z.string().max(100)),
    amount: z.int(),
    isPublic: z.literal(true).optional(),
  }),
  z.strictObject({
    ...logEntryShape,
    kind: z.literal('initiative'),
    characterName: z.string().max(100),
    result: z.int(),
    dropped: z.int().optional(),
    bonus: z.int(),
    isPublic: z.literal(true).optional(),
  }),
]);

const stateSchema = z.strictObject({
  name: nameSchema,
  nodes: z.array(nodeSchema).max(maxNodes),
  characters: z.array(characterSchema),
  templates: z.array(templateSchema),
  combat: combatSchema.nullable(),
  log: z.array(logEntrySchema).max(maxLogEntries),
});

const fileSchema = z.object({
  format: z.literal(format),
  version: z.literal(version),
  state: z.looseObject({ name: nameSchema }),
});

const isUnique = (ids: string[]) => new Set(ids).size === ids.length;

const getIds = (items: { id: string }[]) => items.map(({ id }) => id);

function hasValidTree(nodes: TreeNode[]): boolean {
  const directories = new Set(
    getIds(nodes.filter(({ kind }) => kind === 'directory')),
  );
  const reached = new Set<string | null>([null]);
  let waiting = nodes;
  while (waiting.length > 0) {
    const next = waiting.filter(({ parentId }) => !reached.has(parentId));
    if (next.length === waiting.length) return false;
    for (const { id, parentId } of waiting) {
      if (reached.has(parentId) && directories.has(id)) reached.add(id);
    }
    waiting = next;
  }
  return true;
}

function isConsistent(state: PartyState): boolean {
  const { nodes, characters, templates, combat } = state;
  const sheets = new Set(getIds(nodes.filter(({ kind }) => kind === 'sheet')));
  const characterIds = new Set(getIds(characters));
  const participants = combat?.participantIds ?? [];
  const surprised = combat?.surprisedIds ?? [];
  return (
    isUnique(getIds(nodes)) &&
    isUnique(getIds(characters)) &&
    isUnique(getIds(templates)) &&
    isUnique(participants) &&
    hasValidTree(nodes) &&
    nodes.every(({ kind, map, drawings, open }) =>
      kind === 'sheet' ? true : !map && !drawings && !open,
    ) &&
    characters.every(({ place }) => !place || sheets.has(place.sheetId)) &&
    participants.every((id) => characterIds.has(id)) &&
    surprised.every((id) => participants.includes(id)) &&
    (!combat?.currentId || participants.includes(combat.currentId))
  );
}

const withoutPlayers = (state: PartyState): PartyState => ({
  ...state,
  characters: state.characters.map(({ playerId, ...character }) => {
    void playerId;
    return character;
  }),
});

export function writePartyFile(state: PartyState): string {
  return JSON.stringify({ format, version, state: withoutPlayers(state) });
}

export function readPartyFile(text: string): PartyState | null {
  try {
    const file = fileSchema.parse(JSON.parse(text));
    const state = stateSchema.parse(
      restorePartyState(file.state as Partial<PartyState> & { name: string }),
    );
    return isConsistent(state as PartyState)
      ? withoutPlayers(state as PartyState)
      : null;
  } catch {
    return null;
  }
}

export function replaceImageIds(
  state: PartyState,
  newIds: ReadonlyMap<string, string>,
): PartyState {
  const replace = (id: string) => newIds.get(id) ?? id;
  const replacePortrait = <T extends { portraitId: string | null }>(
    item: T,
  ): T => ({
    ...item,
    portraitId: item.portraitId && replace(item.portraitId),
  });
  return {
    ...state,
    nodes: state.nodes.map((node) =>
      node.map?.image
        ? {
            ...node,
            map: {
              ...node.map,
              image: { ...node.map.image, id: replace(node.map.image.id) },
            },
          }
        : node,
    ),
    characters: state.characters.map(replacePortrait),
    templates: state.templates.map(replacePortrait),
  };
}
