import { useEffect, useRef, useState } from 'react';
import { getNextName, roleNames, roles, type Role } from '@dnd/shared';
import { useParty } from '../party/party-context.ts';
import { Avatar } from './Avatar.tsx';
import { CharacterForm } from './CharacterForm.tsx';
import { CharacterList } from './CharacterList.tsx';
import {
  createCharacter,
  fromTemplate,
  toTemplate,
} from './character-tools.ts';
import styles from './characters.module.css';
import { setDragSource } from './drag-data.ts';
import { ExperienceForm } from './ExperienceForm.tsx';
import { HpControls } from './HpControls.tsx';
import { SquadSelect } from './SquadSelect.tsx';
import { useCharacterActions } from './use-character-actions.ts';

export function CharacterPanel() {
  const { state, isMaster, canControl, selectedIds, propertiesRequest, act } =
    useParty();
  const properties = useRef<HTMLElement>(null);
  const [newRole, setNewRole] = useState<Role>('hero');
  const { characters, templates } = state;
  const selected = characters.filter(({ id }) => selectedIds.has(id));
  const single = selected.length === 1 ? selected[0] : undefined;
  const ids = selected.map(({ id }) => id);
  const names = characters.map(({ name }) => name);
  const {
    add,
    copy,
    toggleLock,
    toggleHidden,
    unplace,
    remove,
    allLocked,
    allHidden,
    canHide,
  } = useCharacterActions(selected);

  useEffect(() => {
    if (propertiesRequest > 0) {
      properties.current?.scrollIntoView({ block: 'start' });
    }
  }, [propertiesRequest]);

  const handleCreate = () => {
    const character = createCharacter(newRole);
    const name = names.includes(character.name)
      ? getNextName(character.name, names)
      : character.name;
    add([{ ...character, name }]);
  };

  return (
    <>
      <section>
        {isMaster && (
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
        )}
        {characters.length === 0 && !isMaster && (
          <p className={styles.hint}>
            Здесь появятся ваши персонажи и все, кто стоит на открытых листах.
          </p>
        )}
        {characters.some(canControl) && (
          <p className={styles.hint}>Перетащите персонажа на карту.</p>
        )}
        <CharacterList />
      </section>

      {selected.length > 0 && (
        <section ref={properties}>
          <h3>{single ? single.name : `Выбрано: ${selected.length}`}</h3>
          {selected.every(canControl) && <HpControls ids={ids} />}
          {isMaster && (
            <div className={styles.buttons}>
              <button onClick={copy}>Копировать</button>
              <button onClick={toggleLock}>
                {allLocked ? 'Открепить' : 'Закрепить'}
              </button>
              {canHide && (
                <button onClick={toggleHidden}>
                  {allHidden ? 'Показать игрокам' : 'Скрыть от игроков'}
                </button>
              )}
              {single && (
                <button
                  onClick={() =>
                    act({
                      type: 'template.create',
                      template: toTemplate(single),
                    })
                  }
                >
                  В библиотеку
                </button>
              )}
              {selected.some(({ place }) => place) && (
                <button onClick={unplace}>Убрать с карты</button>
              )}
              <button data-variant="danger" onClick={remove}>
                Удалить
              </button>
            </div>
          )}
          {isMaster && <SquadSelect characters={selected} />}
          {isMaster && selected.some(({ role }) => role !== 'enemy') && (
            <ExperienceForm ids={ids} />
          )}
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
                  <Avatar character={template} />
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
