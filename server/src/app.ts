import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ClientToServerEvents, ServerToClientEvents } from '@dnd/shared';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import { Server } from 'socket.io';

const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));

export async function createApp() {
  const app = Fastify();
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(app.server);

  app.get('/api/health', () => ({ status: 'ok' }));

  if (existsSync(clientDist)) {
    await app.register(fastifyStatic, { root: clientDist });
  }

  const sendPresence = () => {
    io.emit('presence', io.sockets.sockets.size);
  };

  io.on('connection', (socket) => {
    sendPresence();
    socket.on('disconnect', sendPresence);
  });

  app.addHook('preClose', async () => {
    await io.close();
  });

  return app;
}
