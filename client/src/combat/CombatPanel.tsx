import { useState, type DragEvent } from 'react';
import { getTurnOrder, type Character, type RollMode } from '@dnd/shared';
import { Avatar } from '../characters/Avatar.tsx';
import { HpBar } from '../characters/HpBar.tsx';
import { HpControls } from '../characters/HpControls.tsx';
import { CommitField } from '../CommitField.tsx';
import { RollModeSwitch } from '../dice/RollModeSwitch.tsx';
import { parseInteger } from '../parse-integer.ts';
import { useParty } from '../party/party-context.ts';
import panelStyles from '../SidePanel.module.css';
import { CombatEnd } from './CombatEnd.tsx';
import styles from './CombatPanel.module.css';
import { CombatSetup } from './CombatSetup.tsx';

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
    showOnMap,
  } = useParty();
  const { combat, characters } = state;
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [target, setTarget] = useState<DropTarget | null>(null);
  const [mode, setMode] = useState<RollMode>('normal');
  const [isEnding, setIsEnding] = useState(false);
  const here = characters.filter(({ place }) => place?.sheetId === sheetId);

  if (!combat && !isMaster) {
    return (
      <section>
        <p>Сейчас боя нет. Начинает его мастер.</p>
      </section>
    );
  }

  if (!combat && isEnding) setIsEnding(false);
  if (!combat) return <CombatSetup />;

  const order = getTurnOrder(combat, characters);
  const withoutInitiative = order.filter(
    ({ initiative }) => initiative === null,
  );
  const awaited = withoutInitiative.filter(
    ({ playerId }) => playerId && playerId !== userId,
  );
  const mastered = withoutInitiative.filter(
    (character) => !awaited.includes(character),
  );
  const isSurprised = ({ id }: Character) => combat.surprisedIds.includes(id);
  const current = order.find(({ id }) => id === combat.currentId);
  const rollInitiative = (fighters: Character[]) => {
    act({ type: 'combat.rollInitiative', ids: getIds(fighters), mode });
    setMode('normal');
  };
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

  if (isEnding) {
    return (
      <CombatEnd participants={order} onCancel={() => setIsEnding(false)} />
    );
  }

  const allSurprised = selected.every(isSurprised);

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
        {isMaster && withoutInitiative.length > 0 && (
          <RollModeSwitch value={mode} onChange={setMode} />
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
              data-variant="primary"
              onClick={() => act({ type: 'combat.turn', step: 1 })}
            >
              {combat.round === 0 ? 'Первый ход' : 'Следующий ход'}
            </button>
          </div>
        )}
        {current && isSurprised(current) && (
          <p role="status">
            <strong className={styles.notice}>
              {current.name} врасплох: в этот ход не двигается и не действует.
            </strong>
          </p>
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
                onClick={() => {
                  select([character.id]);
                  showOnMap(character);
                }}
              >
                <span className={styles.name}>
                  {character.name}
                  <small>КД {character.ac}</small>
                </span>
                <HpBar character={character} />
                {(isSurprised(character) || character.hidden) && (
                  <small className={styles.surprised}>
                    {[
                      isSurprised(character) && 'врасплох',
                      character.hidden && 'скрыт от игроков',
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </small>
                )}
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
          <HpControls ids={getIds(selected)} />
          {isMaster && (
            <label className={panelStyles.check}>
              <input
                type="checkbox"
                checked={allSurprised}
                onChange={() =>
                  act({
                    type: 'combat.setSurprised',
                    ids: getIds(selected),
                    surprised: !allSurprised,
                  })
                }
              />
              Врасплох: пропускает первый ход
            </label>
          )}
        </section>
      )}
      {isMaster && (
        <section>
          <button onClick={() => setIsEnding(true)}>Завершить бой…</button>
        </section>
      )}
    </>
  );
}
