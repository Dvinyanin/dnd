import styles from './CharacterSheet.module.css';

type PipsProps = {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
};

export function Pips({ label, value, max, onChange }: PipsProps) {
  return (
    <span className={styles.pips} role="group" aria-label={label}>
      {Array.from({ length: max }, (_, index) => index + 1).map((number) => (
        <button
          key={number}
          aria-label={`${label}: ${number}`}
          aria-pressed={number <= value}
          onClick={() => onChange(number === value ? number - 1 : number)}
        />
      ))}
    </span>
  );
}
