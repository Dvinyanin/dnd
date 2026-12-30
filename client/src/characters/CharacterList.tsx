import type { MouseEvent } from 'react';
import { getSquads, type Character } from '@dnd/shared';
import { useParty } from '../party/party-context.ts';
import { PanelIcon } from '../icons/PanelIcon.tsx';
import { TreeIcon } from '../party/TreeIcon.tsx';
import { Avatar } from './Avatar.tsx';
import styles from './characters.module.css';
import { setDragSource } from './drag-data.ts';
import { HpBar } from './HpBar.tsx';
import { useCharacterActions } from './use-character-actions.ts';

type SquadButtonsProps = { name: string; characters: Character[] };

function SquadButtons({ name, characters }: SquadButtonsProps) {
  const { state, act, select } = useParty();
  const { canHide, allHidden, toggleHidden } = useCharacterActions(characters);
  const { combat } = state;
  const ids = characters.map(({ id }) => id);
  const newcomers = combat
    ? ids.filter((id) => !combat.participantIds.includes(id))
    : [];

  return (
    <div className={styles.squadButtons}>
      <button
        title="Выделить всю группу"
        aria-label={`Выделить группу «${name}»`}
        onClick={() => select(ids)}
      >
        <TreeIcon name="select" />
      </button>
      {newcomers.length > 0 && (
        <button
          title="Добавить группу в бой"
          aria-label={`Добавить в бой группу «${name}»`}
          onClick={() => act({ type: 'combat.add', ids: newcomers })}
        >
          <PanelIcon name="combat" />
        </button>
      )}
      {canHide && (
        <button
          aria-pressed={!allHidden}
          title={
            allHidden
              ? 'Группа скрыта. Нажмите, чтобы показать игрокам'
              : 'Скрыть группу от игроков'
          }
          aria-label={`Игроки видят группу «${name}»`}
          onClick={toggleHidden}
        >
          <TreeIcon name={allHidden ? 'closed' : 'opened'} />
        </button>
      )}
    </div>
  );
}

export function CharacterList() {
  const {
    state,
    sheetId,
    isMaster,
    canControl,
    selectedIds,
    select,
    toggleSelected,
    showOnMap,
  } = useParty();

  const handleClick = (event: MouseEvent, character: Character) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) {
      return toggleSelected(character.id);
    }
    select([character.id]);
    showOnMap(character);
  };

  const describePlace = ({ place }: Character) => {
    if (!place) return 'не на карте';
    if (place.sheetId === sheetId) return 'здесь';
    return state.nodes.find(({ id }) => id === place.sheetId)?.name ?? '';
  };

  return (
    <div
      className={styles.characters}
      data-limited={selectedIds.size > 0 || undefined}
    >
      {getSquads(state.characters).map(({ name, characters }) => (
        <div key={name} className={styles.squad}>
          <details open>
            <summary>
              {name} <small>{characters.length}</small>
            </summary>
            <ul className={styles.list} aria-label={name}>
              {characters.map((character) => (
                <li key={character.id}>
                  <button
                    className={styles.item}
                    data-hidden={character.hidden}
                    draggable={canControl(character)}
                    aria-pressed={selectedIds.has(character.id)}
                    onClick={(event) => handleClick(event, character)}
                    onDragStart={(event) =>
                      setDragSource(event, {
                        kind: 'character',
                        id: character.id,
                      })
                    }
                  >
                    <Avatar character={character} />
                    <span className={styles.name}>{character.name}</span>
                    <span className={styles.place}>
                      {character.hidden && 'скрыт, '}
                      {describePlace(character)}
                    </span>
                    <HpBar character={character} />
                  </button>
                </li>
              ))}
            </ul>
          </details>
          {isMaster && <SquadButtons name={name} characters={characters} />}
        </div>
      ))}
    </div>
  );
}
