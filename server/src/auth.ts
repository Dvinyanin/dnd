import type { Member, User } from '@dnd/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { sessionMs, type AccountStore, type Session } from './account-store.ts';
import type { MemberStore } from './member-store.ts';

declare module 'fastify' {
  interface FastifyRequest {
    session: Session | null;
  }
  interface FastifyContextConfig {
    isPublic?: boolean;
  }
}

const cookieName = 'dnd_session';

export class AccessError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function getCookieSession(
  accounts: AccountStore,
  cookies: string | undefined,
): Session | null {
  const token = cookies
    ?.split(';')
    .map((cookie) => cookie.trim().split('='))
    .find(([name]) => name === cookieName)?.[1];
  return token ? accounts.getSession(token) : null;
}

function setCookie(
  request: FastifyRequest,
  reply: FastifyReply,
  value: string,
  maxAgeMs: number,
) {
  const parts = [
    `${cookieName}=${value}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(maxAgeMs / 1000)}`,
  ];
  if (request.protocol === 'https') parts.push('Secure');
  reply.header('Set-Cookie', parts.join('; '));
}

export function signIn(
  request: FastifyRequest,
  reply: FastifyReply,
  accounts: AccountStore,
  user: User,
) {
  setCookie(request, reply, accounts.openSession(user.id), sessionMs);
}

export function signOut(request: FastifyRequest, reply: FastifyReply) {
  setCookie(request, reply, '', 0);
}

export function getSession({ session }: FastifyRequest): Session {
  if (!session) throw new AccessError(401, 'unauthorized');
  return session;
}

export function getMember(
  request: FastifyRequest,
  members: MemberStore,
  partyId: string,
  role: 'player' | 'master' | 'owner',
): Member {
  const member = members.get(partyId, getSession(request).user.id);
  if (!member) throw new AccessError(404, 'not-found');
  if (
    (role === 'master' && !member.isMaster) ||
    (role === 'owner' && !member.isOwner)
  ) {
    throw new AccessError(403, 'forbidden');
  }
  return member;
}

export function requireSessions(app: FastifyInstance, accounts: AccountStore) {
  app.decorateRequest('session', null);
  app.addHook('onRequest', async (request) => {
    request.session = getCookieSession(accounts, request.headers.cookie);
    const { url, config } = request.routeOptions;
    if (url?.startsWith('/api/') && !config.isPublic) getSession(request);
  });
}
