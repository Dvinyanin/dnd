import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type {
  Action,
  ClientToServerEvents,
  ServerToClientEvents,
  TreeNode,
} from '@dnd/shared';
import { io, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from './app.ts';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

let dataDir: string;
let app: Awaited<ReturnType<typeof createApp>>;
let address: string;
let clients: Client[];

async function start() {
  app = await createApp({ dataDir });
  address = await app.listen({ host: '127.0.0.1', port: 0 });
}

async function stop() {
  clients.forEach((client) => client.disconnect());
  clients = [];
  await app.close();
}

beforeEach(async () => {
  clients = [];
  dataDir = await mkdtemp(join(tmpdir(), 'dnd-test-'));
  await start();
});

afterEach(async () => {
  await stop();
  await rm(dataDir, { recursive: true, force: true });
});

function requestParty(name: unknown) {
  return fetch(`${address}/api/parties`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
}

async function createParty() {
  const { id } = (await (await requestParty('Party')).json()) as { id: string };
  return id;
}

async function connect(partyId: string, userName: string) {
  const client: Client = io(address, { forceNew: true });
  clients.push(client);
  const onAction = vi.fn<ServerToClientEvents['action']>();
  const onUsers = vi.fn<ServerToClientEvents['users']>();
  client.on('action', onAction);
  client.on('users', onUsers);
  const joined = await client.emitWithAck('join', partyId, userName);
  return { client, joined, onAction, onUsers };
}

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
  expect((await requestParty('  ')).status).toBe(400);
});

test('an unknown party cannot be joined', async () => {
  const { joined } = await connect('missing', 'Ann');
  expect(joined).toEqual({ ok: false, error: 'not-found' });
});

test('an action reaches everyone in the party and nobody else', async () => {
  const partyId = await createParty();
  const ann = await connect(partyId, 'Ann');
  const bob = await connect(partyId, 'Bob');
  const stranger = await connect(await createParty(), 'Eve');

  expect(await ann.client.emitWithAck('act', createSheet)).toEqual({
    ok: true,
  });

  const author = { id: ann.client.id, name: 'Ann' };
  await vi.waitFor(() => {
    expect(ann.onAction).toHaveBeenCalledWith(1, createSheet, author);
    expect(bob.onAction).toHaveBeenCalledWith(1, createSheet, author);
  });
  expect(stranger.onAction).not.toHaveBeenCalled();
});

test('everyone sees who is in the party', async () => {
  const partyId = await createParty();
  const ann = await connect(partyId, 'Ann');
  const bob = await connect(partyId, 'Bob');
  const names = () =>
    ann.onUsers.mock.lastCall?.[0].map((user) => user.name) ?? [];

  await vi.waitFor(() => expect(names()).toEqual(['Ann', 'Bob']));
  bob.client.disconnect();
  await vi.waitFor(() => expect(names()).toEqual(['Ann']));
});

test('invalid actions are rejected and change nothing', async () => {
  const partyId = await createParty();
  const ann = await connect(partyId, 'Ann');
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

  const { joined } = await connect(partyId, 'Bob');
  expect(joined).toEqual({
    ok: true,
    party: { rev: 0, state: { name: 'Party', nodes: [] } },
  });
});

test('a party survives a server restart', async () => {
  const partyId = await createParty();
  const ann = await connect(partyId, 'Ann');
  await ann.client.emitWithAck('act', createSheet);

  await stop();
  await start();

  const { joined } = await connect(partyId, 'Ann');
  expect(joined).toEqual({
    ok: true,
    party: { rev: 1, state: { name: 'Party', nodes: [sheet] } },
  });
});
