import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  applyAction,
  createCharacter,
  createPartyState,
  emptyLive,
  maxPortraitBytes,
  type Action,
  type ServerToClientEvents,
  type TreeNode,
} from '@dnd/shared';
import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test';
import { createAccountStore } from './account-store.ts';
import { createApp } from './app.ts';
import { hashPassword } from './password.ts';
import { setUpSystemUser } from './system-user.ts';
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
let clients: TestSocket[];
let admin: TestUser;

async function start() {
  app = await createApp({ dataDir, systemUser });
  address = await app.listen({ host: '127.0.0.1', port: 0 });
  admin = await signInAsSystem(address);
}

async function stop() {
  clients.forEach((client) => client.disconnect());
  clients = [];
  await app.close();
}

beforeEach(async () => {
  clients = [];
  dataDir = await mkdtemp(joinPath(tmpdir(), 'dnd-test-'));
  await start();
});

afterEach(async () => {
  await stop();
  await rm(dataDir, { recursive: true, force: true });
});

async function join(user: TestUser, partyId: string) {
  const client = openSocket(address, user.cookie);
  clients.push(client);
  const onAction = vi.fn<ServerToClientEvents['action']>();
  const onUsers = vi.fn<ServerToClientEvents['users']>();
  client.on('action', onAction);
  client.on('users', onUsers);
  const onLive = vi.fn<ServerToClientEvents['live']>();
  const onCursor = vi.fn<ServerToClientEvents['cursor']>();
  const onShow = vi.fn<ServerToClientEvents['show']>();
  client.on('live', onLive);
  client.on('cursor', onCursor);
  client.on('show', onShow);
  const onChanges = vi.fn<ServerToClientEvents['changes']>();
  const onRefresh = vi.fn<ServerToClientEvents['refresh']>();
  client.on('changes', onChanges);
  client.on('refresh', onRefresh);
  const clientId = `client-${clients.length}`;
  const enter = () => client.emitWithAck('join', partyId, clientId);
  const joined = await enter();
  return {
    client,
    clientId,
    user,
    enter,
    joined,
    onAction,
    onUsers,
    onLive,
    onCursor,
    onShow,
    onChanges,
    onRefresh,
  };
}

const addMember = async (partyId: string, name: string) =>
  register(address, await invite(address, admin, partyId), name);

const setMaster = (partyId: string, userId: string, isMaster: boolean) =>
  send(address, 'PUT', `/api/parties/${partyId}/members/${userId}`, {
    cookie: admin.cookie,
    body: { isMaster },
  });

async function joinAsMaster(partyId: string, name: string) {
  const user = await addMember(partyId, name);
  await setMaster(partyId, user.id, true);
  return join(user, partyId);
}

const memberOf = ({ id, name }: TestUser) => ({ id, name });

const sheet: TreeNode = {
  id: 'sheet-0001',
  parentId: null,
  kind: 'sheet',
  name: 'Forest',
};

const createSheet: Action = { type: 'node.create', ...sheet };

test('health endpoint responds', async () => {
  const response = await fetch(`${address}/api/health`);
  expect(await response.json()).toEqual({ status: 'ok' });
});

test('a party needs a name', async () => {
  expect(
    (
      await send(address, 'POST', '/api/parties', {
        cookie: admin.cookie,
        body: { name: '  ' },
      })
    ).status,
  ).toBe(400);
});

test('an unknown party cannot be joined', async () => {
  const { joined } = await join(admin, 'missing');
  expect(joined).toEqual({ ok: false, error: 'not-found' });
});

test('an action reaches everyone in the party and nobody else', async () => {
  const partyId = await createParty(address, admin);
  const ann = await join(admin, partyId);
  const bob = await joinAsMaster(partyId, 'Bob');
  const stranger = await join(admin, await createParty(address, admin));

  expect(await ann.client.emitWithAck('act', createSheet)).toEqual({
    ok: true,
  });

  await vi.waitFor(() => {
    expect(ann.onAction).toHaveBeenCalledWith(
      1,
      createSheet,
      admin.name,
      expect.any(Number),
    );
    expect(bob.onAction).toHaveBeenCalledWith(
      1,
      createSheet,
      admin.name,
      expect.any(Number),
    );
  });
  expect(stranger.onAction).not.toHaveBeenCalled();
});

test('everyone sees who is in the party', async () => {
  const partyId = await createParty(address, admin);
  const ann = await join(admin, partyId);
  const bob = await joinAsMaster(partyId, 'Bob');
  const names = () =>
    ann.onUsers.mock.lastCall?.[0].map((user) => user.name) ?? [];

  await vi.waitFor(() => expect(names()).toEqual(['admin', 'Bob']));
  bob.client.disconnect();
  await vi.waitFor(() => expect(names()).toEqual(['admin']));
});

test('invalid actions are rejected and change nothing', async () => {
  const partyId = await createParty(address, admin);
  const ann = await join(admin, partyId);
  const malformed = { type: 'node.create', name: 'No id' } as never;

  expect(await ann.client.emitWithAck('act', malformed)).toEqual({
    ok: false,
    error: 'invalid',
  });
  expect(
    await ann.client.emitWithAck('act', {
      type: 'node.delete',
      id: 'missing-1',
    }),
  ).toEqual({ ok: false, error: 'not-found' });

  const { joined } = await joinAsMaster(partyId, 'Bob');
  expect(joined).toEqual({
    ok: true,
    party: { rev: 0, state: createPartyState('Party') },
    members: expect.any(Array),
  });
});

test('the server rolls the dice and everyone gets the same result', async () => {
  const partyId = await createParty(address, admin);
  const ann = await join(admin, partyId);
  const bob = await joinAsMaster(partyId, 'Bob');
  const dice = { count: 3, sides: 6, modifier: 2 } as const;
  await ann.client.emitWithAck('act', { type: 'dice.roll', dice });

  await vi.waitFor(() => expect(bob.onAction).toHaveBeenCalled());
  const action = bob.onAction.mock.lastCall?.[1];
  expect(ann.onAction.mock.lastCall?.[1]).toEqual(action);
  expect(action).toMatchObject({ type: 'dice.rolled', dice });
  const results = action?.type === 'dice.rolled' ? action.results : [];
  expect(results).toHaveLength(3);
  expect(results.every((result) => result >= 1 && result <= 6)).toBe(true);
});

test('a client cannot send a ready dice result', async () => {
  const ann = await join(admin, await createParty(address, admin));
  const forged = {
    type: 'dice.rolled',
    dice: { count: 1, sides: 20, modifier: 0 },
    results: [20],
  } as never;
  expect(await ann.client.emitWithAck('act', forged)).toEqual({
    ok: false,
    error: 'invalid',
  });
});

test('others see what a user is doing, including those who join later', async () => {
  const partyId = await createParty(address, admin);
  const ann = await join(admin, partyId);
  const bob = await joinAsMaster(partyId, 'Bob');
  const live = {
    ...emptyLive,
    sheetId: 'sheet-0001',
    area: { x: 0, y: 0, width: 50, height: 30, time: 1 },
  };
  ann.client.emit('live', live);
  await vi.waitFor(() =>
    expect(bob.onLive).toHaveBeenCalledWith(ann.clientId, live),
  );
  expect(ann.onLive).not.toHaveBeenCalled();

  const late = await joinAsMaster(partyId, 'Late');
  await vi.waitFor(() =>
    expect(late.onLive).toHaveBeenCalledWith(ann.clientId, live),
  );
});

test('players see a cursor only where it gives nothing away', async () => {
  const partyId = await createParty(address, admin);
  const master = await join(admin, partyId);
  const other = await joinAsMaster(partyId, 'Ann');
  const player = await join(await addMember(partyId, 'Bob'), partyId);
  const act = (action: Action) => master.client.emitWithAck('act', action);
  await act(createSheet);
  const goblin = createGoblin('goblin-01', 'sheet-0001');
  if (goblin.type !== 'character.create') throw new Error('Wrong action');
  await act({ ...goblin, character: { ...goblin.character, hidden: true } });

  const move = async (x: number, isSeen: boolean) => {
    const cursor = { sheetId: 'sheet-0001', x, y: 5, time: x };
    master.client.emit('cursor', cursor);
    await vi.waitFor(() =>
      expect(other.onCursor).toHaveBeenLastCalledWith(master.clientId, cursor),
    );
    await vi.waitFor(() =>
      expect(player.onCursor).toHaveBeenCalledTimes(
        other.onCursor.mock.calls.length,
      ),
    );
    expect(player.onCursor).toHaveBeenLastCalledWith(
      master.clientId,
      isSeen ? cursor : null,
    );
  };
  await move(1, false);
  await act({ type: 'node.setOpen', id: 'sheet-0001', open: true });
  await move(2, true);
  const live = { ...emptyLive, sheetId: 'sheet-0001' };
  const drag = [{ id: 'goblin-01', x: 3, y: 5 }];
  master.client.emit('live', { ...live, drag });
  await move(3, false);
  master.client.emit('live', live);
  await move(4, true);
  expect(master.onCursor).not.toHaveBeenCalled();

  master.client.emit('cursor', { sheetId: 'sheet-0001', x: 'left' } as never);
  await move(5, true);
  expect(other.onCursor).toHaveBeenCalledTimes(5);
});

test('a sheet can be shown to everyone else', async () => {
  const partyId = await createParty(address, admin);
  const ann = await join(admin, partyId);
  const bob = await joinAsMaster(partyId, 'Bob');
  await ann.client.emitWithAck('act', createSheet);
  ann.client.emit('show', 'sheet-0001');
  await vi.waitFor(() => expect(bob.onShow).toHaveBeenCalledWith('sheet-0001'));
  expect(ann.onShow).not.toHaveBeenCalled();
});

test('a party survives a server restart', async () => {
  const partyId = await createParty(address, admin);
  const ann = await join(admin, partyId);
  await ann.client.emitWithAck('act', createSheet);

  await stop();
  await start();

  const { joined } = await join(admin, partyId);
  expect(joined).toEqual({
    ok: true,
    party: { rev: 1, state: { ...createPartyState('Party'), nodes: [sheet] } },
    members: [{ ...memberOf(admin), isOwner: true, isMaster: true }],
  });
});

const post = (path: string, user?: TestUser, body?: unknown) =>
  send(address, 'POST', path, {
    cookie: user?.cookie ?? '',
    ...(body !== undefined && { body }),
  });

test('nothing but signing in works without an account', async () => {
  const partyId = await createParty(address, admin);
  const requests: [string, string][] = [
    ['GET', '/api/parties'],
    ['POST', '/api/parties'],
    ['POST', '/api/parties/import'],
    ['GET', `/api/parties/${partyId}/export`],
    ['POST', `/api/parties/${partyId}/images`],
    ['POST', `/api/parties/${partyId}/mcp`],
    ['POST', '/api/invites'],
    ['GET', '/api/users'],
    ['POST', `/api/users/${admin.id}/password-reset`],
    ['GET', '/api/images/missing'],
    ['PUT', '/api/me/name'],
  ];
  for (const [method, path] of requests) {
    expect((await send(address, method, path)).status, path).toBe(401);
  }

  const client = openSocket(address, 'dnd_session=forged');
  clients.push(client);
  const onError = vi.fn<(error: Error) => void>();
  client.on('connect_error', onError);
  await vi.waitFor(() => expect(onError).toHaveBeenCalled());
  expect(onError.mock.lastCall?.[0].message).toBe('unauthorized');
});

test('the session cookie is closed to scripts and to other sites', async () => {
  const response = await post('/api/sign-in', undefined, systemUser);
  const cookie = response.headers.get('set-cookie');
  expect(cookie).toContain('HttpOnly');
  expect(cookie).toContain('SameSite=Lax');
  const wrong = { ...systemUser, password: 'wrong-password' };
  expect((await post('/api/sign-in', undefined, wrong)).status).toBe(401);
  const unknown = { ...systemUser, login: 'nobody' };
  expect((await post('/api/sign-in', undefined, unknown)).status).toBe(401);
});

test('an invite to the site works once and gives no party', async () => {
  const partyId = await createParty(address, admin);
  const token = await invite(address, admin);
  const ann = await register(address, token, 'Анна');
  expect(ann.name).toBe('Анна');

  const parties = await send(address, 'GET', '/api/parties', ann);
  expect(await parties.json()).toEqual([]);
  expect((await join(ann, partyId)).joined).toEqual({
    ok: false,
    error: 'not-found',
  });

  const account = { login: 'other', name: 'Other', password: 'password' };
  const again = { ...account, invite: token };
  expect((await post('/api/register', undefined, again)).status).toBe(410);

  const taken = {
    ...account,
    login: 'АННА',
    invite: await invite(address, ann),
  };
  expect((await post('/api/register', undefined, taken)).status).toBe(409);
  const fixed = { ...taken, login: 'other' };
  expect((await post('/api/register', undefined, fixed)).status).toBe(200);
});

test('a party invite adds a player, with an account or without', async () => {
  const partyId = await createParty(address, admin);
  const bob = await addMember(partyId, 'Bob');
  const ann = await register(address, await invite(address, admin), 'Ann');
  const token = await invite(address, admin, partyId);
  expect(
    await (await post(`/api/invites/${token}/accept`, ann)).json(),
  ).toEqual({ partyId });
  expect((await post(`/api/invites/${token}/accept`, ann)).status).toBe(410);

  const { joined } = await join(ann, partyId);
  expect(joined.ok && joined.members).toEqual([
    { ...memberOf(admin), isOwner: true, isMaster: true },
    { ...memberOf(bob), isOwner: false, isMaster: false },
    { ...memberOf(ann), isOwner: false, isMaster: false },
  ]);
});

test('a game master cannot invite, change roles or remove members', async () => {
  const partyId = await createParty(address, admin);
  const bob = await addMember(partyId, 'Bob');
  await setMaster(partyId, bob.id, true);
  const path = `/api/parties/${partyId}`;
  const { cookie } = bob;
  expect((await post(`${path}/invites`, bob)).status).toBe(403);
  const body = { isMaster: false };
  const member = `${path}/members/${admin.id}`;
  expect((await send(address, 'PUT', member, { cookie, body })).status).toBe(
    403,
  );
  expect((await send(address, 'DELETE', member, { cookie })).status).toBe(403);
});

test('the owner can stop being a game master and return', async () => {
  const partyId = await createParty(address, admin);
  const owner = await join(admin, partyId);
  await owner.client.emitWithAck('act', createSheet);

  await setMaster(partyId, admin.id, false);
  await vi.waitFor(() => expect(owner.onRefresh).toHaveBeenCalledTimes(1));
  const asPlayer = await owner.enter();
  expect(asPlayer.ok && asPlayer.party.state.nodes).toEqual([]);

  await setMaster(partyId, admin.id, true);
  await vi.waitFor(() => expect(owner.onRefresh).toHaveBeenCalledTimes(2));
  const asMaster = await owner.enter();
  expect(asMaster.ok && asMaster.party.state.nodes).toEqual([sheet]);
});

function createTemplate(id: string) {
  const { initiative, locked, place, ...profile } = createCharacter(
    id,
    'enemy',
  );
  void [initiative, locked, place];
  return { ...profile, name: 'Secret wolf' };
}

const createGoblin = (id: string, sheetId: string): Action => ({
  type: 'character.create',
  character: {
    ...createCharacter(id, 'enemy'),
    name: `Secret ${id}`,
    place: { sheetId, x: 5, y: 5 },
  },
});

test('a player never receives anything from a closed sheet', async () => {
  const partyId = await createParty(address, admin);
  const master = await join(admin, partyId);
  const player = await join(await addMember(partyId, 'Bob'), partyId);
  const received: unknown[] = [];
  player.client.onAny((...args: unknown[]) => received.push(args));
  const actAll = async (...actions: Action[]) => {
    for (const action of actions) {
      expect(await master.client.emitWithAck('act', action)).toEqual({
        ok: true,
      });
    }
  };

  await actAll(
    { ...createSheet, name: 'Secret cave' },
    createGoblin('goblin-01', sheet.id),
    {
      type: 'drawing.add',
      sheetId: sheet.id,
      drawing: {
        id: 'drawing-1',
        kind: 'text',
        x: 1,
        y: 1,
        color: '#ffffff',
        text: 'Secret trap',
      },
    },
    { type: 'character.damage', ids: ['goblin-01'], amount: 3 },
    { type: 'combat.start', ids: ['goblin-01'] },
    { type: 'combat.rollInitiative', ids: ['goblin-01'] },
    {
      type: 'template.create',
      template: createTemplate('template-1'),
    },
  );
  master.client.emit('live', {
    ...emptyLive,
    sheetId: sheet.id,
    drag: [{ id: 'goblin-01', x: 7, y: 7 }],
  });
  await vi.waitFor(() => expect(player.onLive).toHaveBeenCalled());
  expect(player.onLive).toHaveBeenCalledWith(master.clientId, emptyLive);
  expect(JSON.stringify(received)).not.toMatch(/Secret|goblin|sheet-0001/);

  const late = await player.enter();
  expect(JSON.stringify(late)).not.toMatch(/Secret|goblin|sheet-0001/);

  await actAll({ type: 'node.setOpen', id: sheet.id, open: true });
  await vi.waitFor(() =>
    expect(player.onChanges.mock.lastCall?.[1]).toMatchObject({
      nodes: [{ name: 'Secret cave' }],
      characters: [{ hp: 7 }],
      combat: { participantIds: ['goblin-01'] },
    }),
  );
  await vi.waitFor(() =>
    expect(player.onLive.mock.lastCall?.[1].sheetId).toBe(sheet.id),
  );
});

test('the state a player collects matches what the server sends anew', async () => {
  const partyId = await createParty(address, admin);
  const master = await join(admin, partyId);
  const bob = await addMember(partyId, 'Bob');
  const player = await join(bob, partyId);
  if (!player.joined.ok) throw new Error('Not joined');
  let { party } = player.joined;
  player.client.on('action', (rev, action, author, time) => {
    expect(rev).toBe(party.rev + 1);
    party = { rev, state: applyAction(party.state, action, { author, time }) };
  });
  player.client.on('changes', (rev, changes) => {
    expect(rev).toBe(party.rev + 1);
    party = { rev, state: { ...party.state, ...changes } };
  });

  const closed = { ...createSheet, id: 'sheet-0002' };
  const open = (id: string, value: boolean): Action => ({
    type: 'node.setOpen',
    id,
    open: value,
  });
  const actions: Action[] = [
    { ...createSheet, id: 'folder-01', kind: 'directory' },
    { ...createSheet, parentId: 'folder-01' },
    closed,
    open(sheet.id, true),
    createGoblin('goblin-01', sheet.id),
    createGoblin('goblin-02', closed.id),
    {
      type: 'character.create',
      character: createCharacter('hero-001', 'hero'),
    },
    { type: 'character.assign', ids: ['hero-001'], playerId: bob.id },
    { type: 'combat.start', ids: ['goblin-01', 'goblin-02', 'hero-001'] },
    { type: 'combat.rollInitiative', ids: ['goblin-02'] },
    { type: 'combat.turn', step: 1 },
    { type: 'character.damage', ids: ['goblin-01'], amount: 1 },
    { type: 'character.damage', ids: ['goblin-02'], amount: 1 },
    { type: 'dice.roll', dice: { count: 1, sides: 6, modifier: 0 } },
    {
      type: 'character.place',
      sheetId: sheet.id,
      places: [{ id: 'goblin-02', x: 1, y: 1 }],
    },
    {
      type: 'character.place',
      sheetId: closed.id,
      places: [{ id: 'hero-001', x: 1, y: 1 }],
    },
    { type: 'node.move', id: closed.id, parentId: null, beforeId: 'folder-01' },
    open(closed.id, true),
    open(sheet.id, false),
    { type: 'node.delete', id: closed.id },
  ];
  for (const action of actions) {
    expect(await master.client.emitWithAck('act', action)).toEqual({
      ok: true,
    });
  }
  await vi.waitFor(() => expect(party.rev).toBe(actions.length));
  const fresh = await player.enter();
  expect(fresh.ok && fresh.party).toEqual(party);
});

test('a player changes only assigned characters', async () => {
  const partyId = await createParty(address, admin);
  const master = await join(admin, partyId);
  const bob = await addMember(partyId, 'Bob');
  const player = await join(bob, partyId);
  const setUp: Action[] = [
    createSheet,
    { type: 'node.setOpen', id: sheet.id, open: true },
    createGoblin('goblin-01', sheet.id),
    createGoblin('hero-0001', sheet.id),
    { type: 'character.assign', ids: ['hero-0001'], playerId: bob.id },
  ];
  for (const action of setUp) await master.client.emitWithAck('act', action);

  const allowed: Action[] = [
    { type: 'character.damage', ids: ['hero-0001'], amount: 2 },
    {
      type: 'character.update',
      ids: ['hero-0001'],
      changes: { notes: 'Potion', conditions: ['Prone'] },
    },
    {
      type: 'character.update',
      ids: ['hero-0001'],
      changes: { iconId: 'wizard-face', portraitId: 'image-0001' },
    },
    {
      type: 'character.place',
      sheetId: sheet.id,
      places: [{ id: 'hero-0001', x: 10, y: 10 }],
    },
    { type: 'dice.roll', dice: { count: 1, sides: 20, modifier: 0 } },
  ];
  for (const action of allowed) {
    expect(await player.client.emitWithAck('act', action)).toEqual({
      ok: true,
    });
  }
  const forbidden: Action[] = [
    { type: 'character.damage', ids: ['hero-0001', 'goblin-01'], amount: 2 },
    { type: 'character.update', ids: ['hero-0001'], changes: { sizeFeet: 10 } },
    { type: 'character.addExperience', ids: ['hero-0001'], amount: 100 },
    { type: 'character.setHidden', ids: ['hero-0001'], hidden: true },
    { type: 'sheet.create', id: 'goblin-01' },
    { type: 'character.update', ids: ['goblin-01'], changes: { iconId: null } },
    {
      type: 'character.place',
      sheetId: sheet.id,
      places: [{ id: 'goblin-01', x: 10, y: 10 }],
    },
    { type: 'node.setOpen', id: sheet.id, open: false },
    { type: 'character.assign', ids: ['goblin-01'], playerId: bob.id },
    { type: 'drawing.clear', sheetId: sheet.id },
    { type: 'combat.start', ids: ['hero-0001'] },
  ];
  for (const action of forbidden) {
    expect(await player.client.emitWithAck('act', action)).toEqual({
      ok: false,
      error: 'forbidden',
    });
  }

  const path = `/api/parties/${partyId}`;
  expect((await send(address, 'GET', `${path}/export`, bob)).status).toBe(403);
  expect((await post(`${path}/agent-key`, bob)).status).toBe(403);
});

test('a character sheet reaches only its player and game masters', async () => {
  const partyId = await createParty(address, admin);
  const master = await join(admin, partyId);
  const bob = await addMember(partyId, 'Bob');
  const ann = await addMember(partyId, 'Ann');
  const player = await join(bob, partyId);
  const other = await join(ann, partyId);
  const character = createCharacter('hero-0001', 'hero');
  const { id } = character;
  const setUp: Action[] = [
    { type: 'character.create', character },
    { type: 'character.assign', ids: [id], playerId: bob.id },
    { type: 'character.setSquad', ids: [id], squad: 'Traitors' },
  ];
  for (const action of setUp) await master.client.emitWithAck('act', action);
  const own: Action[] = [
    { type: 'sheet.create', id },
    {
      type: 'sheet.update',
      id,
      changes: { personality: 'Secret', abilities: { dex: 16 } },
    },
    {
      type: 'sheet.roll',
      id,
      roll: { kind: 'skill', skill: 'stealth' },
      mode: 'advantage',
    },
  ];
  for (const action of own) {
    expect(await player.client.emitWithAck('act', action)).toEqual({
      ok: true,
    });
    expect(await other.client.emitWithAck('act', action)).toEqual({
      ok: false,
      error: 'forbidden',
    });
  }
  const again = await player.enter();
  const [mine] = again.ok ? again.party.state.characters : [];
  expect(mine?.sheet?.abilities).toMatchObject({ dex: 16, str: 10 });
  expect(mine?.squad).toBeUndefined();

  const seen = await other.enter();
  expect(seen.ok && seen.party.state.characters[0]).not.toHaveProperty('sheet');
  expect(seen.ok && seen.party.state.log.at(-1)).toMatchObject({
    kind: 'check',
    title: 'Скрытность',
    bonus: 3,
  });
  const received = [
    ...other.onAction.mock.calls,
    ...other.onChanges.mock.calls,
  ];
  expect(JSON.stringify(received)).not.toContain('Secret');
  expect(JSON.stringify(received)).not.toContain('Traitors');
});

test('a hidden character and its movement stay secret until shown', async () => {
  const partyId = await createParty(address, admin);
  const master = await join(admin, partyId);
  const player = await join(await addMember(partyId, 'Bob'), partyId);
  const act = (action: Action) => master.client.emitWithAck('act', action);
  await act(createSheet);
  await act({ type: 'node.setOpen', id: sheet.id, open: true });
  const goblin = createGoblin('goblin-01', sheet.id);
  if (goblin.type !== 'character.create') throw new Error('Wrong action');
  await act({ ...goblin, character: { ...goblin.character, hidden: true } });
  const ids = ['goblin-01'];
  await act({ type: 'combat.start', ids });
  await act({ type: 'combat.rollInitiative', ids });
  await act({ type: 'character.damage', ids, amount: 1 });
  const drag = [{ id: 'goblin-01', x: 10, y: 10 }];
  master.client.emit('live', { ...emptyLive, sheetId: sheet.id, drag });
  await vi.waitFor(() => expect(player.onLive).toHaveBeenCalled());
  expect(player.onLive.mock.lastCall?.[1]).toMatchObject({
    sheetId: sheet.id,
    drag: [],
  });
  const hidden = await player.enter();
  expect(hidden.ok && hidden.party.state).toMatchObject({
    characters: [],
    combat: null,
    log: [],
  });
  const received = [
    ...player.onAction.mock.calls,
    ...player.onChanges.mock.calls,
  ];
  expect(JSON.stringify(received)).not.toContain('goblin-01');

  await act({ type: 'character.setHidden', ids, hidden: false });
  await vi.waitFor(() =>
    expect(player.onChanges.mock.lastCall?.[1].characters).toHaveLength(1),
  );
  expect(player.onChanges.mock.lastCall?.[1].combat?.participantIds).toEqual(
    ids,
  );
});

test('a player rolls initiative once and only for an own hero', async () => {
  const partyId = await createParty(address, admin);
  const master = await join(admin, partyId);
  const bob = await addMember(partyId, 'Bob');
  const player = await join(bob, partyId);
  const roll = (...ids: string[]) =>
    player.client.emitWithAck('act', { type: 'combat.rollInitiative', ids });
  const forbidden = { ok: false, error: 'forbidden' };
  const setUp: Action[] = [
    createSheet,
    { type: 'node.setOpen', id: sheet.id, open: true },
    createGoblin('goblin-01', sheet.id),
    createGoblin('hero-0001', sheet.id),
    { type: 'character.assign', ids: ['hero-0001'], playerId: bob.id },
  ];
  for (const action of setUp) await master.client.emitWithAck('act', action);
  expect(await roll('hero-0001')).toEqual(forbidden);

  const start: Action = { type: 'combat.start', ids: ['goblin-01'] };
  await master.client.emitWithAck('act', start);
  expect(await roll('hero-0001')).toEqual(forbidden);
  const add: Action = { type: 'combat.add', ids: ['hero-0001'] };
  await master.client.emitWithAck('act', add);

  expect(await roll('goblin-01')).toEqual(forbidden);
  expect(await roll('hero-0001', 'goblin-01')).toEqual(forbidden);
  expect(await roll('hero-0001')).toEqual({ ok: true });
  expect(await roll('hero-0001')).toEqual(forbidden);
  const { joined } = await join(bob, partyId);
  expect(joined.ok && joined.party.state.log.at(-1)).toMatchObject({
    kind: 'initiative',
    author: 'Bob',
  });
});

test('a player uploads a portrait only for an assigned character', async () => {
  const partyId = await createParty(address, admin);
  const master = await join(admin, partyId);
  const bob = await addMember(partyId, 'Bob');
  const upload = async (size: number) => {
    const body = Buffer.alloc(size);
    body.write('89504e470d0a1a0a', 'hex');
    const response = await fetch(`${address}/api/parties/${partyId}/images`, {
      method: 'POST',
      headers: { cookie: bob.cookie, 'Content-Type': 'image/png' },
      body,
    });
    return response.status;
  };
  expect(await upload(100)).toBe(403);

  const character = createCharacter('hero-0001', 'hero');
  const setUp: Action[] = [
    { type: 'character.create', character },
    { type: 'character.assign', ids: [character.id], playerId: bob.id },
  ];
  for (const action of setUp) await master.client.emitWithAck('act', action);
  expect(await upload(100)).toBe(201);
  expect(await upload(maxPortraitBytes + 1)).toBe(413);
});

test('showing a closed sheet opens it, and only a master can do it', async () => {
  const partyId = await createParty(address, admin);
  const master = await join(admin, partyId);
  const player = await join(await addMember(partyId, 'Bob'), partyId);
  await master.client.emitWithAck('act', createSheet);

  player.client.emit('show', sheet.id);
  await player.client.emitWithAck('act', createSheet);
  expect(master.onShow).not.toHaveBeenCalled();

  master.client.emit('show', sheet.id);
  await vi.waitFor(() => expect(player.onShow).toHaveBeenCalledWith(sheet.id));
  expect(player.onChanges.mock.lastCall?.[1].nodes).toHaveLength(1);
});

test('a removed player loses the party and the characters', async () => {
  const partyId = await createParty(address, admin);
  const master = await join(admin, partyId);
  const bob = await addMember(partyId, 'Bob');
  const player = await join(bob, partyId);
  await master.client.emitWithAck('act', createSheet);
  await master.client.emitWithAck('act', createGoblin('hero-0001', sheet.id));
  const ids = ['hero-0001'];
  const assign = { type: 'character.assign', ids, playerId: bob.id } as const;
  await master.client.emitWithAck('act', assign);

  const path = `/api/parties/${partyId}/members/${bob.id}`;
  await send(address, 'DELETE', path, { cookie: admin.cookie });
  await vi.waitFor(() => expect(player.onRefresh).toHaveBeenCalled());
  expect(await player.enter()).toEqual({ ok: false, error: 'not-found' });
  const again = await master.enter();
  expect(again.ok && again.party.state.characters[0]?.playerId).toBeUndefined();
});

test('signing out and a new password close open pages', async () => {
  const partyId = await createParty(address, admin);
  const bob = await addMember(partyId, 'Bob');
  const signIn = (password: string) =>
    post('/api/sign-in', undefined, { login: 'bob', password });
  const other = await signIn('password');
  const cookie = other.headers.get('set-cookie')?.split(';')[0] ?? '';
  const first = await join(bob, partyId);
  const second = await join({ ...bob, cookie }, partyId);

  const body = { current: 'password', password: 'new-password' };
  await send(address, 'PUT', '/api/me/password', { ...bob, body });
  await vi.waitFor(() => expect(second.client.connected).toBe(false));
  expect(first.client.connected).toBe(true);
  expect((await signIn('password')).status).toBe(401);
  expect((await signIn('new-password')).status).toBe(200);

  await post('/api/sign-out', bob);
  await vi.waitFor(() => expect(first.client.connected).toBe(false));
});

async function createReset({ id }: TestUser): Promise<string> {
  const response = await post(`/api/users/${id}/password-reset`, admin);
  return ((await response.json()) as { token: string }).token;
}

const resetPassword = (token: string, password: string) =>
  post(`/api/password-resets/${token}`, undefined, { password });

test('a reset link sets a new password once and closes old sessions', async () => {
  const partyId = await createParty(address, admin);
  const bob = await addMember(partyId, 'Bob');
  const page = await join(bob, partyId);
  const replaced = await createReset(bob);
  const token = await createReset(bob);
  const path = `/api/password-resets/${token}`;
  expect(await (await send(address, 'GET', path)).json()).toEqual({
    login: 'bob',
  });
  expect((await resetPassword(replaced, 'new-password')).status).toBe(410);
  expect((await resetPassword(token, 'short')).status).toBe(400);

  const both = await Promise.all([
    resetPassword(token, 'new-password'),
    resetPassword(token, 'new-password'),
  ]);
  expect(new Set(both.map(({ status }) => status))).toEqual(
    new Set([200, 410]),
  );
  await vi.waitFor(() => expect(page.client.connected).toBe(false));
  expect((await send(address, 'GET', '/api/parties', bob)).status).toBe(401);
  expect((await send(address, 'GET', path)).status).toBe(410);

  const signIn = (password: string) =>
    post('/api/sign-in', undefined, { login: 'bob', password });
  expect((await signIn('password')).status).toBe(401);
  expect((await signIn('new-password')).status).toBe(200);
});

test('a reset link stops working after a day or a changed password', async () => {
  const bob = await register(address, await invite(address, admin), 'Bob');
  const changed = await createReset(bob);
  const body = { current: 'password', password: 'new-password' };
  await send(address, 'PUT', '/api/me/password', { ...bob, body });
  expect((await resetPassword(changed, 'other-password')).status).toBe(410);

  const expired = await createReset(bob);
  const db = new DatabaseSync(joinPath(dataDir, 'dnd.sqlite'));
  db.prepare('UPDATE password_resets SET expires_at = ?').run(Date.now() - 1);
  db.close();
  expect((await resetPassword(expired, 'other-password')).status).toBe(410);
});

test('only the system user makes reset links, and not for itself', async () => {
  const bob = await register(address, await invite(address, admin), 'Bob');
  const users = await send(address, 'GET', '/api/users', admin);
  expect(await users.json()).toEqual([
    { id: bob.id, login: 'bob', name: 'Bob' },
  ]);
  expect((await send(address, 'GET', '/api/users', bob)).status).toBe(403);
  const path = (id: string) => `/api/users/${id}/password-reset`;
  expect((await post(path(bob.id), bob)).status).toBe(403);
  expect((await post(path(admin.id), admin)).status).toBe(404);
  expect((await post(path('nobody'), admin)).status).toBe(404);
});

test('parties made before accounts go to the system user', async () => {
  const partyId = await createParty(address, admin);
  await stop();
  const db = new DatabaseSync(joinPath(dataDir, 'dnd.sqlite'));
  db.exec('DROP TABLE members');
  db.close();
  await start();
  const parties = await send(address, 'GET', '/api/parties', admin);
  expect(await parties.json()).toEqual([
    { id: partyId, name: 'Party', isOwner: true, isMaster: true },
  ]);
});

test('the password of the system user comes from the settings', async () => {
  await stop();
  app = await createApp({
    dataDir,
    systemUser: { login: 'root', password: 'other-password' },
  });
  address = await app.listen({ host: '127.0.0.1', port: 0 });
  const old = await send(address, 'GET', '/api/parties', admin);
  expect(old.status).toBe(401);
  const body = { login: 'root', password: 'other-password' };
  expect((await post('/api/sign-in', undefined, body)).status).toBe(200);
});

test('the system user can be set by a hash and stays signed in', async () => {
  const passwordHash = await hashPassword('hashed-password');
  const restart = async (hash: string) => {
    await stop();
    app = await createApp({
      dataDir,
      systemUser: { login: 'admin', passwordHash: hash },
    });
    address = await app.listen({ host: '127.0.0.1', port: 0 });
  };
  await restart(passwordHash);
  const body = { login: 'admin', password: 'hashed-password' };
  const signedIn = await post('/api/sign-in', undefined, body);
  const cookie = signedIn.headers.get('set-cookie')?.split(';')[0] ?? '';
  await restart(passwordHash);
  const parties = await send(address, 'GET', '/api/parties', { cookie });
  expect(parties.status).toBe(200);

  const db = new DatabaseSync(':memory:');
  const wrong = { login: 'admin', passwordHash: 'x' };
  await expect(setUpSystemUser(createAccountStore(db), wrong)).rejects.toThrow(
    'ADMIN_PASSWORD_HASH',
  );
  db.close();
});
