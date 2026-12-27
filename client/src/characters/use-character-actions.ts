import type { Character } from '@dnd/shared';
import { useParty } from '../party/party-context.ts';
import { copyCharacter } from './character-tools.ts';

export function useCharacterActions(characters: Character[]) {
  const { state, act, select } = useParty();
  const ids = characters.map(({ id }) => id);
  const allLocked = characters.every(({ locked }) => locked);

  const add = (created: Character[]) => {
    for (const character of created) {
      act({ type: 'character.create', character });
    }
    select(created.map(({ id }) => id));
  };

  return {
    add,
    allLocked,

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
