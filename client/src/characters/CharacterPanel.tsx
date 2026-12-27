import { useState, type MouseEvent } from 'react';
import { roles, type Character, type Role } from '@dnd/shared';
import { useParty } from '../party/party-context.ts';
import { CharacterForm } from './CharacterForm.tsx';
import {
  copyCharacter,
  createCharacter,
  fromTemplate,
  getNextName,
  roleNames,
  toTemplate,
} from './character-tools.ts';
import styles from './characters.module.css';
import { setDragSource } from './drag-data.ts';
import { HpBar } from './HpBar.tsx';
import { HpControls } from './HpControls.tsx';

export function CharacterPanel() {
  const { state, sheetId, selectedIds, act, select, toggleSelected } =
    useParty();
  const [newRole, setNewRole] = useState<Role>('hero');
  const { characters, templates, nodes } = state;
  const selected = characters.filter(({ id }) => selectedIds.has(id));
  const single = selected.length === 1 ? selected[0] : undefined;
  const ids = selected.map(({ id }) => id);
  const names = characters.map(({ name }) => name);
  const allLocked = selected.every(({ locked }) => locked);

  const add = (created: Character[]) => {
    for (const character of created)
      act({ type: 'character.create', character });
    select(created.map(({ id }) => id));
  };

  const handleCreate = () => {
    const character = createCharacter(newRole);
    const name = names.includes(character.name)
      ? getNextName(character.name, names)
      : character.name;
    add([{ ...character, name }]);
  };

  const handleCopy = () => {
    const usedNames = [...names];
    add(
      selected.map((character) => {
        const copy = copyCharacter(character, usedNames);
        usedNames.push(copy.name);
        return copy;
      }),
    );
  };

  const handleDelete = () => {
    const question = single
      ? `Удалить персонажа «${single.name}»?`
      : `Удалить выбранных персонажей (${selected.length})?`;
    if (confirm(question)) act({ type: 'character.delete', ids });
  };

  const handleClick = (event: MouseEvent, id: string) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) toggleSelected(id);
    else select([id]);
  };

  const describePlace = ({ place }: Character) => {
    if (!place) return 'не на карте';
    if (place.sheetId === sheetId) return 'здесь';
    return nodes.find(({ id }) => id === place.sheetId)?.name ?? '';
  };

  return (
    <>
      <section>
        <div className={styles.create}>
          <select
            aria-label="Роль нового персонажа"
            value={newRole}
            onChange={(event) => setNewRole(event.target.value as Role)}
          >
            {roles.map((role) => (
              <option key={role} value={role}>
                {roleNames[role]}
              </option>
            ))}
          </select>
          <button onClick={handleCreate}>Добавить</button>
        </div>
        {characters.length > 0 && (
          <p className={styles.hint}>Перетащите персонажа на карту.</p>
        )}
        <ul className={styles.list} aria-label="Персонажи">
          {characters.map((character) => (
            <li key={character.id}>
              <button
                className={styles.item}
                draggable
                aria-pressed={selectedIds.has(character.id)}
                onClick={(event) => handleClick(event, character.id)}
                onDragStart={(event) =>
                  setDragSource(event, { kind: 'character', id: character.id })
                }
              >
                <span
                  className={styles.dot}
                  style={{ background: character.color }}
                />
                <span className={styles.name}>{character.name}</span>
                <span className={styles.place}>{describePlace(character)}</span>
                <HpBar character={character} />
              </button>
            </li>
          ))}
        </ul>
      </section>

      {selected.length > 0 && (
        <section>
          <h3>{single ? single.name : `Выбрано: ${selected.length}`}</h3>
          <HpControls ids={ids} />
          <div className={styles.buttons}>
            <button onClick={handleCopy}>Копировать</button>
            <button
              onClick={() =>
                act({
                  type: 'character.update',
                  ids,
                  changes: { locked: !allLocked },
                })
              }
            >
              {allLocked ? 'Открепить' : 'Закрепить'}
            </button>
            {single && (
              <button
                onClick={() =>
                  act({ type: 'template.create', template: toTemplate(single) })
                }
              >
                В библиотеку
              </button>
            )}
            {selected.some(({ place }) => place) && (
              <button onClick={() => act({ type: 'character.unplace', ids })}>
                Убрать с карты
              </button>
            )}
            <button onClick={handleDelete}>Удалить</button>
          </div>
          {single && <CharacterForm key={single.id} character={single} />}
        </section>
      )}

      {templates.length > 0 && (
        <section>
          <h3>Библиотека</h3>
          <p className={styles.hint}>
            Перетащите на карту или нажмите: появится копия с номером.
          </p>
          <ul className={styles.list} aria-label="Библиотека">
            {templates.map((template) => (
              <li key={template.id} className={styles.template}>
                <button
                  className={styles.item}
                  draggable
                  onClick={() => add([fromTemplate(template, names)])}
                  onDragStart={(event) =>
                    setDragSource(event, { kind: 'template', id: template.id })
                  }
                >
                  <span
                    className={styles.dot}
                    style={{ background: template.color }}
                  />
                  <span className={styles.name}>{template.name}</span>
                  <span className={styles.place}>{template.maxHp} HP</span>
                </button>
                <button
                  aria-label={`Удалить «${template.name}» из библиотеки`}
                  onClick={() =>
                    act({ type: 'template.delete', id: template.id })
                  }
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
