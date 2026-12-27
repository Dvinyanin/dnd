import { useState } from 'react';
import {
  getPassivePerception,
  getSquads,
  type Action,
  type Character,
} from '@dnd/shared';
import { useParty } from '../party/party-context.ts';
import panelStyles from '../SidePanel.module.css';
import styles from './CombatPanel.module.css';

type Choices = ReadonlyMap<string, boolean>;

const choose = (choices: Choices, characters: Character[], value: boolean) =>
  new Map([...choices, ...characters.map(({ id }) => [id, value] as const)]);

export function CombatSetup() {
  const { state, sheetId, selectedIds, act } = useParty();
  const [fighting, setFighting] = useState<Choices>(new Map());
  const [surprised, setSurprised] = useState<Choices>(new Map());
  const [isRevealing, setIsRevealing] = useState(true);

  const here = state.characters.filter(
    ({ place }) => place?.sheetId === sheetId,
  );
  const selectedCount = here.filter(({ id }) => selectedIds.has(id)).length;
  const isFighter = ({ id }: Character) =>
    fighting.get(id) ?? (selectedCount > 1 ? selectedIds.has(id) : true);
  const isSurprised = ({ id }: Character) => surprised.get(id) ?? false;
  const fighters = here.filter(isFighter);
  const surprisedIds = fighters.filter(isSurprised).map(({ id }) => id);
  const hiddenIds = fighters
    .filter(({ hidden, playerId }) => hidden && !playerId)
    .map(({ id }) => id);

  const start = () => {
    const ids = fighters.map(({ id }) => id);
    const action: Action = { type: 'combat.start', ids, surprisedIds };
    if (isRevealing && hiddenIds.length > 0) {
      act({ type: 'character.setHidden', ids: hiddenIds, hidden: false });
    }
    act(action);
  };

  if (here.length === 0) {
    return (
      <section>
        <h3>Бой</h3>
        <p>Поставьте персонажей на карту, чтобы начать бой.</p>
      </section>
    );
  }

  return (
    <section>
      <h3>Кто в бою</h3>
      <p>
        Отметьте участников и тех, кого застали врасплох. Обычно засада бросает
        Скрытность против пассивной внимательности (ПВ).
      </p>
      {getSquads(here).map(({ name, characters }) => {
        const squadFighters = characters.filter(isFighter);
        const allSurprised =
          squadFighters.length > 0 && squadFighters.every(isSurprised);
        return (
          <div key={name} className={styles.squad}>
            <div className={styles.setupRow}>
              <label className={panelStyles.check}>
                <input
                  type="checkbox"
                  checked={squadFighters.length === characters.length}
                  onChange={(event) =>
                    setFighting(
                      choose(fighting, characters, event.target.checked),
                    )
                  }
                />
                <strong>{name}</strong>
              </label>
              <button
                aria-label={`Врасплох вся группа: ${name}`}
                aria-pressed={allSurprised}
                disabled={squadFighters.length === 0}
                onClick={() =>
                  setSurprised(choose(surprised, characters, !allSurprised))
                }
              >
                врасплох
              </button>
            </div>
            <ul aria-label={name}>
              {characters.map((character) => (
                <li key={character.id} className={styles.setupRow}>
                  <label className={panelStyles.check}>
                    <input
                      type="checkbox"
                      checked={isFighter(character)}
                      onChange={(event) =>
                        setFighting(
                          choose(fighting, [character], event.target.checked),
                        )
                      }
                    />
                    <span>
                      {character.name}
                      {character.sheet && (
                        <small title="Пассивная внимательность">
                          {' '}
                          ПВ {getPassivePerception(character.sheet)}
                        </small>
                      )}
                      {character.hidden && <small> скрыт</small>}
                    </span>
                  </label>
                  <button
                    aria-label={`Врасплох: ${character.name}`}
                    aria-pressed={isSurprised(character)}
                    disabled={!isFighter(character)}
                    onClick={() =>
                      setSurprised(
                        choose(surprised, [character], !isSurprised(character)),
                      )
                    }
                  >
                    врасплох
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {hiddenIds.length > 0 && (
        <label className={panelStyles.check}>
          <input
            type="checkbox"
            checked={isRevealing}
            onChange={(event) => setIsRevealing(event.target.checked)}
          />
          Показать игрокам скрытых участников ({hiddenIds.length})
        </label>
      )}
      <button
        className={styles.roll}
        disabled={fighters.length === 0}
        onClick={start}
      >
        Начать бой ({fighters.length})
      </button>
    </section>
  );
}
