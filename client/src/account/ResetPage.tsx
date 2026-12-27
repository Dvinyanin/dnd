import { useEffect, useState } from 'react';
import { getErrorText, request, type ApiResult } from '../api.ts';
import { CenteredCard } from '../CenteredCard.tsx';
import { AccountForm } from './AccountForm.tsx';

const errorTexts = {
  410: 'Ссылка уже использована или устарела. Попросите новую.',
};

export function ResetPage({ token }: { token: string }) {
  const [reset, setReset] = useState<ApiResult<{ login: string }> | null>(null);
  const path = `/api/password-resets/${token}`;

  useEffect(() => {
    void request<{ login: string }>('GET', path).then(setReset);
  }, [path]);

  if (!reset) {
    return (
      <CenteredCard title="Новый пароль">
        <p>Проверяем ссылку…</p>
      </CenteredCard>
    );
  }

  if (!reset.ok) {
    return (
      <CenteredCard title="Ссылка не действует">
        <p>{getErrorText(reset.status, errorTexts)}</p>
        <a href="/">На главную</a>
      </CenteredCard>
    );
  }

  return (
    <CenteredCard title="Новый пароль">
      <p>
        Ваш логин: <strong>{reset.data.login}</strong>. После смены пароля
        придётся заново войти на других устройствах.
      </p>
      <AccountForm
        fields={[
          {
            name: 'password',
            label: 'Новый пароль',
            hint: 'Не короче 8 символов.',
            type: 'password',
            minLength: 8,
            autoComplete: 'new-password',
          },
        ]}
        submitText="Сохранить и войти"
        errorTexts={errorTexts}
        onSubmit={async (values) => {
          const result = await request('POST', path, values);
          if (!result.ok) return result.status;
          location.replace('/');
          return null;
        }}
      />
    </CenteredCard>
  );
}
