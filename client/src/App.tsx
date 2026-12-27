import { useEffect, useState } from 'react';
import type { User } from '@dnd/shared';
import { InvitePage } from './account/InvitePage.tsx';
import { ResetPage } from './account/ResetPage.tsx';
import { SessionContext } from './account/session.ts';
import { SignInForm } from './account/SignInForm.tsx';
import { getErrorText, request } from './api.ts';
import { CenteredCard } from './CenteredCard.tsx';
import { HomePage } from './home/HomePage.tsx';
import { PartyPage } from './party/PartyPage.tsx';

const getPathId = (prefix: string) =>
  new RegExp(`^/${prefix}/([\\w-]+)/?$`).exec(location.pathname)?.[1];

export function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [failedStatus, setFailedStatus] = useState<number | null>(null);

  useEffect(() => {
    void request<{ user: User | null }>('GET', '/api/me').then((result) => {
      if (result.ok) setUser(result.data.user);
      else setFailedStatus(result.status);
    });
  }, []);

  if (failedStatus !== null) {
    return (
      <CenteredCard title="Сайт не отвечает">
        <p>{getErrorText(failedStatus)}</p>
        <button onClick={() => location.reload()}>Обновить</button>
      </CenteredCard>
    );
  }

  if (user === undefined) return null;

  const resetToken = getPathId('reset');
  if (resetToken) return <ResetPage token={resetToken} />;

  const inviteToken = getPathId('invite');
  if (inviteToken) {
    return <InvitePage token={inviteToken} user={user} onSignIn={setUser} />;
  }

  if (!user) {
    return (
      <CenteredCard title="Вход">
        <SignInForm onSignIn={setUser} />
        <p>
          Нет аккаунта? Попросите приглашение у того, кто уже играет на сайте.
          Забыли пароль? Попросите администратора сайта прислать ссылку для
          сброса.
        </p>
      </CenteredCard>
    );
  }

  const partyId = getPathId('p');
  return (
    <SessionContext value={{ user, onChange: setUser }}>
      {partyId ? <PartyPage partyId={partyId} /> : <HomePage />}
    </SessionContext>
  );
}
