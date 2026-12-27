import type { Server as HttpServer } from 'node:http';
import {
  ActionError,
  actionSchema,
  nameSchema,
  type ClientToServerEvents,
  type ConnectedUser,
  type ServerToClientEvents,
} from '@dnd/shared';
import { Server, type DefaultEventsMap } from 'socket.io';
import type { PartyStore } from './party-store.ts';

type SocketData = {
  partyId?: string;
  user?: ConnectedUser;
};

export function startRealtime(httpServer: HttpServer, store: PartyStore) {
  const io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    DefaultEventsMap,
    SocketData
  >(httpServer, { maxHttpBufferSize: 64 * 1024 });

  const sendUsers = (partyId: string) => {
    const socketIds = io.sockets.adapter.rooms.get(partyId) ?? [];
    const users = [...socketIds].flatMap(
      (id) => io.sockets.sockets.get(id)?.data.user ?? [],
    );
    io.to(partyId).emit('users', users);
  };

  io.on('connection', (socket) => {
    socket.on('join', (partyId, userName, reply) => {
      if (typeof reply !== 'function') return;
      const name = nameSchema.safeParse(userName);
      if (typeof partyId !== 'string' || !name.success) {
        return reply({ ok: false, error: 'invalid' });
      }
      const party = store.get(partyId);
      if (!party) return reply({ ok: false, error: 'not-found' });

      const previous = socket.data.partyId;
      if (previous && previous !== partyId) {
        socket.leave(previous);
        sendUsers(previous);
      }
      socket.data.partyId = partyId;
      socket.data.user = { id: socket.id, name: name.data };
      socket.join(partyId);
      reply({ ok: true, party });
      sendUsers(partyId);
    });

    socket.on('act', (input, reply) => {
      if (typeof reply !== 'function') return;
      const { partyId, user } = socket.data;
      if (!partyId || !user) return reply({ ok: false, error: 'not-joined' });
      const action = actionSchema.safeParse(input);
      if (!action.success) return reply({ ok: false, error: 'invalid' });

      try {
        const rev = store.apply(partyId, action.data);
        io.to(partyId).emit('action', rev, action.data, user);
        reply({ ok: true });
      } catch (error) {
        if (!(error instanceof ActionError)) throw error;
        reply({ ok: false, error: error.code });
      }
    });

    socket.on('disconnect', () => {
      if (socket.data.partyId) sendUsers(socket.data.partyId);
    });
  });

  return io;
}
