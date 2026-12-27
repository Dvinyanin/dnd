import { useRef, useState, type KeyboardEvent } from 'react';

type NameInputProps = {
  label: string;
  initialName: string;
  onCommit: (name: string) => void;
  onCancel: () => void;
};

export function NameInput({
  label,
  initialName,
  onCommit,
  onCancel,
}: NameInputProps) {
  const [value, setValue] = useState(initialName);
  const finished = useRef(false);

  const finish = (commit: boolean) => {
    if (finished.current) return;
    finished.current = true;
    const name = value.trim();
    if (commit && name) onCommit(name);
    else onCancel();
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter') finish(true);
    if (event.key === 'Escape') finish(false);
  };

  return (
    <input
      autoFocus
      aria-label={label}
      maxLength={100}
      style={{ minWidth: 0, width: '100%' }}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onFocus={(event) => event.target.select()}
      onBlur={() => finish(true)}
      onKeyDown={handleKeyDown}
    />
  );
}
