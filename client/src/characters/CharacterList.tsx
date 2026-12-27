import type { MouseEvent } from 'react';
import { getSquads, type Character } from '@dnd/shared';
import { useParty } from '../party/party-context.ts';
import { Avatar } from './Avatar.tsx';
import styles from './characters.module.css';
import { setDragSource } from './drag-data.ts';
import { HpBar } from './HpBar.tsx';
import { useCharacterActions } from './use-character-actions.ts';

function SquadButtons({ characters }: { characters: Character[] }) {
  const { state, act, select } = useParty();
  const { canHide, allHidden, toggleHidden } = useCharacterActions(characters);
  const { combat } = state;
  const ids = characters.map(({ id }) => id);
  const newcomers = combat
    ? ids.filter((id) => !combat.participantIds.includes(id))
    : [];

  return (
    <div className={styles.squadButtons}>
      <button onClick={() => select(ids)}>Выделить</button>
      {newcomers.length > 0 && (
        <button onClick={() => act({ type: 'combat.add', ids: newcomers })}>
          В бой
        </button>
      )}
      {canHide && (
        <button onClick={toggleHidden}>
          {allHidden ? 'Показать игрокам' : 'Скрыть от игроков'}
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
    <div className={styles.characters}>
      {getSquads(state.characters).map(({ name, characters }) => (
        <details key={name} open>
          <summary>
            {name} <small>{characters.length}</small>
          </summary>
          {isMaster && <SquadButtons characters={characters} />}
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
      ))}
    </div>
  );
}
