import type { ClientToServerEvents, ServerToClientEvents } from '@dnd/shared';
import { io, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from './app.ts';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

let app: Awaited<ReturnType<typeof createApp>>;
let address: string;
let clients: Client[];

beforeEach(async () => {
  clients = [];
  app = await createApp();
  address = await app.listen({ host: '127.0.0.1', port: 0 });
});

afterEach(async () => {
  clients.forEach((client) => client.disconnect());
  await app.close();
});

function connect() {
  const client: Client = io(address, { forceNew: true });
  const onPresence = vi.fn<ServerToClientEvents['presence']>();
  client.on('presence', onPresence);
  clients.push(client);
  return { client, onPresence };
}

test('health endpoint responds', async () => {
  const response = await fetch(`${address}/api/health`);
  expect(await response.json()).toEqual({ status: 'ok' });
});

test('everyone sees how many clients are connected', async () => {
  const first = connect();
  await vi.waitFor(() => expect(first.onPresence).toHaveBeenLastCalledWith(1));

  const second = connect();
  await vi.waitFor(() => {
    expect(first.onPresence).toHaveBeenLastCalledWith(2);
    expect(second.onPresence).toHaveBeenLastCalledWith(2);
  });

  second.client.disconnect();
  await vi.waitFor(() => expect(first.onPresence).toHaveBeenLastCalledWith(1));
});
