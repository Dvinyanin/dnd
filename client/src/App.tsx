import { HomePage } from './home/HomePage.tsx';
import { PartyEntrance } from './party/PartyEntrance.tsx';

export function App() {
  const partyId = /^\/p\/([\w-]+)\/?$/.exec(location.pathname)?.[1];
  return partyId ? <PartyEntrance partyId={partyId} /> : <HomePage />;
}
