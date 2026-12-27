import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createPartyState, maxImageBytes, nameSchema } from '@dnd/shared';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import { z } from 'zod';
import {
  createImageStore,
  ImageError,
  type ImageErrorCode,
  type ImageLimits,
} from './image-store.ts';
import { createMcp } from './mcp.ts';
import { ArchiveError, importArchive, writeArchive } from './party-archive.ts';
import { createPartyStore } from './party-store.ts';
import { startRealtime } from './realtime.ts';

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
};

export async function createApp({
  dataDir,
  imageLimits = defaultImageLimits,
}: AppOptions) {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, 'dnd.sqlite'));
  db.exec('PRAGMA journal_mode = WAL');
  const parties = createPartyStore(db);
  const images = createImageStore(db, dataDir, imageLimits);
  await images.removeUnused(parties.usedImageIds(), day);

  const app = Fastify({ trustProxy: true });
  const realtime = startRealtime(app.server, parties);
  const mcp = createMcp(parties, images, realtime);

  app.addHook('preClose', async () => {
    await mcp.close();
    await realtime.close();
  });
  app.addHook('onClose', () => db.close());

  await app.register(rateLimit, { global: false });

  app.addContentTypeParser(/^image\//, (_, payload, done) => {
    done(null, payload);
  });

  app.addContentTypeParser('application/zip', (_, payload, done) => {
    done(null, payload);
  });

  app.get('/api/health', () => ({ status: 'ok' }));

  app.post(
    '/api/parties',
    { config: { rateLimit: { max: 30, timeWindow: '1 hour' } } },
    (request, reply) => {
      const body = createPartySchema.safeParse(request.body);
      if (!body.success) return reply.code(400).send({ error: 'invalid' });
      return reply
        .code(201)
        .send({ id: parties.create(createPartyState(body.data.name)) });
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
      importing = true;
      try {
        const id = await importArchive(
          request.body,
          Number(request.headers['content-length'] ?? 0),
          dataDir,
          parties,
          images,
        );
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
      const party = parties.get(request.params.partyId);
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

  app.post<{ Params: { partyId: string }; Body: Readable }>(
    '/api/parties/:partyId/images',
    {
      bodyLimit: Number.MAX_SAFE_INTEGER,
      config: { rateLimit: { max: 120, timeWindow: '1 hour' } },
    },
    async (request, reply) => {
      const { partyId } = request.params;
      if (!request.headers['content-type']?.startsWith('image/')) {
        return reply.code(415).send({ error: 'unsupported' });
      }
      if (!parties.get(partyId)) {
        return reply.code(404).send({ error: 'not-found' });
      }
      try {
        const id = await images.add(
          partyId,
          request.body,
          Number(request.headers['content-length'] ?? 0),
        );
        return reply.code(201).send({ id });
      } catch (error) {
        if (!(error instanceof ImageError)) throw error;
        return reply
          .code(imageErrorStatus[error.code])
          .send({ error: error.code });
      }
    },
  );

  app.route<{ Params: { partyId: string } }>({
    method: ['GET', 'POST', 'DELETE'],
    url: '/api/parties/:partyId/mcp',
    config: { rateLimit: { max: 300, timeWindow: '1 minute' } },
    handler: async (request, reply) => {
      const { partyId } = request.params;
      if (!parties.get(partyId)) {
        return reply.code(404).send({ error: 'not-found' });
      }
      reply.hijack();
      await mcp.handle(partyId, request.raw, reply.raw, request.body);
    },
  });

  app.get<{ Params: { imageId: string } }>(
    '/api/images/:imageId',
    (request, reply) => {
      const image = images.get(request.params.imageId);
      if (!image) return reply.code(404).send({ error: 'not-found' });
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
    app.get('/p/:partyId', (_, reply) => reply.sendFile('index.html'));
  }

  return app;
}
