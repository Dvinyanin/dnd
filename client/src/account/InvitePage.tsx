import { useEffect, useState } from 'react';
import type { InviteInfo, User } from '@dnd/shared';
import { getErrorText, request, type ApiResult } from '../api.ts';
import { CenteredCard } from '../CenteredCard.tsx';
import styles from './account.module.css';
import { AccountForm } from './AccountForm.tsx';
import { SignInForm } from './SignInForm.tsx';

type InvitePageProps = {
  token: string;
  user: User | null;
  onSignIn: (user: User) => void;
};

type Joined = { partyId: string | null };

const errorTexts = {
  410: 'Приглашение уже использовано или устарело. Попросите новое.',
};

const goTo = ({ partyId }: Joined) =>
  location.replace(partyId ? `/p/${partyId}` : '/');

export function InvitePage({ token, user, onSignIn }: InvitePageProps) {
  const [invite, setInvite] = useState<ApiResult<InviteInfo> | null>(null);
  const [hasAccount, setHasAccount] = useState(false);
  const [failedStatus, setFailedStatus] = useState<number | null>(null);
  const path = `/api/invites/${token}`;

  useEffect(() => {
    void request<InviteInfo>('GET', path).then(setInvite);
  }, [path]);

  if (!invite) {
    return (
      <CenteredCard title="Приглашение">
        <p>Проверяем ссылку…</p>
      </CenteredCard>
    );
  }

  if (!invite.ok) {
    return (
      <CenteredCard title="Приглашение не действует">
        <p>{getErrorText(invite.status, errorTexts)}</p>
        <a href="/">На главную</a>
      </CenteredCard>
    );
  }

  const { invitedBy, partyName } = invite.data;
  const title = partyName ? `Партия «${partyName}»` : 'Партии D&D';

  if (user) {
    const accept = async () => {
      const result = await request<Joined>('POST', `${path}/accept`);
      if (result.ok) goTo(result.data);
      else setFailedStatus(result.status);
    };
    return (
      <CenteredCard title={title}>
        {partyName ? (
          <>
            <p>
              {invitedBy} приглашает вас. Вы вошли как {user.name}.
            </p>
            <button data-variant="primary" onClick={accept}>
              Присоединиться
            </button>
          </>
        ) : (
          <>
            <p>Это приглашение для новых людей, а у вас уже есть аккаунт.</p>
            <a href="/">На главную</a>
          </>
        )}
        {failedStatus !== null && (
          <p className={styles.error} role="alert">
            {getErrorText(failedStatus, errorTexts)}
          </p>
        )}
      </CenteredCard>
    );
  }

  return (
    <CenteredCard title={title}>
      <p>
        {invitedBy} приглашает вас.{' '}
        {hasAccount ? 'Войдите в свой аккаунт.' : 'Придумайте логин и пароль.'}
      </p>
      {hasAccount ? (
        <SignInForm onSignIn={onSignIn} />
      ) : (
        <AccountForm
          fields={[
            {
              name: 'name',
              label: 'Имя',
              hint: 'Его увидят другие игроки.',
              maxLength: 100,
              autoComplete: 'nickname',
            },
            {
              name: 'login',
              label: 'Логин',
              hint: 'От 3 до 32 символов: буквы, цифры, точка, дефис, подчёркивание.',
              minLength: 3,
              maxLength: 32,
              autoComplete: 'username',
            },
            {
              name: 'password',
              label: 'Пароль',
              hint: 'Не короче 8 символов.',
              type: 'password',
              minLength: 8,
              autoComplete: 'new-password',
            },
          ]}
          submitText="Зарегистрироваться"
          errorTexts={{
            ...errorTexts,
            400: 'Проверьте имя и логин: в логине лишние символы или он слишком короткий.',
            409: 'Этот логин уже занят.',
          }}
          onSubmit={async (values) => {
            const body = { ...values, invite: token };
            const result = await request<Joined>('POST', '/api/register', body);
            if (!result.ok) return result.status;
            goTo(result.data);
            return null;
          }}
        />
      )}
      <p className={styles.switch}>
        {hasAccount ? 'Ещё нет аккаунта?' : 'Уже есть аккаунт?'}{' '}
        <button onClick={() => setHasAccount(!hasAccount)}>
          {hasAccount ? 'Зарегистрироваться' : 'Войти'}
        </button>
      </p>
    </CenteredCard>
  );
}
