import { randomInt } from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import {
  ActionError,
  actionSchema,
  applyAction,
  idSchema,
  liveSchema,
  rollAction,
  userSchema,
  type ClientToServerEvents,
  type ConnectedUser,
  type Live,
  type PartyAction,
  type ServerToClientEvents,
} from '@dnd/shared';
import { Server, type DefaultEventsMap } from 'socket.io';
import type { PartyStore } from './party-store.ts';

type SocketData = {
  partyId?: string;
  user?: ConnectedUser;
  live?: Live;
};

export type Realtime = ReturnType<typeof startRealtime>;

const rollDie = (sides: number) => randomInt(1, sides + 1);

export function startRealtime(httpServer: HttpServer, store: PartyStore) {
  const io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    DefaultEventsMap,
    SocketData
  >(httpServer, { maxHttpBufferSize: 64 * 1024 });

  const getMembers = (partyId: string) =>
    [...(io.sockets.adapter.rooms.get(partyId) ?? [])].flatMap(
      (id) => io.sockets.sockets.get(id)?.data ?? [],
    );

  const sendUsers = (partyId: string) => {
    const users = new Map(
      getMembers(partyId).flatMap(({ user }) =>
        user ? [[user.id, user]] : [],
      ),
    );
    io.to(partyId).emit('users', [...users.values()]);
  };

  const act = (
    partyId: string,
    user: ConnectedUser,
    inputs: unknown[],
  ): PartyAction[] => {
    const context = { author: user.name, time: Date.now() };
    const actions = inputs.map((input) => {
      const parsed = actionSchema.safeParse(input);
      if (!parsed.success) throw new ActionError('invalid');
      return rollAction(parsed.data, rollDie);
    });
    if (actions.length > 1) {
      const party = store.get(partyId);
      if (!party) throw new ActionError('not-found');
      actions.reduce(
        (state, action) => applyAction(state, action, context),
        party.state,
      );
    }
    for (const action of actions) {
      const rev = store.apply(partyId, action, context);
      io.to(partyId).emit('action', rev, action, user, context.time);
    }
    return actions;
  };

  io.on('connection', (socket) => {
    socket.on('join', (partyId, userInput, reply) => {
      if (typeof reply !== 'function') return;
      const user = userSchema.safeParse(userInput);
      if (typeof partyId !== 'string' || !user.success) {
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
      socket.data.user = user.data;
      socket.join(partyId);
      reply({ ok: true, party });
      sendUsers(partyId);
      for (const member of getMembers(partyId)) {
        if (member.user && member.live && member.user.id !== user.data.id) {
          socket.emit('live', member.user.id, member.live);
        }
      }
    });

    socket.on('act', (input, reply) => {
      if (typeof reply !== 'function') return;
      const { partyId, user } = socket.data;
      if (!partyId || !user) return reply({ ok: false, error: 'not-joined' });
      try {
        act(partyId, user, [input]);
        reply({ ok: true });
      } catch (error) {
        if (!(error instanceof ActionError)) throw error;
        reply({ ok: false, error: error.code });
      }
    });

    socket.on('live', (input) => {
      const { partyId, user } = socket.data;
      const live = liveSchema.safeParse(input);
      if (!partyId || !user || !live.success) return;
      socket.data.live = live.data;
      socket.to(partyId).emit('live', user.id, live.data);
    });

    socket.on('show', (input) => {
      const { partyId } = socket.data;
      const sheetId = idSchema.safeParse(input);
      if (partyId && sheetId.success) {
        socket.to(partyId).emit('show', sheetId.data);
      }
    });

    socket.on('disconnect', () => {
      if (socket.data.partyId) sendUsers(socket.data.partyId);
    });
  });

  return {
    act,
    show: (partyId: string, sheetId: string) => {
      io.to(partyId).emit('show', sheetId);
    },
    close: async () => {
      const timer = setInterval(() => httpServer.closeIdleConnections(), 50);
      try {
        await io.close();
      } finally {
        clearInterval(timer);
      }
    },
  };
}
