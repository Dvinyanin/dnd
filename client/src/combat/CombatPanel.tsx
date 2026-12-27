import { useState, type DragEvent } from 'react';
import { getTurnOrder, type Character } from '@dnd/shared';
import { Avatar } from '../characters/Avatar.tsx';
import { HpBar } from '../characters/HpBar.tsx';
import { HpControls } from '../characters/HpControls.tsx';
import { CommitField } from '../CommitField.tsx';
import { parseInteger } from '../parse-integer.ts';
import { useParty } from '../party/party-context.ts';
import styles from './CombatPanel.module.css';

type DropTarget = { id: string; after: boolean };

const getIds = (characters: Character[]) => characters.map(({ id }) => id);

export function CombatPanel() {
  const {
    state,
    userId,
    sheetId,
    selectedIds,
    isMaster,
    canControl,
    act,
    select,
  } = useParty();
  const { combat, characters } = state;
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [target, setTarget] = useState<DropTarget | null>(null);
  const here = characters.filter(({ place }) => place?.sheetId === sheetId);

  if (!combat && !isMaster) {
    return (
      <section>
        <h3>Бой</h3>
        <p>Сейчас боя нет. Начинает его мастер.</p>
      </section>
    );
  }

  if (!combat) {
    const chosen = here.filter(({ id }) => selectedIds.has(id));
    const start = (fighters: Character[]) =>
      act({ type: 'combat.start', ids: getIds(fighters) });
    return (
      <section>
        <h3>Бой</h3>
        {here.length > 0 ? (
          <>
            <p>
              Чтобы в бой вступили не все, выделите участников на карте: щелчком
              с Ctrl или рамкой с Shift.
            </p>
            {chosen.length > 0 && (
              <button onClick={() => start(chosen)}>
                Начать бой с выделенными ({chosen.length})
              </button>
            )}
            <button onClick={() => start(here)}>
              Начать бой со всеми на листе ({here.length})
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
  const mine = withoutInitiative.filter(({ playerId }) => playerId === userId);
  const awaited = withoutInitiative.filter(
    ({ playerId }) => playerId && playerId !== userId,
  );
  const mastered = withoutInitiative.filter(
    (character) => !awaited.includes(character),
  );
  const rollInitiative = (fighters: Character[]) =>
    act({ type: 'combat.rollInitiative', ids: getIds(fighters) });
  const newcomers = here.filter(
    ({ id }) => !combat.participantIds.includes(id),
  );
  const chosenNewcomers = newcomers.filter(({ id }) => selectedIds.has(id));
  const add = (fighters: Character[]) =>
    act({ type: 'combat.add', ids: getIds(fighters) });
  const selected = order.filter(({ id }) => selectedIds.has(id));

  const handleInitiative = ({ id }: Character, text: string) => {
    const initiative = parseInteger(text, -1000, 1000);
    act({ type: 'character.update', ids: [id], changes: { initiative } });
  };

  const handleDragStart = (event: DragEvent<HTMLElement>, id: string) => {
    const row = event.currentTarget.closest('li');
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', '');
    if (row) event.dataTransfer.setDragImage(row, 8, row.offsetHeight / 2);
    setDraggedId(id);
  };

  const handleDragOver = (event: DragEvent<HTMLElement>, id: string) => {
    if (!draggedId) return;
    event.preventDefault();
    const { top, height } = event.currentTarget.getBoundingClientRect();
    const after = event.clientY > top + height / 2;
    if (target?.id !== id || target.after !== after) setTarget({ id, after });
  };

  const handleDragEnd = () => {
    setDraggedId(null);
    setTarget(null);
  };

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    if (!draggedId || !target) return;
    event.preventDefault();
    const others = getIds(order).filter((id) => id !== draggedId);
    const index = others.indexOf(target.id) + (target.after ? 1 : 0);
    if (target.id !== draggedId) {
      const beforeId = others[index] ?? null;
      act({ type: 'combat.move', id: draggedId, beforeId });
    }
    handleDragEnd();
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
        {isMaster && combat.round === 0 && (
          <p>
            Впишите инициативу или бросьте её за тех, у кого пусто. За своих
            героев игроки бросают сами.
          </p>
        )}
        {isMaster && mastered.length > 0 && (
          <button onClick={() => rollInitiative(mastered)}>
            Бросить инициативу ({mastered.length})
          </button>
        )}
        {isMaster && awaited.length > 0 && (
          <>
            <p>
              Ждём бросков игроков: {awaited.map(({ name }) => name).join(', ')}
              .
            </p>
            <button onClick={() => rollInitiative(awaited)}>
              Бросить за игроков ({awaited.length})
            </button>
          </>
        )}
        {!isMaster &&
          mine.map((character) => (
            <button
              key={character.id}
              className={styles.roll}
              onClick={() => rollInitiative([character])}
            >
              Бросить инициативу: {character.name}
            </button>
          ))}
        {!isMaster && combat.round > 0 && !combat.currentId && (
          <p>Ходит кто-то, кого вы не видите.</p>
        )}
        {isMaster && (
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
        )}
        <ol className={styles.order} aria-label="Порядок ходов">
          {order.map((character) => (
            <li
              key={character.id}
              aria-current={character.id === combat.currentId || undefined}
              data-selected={selectedIds.has(character.id) || undefined}
              data-down={character.hp === 0 || undefined}
              data-drop={
                target?.id === character.id && draggedId !== character.id
                  ? target.after
                    ? 'after'
                    : 'before'
                  : undefined
              }
              onDragOver={(event) => handleDragOver(event, character.id)}
              onDrop={handleDrop}
            >
              {isMaster && (
                <span
                  className={styles.grip}
                  draggable
                  title="Перетащите, чтобы изменить очередь"
                  onDragStart={(event) => handleDragStart(event, character.id)}
                  onDragEnd={handleDragEnd}
                >
                  ⠿
                </span>
              )}
              <CommitField
                number
                hideLabel
                disabled={!isMaster}
                label={`Инициатива: ${character.name}`}
                value={character.initiative?.toString() ?? ''}
                onCommit={(text) => handleInitiative(character, text)}
              />
              <Avatar character={character} />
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
              {isMaster && (
                <button
                  className={styles.remove}
                  aria-label={`Убрать «${character.name}» из боя`}
                  onClick={() =>
                    act({ type: 'combat.remove', ids: [character.id] })
                  }
                >
                  ✕
                </button>
              )}
            </li>
          ))}
        </ol>
        {isMaster && chosenNewcomers.length > 0 && (
          <button onClick={() => add(chosenNewcomers)}>
            Добавить выделенных ({chosenNewcomers.length})
          </button>
        )}
        {isMaster && newcomers.length > 0 && (
          <button onClick={() => add(newcomers)}>
            Добавить всех с листа ({newcomers.length})
          </button>
        )}
      </section>
      {selected.length > 0 && selected.every(canControl) && (
        <section>
          <h3>{selected.map(({ name }) => name).join(', ')}</h3>
          <HpControls ids={selected.map(({ id }) => id)} />
        </section>
      )}
      {isMaster && (
        <section>
          <button onClick={handleEnd}>Завершить бой</button>
        </section>
      )}
    </>
  );
}
