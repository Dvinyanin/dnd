import type { PartyChanges } from './access.ts';
import type { Member } from './account.ts';
import type { ActionErrorCode } from './action-error.ts';
import type { Action, PartyAction } from './actions.ts';
import type { Cursor, Live } from './live.ts';
import type { Party } from './party.ts';

export type ConnectedUser = { id: string; userId: string; name: string };

export type JoinResult =
  | { ok: true; party: Party; members: Member[] }
  | { ok: false; error: 'invalid' | 'not-found' };

export type ActionResult =
  | { ok: true }
  | { ok: false; error: ActionErrorCode | 'not-joined' };

export type ServerToClientEvents = {
  action: (
    rev: number,
    action: PartyAction,
    author: string,
    time: number,
  ) => void;
  changes: (rev: number, changes: PartyChanges) => void;
  members: (members: Member[]) => void;
  refresh: () => void;
  users: (users: ConnectedUser[]) => void;
  live: (userId: string, live: Live) => void;
  cursor: (clientId: string, cursor: Cursor | null) => void;
  show: (sheetId: string) => void;
};

export type ClientToServerEvents = {
  join: (
    partyId: string,
    clientId: string,
    reply: (result: JoinResult) => void,
  ) => void;
  act: (action: Action, reply: (result: ActionResult) => void) => void;
  live: (live: Live) => void;
  cursor: (cursor: Cursor | null) => void;
  show: (sheetId: string) => void;
};
