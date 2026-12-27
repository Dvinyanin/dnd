import { randomBytes } from 'node:crypto';
import { bestiary } from '@dnd/shared/bestiary';
import { spells } from '@dnd/shared/spells';
import {
  ActionError,
  attackSchema,
  characterSchema,
  colorSchema,
  coordinateSchema,
  createCharacter,
  createFromMonster,
  createFromTemplate,
  defaultGrid,
  diceSchema,
  experienceSchema,
  findMonsters,
  findSpells,
  getNextName,
  getTurnOrder,
  gridSchema,
  iconGroups,
  idSchema,
  idsSchema,
  isIconId,
  itemSchema,
  mapImageSchema,
  nameSchema,
  planSchema,
  pointSchema,
  roleNames,
  rollModeSchema,
  sheetChangesSchema,
  sheetListNames,
  sheetRollSchema,
  sizes,
  snapToGrid,
  spellSchema,
  standardConditions,
  toCharacterSpell,
  widthFeetSchema,
  type Action,
  type ActionErrorCode,
  type Character,
  type Drawing,
  type PartyState,
  type TreeNode,
} from '@dnd/shared';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { checkPlan } from './check-plan.ts';
import type { ImageStore } from './image-store.ts';
import type { MemberStore } from './member-store.ts';
import type { PartyStore } from './party-store.ts';
import type { Realtime } from './realtime.ts';
import type { UploadTickets } from './upload-tickets.ts';

export type AgentAccess = {
  partyId: string;
  userId: string;
  origin: string;
};

const errorTexts: Record<ActionErrorCode, string> = {
  invalid: 'This change is not possible. Nothing was changed.',
  'not-found':
    'Some id does not exist (someone may have deleted it), or there is no combat. Nothing was changed. Call get_party for the current state.',
  limit: 'The party is full: delete something first.',
  forbidden: 'Only a game master can do this. Nothing was changed.',
};

const createId = () => randomBytes(12).toString('hex');

const reply = (value: unknown) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(value) }],
});

const { ac, conditions, hp, initiativeBonus, maxHp, notes, role, tempHp } =
  characterSchema.shape;

const profileShape = {
  name: nameSchema,
  role: role.describe('hero is a player character'),
  color: colorSchema,
  iconId: z
    .string()
    .refine(isIconId, 'No such icon: call list_icons')
    .nullable()
    .describe('The picture on the token: an id from list_icons, or null'),
  sizeFeet: z
    .literal(sizes.map(({ feet }) => feet))
    .describe('2.5 tiny, 5 small or medium, 10 large, 15 huge, 20 gargantuan'),
  maxHp,
  hp,
  tempHp,
  ac,
  initiativeBonus,
  conditions: conditions.describe(
    `Full list, replaces the current one. Standard names: ${standardConditions.join(', ')}`,
  ),
  notes: notes.describe('Attacks, abilities, description: plain text'),
  experienceReward: experienceSchema.describe(
    'Experience for defeating this creature. Set for monsters of the bestiary',
  ),
};

const hiddenSchema = z
  .boolean()
  .describe(
    'Players do not see the character, its token or its place in the turn order. Has no effect on characters assigned to a player',
  );

const squadSchema = nameSchema.describe(
  'The group in the list of characters. Without it a character is in the group of its role',
);

const modeSchema = rollModeSchema
  .default('normal')
  .describe('Two dice are rolled for advantage and disadvantage');

const drawingShape = { color: colorSchema.default('#ffd35c') };

const drawingInputSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('text'),
    x: coordinateSchema,
    y: coordinateSchema,
    text: z.string().trim().min(1).max(200),
    sizeFeet: z.number().positive().max(1000).optional(),
    ...drawingShape,
  }),
  z.strictObject({
    kind: z.literal('circle'),
    x: coordinateSchema,
    y: coordinateSchema,
    radius: z.number().positive().max(100_000),
    ...drawingShape,
  }),
  z.strictObject({
    kind: z.literal('cone'),
    x: coordinateSchema,
    y: coordinateSchema,
    length: z.number().positive().max(100_000),
    degrees: z
      .number()
      .min(-360)
      .max(360)
      .describe('Direction: 0 is right, 90 is down'),
    ...drawingShape,
  }),
  z.strictObject({
    kind: z.literal('line'),
    points: z.array(pointSchema).min(2).max(400),
    ...drawingShape,
  }),
]);

function toDrawing(input: z.infer<typeof drawingInputSchema>): Drawing {
  const id = createId();
  switch (input.kind) {
    case 'cone': {
      const { degrees, ...rest } = input;
      return { ...rest, id, angle: (degrees * Math.PI) / 180 };
    }
    case 'line': {
      const { points, ...rest } = input;
      const { x, y } = points[0] ?? { x: 0, y: 0 };
      return {
        ...rest,
        id,
        x,
        y,
        points: points.flatMap((point) => [point.x - x, point.y - y]),
      };
    }
    default:
      return { ...input, id };
  }
}

function summarize({ notes: text, ...character }: Character) {
  const { id, name, role: side, place, playerId, ...rest } = character;
  const { hidden = false, squad = null, experience = 0, sheet } = rest;
  const stats = {
    hp: rest.hp,
    maxHp: rest.maxHp,
    tempHp: rest.tempHp,
    ac: rest.ac,
    initiativeBonus: rest.initiativeBonus,
    sizeFeet: rest.sizeFeet,
    iconId: rest.iconId,
    conditions: rest.conditions,
  };
  return {
    id,
    name,
    role: side,
    ...stats,
    place,
    playerId: playerId ?? null,
    hidden,
    squad,
    experience,
    hasNotes: text !== '',
    hasCharacterSheet: sheet !== undefined,
  };
}

function summarizeCombat({ combat, characters }: PartyState) {
  if (!combat) return null;
  return {
    round: combat.round,
    currentId: combat.currentId,
    surprisedIds: combat.surprisedIds,
    turnOrder: getTurnOrder(combat, characters).map(
      ({ id, name, initiative }) => ({ id, name, initiative }),
    ),
  };
}

function findSheet(state: PartyState, sheetId: string): TreeNode {
  const sheet = state.nodes.find(({ id }) => id === sheetId);
  if (sheet?.kind !== 'sheet') throw new ActionError('not-found');
  return sheet;
}

const monsterTypes = [...new Set(bestiary.map(({ type }) => type))];

const spellClasses = [...new Set(spells.flatMap(({ classes }) => classes))];

const withOptionalId = <Shape extends { id: typeof idSchema }>(
  schema: z.ZodObject<Shape, z.core.$strict>,
) => schema.extend({ id: idSchema.optional() });

const withId = <T extends { id?: string | undefined }>(entry: T) => ({
  ...entry,
  id: entry.id ?? createId(),
});

export function registerTools(
  server: McpServer,
  { partyId, userId, origin }: AgentAccess,
  parties: PartyStore,
  images: ImageStore,
  members: MemberStore,
  tickets: UploadTickets,
  realtime: Realtime,
) {
  const agent = { userId, name: 'Агент', isMaster: true };

  const getState = () => {
    const party = parties.get(partyId);
    if (!party) throw new ActionError('not-found');
    return party.state;
  };

  const act = (...actions: Action[]) => realtime.act(partyId, agent, actions);

  const snap = (
    { map }: TreeNode,
    sizeFeet: number,
    point: { x: number; y: number },
  ) => {
    const grid = map?.grid ?? defaultGrid;
    return grid.snap ? snapToGrid(point, sizeFeet, grid) : point;
  };

  const tool = <Shape extends z.ZodRawShape>(
    name: string,
    kind: 'read' | 'change' | 'delete',
    description: string,
    shape: Shape,
    run: (input: z.infer<z.ZodObject<Shape, z.core.$strict>>) => unknown,
  ) => {
    server.registerTool(
      name,
      {
        description,
        inputSchema: z.strictObject(shape),
        annotations: {
          readOnlyHint: kind === 'read',
          destructiveHint: kind === 'delete',
          openWorldHint: false,
        },
      },
      (input) => {
        try {
          return reply(run(input) ?? { ok: true });
        } catch (error) {
          if (!(error instanceof ActionError)) throw error;
          return { ...reply({ error: errorTexts[error.code] }), isError: true };
        }
      },
    );
  };

  tool(
    'get_party',
    'read',
    'The whole party in short: the people in it, the tree of directories and sheets (open means that players see the sheet), characters, templates, the combat and the latest log entries.',
    {},
    () => {
      const state = getState();
      return {
        name: state.name,
        members: members
          .getAll(partyId)
          .map(({ id, name, isMaster }) => ({ id, name, isMaster })),
        nodes: state.nodes.map(({ id, parentId, kind, name, map, open }) => ({
          id,
          parentId,
          kind,
          name,
          ...(kind === 'sheet' && {
            open: open ?? false,
            map: map ? (map.plan ? 'plan' : 'image') : null,
          }),
        })),
        characters: state.characters.map(summarize),
        templates: state.templates.map((template) => ({
          id: template.id,
          name: template.name,
          role: template.role,
          maxHp: template.maxHp,
          ac: template.ac,
        })),
        combat: summarizeCombat(state),
        log: state.log.slice(-10),
      };
    },
  );

  tool(
    'get_sheet',
    'read',
    'One sheet in full: its size, grid, plan, drawings and the characters on it. A map uploaded as an image is not described: only its size is known.',
    { sheetId: idSchema },
    ({ sheetId }) => {
      const state = getState();
      const { id, name, map, drawings = [] } = findSheet(state, sheetId);
      return {
        id,
        name,
        map: map ?? null,
        drawings,
        characters: state.characters
          .filter(({ place }) => place?.sheetId === sheetId)
          .map(summarize),
      };
    },
  );

  tool(
    'get_characters',
    'read',
    'Characters with all their fields, including notes and character sheets.',
    { ids: idsSchema },
    ({ ids }) => getState().characters.filter(({ id }) => ids.includes(id)),
  );

  tool(
    'create_sheet',
    'change',
    'Creates an empty sheet (one location or room) or a directory for sheets, and returns its id.',
    {
      name: nameSchema,
      kind: z.enum(['sheet', 'directory']).default('sheet'),
      parentId: idSchema
        .nullable()
        .default(null)
        .describe('A directory, or null for the root'),
    },
    (input) => {
      const id = createId();
      act({ type: 'node.create', id, ...input });
      return { id };
    },
  );

  tool(
    'update_sheet',
    'change',
    'Renames a sheet or a directory, moves it to another directory, opens a sheet for players or closes it.',
    {
      id: idSchema,
      name: nameSchema.optional(),
      parentId: idSchema
        .nullable()
        .optional()
        .describe('A directory, or null for the root'),
      open: z
        .boolean()
        .optional()
        .describe('Whether players see the sheet. Not for directories'),
    },
    ({ id, name, parentId, open }) => {
      const actions: Action[] = [];
      if (name !== undefined) actions.push({ type: 'node.rename', id, name });
      if (parentId !== undefined) {
        actions.push({ type: 'node.move', id, parentId, beforeId: null });
      }
      if (open !== undefined) actions.push({ type: 'node.setOpen', id, open });
      act(...actions);
    },
  );

  tool(
    'delete_sheet',
    'delete',
    'Deletes a sheet, or a directory with everything in it. Characters stay in the party without a place.',
    { id: idSchema },
    ({ id }) => {
      act({ type: 'node.delete', id });
    },
  );

  tool(
    'set_map_plan',
    'delete',
    'Draws the map of a sheet from rooms, walls and doors, replacing its previous plan completely: to change a part, get the plan with get_sheet and send it back whole. Drawings and tokens stay.',
    {
      sheetId: idSchema,
      widthFeet: widthFeetSchema,
      ...planSchema.shape,
      replaceImage: z
        .boolean()
        .default(false)
        .describe('Needed to replace a map uploaded as an image'),
    },
    ({ sheetId, widthFeet, replaceImage, ...plan }) => {
      const { map } = findSheet(getState(), sheetId);
      if (map?.image && !replaceImage) {
        throw new Error(
          'This sheet has an uploaded image. Nothing was changed. Use another sheet, or ask the user and pass replaceImage.',
        );
      }
      act({ type: 'map.setPlan', id: sheetId, widthFeet, plan });
      return { ok: true, warnings: checkPlan(plan, widthFeet) };
    },
  );

  tool(
    'prepare_image_upload',
    'read',
    'Returns an address for uploading map images, valid for 10 minutes. Send a file (PNG, JPEG or WebP, up to 20 MB) as the body of a POST request with its Content-Type: the answer has the id of the image for set_map_image. Keep the address secret.',
    {},
    () => ({ address: `${origin}/api/uploads/${tickets.create(partyId)}` }),
  );

  tool(
    'set_map_image',
    'delete',
    'Puts an uploaded image on a sheet as its map. First upload the file to the address from prepare_image_upload. Do this before placing characters, because the grid moves with the scale. Drawings and tokens stay.',
    {
      sheetId: idSchema,
      imageId: mapImageSchema.shape.id,
      width: mapImageSchema.shape.width.describe('Of the file, in pixels'),
      height: mapImageSchema.shape.height.describe('Of the file, in pixels'),
      widthFeet: widthFeetSchema.describe(
        'The width of the whole image in feet, margins included',
      ),
      grid: gridSchema
        .partial()
        .optional()
        .describe(
          'Offsets are in feet. If the image has its own grid, match it and pass visible: false',
        ),
      replaceMap: z
        .boolean()
        .default(false)
        .describe('Needed if the sheet already has a map'),
    },
    ({ sheetId, imageId, width, height, widthFeet, grid, replaceMap }) => {
      const { map } = findSheet(getState(), sheetId);
      if (map && !replaceMap) {
        throw new Error(
          'This sheet already has a map. Nothing was changed. Use another sheet, or ask the user and pass replaceMap.',
        );
      }
      if (images.get(imageId)?.partyId !== partyId) {
        throw new Error(
          'There is no image with this id. Nothing was changed. Upload the file first.',
        );
      }
      act(
        {
          type: 'map.setImage',
          id: sheetId,
          image: { id: imageId, width, height },
        },
        { type: 'map.configure', id: sheetId, widthFeet, grid },
      );
    },
  );

  tool(
    'configure_map',
    'change',
    'Changes the grid of a sheet or the width of its map in feet. For an uploaded image the width sets its scale.',
    {
      sheetId: idSchema,
      widthFeet: widthFeetSchema.optional(),
      grid: gridSchema.partial().optional(),
    },
    ({ sheetId, ...changes }) => {
      act({ type: 'map.configure', id: sheetId, ...changes });
    },
  );

  tool(
    'add_drawings',
    'change',
    'Adds labels, areas of effect (circle, cone) and lines on top of the map. x and y are the center of a circle, the apex of a cone, the top left corner of a text.',
    {
      sheetId: idSchema,
      drawings: z.array(drawingInputSchema).min(1).max(100),
    },
    ({ sheetId, drawings }) => {
      const added = drawings.map(toDrawing);
      act(
        ...added.map((drawing): Action => ({
          type: 'drawing.add',
          sheetId,
          drawing,
        })),
      );
      return { ids: added.map(({ id }) => id) };
    },
  );

  tool(
    'delete_drawings',
    'delete',
    'Deletes drawings and labels from a sheet.',
    { sheetId: idSchema, ids: idsSchema },
    ({ sheetId, ids }) => {
      act({ type: 'drawing.delete', sheetId, ids });
    },
  );

  tool(
    'search_bestiary',
    'read',
    'Finds standard D&D 5e monsters (SRD 5.1) by name, type and challenge rating. Returns up to 50 of them and the total number found. Put a found id into monsterId of create_characters.',
    {
      query: z
        .string()
        .max(100)
        .optional()
        .describe('Part of the Russian or English name'),
      type: z.enum(monsterTypes).optional(),
      minChallenge: z.number().min(0).max(30).optional(),
      maxChallenge: z.number().min(0).max(30).optional(),
      details: z
        .boolean()
        .default(false)
        .describe('Return the full stat blocks, for the first 5 only'),
    },
    ({ details, ...filter }) => {
      const found = findMonsters(bestiary, filter);
      return {
        total: found.length,
        monsters: details
          ? found.slice(0, 5)
          : found
              .slice(0, 50)
              .map(({ id, name, nameEn, type, challenge, maxHp, ac }) => ({
                id,
                name,
                nameEn,
                type,
                challenge,
                maxHp,
                ac,
              })),
      };
    },
  );

  tool(
    'list_icons',
    'read',
    'Icons for the tokens of characters: classes, townsfolk, animals, monsters. Characters from the bestiary already have one. Put a found id into iconId.',
    {},
    () =>
      Object.fromEntries(
        iconGroups.map(({ name, icons }) => [
          name,
          Object.fromEntries(icons.map((icon) => [icon.id, icon.name])),
        ]),
      ),
  );

  tool(
    'create_characters',
    'change',
    'Creates characters: opponents, allies, heroes. Several of the same kind get numbers in their names. Without positions they wait in the list and are not on the map.',
    {
      characters: z
        .array(
          z.strictObject({
            ...z.strictObject(profileShape).partial().shape,
            hidden: hiddenSchema.default(false),
            squad: squadSchema.optional(),
            templateId: idSchema
              .optional()
              .describe('Take the fields that are not given from a template'),
            monsterId: z
              .string()
              .max(64)
              .optional()
              .describe(
                'The same from the bestiary: an id from search_bestiary',
              ),
            count: z.int().min(1).max(50).default(1),
            positions: z
              .array(pointSchema)
              .max(50)
              .default([])
              .describe('One for each of count, on the sheet sheetId'),
          }),
        )
        .min(1)
        .max(50),
      sheetId: idSchema.optional().describe('Needed for positions'),
    },
    ({ characters, sheetId }) => {
      const state = getState();
      const names = state.characters.map(({ name }) => name);
      const sheet = sheetId ? findSheet(state, sheetId) : null;
      const created = characters.flatMap(
        ({ templateId, monsterId, count, positions, hidden, ...profile }) => {
          const template = state.templates.find(({ id }) => id === templateId);
          if (templateId && !template) throw new ActionError('not-found');
          if (positions.length > 0 && !sheet)
            throw new Error('Positions need sheetId.');
          const monster = bestiary.find(({ id }) => id === monsterId);
          if (monsterId && !monster) throw new Error('No such monsterId.');
          const total = Math.max(count, positions.length);
          return Array.from({ length: total }, (_, index): Character => {
            const base = template
              ? createFromTemplate(createId(), template, names)
              : monster
                ? createFromMonster(createId(), monster, names)
                : createCharacter(createId(), profile.role ?? 'enemy');
            const name =
              profile.name ??
              template?.name ??
              monster?.name ??
              roleNames[base.role];
            const numbered = total > 1 || !profile.name || names.includes(name);
            const position = positions[index];
            const limit = profile.maxHp ?? profile.hp ?? base.maxHp;
            const character = {
              ...base,
              ...profile,
              ...(hidden && { hidden }),
              name: numbered ? getNextName(name, names) : name,
              maxHp: Math.max(1, limit),
              hp: Math.min(profile.hp ?? limit, limit),
            };
            names.push(character.name);
            return {
              ...character,
              place:
                sheet && position
                  ? {
                      sheetId: sheet.id,
                      ...snap(sheet, character.sizeFeet, position),
                    }
                  : null,
            };
          });
        },
      );
      if (created.length > 200) throw new ActionError('limit');
      act(
        ...created.map((character): Action => ({
          type: 'character.create',
          character,
        })),
      );
      return created.map(({ id, name, place }) => ({ id, name, place }));
    },
  );

  tool(
    'update_characters',
    'change',
    'Changes the given fields of characters, the same way for all of them. For damage and healing use change_hp.',
    {
      ids: idsSchema,
      changes: z
        .strictObject({
          ...profileShape,
          initiative: characterSchema.shape.initiative.describe(
            'The rolled value with the bonus; puts a participant in its place in the turn order',
          ),
          locked: z.boolean().describe('The token cannot be moved by mouse'),
        })
        .partial(),
    },
    ({ ids, changes }) => {
      act({ type: 'character.update', ids, changes });
    },
  );

  tool(
    'change_hp',
    'change',
    'Deals damage to characters (temporary hit points are spent first) or heals them. Returns their hit points.',
    {
      ids: idsSchema,
      kind: z.enum(['damage', 'heal']),
      amount: z.int().min(1).max(9999),
    },
    ({ ids, kind, amount }) => {
      const delta = kind === 'damage' ? amount : -amount;
      act({ type: 'character.damage', ids, amount: delta });
      return getState()
        .characters.filter(({ id }) => ids.includes(id))
        .map((item) => ({
          id: item.id,
          name: item.name,
          hp: item.hp,
          maxHp: item.maxHp,
          tempHp: item.tempHp,
        }));
    },
  );

  tool(
    'place_characters',
    'change',
    'Puts characters on a sheet or moves them. A character stands on one sheet at a time.',
    {
      sheetId: idSchema,
      places: z
        .array(
          z.strictObject({
            id: idSchema,
            x: coordinateSchema,
            y: coordinateSchema,
          }),
        )
        .min(1)
        .max(200),
    },
    ({ sheetId, places }) => {
      const state = getState();
      const sheet = findSheet(state, sheetId);
      const snapped = places.map(({ id, ...point }) => {
        const character = state.characters.find((item) => item.id === id);
        if (!character) throw new ActionError('not-found');
        return { id, ...snap(sheet, character.sizeFeet, point) };
      });
      act({ type: 'character.place', sheetId, places: snapped });
      return snapped;
    },
  );

  tool(
    'remove_from_map',
    'change',
    'Takes the tokens of characters off the map. The characters stay in the party.',
    { ids: idsSchema },
    ({ ids }) => {
      act({ type: 'character.unplace', ids });
    },
  );

  tool(
    'delete_characters',
    'delete',
    'Deletes characters from the party completely.',
    { ids: idsSchema },
    ({ ids }) => {
      act({ type: 'character.delete', ids });
    },
  );

  tool(
    'assign_characters',
    'change',
    'Gives characters to a player, who can then move them and change their hit points, conditions, notes and picture, or takes them back. Assigned characters are visible to all players.',
    {
      ids: idsSchema,
      playerId: idSchema
        .nullable()
        .describe('An id from members of get_party, or null'),
    },
    ({ ids, playerId }) => {
      if (playerId && !members.get(partyId, playerId)) {
        throw new ActionError('not-found');
      }
      act({ type: 'character.assign', ids, playerId });
    },
  );

  tool(
    'set_visibility',
    'change',
    'Hides characters from players, for example an ambush, or shows them. To hide a whole location close its sheet with update_sheet instead.',
    { ids: idsSchema, hidden: hiddenSchema },
    ({ ids, hidden }) => {
      act({ type: 'character.setHidden', ids, hidden });
    },
  );

  tool(
    'set_squad',
    'change',
    'Puts characters into a named group in the list of characters, or returns them to the group of their role (heroes, allies, neutral, enemies). Players do not see the names of groups.',
    { ids: idsSchema, squad: squadSchema.nullable() },
    ({ ids, squad }) => {
      act({ type: 'character.setSquad', ids, squad });
    },
  );

  tool(
    'award_experience',
    'change',
    'Gives experience to characters, usually heroes after a combat. Levels do not change by themselves. A negative amount takes it back.',
    {
      ids: idsSchema,
      amount: z.int().min(-10_000_000).max(10_000_000),
      share: z
        .enum(['each', 'split'])
        .describe(
          'each: everyone gets amount; split: amount is divided evenly',
        ),
    },
    ({ ids, amount, share }) => {
      const each =
        share === 'each' ? amount : Math.trunc(amount / new Set(ids).size);
      act({ type: 'character.addExperience', ids, amount: each });
      return getState()
        .characters.filter(({ id }) => ids.includes(id))
        .map(({ id, name, experience = 0 }) => ({ id, name, experience }));
    },
  );

  tool(
    'search_spells',
    'read',
    'Finds D&D 5e spells (SRD 5.1) by name, level and class. Returns up to 50 of them and the total number found. Put a found id into addSpellIds of edit_character_sheet.',
    {
      query: z
        .string()
        .max(100)
        .optional()
        .describe('Part of the Russian or English name'),
      level: z.int().min(0).max(9).optional().describe('0 is a cantrip'),
      className: z.enum(spellClasses).optional(),
    },
    (filter) => {
      const found = findSpells(spells, filter);
      return { total: found.length, spells: found.slice(0, 50) };
    },
  );

  tool(
    'edit_character_sheet',
    'change',
    'Changes the character sheet (abilities, skills, attacks, items, spells) of one character and creates it if there is none. This is not a sheet of the map. Hit points, armor class, initiative bonus and experience are fields of the character itself: see update_characters and award_experience. To replace an attack, an item or a spell pass its id, without an id a new one is added. Read the current sheet with get_characters.',
    {
      id: idSchema.describe('The character'),
      changes: sheetChangesSchema
        .default({})
        .describe(
          'Fields that are not given stay. rank of a save or a skill: 0 no proficiency, 1 proficiency, 2 expertise; bonus is added on top of the computed one',
        ),
      attacks: z.array(withOptionalId(attackSchema)).max(50).default([]),
      items: z.array(withOptionalId(itemSchema)).max(50).default([]),
      spells: z.array(withOptionalId(spellSchema)).max(50).default([]),
      addSpellIds: z
        .array(z.string().max(64))
        .max(50)
        .default([])
        .describe('Ids from search_spells'),
    },
    ({ id, changes, addSpellIds, ...lists }) => {
      const character = getState().characters.find((item) => item.id === id);
      if (!character) throw new ActionError('not-found');
      const known = addSpellIds.map((spellId) => {
        const spell = spells.find((item) => item.id === spellId);
        if (!spell) throw new Error(`No such spell: ${spellId}.`);
        return toCharacterSpell(createId(), spell);
      });
      const actions: Action[] = [];
      if (!character.sheet) actions.push({ type: 'sheet.create', id });
      if (Object.keys(changes).length > 0) {
        actions.push({ type: 'sheet.update', id, changes });
      }
      for (const entry of lists.attacks) {
        const change = { list: 'attacks' as const, entry: withId(entry) };
        actions.push({ type: 'sheet.put', id, change });
      }
      for (const entry of lists.items) {
        const change = { list: 'items' as const, entry: withId(entry) };
        actions.push({ type: 'sheet.put', id, change });
      }
      for (const entry of [...lists.spells, ...known]) {
        const change = { list: 'spells' as const, entry: withId(entry) };
        actions.push({ type: 'sheet.put', id, change });
      }
      if (actions.length > 0) act(...actions);
      return getState().characters.find((item) => item.id === id)?.sheet;
    },
  );

  tool(
    'delete_from_character_sheet',
    'delete',
    'Deletes attacks, items or spells from the character sheet of one character.',
    { id: idSchema, list: z.enum(sheetListNames), entryIds: idsSchema },
    ({ id, list, entryIds }) => {
      act(
        ...entryIds.map((entryId): Action => ({
          type: 'sheet.remove',
          id,
          list,
          entryId,
        })),
      );
    },
  );

  tool(
    'roll_check',
    'change',
    'Rolls a check, a saving throw, an attack or damage with the bonuses from a character sheet. The result goes to the log. Hits and damage are not applied: use change_hp.',
    { id: idSchema, roll: sheetRollSchema, mode: modeSchema },
    ({ id, roll, mode }) => {
      const [rolled] = act({ type: 'sheet.roll', id, roll, mode });
      if (rolled?.type !== 'sheet.rolled') return null;
      const { title, dice, bonus, dropped } = rolled;
      const total = dice
        .flatMap(({ results }) => results)
        .reduce((sum, result) => sum + result, bonus);
      return { title, dice, bonus, dropped, total };
    },
  );

  tool(
    'create_template',
    'change',
    'Saves a template to the library, from which new numbered characters are created.',
    {
      ...z.strictObject(profileShape).partial().shape,
      name: nameSchema,
    },
    ({ hp: ignored, ...profile }) => {
      void ignored;
      const { initiative, locked, place, ...base } = createCharacter(
        createId(),
        profile.role ?? 'enemy',
      );
      void [initiative, locked, place];
      const full = profile.maxHp ?? base.maxHp;
      const template = { ...base, ...profile, hp: full };
      act({ type: 'template.create', template });
      return { id: template.id };
    },
  );

  tool(
    'delete_template',
    'delete',
    'Deletes a template from the library. Characters created from it stay.',
    { id: idSchema },
    ({ id }) => {
      act({ type: 'template.delete', id });
    },
  );

  tool(
    'start_combat',
    'change',
    'Starts a combat with the given characters. Then call change_turn to begin the first round.',
    {
      ids: idsSchema,
      roll: z
        .enum(['all', 'except-heroes', 'none'])
        .default('all')
        .describe(
          'Who gets a rolled initiative. Use except-heroes when the players roll their own dice',
        ),
      surprisedIds: z
        .array(idSchema)
        .max(200)
        .default([])
        .describe(
          'Surprised participants: they do not move or act on their first turn, the mark disappears when that turn ends',
        ),
    },
    ({ ids, roll, surprisedIds }) => {
      const { combat, characters } = getState();
      if (combat) throw new Error('A combat is already running.');
      const rolled = characters.filter(
        (item) =>
          ids.includes(item.id) &&
          (roll === 'all' || (roll !== 'none' && item.role !== 'hero')),
      );
      const start: Action = { type: 'combat.start', ids, surprisedIds };
      if (rolled.length === 0) act(start);
      else {
        const rolledIds = rolled.map(({ id }) => id);
        act(start, { type: 'combat.rollInitiative', ids: rolledIds });
      }
      return summarizeCombat(getState());
    },
  );

  tool(
    'change_participants',
    'change',
    'Adds characters to the running combat or removes them from it.',
    { ids: idsSchema, change: z.enum(['add', 'remove']) },
    ({ ids, change }) => {
      act({ type: change === 'add' ? 'combat.add' : 'combat.remove', ids });
      return summarizeCombat(getState());
    },
  );

  tool(
    'set_surprised',
    'change',
    'Marks participants of the combat as surprised or removes the mark.',
    { ids: idsSchema, surprised: z.boolean() },
    ({ ids, surprised }) => {
      act({ type: 'combat.setSurprised', ids, surprised });
      return summarizeCombat(getState());
    },
  );

  tool(
    'roll_initiative',
    'change',
    'Rolls initiative for participants of the combat and puts them in their places in the turn order. Players can roll it themselves for the characters assigned to them: ask the user before rolling for those.',
    { ids: idsSchema, mode: modeSchema },
    ({ ids, mode }) => {
      act({ type: 'combat.rollInitiative', ids, mode });
      return summarizeCombat(getState());
    },
  );

  tool(
    'change_turn',
    'change',
    'Passes the turn to the next participant, or back to the previous one.',
    { direction: z.enum(['next', 'previous']).default('next') },
    ({ direction }) => {
      act({ type: 'combat.turn', step: direction === 'next' ? 1 : -1 });
      return summarizeCombat(getState());
    },
  );

  tool(
    'end_combat',
    'delete',
    'Ends the combat. Experience is not given by itself: use award_experience.',
    {},
    () => {
      act({ type: 'combat.end' });
    },
  );

  tool(
    'roll_dice',
    'change',
    'Rolls dice on the server. The result goes to the log that everyone sees.',
    {
      ...diceSchema.shape,
      count: diceSchema.shape.count.default(1),
      modifier: diceSchema.shape.modifier.default(0),
    },
    (dice) => {
      const [rolled] = act({ type: 'dice.roll', dice });
      if (rolled?.type !== 'dice.rolled') return null;
      const total = rolled.results.reduce(
        (sum, result) => sum + result,
        dice.modifier,
      );
      return { results: rolled.results, modifier: dice.modifier, total };
    },
  );

  tool(
    'show_sheet',
    'change',
    'Opens a sheet on the screens of everyone who has the party open. A closed sheet becomes open for players.',
    { sheetId: idSchema },
    ({ sheetId }) => {
      realtime.show(partyId, agent, sheetId);
    },
  );
}
