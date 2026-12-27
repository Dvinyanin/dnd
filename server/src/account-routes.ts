import type { DatabaseSync } from 'node:sqlite';
import {
  accountSchema,
  loginSchema,
  nameSchema,
  passwordSchema,
} from '@dnd/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { AccountStore } from './account-store.ts';
import { AccessError, getMember, getSession, signIn, signOut } from './auth.ts';
import type { MemberStore } from './member-store.ts';
import { hashPassword } from './password.ts';
import type { Realtime } from './realtime.ts';
import { runTransaction } from './transaction.ts';

const signInSchema = z.strictObject({
  login: loginSchema,
  password: z.string().max(200),
});

const registerSchema = accountSchema.extend({ invite: z.string().max(100) });

const renameSchema = z.strictObject({ name: nameSchema });

const changePasswordSchema = z.strictObject({
  current: z.string().max(200),
  password: passwordSchema,
});

const resetPasswordSchema = z.strictObject({ password: passwordSchema });

const masterSchema = z.strictObject({ isMaster: z.boolean() });

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) throw new AccessError(400, 'invalid');
  return result.data;
}

const limitTo = (max: number, timeWindow: string) => ({
  rateLimit: { max, timeWindow },
});

type PartyParams = { Params: { partyId: string } };

type MemberParams = { Params: { partyId: string; userId: string } };

type TokenParams = { Params: { token: string } };

type UserParams = { Params: { userId: string } };

function checkSystemUser(request: FastifyRequest) {
  if (!getSession(request).user.isSystem) {
    throw new AccessError(403, 'forbidden');
  }
}

export function addAccountRoutes(
  app: FastifyInstance,
  db: DatabaseSync,
  accounts: AccountStore,
  members: MemberStore,
  realtime: Realtime,
) {
  app.get('/api/me', { config: { isPublic: true } }, (request) => ({
    user: request.session?.user ?? null,
  }));

  app.post(
    '/api/sign-in',
    { config: { isPublic: true, ...limitTo(20, '10 minutes') } },
    async (request, reply) => {
      const { login, password } = parse(signInSchema, request.body);
      const user = await accounts.check(login, password);
      if (!user) throw new AccessError(401, 'wrong-password');
      signIn(request, reply, accounts, user);
      return { user };
    },
  );

  app.post('/api/sign-out', (request, reply) => {
    accounts.closeSession(getSession(request).id);
    realtime.closeEndedSessions();
    signOut(request, reply);
    return { ok: true };
  });

  app.post(
    '/api/register',
    { config: { isPublic: true, ...limitTo(20, '10 minutes') } },
    async (request, reply) => {
      const { invite, ...account } = parse(registerSchema, request.body);
      if (!members.getInvite(invite)) throw new AccessError(410, 'no-invite');
      const hash = await hashPassword(account.password);
      const { user, partyId } = runTransaction(db, () => {
        const current = members.getInvite(invite);
        if (!current) throw new AccessError(410, 'no-invite');
        if (accounts.isLoginTaken(account.login)) {
          throw new AccessError(409, 'login-taken');
        }
        const added = accounts.add(account, hash);
        if (current.partyId) members.addPlayer(current.partyId, added.id);
        members.deleteInvite(invite);
        return { user: added, partyId: current.partyId };
      });
      signIn(request, reply, accounts, user);
      if (partyId) realtime.updateMembers(partyId);
      return { user, partyId };
    },
  );

  app.put('/api/me/name', (request) => {
    const { user } = getSession(request);
    const { name } = parse(renameSchema, request.body);
    accounts.rename(user.id, name);
    realtime.renameUser(user.id, name);
    return { user: { ...user, name } };
  });

  app.put(
    '/api/me/password',
    { config: limitTo(10, '10 minutes') },
    async (request) => {
      const { id, user } = getSession(request);
      if (user.isSystem) throw new AccessError(403, 'forbidden');
      const { current, password } = parse(changePasswordSchema, request.body);
      if (!(await accounts.check(user.login, current))) {
        throw new AccessError(409, 'wrong-password');
      }
      await accounts.setPassword(user.id, password, id);
      realtime.closeEndedSessions();
      return { ok: true };
    },
  );

  app.get('/api/users', (request) => {
    checkSystemUser(request);
    return accounts.getOrdinaryUsers();
  });

  app.post<UserParams>(
    '/api/users/:userId/password-reset',
    { config: limitTo(30, '1 hour') },
    (request, reply) => {
      checkSystemUser(request);
      const user = accounts.get(request.params.userId);
      if (!user || user.isSystem) throw new AccessError(404, 'not-found');
      return reply
        .code(201)
        .send({ token: accounts.createPasswordReset(user.id) });
    },
  );

  app.get<TokenParams>(
    '/api/password-resets/:token',
    { config: { isPublic: true, ...limitTo(60, '10 minutes') } },
    (request) => {
      const user = accounts.getPasswordResetUser(request.params.token);
      if (!user) throw new AccessError(410, 'no-reset');
      return { login: user.login };
    },
  );

  app.post<TokenParams>(
    '/api/password-resets/:token',
    { config: { isPublic: true, ...limitTo(20, '10 minutes') } },
    async (request, reply) => {
      const { password } = parse(resetPasswordSchema, request.body);
      const user = await accounts.resetPassword(request.params.token, password);
      if (!user) throw new AccessError(410, 'no-reset');
      realtime.closeEndedSessions();
      signIn(request, reply, accounts, user);
      return { user };
    },
  );

  app.post(
    '/api/invites',
    { config: limitTo(30, '1 hour') },
    (request, reply) => {
      const { user } = getSession(request);
      return reply
        .code(201)
        .send({ token: members.createInvite(user.id, null) });
    },
  );

  app.post<PartyParams>(
    '/api/parties/:partyId/invites',
    { config: limitTo(30, '1 hour') },
    (request, reply) => {
      const { partyId } = request.params;
      const owner = getMember(request, members, partyId, 'owner');
      return reply
        .code(201)
        .send({ token: members.createInvite(owner.id, partyId) });
    },
  );

  app.get<TokenParams>(
    '/api/invites/:token',
    { config: { isPublic: true, ...limitTo(60, '10 minutes') } },
    (request) => {
      const invite = members.getInvite(request.params.token);
      if (!invite) throw new AccessError(410, 'no-invite');
      return { invitedBy: invite.invitedBy, partyName: invite.partyName };
    },
  );

  app.post<TokenParams>('/api/invites/:token/accept', (request) => {
    const { user } = getSession(request);
    const { token } = request.params;
    const invite = members.getInvite(token);
    if (!invite) throw new AccessError(410, 'no-invite');
    const { partyId } = invite;
    if (partyId && !members.get(partyId, user.id)) {
      runTransaction(db, () => {
        members.addPlayer(partyId, user.id);
        members.deleteInvite(token);
      });
      realtime.updateMembers(partyId);
    }
    return { partyId };
  });

  app.put<MemberParams>('/api/parties/:partyId/members/:userId', (request) => {
    const { partyId, userId } = request.params;
    getMember(request, members, partyId, 'owner');
    const { isMaster } = parse(masterSchema, request.body);
    if (!members.setMaster(partyId, userId, isMaster)) {
      throw new AccessError(404, 'not-found');
    }
    realtime.updateMembers(partyId);
    return { ok: true };
  });

  app.delete<MemberParams>(
    '/api/parties/:partyId/members/:userId',
    (request) => {
      const { partyId, userId } = request.params;
      const isSelf = userId === getSession(request).user.id;
      const member = getMember(
        request,
        members,
        partyId,
        isSelf ? 'player' : 'owner',
      );
      if (!members.remove(partyId, userId)) {
        throw new AccessError(404, 'not-found');
      }
      realtime.updateMembers(partyId);
      realtime.releaseCharacters(partyId, userId, member.name);
      return { ok: true };
    },
  );

  app.post<PartyParams>(
    '/api/parties/:partyId/agent-key',
    { config: limitTo(30, '1 hour') },
    (request, reply) => {
      const { partyId } = request.params;
      const { id } = getMember(request, members, partyId, 'master');
      return reply.code(201).send({ key: members.createAgentKey(partyId, id) });
    },
  );
}
