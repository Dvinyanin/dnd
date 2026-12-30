import {
  applyAction,
  emptyLive,
  type Action,
  type ActionResult,
  type ClientToServerEvents,
  type ConnectedUser,
  type Cursor,
  type Live,
  type LogEntry,
  type Member,
  type Party,
  type PartyState,
  type ServerToClientEvents,
} from '@dnd/shared';
import { io, type Socket } from 'socket.io-client';
import { createId } from '../create-id.ts';
import type { CursorStore } from './cursor-store.ts';

export type ActionError =
  | Extract<ActionResult, { ok: false }>['error']
  | 'offline';

export type PartyView = {
  status: 'connecting' | 'online' | 'not-found';
  party: Party | null;
  members: Member[];
  users: ConnectedUser[];
  lives: Record<string, Live>;
  error: ActionError | null;
};

export type SendAction = (action: Action, onSettled?: () => void) => boolean;

export type SendLive = (changes: Partial<Live>) => void;

export type SendCursor = (cursor: Cursor | null) => void;

export const selfId = createId();

export const initialView: PartyView = {
  status: 'connecting',
  party: null,
  members: [],
  users: [],
  lives: {},
  error: null,
};

const liveInterval = 50;

async function reloadIfOutdated() {
  const script = document.querySelector<HTMLScriptElement>(
    'script[type="module"][src]',
  );
  if (!script) return;
  try {
    const page = await (await fetch('/', { cache: 'no-store' })).text();
    if (!page.includes(new URL(script.src).pathname)) location.reload();
  } catch {
    return;
  }
}

export function openParty(
  partyId: string,
  onChange: (view: PartyView) => void,
  onShow: (sheetId: string) => void,
  onLog: (added: LogEntry[]) => void,
  cursors: CursorStore,
) {
  const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({
    forceNew: true,
  });
  let view = initialView;
  let live = emptyLive;
  let liveTimer: ReturnType<typeof setTimeout> | undefined;
  let cursor: Cursor | null = null;
  let cursorTimer: ReturnType<typeof setTimeout> | undefined;

  const update = (changes: Partial<PartyView>) => {
    view = { ...view, ...changes };
    onChange(view);
  };

  const updateState = (rev: number, before: PartyState, state: PartyState) => {
    update({ party: { rev, state } });
    const lastId = before.log.at(-1)?.id ?? 0;
    const added = state.log.filter(({ id }) => id > lastId);
    if (added.length > 0) onLog(added);
  };

  const flushLive = () => {
    liveTimer = undefined;
    if (view.status === 'online') socket.emit('live', live);
  };

  const flushCursor = () => {
    cursorTimer = undefined;
    if (liveTimer) {
      clearTimeout(liveTimer);
      flushLive();
    }
    if (view.status === 'online') socket.emit('cursor', cursor);
  };

  const join = () => {
    socket.emit('join', partyId, selfId, (result) => {
      if (result.ok) {
        const { party, members } = result;
        update({ status: 'online', party, members, error: null });
        flushLive();
      } else {
        update({ status: 'not-found' });
        socket.disconnect();
      }
    });
  };

  socket.on('connect', () => {
    if (view.party) void reloadIfOutdated();
    join();
  });

  socket.on('disconnect', (reason) => {
    if (view.status === 'online') {
      update({ status: 'connecting', users: [], lives: {} });
      cursors.keepOnly(new Set());
    }
    if (reason === 'io server disconnect') socket.connect();
  });

  socket.on('connect_error', ({ message }) => {
    if (message === 'unauthorized') location.reload();
  });

  socket.on('refresh', join);

  socket.on('members', (members) => update({ members }));

  socket.on('users', (users) => {
    const online = new Set(users.map((user) => user.id));
    const lives = Object.fromEntries(
      Object.entries(view.lives).filter(([id]) => online.has(id)),
    );
    update({ users, lives });
    cursors.keepOnly(online);
  });

  socket.on('live', (userId, userLive) => {
    update({ lives: { ...view.lives, [userId]: userLive } });
  });

  socket.on('cursor', cursors.set);

  socket.on('show', onShow);

  socket.on('action', (rev, action, author, time) => {
    const { party } = view;
    if (!party || rev <= party.rev) return;
    if (rev !== party.rev + 1) return join();
    const state = applyAction(party.state, action, { author, time });
    updateState(rev, party.state, state);
  });

  socket.on('changes', (rev, changes) => {
    const { party } = view;
    if (!party || rev <= party.rev) return;
    if (rev !== party.rev + 1) return join();
    updateState(rev, party.state, { ...party.state, ...changes });
  });

  const act: SendAction = (action, onSettled) => {
    if (view.status !== 'online') {
      update({ error: 'offline' });
      onSettled?.();
      return false;
    }
    socket.emit('act', action, (result) => {
      update({ error: result.ok ? null : result.error });
      onSettled?.();
    });
    return true;
  };

  const sendLive: SendLive = (changes) => {
    live = { ...live, ...changes };
    liveTimer ??= setTimeout(flushLive, liveInterval);
  };

  const sendCursor: SendCursor = (next) => {
    if (!next && !cursor) return;
    cursor = next;
    cursorTimer ??= setTimeout(flushCursor, liveInterval);
  };

  return {
    act,
    sendLive,
    sendCursor,
    show(sheetId: string) {
      if (view.status === 'online') socket.emit('show', sheetId);
    },
    dismissError() {
      update({ error: null });
    },
    close() {
      clearTimeout(liveTimer);
      clearTimeout(cursorTimer);
      cursors.keepOnly(new Set());
      socket.removeAllListeners();
      socket.disconnect();
    },
  };
}
