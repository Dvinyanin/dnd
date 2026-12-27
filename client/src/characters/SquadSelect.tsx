import { type Character, roleSquadNames } from '@dnd/shared';
import { useParty } from '../party/party-context.ts';

const newSquad = 'new';

const mixed = 'mixed';

const byRole = 'role';

const toValue = (squad: string) => `squad:${squad}`;

export function SquadSelect({ characters }: { characters: Character[] }) {
  const { state, act } = useParty();
  const squads = [
    ...new Set(state.characters.flatMap(({ squad }) => squad ?? [])),
  ];
  const values = new Set(
    characters.map(({ squad }) => (squad ? toValue(squad) : byRole)),
  );
  const [first = byRole] = values;

  const handleChange = (value: string) => {
    let squad = squads.find((name) => toValue(name) === value) ?? null;
    if (value === newSquad) {
      squad = prompt('Название группы')?.trim().slice(0, 100) || null;
      if (!squad) return;
      if (Object.values(roleSquadNames).includes(squad)) squad = null;
    }
    const ids = characters.map(({ id }) => id);
    act({ type: 'character.setSquad', ids, squad });
  };

  return (
    <label>
      Группа в списке
      <select
        value={values.size > 1 ? mixed : first}
        onChange={(event) => handleChange(event.target.value)}
      >
        {values.size > 1 && (
          <option value={mixed} disabled>
            разные
          </option>
        )}
        <option value={byRole}>по роли</option>
        {squads.map((squad) => (
          <option key={squad} value={toValue(squad)}>
            {squad}
          </option>
        ))}
        <option value={newSquad}>новая группа…</option>
      </select>
    </label>
  );
}
