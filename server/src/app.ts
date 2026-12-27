import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { nameSchema } from '@dnd/shared';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import { z } from 'zod';
import { openPartyStore } from './party-store.ts';
import { startRealtime } from './realtime.ts';

const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));

const createPartySchema = z.strictObject({ name: nameSchema });

export async function createApp({ dataDir }: { dataDir: string }) {
  const app = Fastify({ trustProxy: true });
  const store = openPartyStore(dataDir);
  const io = startRealtime(app.server, store);

  app.addHook('preClose', async () => {
    await io.close();
  });
  app.addHook('onClose', () => store.close());

  await app.register(rateLimit, { global: false });

  app.get('/api/health', () => ({ status: 'ok' }));

  app.post(
    '/api/parties',
    { config: { rateLimit: { max: 30, timeWindow: '1 hour' } } },
    (request, reply) => {
      const body = createPartySchema.safeParse(request.body);
      if (!body.success) return reply.code(400).send({ error: 'invalid' });
      return reply.code(201).send({ id: store.create(body.data.name) });
    },
  );

  if (existsSync(clientDist)) {
    await app.register(fastifyStatic, { root: clientDist });
    app.get('/p/:partyId', (_, reply) => reply.sendFile('index.html'));
  }

  return app;
}
