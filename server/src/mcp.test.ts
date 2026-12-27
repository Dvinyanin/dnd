import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';
import type { PartyState, ServerToClientEvents } from '@dnd/shared';
import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test';
import { createApp } from './app.ts';
import {
  createParty,
  invite,
  openSocket,
  register,
  send,
  signInAsSystem,
  systemUser,
  type TestSocket,
  type TestUser,
} from './test-users.ts';

let dataDir: string;
let app: Awaited<ReturnType<typeof createApp>>;
let address: string;
let partyId: string;
let agent: Client;
let socket: TestSocket;
let admin: TestUser;

const getEndpoint = (id: string) => new URL(`${address}/api/parties/${id}/mcp`);

async function createKey({ cookie }: TestUser) {
  const path = `/api/parties/${partyId}/agent-key`;
  const response = await send(address, 'POST', path, { cookie });
  return ((await response.json()) as { key: string }).key;
}

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'dnd-mcp-'));
  app = await createApp({ dataDir, systemUser });
  address = await app.listen({ host: '127.0.0.1', port: 0 });
  admin = await signInAsSystem(address);
  partyId = await createParty(address, admin);
  socket = openSocket(address, admin.cookie);
  agent = new Client({ name: 'test', version: '1.0.0' });
  await agent.connect(
    new StreamableHTTPClientTransport(getEndpoint(partyId), {
      requestInit: {
        headers: { Authorization: `Bearer ${await createKey(admin)}` },
      },
    }),
  );
});

afterEach(async () => {
  await agent.close();
  socket.disconnect();
  await app.close();
  await rm(dataDir, { recursive: true, force: true });
});

async function call(name: string, input: Record<string, unknown> = {}) {
  const result = await agent.callTool({ name, arguments: input });
  const [content] = result.content;
  const text = content?.type === 'text' ? content.text : '';
  return { text, failed: result.isError === true };
}

async function run<T = unknown>(name: string, input = {}): Promise<T> {
  const { text, failed } = await call(name, input);
  if (failed) throw new Error(text);
  return JSON.parse(text) as T;
}

async function getState(): Promise<PartyState> {
  const joined = await socket.emitWithAck('join', partyId, 'client-0001');
  if (!joined.ok) throw new Error(joined.error);
  return joined.party.state;
}

const plan = {
  widthFeet: 60,
  heightFeet: 40,
  areas: [{ shape: 'rect', x: 5, y: 5, width: 30, height: 20, name: 'Погреб' }],
  doors: [{ kind: 'door', from: { x: 35, y: 10 }, to: { x: 35, y: 15 } }],
};

const createSheet = async () =>
  (await run<{ id: string }>('create_sheet', { name: 'Подвал' })).id;

test('the agent gets instructions and described tools', async () => {
  expect(agent.getInstructions()).toContain('get_party');
  const { tools } = await agent.listTools();
  expect(tools.length).toBeGreaterThan(20);
  for (const { description, inputSchema } of tools) {
    expect(description).toBeTruthy();
    expect(inputSchema.type).toBe('object');
  }
});

test('the endpoint needs the key of a game master of this party', async () => {
  const request = async (id: string, key: string) =>
    (
      await fetch(getEndpoint(id), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        body: '{}',
      })
    ).status;
  const key = await createKey(admin);
  expect(await request(partyId, 'wrong')).toBe(401);
  expect(await request(await createParty(address, admin), key)).toBe(401);
  expect(await request(partyId, key)).toBe(400);

  const path = `/api/parties/${partyId}/members/${admin.id}`;
  const { cookie } = admin;
  await send(address, 'PUT', path, { cookie, body: { isMaster: false } });
  expect(await request(partyId, key)).toBe(403);
});

test('the agent opens sheets and gives characters to players', async () => {
  const token = await invite(address, admin, partyId);
  const { id: playerId } = await register(address, token, 'Bob');
  const sheetId = await createSheet();
  await run('update_sheet', { id: sheetId, open: true });
  const [hero] = await run<{ id: string }[]>('create_characters', {
    characters: [{ role: 'hero' }],
  });
  await run('assign_characters', { ids: [hero?.id], playerId });
  const wrong = { ids: [hero?.id], playerId: 'missing-0001' };
  expect((await call('assign_characters', wrong)).failed).toBe(true);
  expect(await run('get_party')).toMatchObject({
    members: [{ name: 'admin' }, { id: playerId, isMaster: false }],
    nodes: [{ id: sheetId, open: true }],
    characters: [{ playerId }],
  });
});

test('a map built by the agent reaches people in the party', async () => {
  await getState();
  const onAction = vi.fn<ServerToClientEvents['action']>();
  const onShow = vi.fn<ServerToClientEvents['show']>();
  socket.on('action', onAction);
  socket.on('show', onShow);

  const sheetId = await createSheet();
  const result = await run('set_map_plan', { sheetId, ...plan });
  expect(result).toEqual({ ok: true, warnings: [] });
  await run('show_sheet', { sheetId });

  await vi.waitFor(() => expect(onShow).toHaveBeenCalledWith(sheetId));
  expect(onAction).toHaveBeenCalledTimes(3);
  expect(onAction.mock.lastCall?.[2]).toBe('Агент');
  const { nodes } = await getState();
  expect(nodes[0]?.map).toMatchObject({
    widthFeet: 60,
    plan: {
      heightFeet: 40,
      background: 'rock',
      areas: [{ name: 'Погреб', surface: 'stone', walls: true }],
    },
  });
});

test('an uploaded map is not replaced without an explicit flag', async () => {
  const sheetId = await createSheet();
  await getState();
  const image = { id: 'image-0001', width: 100, height: 100 };
  await socket.emitWithAck('act', { type: 'map.setImage', id: sheetId, image });

  const refused = await call('set_map_plan', { sheetId, ...plan });
  expect(refused.failed).toBe(true);
  expect(refused.text).toContain('replaceImage');
  expect((await getState()).nodes[0]?.map?.image).toEqual(image);

  await run('set_map_plan', { sheetId, ...plan, replaceImage: true });
  expect((await getState()).nodes[0]?.map?.image).toBeUndefined();
});

test('an image uploaded by the agent becomes the map of a sheet', async () => {
  const sheetId = await createSheet();
  const upload = await run<{ address: string }>('prepare_image_upload');
  expect(upload.address).toContain(address);
  const response = await fetch(upload.address, {
    method: 'POST',
    headers: { 'Content-Type': 'image/png' },
    body: Buffer.from('89504e470d0a1a0a00000000', 'hex'),
  });
  const { id: imageId } = (await response.json()) as { id: string };
  const input = { sheetId, imageId, width: 1200, height: 800, widthFeet: 150 };

  const missing = await call('set_map_image', {
    ...input,
    imageId: 'missing-0001',
  });
  expect(missing.failed).toBe(true);
  expect(missing.text).toContain('Upload the file first');
  expect((await getState()).nodes[0]?.map).toBeUndefined();

  await run('set_map_image', { ...input, grid: { offsetX: 2 } });
  expect((await getState()).nodes[0]?.map).toMatchObject({
    image: { id: imageId, width: 1200, height: 800 },
    widthFeet: 150,
    grid: { cellFeet: 5, offsetX: 2 },
  });

  const refused = await call('set_map_image', { ...input, widthFeet: 90 });
  expect(refused.failed).toBe(true);
  expect(refused.text).toContain('replaceMap');
  expect((await getState()).nodes[0]?.map?.widthFeet).toBe(150);

  await run('set_map_image', { ...input, widthFeet: 90, replaceMap: true });
  expect((await getState()).nodes[0]?.map?.widthFeet).toBe(90);
});

test('opponents are numbered, snapped to cells and fight', async () => {
  const sheetId = await createSheet();
  const created = await run<{ id: string; name: string }[]>(
    'create_characters',
    {
      sheetId,
      characters: [
        {
          name: 'Гоблин',
          maxHp: 7,
          ac: 15,
          count: 3,
          positions: [
            { x: 11, y: 11 },
            { x: 18, y: 12 },
          ],
        },
        { name: 'Тордек', role: 'hero', maxHp: 20, hp: 12 },
      ],
    },
  );
  const { characters } = await getState();
  expect(
    characters.map(({ name, role, hp, maxHp, place }) => [
      name,
      role,
      hp,
      maxHp,
      place && [place.x, place.y],
    ]),
  ).toEqual([
    ['Гоблин 1', 'enemy', 7, 7, [12.5, 12.5]],
    ['Гоблин 2', 'enemy', 7, 7, [17.5, 12.5]],
    ['Гоблин 3', 'enemy', 7, 7, null],
    ['Тордек', 'hero', 12, 20, null],
  ]);

  const ids = created.map(({ id }) => id);
  await run('start_combat', { ids, roll: 'except-heroes' });
  const afterStart = await getState();
  expect(afterStart.characters.map((item) => item.initiative)).toEqual([
    expect.any(Number),
    expect.any(Number),
    expect.any(Number),
    null,
  ]);
  expect((await call('start_combat', { ids })).text).toContain('already');

  await run('update_characters', {
    ids: [ids[3]],
    changes: { initiative: 99 },
  });
  const turn = await run<{ round: number; currentId: string }>('change_turn');
  expect(turn).toMatchObject({ round: 1, currentId: ids[3] });

  const [goblin] = await run<{ hp: number }[]>('change_hp', {
    ids: [ids[0]],
    kind: 'damage',
    amount: 5,
  });
  expect(goblin?.hp).toBe(2);
  expect((await getState()).log.at(-1)).toMatchObject({
    kind: 'hp',
    author: 'Агент',
  });
});

test('templates give new characters their fields', async () => {
  const { id: templateId } = await run<{ id: string }>('create_template', {
    name: 'Волк',
    maxHp: 11,
    ac: 13,
  });
  await run('create_characters', {
    characters: [
      { templateId, count: 2 },
      { templateId, name: 'Вожак', maxHp: 20 },
    ],
  });
  const { characters } = await getState();
  expect(characters.map(({ name, hp, ac }) => [name, hp, ac])).toEqual([
    ['Волк 1', 11, 13],
    ['Волк 2', 11, 13],
    ['Вожак', 20, 13],
  ]);
});

test('monsters come from the bestiary with their stats', async () => {
  const { total, monsters } = await run<{
    total: number;
    monsters: { id: string }[];
  }>('search_bestiary', { query: 'owlbear' });
  expect(total).toBe(1);
  await run('create_characters', {
    characters: [{ monsterId: monsters[0]?.id, count: 2 }],
  });
  const { characters } = await getState();
  expect(
    characters.map(({ name, hp, ac, sizeFeet }) => [name, hp, ac, sizeFeet]),
  ).toEqual([
    ['Совомедведь 1', 59, 13, 10],
    ['Совомедведь 2', 59, 13, 10],
  ]);
  expect(characters[0]?.notes).toContain('Мультиатака');

  const unknown = await call('create_characters', {
    characters: [{ monsterId: 'nobody' }],
  });
  expect(unknown.failed).toBe(true);
});

test('characters get icons from the list', async () => {
  const icons = await run<Record<string, Record<string, string>>>('list_icons');
  const ids = Object.values(icons).flatMap((group) => Object.keys(group));
  expect(ids).toContain('wizard-face');
  await run('create_characters', { characters: [{ iconId: 'wizard-face' }] });
  expect((await getState()).characters[0]?.iconId).toBe('wizard-face');

  const unknown = await call('create_characters', {
    characters: [{ iconId: 'nothing' }],
  });
  expect(unknown.failed).toBe(true);
});

test('drawings are placed in feet from their first point', async () => {
  const sheetId = await createSheet();
  const { ids } = await run<{ ids: string[] }>('add_drawings', {
    sheetId,
    drawings: [
      { kind: 'text', x: 5, y: 5, text: 'Ловушка' },
      {
        kind: 'line',
        points: [
          { x: 10, y: 10 },
          { x: 20, y: 15 },
        ],
      },
      { kind: 'cone', x: 0, y: 0, length: 15, degrees: 90 },
    ],
  });
  const drawings = (await getState()).nodes[0]?.drawings;
  expect(drawings).toMatchObject([
    { kind: 'text', text: 'Ловушка' },
    { kind: 'line', x: 10, y: 10, points: [0, 0, 10, 5] },
    { kind: 'cone', angle: Math.PI / 2 },
  ]);
  await run('delete_drawings', { sheetId, ids });
  expect((await getState()).nodes[0]?.drawings).toEqual([]);
});

test('a call with several changes applies all of them or none', async () => {
  const id = await createSheet();
  const failed = await call('update_sheet', {
    id,
    name: 'Renamed',
    parentId: 'missing-0001',
  });
  expect(failed.failed).toBe(true);
  expect(failed.text).toContain('Nothing was changed');
  expect((await getState()).nodes[0]?.name).toBe('Подвал');
});

test('dice are rolled on the server', async () => {
  const { results, total } = await run<{ results: number[]; total: number }>(
    'roll_dice',
    { count: 2, sides: 6, modifier: 3 },
  );
  expect(results).toHaveLength(2);
  expect(total).toBe((results[0] ?? 0) + (results[1] ?? 0) + 3);
});

test('the agent fills a character sheet and rolls from it', async () => {
  const [hero] = await run<{ id: string }[]>('create_characters', {
    characters: [{ name: 'Мерлин', role: 'hero' }],
  });
  const id = hero?.id;
  const sheet = await run<{ attacks: { id: string }[]; spells: unknown[] }>(
    'edit_character_sheet',
    {
      id,
      changes: {
        level: 5,
        abilities: { int: 18 },
        skills: { arcana: { rank: 1, bonus: 0 } },
        spellAbility: 'int',
      },
      attacks: [
        {
          name: 'Посох',
          ability: 'str',
          proficient: true,
          bonus: 0,
          damage: '1к6',
          addAbility: true,
          damageType: 'дробящий',
          notes: '',
        },
      ],
      addSpellIds: ['fireball'],
    },
  );
  expect(sheet).toMatchObject({
    level: 5,
    abilities: { int: 18, str: 10 },
    attacks: [{ name: 'Посох' }],
    spells: [{ name: 'Огненный шар', damage: '8к6', check: 'dex' }],
  });
  const roll = { kind: 'skill', skill: 'arcana' };
  const check = await run<{ total: number; dropped: number }>('roll_check', {
    id,
    roll,
    mode: 'advantage',
  });
  expect(check).toMatchObject({ title: 'Магия', bonus: 7 });
  expect(check.total - 7).toBeGreaterThanOrEqual(check.dropped);

  await run('delete_from_character_sheet', {
    id,
    list: 'attacks',
    entryIds: [sheet.attacks[0]?.id],
  });
  const [character] = (await getState()).characters;
  expect(character?.sheet?.attacks).toEqual([]);
  expect(await run('search_spells', { query: 'fireball' })).toMatchObject({
    total: 2,
  });
});

test('the agent prepares an ambush and gives experience for it', async () => {
  const created = await run<{ id: string }[]>('create_characters', {
    characters: [
      { name: 'Эльф', role: 'hero', count: 2 },
      { monsterId: 'goblin', hidden: true, squad: 'Засада', count: 2 },
    ],
  });
  const [elf = '', other = '', goblin = ''] = created.map(({ id }) => id);
  const combat = await run('start_combat', {
    ids: [elf, other, goblin],
    surprisedIds: [elf],
  });
  expect(combat).toMatchObject({ surprisedIds: [elf] });
  await run('set_surprised', { ids: [other], surprised: true });
  await run('set_visibility', { ids: [goblin], hidden: false });
  await run('end_combat');
  const experience = await run('award_experience', {
    ids: [elf, other],
    amount: 101,
    share: 'split',
  });
  expect(experience).toMatchObject([{ experience: 50 }, { experience: 50 }]);
  const { characters } = await run<{ characters: unknown[] }>('get_party');
  expect(characters).toMatchObject([
    { hidden: false, squad: null, experience: 50 },
    { experience: 50 },
    { hidden: false, squad: 'Засада' },
    { hidden: true, squad: 'Засада' },
  ]);
});
