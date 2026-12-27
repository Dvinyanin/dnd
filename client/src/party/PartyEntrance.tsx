import { useState } from 'react';
import { CenteredCard } from '../CenteredCard.tsx';
import { NameForm } from '../NameForm.tsx';
import { loadUserName, saveUserName } from '../storage.ts';
import { PartyPage } from './PartyPage.tsx';

export function PartyEntrance({ partyId }: { partyId: string }) {
  const [userName, setUserName] = useState(loadUserName);

  const handleSubmit = (name: string) => {
    saveUserName(name);
    setUserName(name);
  };

  if (userName) {
    return (
      <PartyPage
        key={userName}
        partyId={partyId}
        userName={userName}
        onChangeName={() => setUserName('')}
      />
    );
  }

  return (
    <CenteredCard title="Вход в партию">
      <NameForm
        label="Как вас называть?"
        submitText="Войти"
        onSubmit={handleSubmit}
      />
    </CenteredCard>
  );
}
