export type RecentParty = {
  id: string;
  name: string;
};

const userNameKey = 'dnd.userName';
const recentPartiesKey = 'dnd.recentParties';
const maxRecentParties = 20;

export function loadUserName(): string {
  return localStorage.getItem(userNameKey) ?? '';
}

export function saveUserName(name: string) {
  localStorage.setItem(userNameKey, name);
}

export function loadRecentParties(): RecentParty[] {
  try {
    const parties: unknown = JSON.parse(
      localStorage.getItem(recentPartiesKey) ?? '[]',
    );
    return Array.isArray(parties) ? parties : [];
  } catch {
    return [];
  }
}

export function saveRecentParty(party: RecentParty) {
  const others = loadRecentParties().filter((item) => item.id !== party.id);
  localStorage.setItem(
    recentPartiesKey,
    JSON.stringify([party, ...others].slice(0, maxRecentParties)),
  );
}
