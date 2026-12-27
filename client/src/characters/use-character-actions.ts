import type { Character } from '@dnd/shared';
import { useParty } from '../party/party-context.ts';
import { copyCharacter } from './character-tools.ts';

export function useCharacterActions(characters: Character[]) {
  const { state, act, select } = useParty();
  const ids = characters.map(({ id }) => id);
  const allLocked = characters.every(({ locked }) => locked);
  const hideable = characters.filter(({ playerId }) => !playerId);
  const allHidden = hideable.every(({ hidden }) => hidden);

  const add = (created: Character[]) => {
    for (const character of created) {
      act({ type: 'character.create', character });
    }
    select(created.map(({ id }) => id));
  };

  return {
    add,
    allLocked,
    allHidden,
    canHide: hideable.length > 0,

    copy() {
      const names = state.characters.map(({ name }) => name);
      add(
        characters.map((character) => {
          const copy = copyCharacter(character, names);
          names.push(copy.name);
          return copy;
        }),
      );
    },

    toggleLock() {
      const changes = { locked: !allLocked };
      act({ type: 'character.update', ids, changes });
    },

    toggleHidden() {
      const hideableIds = hideable.map(({ id }) => id);
      act({
        type: 'character.setHidden',
        ids: hideableIds,
        hidden: !allHidden,
      });
    },

    resize(sizeFeet: number) {
      act({ type: 'character.update', ids, changes: { sizeFeet } });
    },

    unplace() {
      act({ type: 'character.unplace', ids });
    },

    remove() {
      const [first] = characters;
      const question =
        first && characters.length === 1
          ? `Удалить персонажа «${first.name}»?`
          : `Удалить выбранных персонажей (${characters.length})?`;
      if (confirm(question)) act({ type: 'character.delete', ids });
    },
  };
}
