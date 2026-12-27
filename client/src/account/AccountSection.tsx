import { useState } from 'react';
import type { User } from '@dnd/shared';
import { request } from '../api.ts';
import { NameInput } from '../party/NameInput.tsx';
import styles from './account.module.css';
import { AccountForm } from './AccountForm.tsx';
import { LinkButton } from './LinkButton.tsx';
import { PasswordResetSection } from './PasswordResetSection.tsx';
import { useSession } from './session.ts';

export function AccountSection() {
  const { user, onChange } = useSession();
  const [editing, setEditing] = useState<'name' | 'password' | null>(null);
  const [passwordChanged, setPasswordChanged] = useState(false);

  const handleRename = async (name: string) => {
    setEditing(null);
    const result = await request<{ user: User }>('PUT', '/api/me/name', {
      name,
    });
    if (result.ok) onChange(result.data.user);
  };

  const handleSignOut = async () => {
    await request('POST', '/api/sign-out');
    location.assign('/');
  };

  return (
    <>
      <section className={styles.section}>
        <h2>Пригласить на сайт</h2>
        <p>
          По ссылке один человек сможет зарегистрироваться и создавать свои
          партии. Чтобы позвать в партию, откройте её и панель «Участники».
        </p>
        <LinkButton
          path="/api/invites"
          page="invite"
          text="Создать приглашение"
          label="Ссылка-приглашение"
        />
      </section>
      {user.isSystem && <PasswordResetSection />}
      <section className={styles.section}>
        <h2>Аккаунт</h2>
        {editing === 'name' ? (
          <NameInput
            label="Ваше имя"
            initialName={user.name}
            onCommit={handleRename}
            onCancel={() => setEditing(null)}
          />
        ) : (
          <p>
            {user.name} (логин {user.login}){' '}
            <button onClick={() => setEditing('name')}>Сменить имя</button>
          </p>
        )}
        {editing === 'password' && (
          <AccountForm
            fields={[
              {
                name: 'current',
                label: 'Текущий пароль',
                type: 'password',
                autoComplete: 'current-password',
              },
              {
                name: 'password',
                label: 'Новый пароль',
                hint: 'Не короче 8 символов.',
                type: 'password',
                minLength: 8,
                autoComplete: 'new-password',
              },
            ]}
            submitText="Сохранить пароль"
            errorTexts={{ 409: 'Текущий пароль неверный.' }}
            onSubmit={async (values) => {
              const result = await request('PUT', '/api/me/password', values);
              if (!result.ok) return result.status;
              setEditing(null);
              setPasswordChanged(true);
              return null;
            }}
          />
        )}
        {passwordChanged && <p role="status">Пароль изменён.</p>}
        {!user.isSystem && editing !== 'password' && (
          <button onClick={() => setEditing('password')}>Сменить пароль</button>
        )}
        <button onClick={handleSignOut}>Выйти</button>
      </section>
    </>
  );
}
