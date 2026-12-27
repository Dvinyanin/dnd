import { useState } from 'react';
import { getExperienceReward, sum, type Character } from '@dnd/shared';
import { NumberCommit } from '../NumberCommit.tsx';
import { useParty } from '../party/party-context.ts';
import panelStyles from '../SidePanel.module.css';
import styles from './CombatPanel.module.css';

type CombatEndProps = {
  participants: Character[];
  onCancel: () => void;
};

export function CombatEnd({ participants, onCancel }: CombatEndProps) {
  const { state, act } = useParty();
  const defeated = participants.filter(
    ({ role, hp }) => role === 'enemy' && hp === 0,
  );
  const heroes = state.characters.filter(
    ({ role, playerId }) => role === 'hero' || playerId,
  );
  const [editedTotal, setEditedTotal] = useState<number | null>(null);
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        heroes
          .filter(({ id }) => !participants.some((item) => item.id === id))
          .map(({ id }) => id),
      ),
  );
  const total = editedTotal ?? sum(defeated.map(getExperienceReward));
  const receivers = heroes.filter(({ id }) => !excluded.has(id));
  const share = receivers.length > 0 ? Math.floor(total / receivers.length) : 0;

  const toggle = (id: string) => {
    const next = new Set(excluded);
    if (!next.delete(id)) next.add(id);
    setExcluded(next);
  };

  const end = () => act({ type: 'combat.end' });

  const endWithExperience = () => {
    const ids = receivers.map(({ id }) => id);
    act({ type: 'character.addExperience', ids, amount: share });
    end();
  };

  return (
    <section>
      <h3>Завершить бой</h3>
      <p>HP и состояния сохранятся.</p>
      {defeated.length > 0 ? (
        <ul className={styles.defeated} aria-label="Побеждённые">
          {defeated.map((character) => (
            <li key={character.id}>
              <span>{character.name}</span>
              <span>{getExperienceReward(character)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p>Никто из противников не повержен (0 HP).</p>
      )}
      <NumberCommit
        label="Опыт на всех"
        value={total}
        min={0}
        max={10_000_000}
        onCommit={setEditedTotal}
      />
      <div className={styles.squad} role="group" aria-label="Кто получит опыт">
        {heroes.map(({ id, name }) => (
          <label key={id} className={panelStyles.check}>
            <input
              type="checkbox"
              checked={!excluded.has(id)}
              onChange={() => toggle(id)}
            />
            {name}
          </label>
        ))}
      </div>
      <button
        className={styles.roll}
        disabled={share === 0}
        onClick={endWithExperience}
      >
        Завершить и дать каждому по {share}
      </button>
      <button onClick={end}>Завершить без опыта</button>
      <button onClick={onCancel}>Продолжить бой</button>
    </section>
  );
}
