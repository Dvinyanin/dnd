import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import {
  createPartyState,
  maxImageBytes,
  maxPortraitBytes,
  nameSchema,
  type PartyState,
} from '@dnd/shared';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { z } from 'zod';
import { addAccountRoutes } from './account-routes.ts';
import { createAccountStore } from './account-store.ts';
import { AccessError, getMember, getSession, requireSessions } from './auth.ts';
import {
  createImageStore,
  ImageError,
  type ImageErrorCode,
  type ImageLimits,
} from './image-store.ts';
import { createMemberStore } from './member-store.ts';
import { createMcp } from './mcp.ts';
import { ArchiveError, importArchive, writeArchive } from './party-archive.ts';
import { createPartyStore } from './party-store.ts';
import { startRealtime } from './realtime.ts';
import { setUpSystemUser, type SystemUser } from './system-user.ts';
import { runTransaction } from './transaction.ts';
import { createUploadTickets } from './upload-tickets.ts';

const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));

const createPartySchema = z.strictObject({ name: nameSchema });

const megabyte = 1024 * 1024;
const day = 24 * 60 * 60 * 1000;

const defaultImageLimits: ImageLimits = {
  fileBytes: maxImageBytes,
  partyBytes: 500 * megabyte,
  totalBytes: 2000 * megabyte,
};

const imageErrorStatus: Record<ImageErrorCode, number> = {
  'too-large': 413,
  unsupported: 415,
  'storage-full': 507,
};

function getFileName(name: string) {
  const safe = name.toWellFormed().replace(/[\p{Cc}\\/:*?"<>|]/gu, '_');
  return encodeURIComponent(`${safe}.zip`).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16)}`,
  );
}

type AppOptions = {
  dataDir: string;
  imageLimits?: ImageLimits;
  systemUser?: SystemUser | undefined;
};

export async function createApp({
  dataDir,
  imageLimits = defaultImageLimits,
  systemUser,
}: AppOptions) {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, 'dnd.sqlite'));
  db.exec('PRAGMA journal_mode = WAL');
  const parties = createPartyStore(db);
  const accounts = createAccountStore(db);
  const members = createMemberStore(db);
  members.adoptParties((await setUpSystemUser(accounts, systemUser)).id);
  const images = createImageStore(db, dataDir, imageLimits);
  await images.removeUnused(parties.usedImageIds(), day);

  const app = Fastify({ trustProxy: true });
  const realtime = startRealtime(app.server, parties, accounts, members);
  const tickets = createUploadTickets();
  const mcp = createMcp(parties, images, members, tickets, realtime);

  const createParty = (state: PartyState, userId: string, id?: string) =>
    runTransaction(db, () => {
      const partyId = parties.create(state, id);
      members.addOwner(partyId, userId);
      return partyId;
    });

  app.addHook('preClose', async () => {
    await mcp.close();
    await realtime.close();
  });
  app.addHook('onClose', () => db.close());

  await app.register(rateLimit, { global: false });
  requireSessions(app, accounts);
  addAccountRoutes(app, db, accounts, members, realtime);

  app.addContentTypeParser(/^image\//, (_, payload, done) => {
    done(null, payload);
  });

  app.addContentTypeParser('application/zip', (_, payload, done) => {
    done(null, payload);
  });

  app.get('/api/health', { config: { isPublic: true } }, () => ({
    status: 'ok',
  }));

  app.get('/api/parties', (request) =>
    members.getParties(getSession(request).user.id),
  );

  app.post(
    '/api/parties',
    { config: { rateLimit: { max: 30, timeWindow: '1 hour' } } },
    (request, reply) => {
      const body = createPartySchema.safeParse(request.body);
      if (!body.success) return reply.code(400).send({ error: 'invalid' });
      const { user } = getSession(request);
      const id = createParty(createPartyState(body.data.name), user.id);
      return reply.code(201).send({ id });
    },
  );

  let importing = false;

  app.post<{ Body: Readable }>(
    '/api/parties/import',
    {
      bodyLimit: Number.MAX_SAFE_INTEGER,
      config: { rateLimit: { max: 20, timeWindow: '1 hour' } },
    },
    async (request, reply) => {
      if (request.headers['content-type'] !== 'application/zip') {
        return reply.code(415).send({ error: 'invalid' });
      }
      if (importing) return reply.code(503).send({ error: 'busy' });
      const { user } = getSession(request);
      importing = true;
      try {
        const { partyId, state } = await importArchive(
          request.body,
          Number(request.headers['content-length'] ?? 0),
          dataDir,
          images,
        );
        const id = createParty(state, user.id, partyId);
        return reply.code(201).send({ id });
      } catch (error) {
        if (error instanceof ArchiveError) {
          return reply.code(400).send({ error: 'invalid' });
        }
        if (!(error instanceof ImageError)) throw error;
        return reply
          .code(imageErrorStatus[error.code])
          .send({ error: error.code });
      } finally {
        importing = false;
      }
    },
  );

  app.get<{ Params: { partyId: string } }>(
    '/api/parties/:partyId/export',
    { config: { rateLimit: { max: 60, timeWindow: '1 hour' } } },
    (request, reply) => {
      const { partyId } = request.params;
      getMember(request, members, partyId, 'master');
      const party = parties.get(partyId);
      if (!party) return reply.code(404).send({ error: 'not-found' });
      const fileName = getFileName(party.state.name);
      return reply
        .type('application/zip')
        .header(
          'Content-Disposition',
          `attachment; filename="party.zip"; filename*=UTF-8''${fileName}`,
        )
        .header('Cache-Control', 'no-store')
        .send(writeArchive(party.state, images));
    },
  );

  const saveImage = async (
    partyId: string,
    request: FastifyRequest<{ Body: Readable }>,
    reply: FastifyReply,
    maxBytes?: number,
  ) => {
    if (!request.headers['content-type']?.startsWith('image/')) {
      return reply.code(415).send({ error: 'unsupported' });
    }
    try {
      const id = await images.add(
        partyId,
        request.body,
        Number(request.headers['content-length'] ?? 0),
        maxBytes,
      );
      return await reply.code(201).send({ id });
    } catch (error) {
      if (!(error instanceof ImageError)) throw error;
      return reply
        .code(imageErrorStatus[error.code])
        .send({ error: error.code });
    }
  };

  app.post<{ Params: { partyId: string }; Body: Readable }>(
    '/api/parties/:partyId/images',
    {
      bodyLimit: Number.MAX_SAFE_INTEGER,
      config: { rateLimit: { max: 120, timeWindow: '1 hour' } },
    },
    (request, reply) => {
      const { partyId } = request.params;
      const { id, isMaster } = getMember(request, members, partyId, 'player');
      if (isMaster) return saveImage(partyId, request, reply);
      const characters = parties.get(partyId)?.state.characters ?? [];
      if (!characters.some(({ playerId }) => playerId === id)) {
        throw new AccessError(403, 'forbidden');
      }
      return saveImage(partyId, request, reply, maxPortraitBytes);
    },
  );

  app.post<{ Params: { ticket: string }; Body: Readable }>(
    '/api/uploads/:ticket',
    {
      bodyLimit: Number.MAX_SAFE_INTEGER,
      config: {
        isPublic: true,
        rateLimit: { max: 120, timeWindow: '1 hour' },
      },
    },
    (request, reply) => {
      const partyId = tickets.getPartyId(request.params.ticket);
      if (!partyId) throw new AccessError(404, 'not-found');
      return saveImage(partyId, request, reply);
    },
  );

  app.route<{ Params: { partyId: string } }>({
    method: ['GET', 'POST', 'DELETE'],
    url: '/api/parties/:partyId/mcp',
    config: { isPublic: true, rateLimit: { max: 300, timeWindow: '1 minute' } },
    handler: async (request, reply) => {
      const { partyId } = request.params;
      const key = /^Bearer (\S+)$/i.exec(request.headers.authorization ?? '');
      const member = key?.[1] && members.getByAgentKey(partyId, key[1]);
      if (!member) throw new AccessError(401, 'unauthorized');
      if (!member.isMaster) throw new AccessError(403, 'forbidden');
      const origin = `${request.protocol}://${request.host}`;
      reply.hijack();
      await mcp.handle(
        { partyId, userId: member.id, origin },
        request.raw,
        reply.raw,
        request.body,
      );
    },
  });

  app.get<{ Params: { imageId: string } }>(
    '/api/images/:imageId',
    (request, reply) => {
      const image = images.get(request.params.imageId);
      if (!image) throw new AccessError(404, 'not-found');
      getMember(request, members, image.partyId, 'player');
      return reply
        .type(image.type)
        .header('Content-Length', image.size)
        .header('Cache-Control', 'private, max-age=31536000, immutable')
        .header('X-Content-Type-Options', 'nosniff')
        .send(image.stream());
    },
  );

  if (existsSync(clientDist)) {
    await app.register(fastifyStatic, { root: clientDist });
    for (const url of ['/p/:partyId', '/invite/:token', '/reset/:token']) {
      app.get(url, (_, reply) =>
        reply.header('Referrer-Policy', 'no-referrer').sendFile('index.html'),
      );
    }
  }

  return app;
}
