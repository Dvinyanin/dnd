import { useState } from 'react';
import { getErrorText, request } from '../api.ts';
import { CopyButton } from '../CopyButton.tsx';
import styles from './account.module.css';

type InviteButtonProps = {
  path: string;
  text: string;
};

export function InviteButton({ path, text }: InviteButtonProps) {
  const [link, setLink] = useState<string | null>(null);
  const [failedStatus, setFailedStatus] = useState<number | null>(null);

  const handleCreate = async () => {
    const result = await request<{ token: string }>('POST', path);
    setFailedStatus(result.ok ? null : result.status);
    if (result.ok) setLink(`${location.origin}/invite/${result.data.token}`);
  };

  return (
    <>
      {link && (
        <>
          <input
            readOnly
            aria-label="Ссылка-приглашение"
            style={{ width: '100%' }}
            value={link}
            onFocus={(event) => event.target.select()}
          />
          <CopyButton key={link} text={link} label="Скопировать приглашение" />
        </>
      )}
      <button onClick={handleCreate}>{link ? 'Создать ещё одно' : text}</button>
      {failedStatus !== null && (
        <p className={styles.error} role="alert">
          {getErrorText(failedStatus)}
        </p>
      )}
    </>
  );
}
