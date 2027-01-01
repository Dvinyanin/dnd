import { createContext, use } from 'react';
import type {
  Character,
  ConnectedUser,
  Live,
  Member,
  PartyState,
} from '@dnd/shared';
import type { Panel } from './PartyHeader.tsx';
import type { CursorSettings } from './cursor-settings.ts';
import type { CursorStore } from './cursor-store.ts';
import type { SendAction, SendCursor, SendLive } from './party-connection.ts';

export type Focus = {
  sheetId: string;
  x: number;
  y: number;
  sizeFeet: number;
  key: string;
};

export type PartyContextValue = {
  partyId: string;
  userId: string;
  isMaster: boolean;
  canControl: (character: Character) => boolean;
  members: Member[];
  state: PartyState;
  users: ConnectedUser[];
  lives: Record<string, Live>;
  sheetId: string | null;
  selectedIds: ReadonlySet<string>;
  followedId: string | null;
  followedLive: Live | null;
  act: SendAction;
  sendLive: SendLive;
  sendCursor: SendCursor;
  cursors: CursorStore;
  cursorSettings: CursorSettings;
  select: (ids: Iterable<string>) => void;
  toggleSelected: (id: string) => void;
  openPanel: (panel: Panel | null) => void;
  propertiesRequest: number;
  showProperties: (id: string) => void;
  stopFollowing: () => void;
  focus: Focus | null;
  showOnMap: (character: Character) => void;
  openCharacterSheet: (id: string) => void;
  rollingIds: ReadonlySet<number>;
  isDiceAnimated: boolean;
  setIsDiceAnimated: (value: boolean) => void;
};

export const PartyContext = createContext<PartyContextValue | null>(null);

export function useParty(): PartyContextValue {
  const party = use(PartyContext);
  if (!party) throw new Error('PartyContext is missing');
  return party;
}
