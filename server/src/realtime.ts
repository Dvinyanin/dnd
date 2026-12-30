import { randomInt } from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import {
  ActionError,
  actionSchema,
  applyAction,
  canAct,
  cursorSchema,
  emptyLive,
  getOpenSheetIds,
  getPlayerChanges,
  getPlayerState,
  idSchema,
  liveSchema,
  rollAction,
  type Actor,
  type ClientToServerEvents,
  type ConnectedUser,
  type Cursor,
  type Live,
  type PartyAction,
  type PartyState,
  type ServerToClientEvents,
  type User,
} from '@dnd/shared';
import { Server, type DefaultEventsMap, type Socket } from 'socket.io';
import type { AccountStore, Session } from './account-store.ts';
import { getCookieSession } from './auth.ts';
import type { MemberStore } from './member-store.ts';
import type { PartyStore } from './party-store.ts';

type Joined = {
  partyId: string;
  clientId: string;
  isMaster: boolean;
  live: Live | null;
};

type PlayerView = {
  openIds: ReadonlySet<string>;
  hiddenIds: ReadonlySet<string>;
};

const getPlayerView = ({ nodes, characters }: PartyState): PlayerView => ({
  openIds: getOpenSheetIds(nodes),
  hiddenIds: new Set(
    characters
      .filter(({ hidden, playerId }) => hidden && !playerId)
      .map(({ id }) => id),
  ),
});

type SocketData = {
  session: Session;
  joined?: Joined | undefined;
};

type PartySocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  SocketData
>;

export type Realtime = ReturnType<typeof startRealtime>;

const rollDie = (sides: number) => randomInt(1, sides + 1);

const getRoom = (partyId: string, isMaster: boolean) =>
  `${isMaster ? 'masters' : 'players'}:${partyId}`;

const getRooms = (partyId: string) => [
  getRoom(partyId, true),
  getRoom(partyId, false),
];

const toActor = (user: User, isMaster: boolean): Actor => ({
  userId: user.id,
  name: user.name,
  isMaster,
});

export function startRealtime(
  httpServer: HttpServer,
  store: PartyStore,
  accounts: AccountStore,
  members: MemberStore,
) {
  const io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    DefaultEventsMap,
    SocketData
  >(httpServer, { maxHttpBufferSize: 512 * 1024 });

  const playerViews = new Map<string, PlayerView>();

  const getClients = (partyId: string) =>
    getRooms(partyId)
      .flatMap((room) => [...(io.sockets.adapter.rooms.get(room) ?? [])])
      .flatMap((id) => {
        const socket = io.sockets.sockets.get(id);
        const { session, joined } = socket?.data ?? {};
        return socket && session && joined ? [{ socket, session, joined }] : [];
      });

  const sendUsers = (partyId: string) => {
    const users = new Map(
      getClients(partyId).map(({ session: { user }, joined }) => [
        joined.clientId,
        { id: joined.clientId, userId: user.id, name: user.name },
      ]),
    );
    io.to(getRooms(partyId)).emit('users', [
      ...users.values(),
    ] satisfies ConnectedUser[]);
  };

  const sendMembers = (partyId: string) => {
    io.to(getRooms(partyId)).emit('members', members.getAll(partyId));
  };

  const leave = (socket: PartySocket) => {
    const { joined } = socket.data;
    if (!joined) return;
    socket.data.joined = undefined;
    for (const room of getRooms(joined.partyId)) void socket.leave(room);
    if (getClients(joined.partyId).length === 0) {
      playerViews.delete(joined.partyId);
    }
  };

  const getPlayerLive = (partyId: string, live: Live): Live => {
    const view = playerViews.get(partyId);
    return live.sheetId && view?.openIds.has(live.sheetId)
      ? { ...live, drag: live.drag.filter(({ id }) => !view.hiddenIds.has(id)) }
      : { ...emptyLive, followingId: live.followingId };
  };

  const sendLive = (
    socket: PartySocket,
    { partyId, clientId, live }: Joined,
  ) => {
    if (!live) return;
    socket.to(getRoom(partyId, true)).emit('live', clientId, live);
    socket
      .to(getRoom(partyId, false))
      .emit('live', clientId, getPlayerLive(partyId, live));
  };

  const sendCursor = (
    socket: PartySocket,
    { partyId, clientId, live }: Joined,
    cursor: Cursor | null,
  ) => {
    const view = playerViews.get(partyId);
    const isSecret =
      !cursor ||
      !view?.openIds.has(cursor.sheetId) ||
      live?.drag.some(({ id }) => view.hiddenIds.has(id));
    socket.to(getRoom(partyId, true)).emit('cursor', clientId, cursor);
    socket
      .to(getRoom(partyId, false))
      .emit('cursor', clientId, isSecret ? null : cursor);
  };

  const act = (
    partyId: string,
    actor: Actor,
    inputs: unknown[],
  ): PartyAction[] => {
    const context = { author: actor.name, time: Date.now() };
    const parsed = inputs.map((input) => {
      const result = actionSchema.safeParse(input);
      if (!result.success) throw new ActionError('invalid');
      return result.data;
    });
    const party = store.get(partyId);
    if (!party) throw new ActionError('not-found');
    let { state } = party;
    const actions = parsed.map((input) => {
      if (!canAct(state, input, actor)) throw new ActionError('forbidden');
      const action = rollAction(state, input, rollDie);
      state = applyAction(state, action, context);
      return action;
    });

    const players = getClients(partyId).filter(
      ({ joined }) => !joined.isMaster,
    );
    const playerIds = new Set(players.map(({ session }) => session.user.id));
    for (const action of actions) {
      const { rev, before, after } = store.apply(partyId, action, context);
      io.to(getRoom(partyId, true)).emit(
        'action',
        rev,
        action,
        context.author,
        context.time,
      );
      if (playerViews.has(partyId)) {
        playerViews.set(partyId, getPlayerView(after));
      }
      for (const userId of playerIds) {
        const changes = getPlayerChanges(
          before,
          after,
          action,
          context,
          userId,
        );
        for (const { socket, session } of players) {
          if (session.user.id !== userId) continue;
          if (changes === 'same-action') {
            const { author, time } = context;
            socket.emit('action', rev, action, author, time);
          } else {
            socket.emit('changes', rev, changes);
          }
        }
      }
    }
    if (
      actions.some(
        ({ type }) => type === 'node.setOpen' || type === 'character.setHidden',
      )
    ) {
      for (const { socket, joined } of getClients(partyId)) {
        sendLive(socket, joined);
      }
    }
    return actions;
  };

  const show = (
    partyId: string,
    actor: Actor,
    sheetId: string,
    author?: PartySocket,
  ) => {
    if (!actor.isMaster) throw new ActionError('forbidden');
    const sheet = store
      .get(partyId)
      ?.state.nodes.find(({ id, kind }) => id === sheetId && kind === 'sheet');
    if (!sheet) throw new ActionError('not-found');
    if (!sheet.open) {
      act(partyId, actor, [{ type: 'node.setOpen', id: sheetId, open: true }]);
    }
    (author ?? io).to(getRooms(partyId)).emit('show', sheetId);
  };

  io.use((socket, next) => {
    const session = getCookieSession(accounts, socket.handshake.headers.cookie);
    if (!session) return next(new Error('unauthorized'));
    socket.data.session = session;
    next();
  });

  io.on('connection', (socket) => {
    socket.on('join', (partyId, clientIdInput, reply) => {
      if (typeof reply !== 'function') return;
      const clientId = idSchema.safeParse(clientIdInput);
      if (typeof partyId !== 'string' || !clientId.success) {
        return reply({ ok: false, error: 'invalid' });
      }
      const { user } = socket.data.session;
      const member = members.get(partyId, user.id);
      const party = member && store.get(partyId);
      if (!member || !party) return reply({ ok: false, error: 'not-found' });
      const isClientIdTaken = getClients(partyId).some(
        ({ session, joined }) =>
          joined.clientId === clientId.data && session.user.id !== user.id,
      );
      if (isClientIdTaken) return reply({ ok: false, error: 'invalid' });

      const { joined: previous } = socket.data;
      leave(socket);
      if (previous && previous.partyId !== partyId) sendUsers(previous.partyId);
      const { isMaster } = member;
      const joined: Joined = {
        partyId,
        clientId: clientId.data,
        isMaster,
        live: previous?.partyId === partyId ? previous.live : null,
      };
      socket.data.joined = joined;
      void socket.join(getRoom(partyId, isMaster));
      playerViews.set(partyId, getPlayerView(party.state));
      reply({
        ok: true,
        party: isMaster
          ? party
          : { rev: party.rev, state: getPlayerState(party.state, user.id) },
        members: members.getAll(partyId),
      });
      sendUsers(partyId);
      for (const { joined: other } of getClients(partyId)) {
        if (!other.live || other.clientId === joined.clientId) continue;
        const live = isMaster ? other.live : getPlayerLive(partyId, other.live);
        socket.emit('live', other.clientId, live);
      }
    });

    socket.on('act', (input, reply) => {
      if (typeof reply !== 'function') return;
      const { session, joined } = socket.data;
      if (!joined) return reply({ ok: false, error: 'not-joined' });
      try {
        act(joined.partyId, toActor(session.user, joined.isMaster), [input]);
        reply({ ok: true });
      } catch (error) {
        if (!(error instanceof ActionError)) throw error;
        reply({ ok: false, error: error.code });
      }
    });

    socket.on('live', (input) => {
      const { joined } = socket.data;
      const live = liveSchema.safeParse(input);
      if (!joined || !live.success) return;
      joined.live = live.data;
      sendLive(socket, joined);
    });

    socket.on('cursor', (input) => {
      const { joined } = socket.data;
      const cursor = cursorSchema.nullable().safeParse(input);
      if (!joined || !cursor.success) return;
      sendCursor(socket, joined, cursor.data);
    });

    socket.on('show', (input) => {
      const { session, joined } = socket.data;
      const sheetId = idSchema.safeParse(input);
      if (!joined || !sheetId.success) return;
      const actor = toActor(session.user, joined.isMaster);
      try {
        show(joined.partyId, actor, sheetId.data, socket);
      } catch (error) {
        if (!(error instanceof ActionError)) throw error;
      }
    });

    socket.on('disconnect', () => {
      const { joined } = socket.data;
      leave(socket);
      if (joined) sendUsers(joined.partyId);
    });
  });

  return {
    act,
    show,

    updateMembers(partyId: string) {
      for (const { socket, session, joined } of getClients(partyId)) {
        const member = members.get(partyId, session.user.id);
        if (member?.isMaster === joined.isMaster) continue;
        leave(socket);
        socket.emit('refresh');
      }
      sendUsers(partyId);
      sendMembers(partyId);
    },

    releaseCharacters(partyId: string, userId: string, author: string) {
      const ids =
        store
          .get(partyId)
          ?.state.characters.filter(({ playerId }) => playerId === userId)
          .map(({ id }) => id) ?? [];
      const actor = { userId: '', name: author, isMaster: true };
      for (let index = 0; index < ids.length; index += 200) {
        act(partyId, actor, [
          {
            type: 'character.assign',
            ids: ids.slice(index, index + 200),
            playerId: null,
          },
        ]);
      }
    },

    renameUser(userId: string, name: string) {
      const partyIds = new Set<string>();
      for (const { data } of io.sockets.sockets.values()) {
        const { user } = data.session;
        if (user.id !== userId) continue;
        data.session = { ...data.session, user: { ...user, name } };
        if (data.joined) partyIds.add(data.joined.partyId);
      }
      for (const partyId of partyIds) {
        sendUsers(partyId);
        sendMembers(partyId);
      }
    },

    closeEndedSessions() {
      for (const socket of io.sockets.sockets.values()) {
        if (!accounts.hasSession(socket.data.session.id)) {
          socket.disconnect(true);
        }
      }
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
