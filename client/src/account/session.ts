import { createContext, use } from 'react';
import type { User } from '@dnd/shared';

type SessionContextValue = {
  user: User;
  onChange: (user: User) => void;
};

export const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession(): SessionContextValue {
  const session = use(SessionContext);
  if (!session) throw new Error('SessionContext is missing');
  return session;
}
