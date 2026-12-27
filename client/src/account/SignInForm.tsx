import type { User } from '@dnd/shared';
import { request } from '../api.ts';
import { AccountForm } from './AccountForm.tsx';

const wrongText = 'Неверный логин или пароль.';

export function SignInForm({ onSignIn }: { onSignIn: (user: User) => void }) {
  return (
    <AccountForm
      fields={[
        { name: 'login', label: 'Логин', autoComplete: 'username' },
        {
          name: 'password',
          label: 'Пароль',
          type: 'password',
          autoComplete: 'current-password',
        },
      ]}
      submitText="Войти"
      errorTexts={{ 400: wrongText, 401: wrongText }}
      onSubmit={async (values) => {
        const result = await request<{ user: User }>(
          'POST',
          '/api/sign-in',
          values,
        );
        if (!result.ok) return result.status;
        onSignIn(result.data.user);
        return null;
      }}
    />
  );
}
