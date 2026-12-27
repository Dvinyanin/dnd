import { useEffect, useState } from 'react';
import type { UserSummary } from '@dnd/shared';
import { request, type ApiResult } from '../api.ts';
import styles from './account.module.css';
import { LinkButton } from './LinkButton.tsx';

export function PasswordResetSection() {
  const [users, setUsers] = useState<ApiResult<UserSummary[]> | null>(null);
  const [userId, setUserId] = useState('');

  useEffect(() => {
    void request<UserSummary[]>('GET', '/api/users').then(setUsers);
  }, []);

  return (
    <section className={styles.section}>
      <h2>Сбросить пароль</h2>
      <p>
        Ссылка для того, кто забыл пароль: по ней человек задаст новый.
        Действует один раз и сутки, новая ссылка отменяет прежнюю.
      </p>
      {users?.ok === false && (
        <p className={styles.error} role="alert">
          Список людей не загрузился. Обновите страницу.
        </p>
      )}
      {users?.ok && users.data.length === 0 && (
        <p>Пока никто, кроме вас, не зарегистрирован.</p>
      )}
      {users?.ok && users.data.length > 0 && (
        <select
          aria-label="Кому сбросить пароль"
          value={userId}
          onChange={(event) => setUserId(event.target.value)}
        >
          <option value="">Выберите человека</option>
          {users.data.map(({ id, login, name }) => (
            <option key={id} value={id}>
              {name} (логин {login})
            </option>
          ))}
        </select>
      )}
      {userId && (
        <LinkButton
          key={userId}
          path={`/api/users/${userId}/password-reset`}
          page="reset"
          text="Создать ссылку"
          label="Ссылка для сброса пароля"
        />
      )}
    </section>
  );
}
