import { useState } from 'react';
import { getErrorText, request } from '../api.ts';
import { CopyButton } from '../CopyButton.tsx';
import styles from './account.module.css';

type LinkButtonProps = {
  path: string;
  page: 'invite' | 'reset';
  text: string;
  label: string;
};

export function LinkButton({ path, page, text, label }: LinkButtonProps) {
  const [link, setLink] = useState<string | null>(null);
  const [failedStatus, setFailedStatus] = useState<number | null>(null);

  const handleCreate = async () => {
    const result = await request<{ token: string }>('POST', path);
    setFailedStatus(result.ok ? null : result.status);
    if (result.ok) setLink(`${location.origin}/${page}/${result.data.token}`);
  };

  return (
    <>
      {link && (
        <>
          <input
            readOnly
            aria-label={label}
            style={{ width: '100%' }}
            value={link}
            onFocus={(event) => event.target.select()}
          />
          <CopyButton key={link} text={link} label="Скопировать ссылку" />
        </>
      )}
      <button onClick={handleCreate}>
        {link ? 'Создать новую ссылку' : text}
      </button>
      {failedStatus !== null && (
        <p className={styles.error} role="alert">
          {getErrorText(failedStatus)}
        </p>
      )}
    </>
  );
}
