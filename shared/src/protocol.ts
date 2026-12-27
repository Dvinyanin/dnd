import { z } from 'zod';
import type { ActionErrorCode } from './action-error.ts';
import type { Action, PartyAction } from './actions.ts';
import { nameSchema } from './character.ts';
import { idSchema } from './ids.ts';
import type { Live } from './live.ts';
import type { Party } from './party.ts';

export const userSchema = z.strictObject({ id: idSchema, name: nameSchema });

export type ConnectedUser = z.infer<typeof userSchema>;

export type JoinResult =
  { ok: true; party: Party } | { ok: false; error: 'invalid' | 'not-found' };

export type ActionResult =
  { ok: true } | { ok: false; error: ActionErrorCode | 'not-joined' };

export type ServerToClientEvents = {
  action: (
    rev: number,
    action: PartyAction,
    author: ConnectedUser,
    time: number,
  ) => void;
  users: (users: ConnectedUser[]) => void;
  live: (userId: string, live: Live) => void;
  show: (sheetId: string) => void;
};

export type ClientToServerEvents = {
  join: (
    partyId: string,
    user: ConnectedUser,
    reply: (result: JoinResult) => void,
  ) => void;
  act: (action: Action, reply: (result: ActionResult) => void) => void;
  live: (live: Live) => void;
  show: (sheetId: string) => void;
};
