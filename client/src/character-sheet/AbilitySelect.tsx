import { abilities, abilityNames, type Ability } from '@dnd/shared';

type AbilitySelectProps = {
  label: string;
  value: Ability | null;
  onChange: (ability: Ability | null) => void;
};

export function AbilitySelect({ label, value, onChange }: AbilitySelectProps) {
  return (
    <label>
      {label}
      <select
        value={value ?? ''}
        onChange={(event) =>
          onChange(abilities.find((id) => id === event.target.value) ?? null)
        }
      >
        <option value="">нет</option>
        {abilities.map((ability) => (
          <option key={ability} value={ability}>
            {abilityNames[ability]}
          </option>
        ))}
      </select>
    </label>
  );
}
