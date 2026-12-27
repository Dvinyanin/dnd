import { useState, type FormEvent } from 'react';
import styles from './NameForm.module.css';

type NameFormProps = {
  label: string;
  submitText: string;
  disabled?: boolean;
  onSubmit: (name: string) => void;
};

export function NameForm({
  label,
  submitText,
  disabled = false,
  onSubmit,
}: NameFormProps) {
  const [value, setValue] = useState('');
  const name = value.trim();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (name) onSubmit(name);
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <label className={styles.label}>
        {label}
        <input
          autoFocus
          maxLength={100}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      <button type="submit" disabled={disabled || !name}>
        {submitText}
      </button>
    </form>
  );
}
