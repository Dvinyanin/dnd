import type { ClientToServerEvents, ServerToClientEvents } from '@dnd/shared';
import { io, type Socket } from 'socket.io-client';

export type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export type TestUser = { id: string; name: string; cookie: string };

export const systemUser = { login: 'admin', password: 'admin-password' };

export function send(
  address: string,
  method: string,
  path: string,
  { cookie = '', body }: { cookie?: string; body?: unknown } = {},
) {
  return fetch(`${address}${path}`, {
    method,
    headers: {
      cookie,
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
}

async function readUser(response: Response): Promise<TestUser> {
  const { user } = (await response.json()) as { user: TestUser };
  const cookie = response.headers.get('set-cookie')?.split(';')[0] ?? '';
  return { id: user.id, name: user.name, cookie };
}

export const signInAsSystem = async (address: string) =>
  readUser(await send(address, 'POST', '/api/sign-in', { body: systemUser }));

export async function invite(
  address: string,
  { cookie }: TestUser,
  partyId?: string,
): Promise<string> {
  const path = partyId ? `/api/parties/${partyId}/invites` : '/api/invites';
  const response = await send(address, 'POST', path, { cookie });
  return ((await response.json()) as { token: string }).token;
}

export const register = async (address: string, token: string, name: string) =>
  readUser(
    await send(address, 'POST', '/api/register', {
      body: { invite: token, login: name, name, password: 'password' },
    }),
  );

export async function createParty(address: string, { cookie }: TestUser) {
  const body = { name: 'Party' };
  const response = await send(address, 'POST', '/api/parties', {
    cookie,
    body,
  });
  return ((await response.json()) as { id: string }).id;
}

export const openSocket = (address: string, cookie: string): TestSocket =>
  io(address, { forceNew: true, extraHeaders: { cookie } });
