import { getTurnOrder, type Character } from '@dnd/shared';
import { HpBar } from '../characters/HpBar.tsx';
import { HpControls } from '../characters/HpControls.tsx';
import { CommitField } from '../CommitField.tsx';
import { parseInteger } from '../parse-integer.ts';
import { useParty } from '../party/party-context.ts';
import styles from './CombatPanel.module.css';

export function CombatPanel() {
  const { state, sheetId, selectedIds, act, select } = useParty();
  const { combat, characters } = state;
  const here = characters.filter(({ place }) => place?.sheetId === sheetId);

  if (!combat) {
    return (
      <section>
        <h3>Бой</h3>
        {here.length > 0 ? (
          <>
            <p>На листе персонажей: {here.length}. Все они вступят в бой.</p>
            <button
              onClick={() =>
                act({ type: 'combat.start', ids: here.map(({ id }) => id) })
              }
            >
              Начать бой
            </button>
          </>
        ) : (
          <p>Поставьте персонажей на карту, чтобы начать бой.</p>
        )}
      </section>
    );
  }

  const order = getTurnOrder(combat, characters);
  const withoutInitiative = order.filter(
    ({ initiative }) => initiative === null,
  );
  const newcomers = here.filter(
    ({ id }) => !combat.participantIds.includes(id),
  );
  const selected = order.filter(({ id }) => selectedIds.has(id));

  const handleInitiative = ({ id }: Character, text: string) => {
    const initiative = parseInteger(text, -1000, 1000);
    act({ type: 'character.update', ids: [id], changes: { initiative } });
  };

  const handleEnd = () => {
    if (confirm('Завершить бой? HP и состояния сохранятся.')) {
      act({ type: 'combat.end' });
    }
  };

  return (
    <>
      <section>
        <h3>{combat.round === 0 ? 'Подготовка' : `Раунд ${combat.round}`}</h3>
        {combat.round === 0 && (
          <p>Впишите инициативу или бросьте её за тех, у кого пусто.</p>
        )}
        {withoutInitiative.length > 0 && (
          <button
            onClick={() =>
              act({
                type: 'combat.rollInitiative',
                ids: withoutInitiative.map(({ id }) => id),
              })
            }
          >
            Бросить инициативу ({withoutInitiative.length})
          </button>
        )}
        <div className={styles.turn}>
          {combat.round > 0 && (
            <button
              aria-label="Предыдущий ход"
              onClick={() => act({ type: 'combat.turn', step: -1 })}
            >
              ←
            </button>
          )}
          <button
            className={styles.next}
            onClick={() => act({ type: 'combat.turn', step: 1 })}
          >
            {combat.round === 0 ? 'Первый ход' : 'Следующий ход'}
          </button>
        </div>
        <ol className={styles.order} aria-label="Порядок ходов">
          {order.map((character) => (
            <li
              key={character.id}
              aria-current={character.id === combat.currentId || undefined}
              data-selected={selectedIds.has(character.id) || undefined}
              data-down={character.hp === 0 || undefined}
            >
              <CommitField
                number
                hideLabel
                label={`Инициатива: ${character.name}`}
                value={character.initiative?.toString() ?? ''}
                onCommit={(text) => handleInitiative(character, text)}
              />
              <button
                className={styles.character}
                onClick={() => select([character.id])}
              >
                <span className={styles.name}>
                  {character.name}
                  <small>КД {character.ac}</small>
                </span>
                <HpBar character={character} />
                {character.conditions.length > 0 && (
                  <small>{character.conditions.join(', ')}</small>
                )}
              </button>
              <button
                className={styles.remove}
                aria-label={`Убрать «${character.name}» из боя`}
                onClick={() =>
                  act({ type: 'combat.remove', ids: [character.id] })
                }
              >
                ✕
              </button>
            </li>
          ))}
        </ol>
        {newcomers.length > 0 && (
          <button
            onClick={() =>
              act({ type: 'combat.add', ids: newcomers.map(({ id }) => id) })
            }
          >
            Добавить с листа ({newcomers.length})
          </button>
        )}
      </section>
      {selected.length > 0 && (
        <section>
          <h3>{selected.map(({ name }) => name).join(', ')}</h3>
          <HpControls ids={selected.map(({ id }) => id)} />
        </section>
      )}
      <section>
        <button onClick={handleEnd}>Завершить бой</button>
      </section>
    </>
  );
}
