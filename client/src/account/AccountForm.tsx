import { useState, type FormEvent, type ReactNode } from 'react';
import { getErrorText } from '../api.ts';
import styles from './account.module.css';

type Field<Name extends string> = {
  name: Name;
  label: string;
  type?: 'password';
  hint?: string;
  minLength?: number;
  maxLength?: number;
  autoComplete: string;
  initialValue?: string;
};

type AccountFormProps<Name extends string> = {
  fields: Field<Name>[];
  submitText: string;
  errorTexts?: Partial<Record<number, string>>;
  onSubmit: (values: Record<Name, string>) => Promise<number | null>;
  children?: ReactNode;
};

export function AccountForm<Name extends string>({
  fields,
  submitText,
  errorTexts,
  onSubmit,
  children,
}: AccountFormProps<Name>) {
  const [sending, setSending] = useState(false);
  const [failedStatus, setFailedStatus] = useState<number | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = Object.fromEntries(
      new FormData(event.currentTarget),
    ) as Record<Name, string>;
    setSending(true);
    setFailedStatus(null);
    setFailedStatus(await onSubmit(values));
    setSending(false);
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      {fields.map((field, index) => (
        <label key={field.name}>
          {field.label}
          <input
            required
            autoFocus={index === 0}
            name={field.name}
            type={field.type ?? 'text'}
            minLength={field.minLength}
            maxLength={field.maxLength ?? 200}
            autoComplete={field.autoComplete}
            defaultValue={field.initialValue}
            {...(field.name === 'login' && {
              autoCapitalize: 'none',
              spellCheck: false,
            })}
          />
          {field.hint && <small>{field.hint}</small>}
        </label>
      ))}
      {failedStatus !== null && (
        <p className={styles.error} role="alert">
          {getErrorText(failedStatus, errorTexts)}
        </p>
      )}
      <button type="submit" data-variant="primary" disabled={sending}>
        {submitText}
      </button>
      {children}
    </form>
  );
}
