import { CommitField } from './CommitField.tsx';
import { parseInteger } from './parse-integer.ts';

type NumberCommitProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  hideLabel?: boolean;
  disabled?: boolean;
  onCommit: (value: number) => void;
};

export function NumberCommit({
  value,
  min,
  max,
  onCommit,
  ...props
}: NumberCommitProps) {
  return (
    <CommitField
      {...props}
      number
      value={String(value)}
      onCommit={(text) => {
        const next = parseInteger(text, min, max);
        if (next !== null) onCommit(next);
      }}
    />
  );
}
