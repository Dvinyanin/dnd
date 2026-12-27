import { createToken } from './tokens.ts';

const ticketMs = 10 * 60 * 1000;

export type UploadTickets = ReturnType<typeof createUploadTickets>;

export function createUploadTickets() {
  const tickets = new Map<string, { partyId: string; expiresAt: number }>();

  return {
    create(partyId: string): string {
      const now = Date.now();
      for (const [ticket, { expiresAt }] of tickets) {
        if (expiresAt <= now) tickets.delete(ticket);
      }
      const ticket = createToken();
      tickets.set(ticket, { partyId, expiresAt: now + ticketMs });
      return ticket;
    },

    getPartyId(ticket: string): string | null {
      const found = tickets.get(ticket);
      return found && found.expiresAt > Date.now() ? found.partyId : null;
    },
  };
}
