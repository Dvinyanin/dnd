import {
  applyAction,
  type Action,
  type ActionResult,
  type ClientToServerEvents,
  type ConnectedUser,
  type Party,
  type ServerToClientEvents,
} from '@dnd/shared';
import { io, type Socket } from 'socket.io-client';

export type ActionError =
  Extract<ActionResult, { ok: false }>['error'] | 'offline';

export type PartyView = {
  status: 'connecting' | 'online' | 'not-found';
  party: Party | null;
  users: ConnectedUser[];
  selfId: string | null;
  error: ActionError | null;
};

export type SendAction = (action: Action, onSettled?: () => void) => boolean;

export const initialView: PartyView = {
  status: 'connecting',
  party: null,
  users: [],
  selfId: null,
  error: null,
};

export function openParty(
  partyId: string,
  userName: string,
  onChange: (view: PartyView) => void,
) {
  const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({
    forceNew: true,
  });
  let view = initialView;

  const update = (changes: Partial<PartyView>) => {
    view = { ...view, ...changes };
    onChange(view);
  };

  const join = () => {
    socket.emit('join', partyId, userName, (result) => {
      if (result.ok) {
        update({
          status: 'online',
          party: result.party,
          selfId: socket.id ?? null,
          error: null,
        });
      } else {
        update({ status: 'not-found' });
        socket.disconnect();
      }
    });
  };

  socket.on('connect', join);

  socket.on('disconnect', () => {
    if (view.status === 'online') update({ status: 'connecting', users: [] });
  });

  socket.on('users', (users) => update({ users }));

  socket.on('action', (rev, action) => {
    const { party } = view;
    if (!party || rev <= party.rev) return;
    if (rev !== party.rev + 1) return join();
    update({ party: { rev, state: applyAction(party.state, action) } });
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

  return {
    act,
    dismissError() {
      update({ error: null });
    },
    close() {
      socket.removeAllListeners();
      socket.disconnect();
    },
  };
}
