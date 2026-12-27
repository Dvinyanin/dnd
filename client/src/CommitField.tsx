import { useState, type KeyboardEvent } from 'react';

type CommitFieldProps = {
  label: string;
  value: string;
  hideLabel?: boolean;
  multiline?: boolean;
  number?: boolean;
  maxLength?: number;
  placeholder?: string;
  disabled?: boolean;
  onCommit: (value: string) => void;
};

export function CommitField({
  label,
  value,
  hideLabel = false,
  multiline = false,
  number = false,
  maxLength,
  placeholder,
  disabled = false,
  onCommit,
}: CommitFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter' && !multiline) event.currentTarget.blur();
  };

  const props = {
    value: draft ?? value,
    maxLength,
    placeholder,
    disabled,
    'aria-label': hideLabel ? label : undefined,
    onChange: (event: { target: { value: string } }) =>
      setDraft(event.target.value),
    onBlur: commit,
    onKeyDown: handleKeyDown,
  };

  const field = multiline ? (
    <textarea rows={4} {...props} />
  ) : (
    <input type={number ? 'number' : 'text'} {...props} />
  );

  return hideLabel ? (
    field
  ) : (
    <label>
      {label}
      {field}
    </label>
  );
}
