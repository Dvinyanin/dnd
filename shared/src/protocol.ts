import type { Action } from './actions.ts';
import type { ActionErrorCode } from './apply-action.ts';
import type { Party } from './party.ts';

export type ConnectedUser = {
  id: string;
  name: string;
};

export type JoinResult =
  { ok: true; party: Party } | { ok: false; error: 'invalid' | 'not-found' };

export type ActionResult =
  { ok: true } | { ok: false; error: ActionErrorCode | 'not-joined' };

export type ServerToClientEvents = {
  action: (rev: number, action: Action, author: ConnectedUser) => void;
  users: (users: ConnectedUser[]) => void;
};

export type ClientToServerEvents = {
  join: (
    partyId: string,
    userName: string,
    reply: (result: JoinResult) => void,
  ) => void;
  act: (action: Action, reply: (result: ActionResult) => void) => void;
};
