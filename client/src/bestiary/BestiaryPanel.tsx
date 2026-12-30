import { useEffect, useState } from 'react';
import {
  createFromMonster,
  findMonsters,
  formatChallenge,
  type Character,
  type Monster,
} from '@dnd/shared';
import { setDragSource } from '../characters/drag-data.ts';
import { useCharacterActions } from '../characters/use-character-actions.ts';
import { createId } from '../create-id.ts';
import { Icon } from '../icons/Icon.tsx';
import { parseInteger } from '../parse-integer.ts';
import { useParty } from '../party/party-context.ts';
import panelStyles from '../SidePanel.module.css';
import styles from './BestiaryPanel.module.css';
import { loadBestiary } from './load-bestiary.ts';

const maxCount = 20;

export function BestiaryPanel() {
  const [monsters, setMonsters] = useState<Monster[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [challenge, setChallenge] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    loadBestiary().then(setMonsters, () => setFailed(true));
  }, []);

  if (failed) {
    return <p>Не удалось загрузить бестиарий. Обновите страницу.</p>;
  }
  if (!monsters) return <p>Загрузка бестиария…</p>;

  const types = [...new Set(monsters.map((monster) => monster.type))].sort(
    (a, b) => a.localeCompare(b, 'ru'),
  );
  const challenges = [
    ...new Set(monsters.map((monster) => monster.challenge)),
  ].sort((a, b) => a - b);
  const exact = challenge === '' ? undefined : Number(challenge);
  const found = findMonsters(monsters, {
    query,
    type,
    minChallenge: exact,
    maxChallenge: exact,
  });

  return (
    <>
      <section className={styles.panel}>
        <div className={styles.filters}>
          <input
            type="search"
            aria-label="Поиск существа"
            placeholder="Гоблин или goblin"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <select
            aria-label="Тип существа"
            value={type}
            onChange={(event) => setType(event.target.value)}
          >
            <option value="">Тип</option>
            {types.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <select
            aria-label="Показатель опасности"
            value={challenge}
            onChange={(event) => setChallenge(event.target.value)}
          >
            <option value="">Опасность</option>
            {challenges.map((value) => (
              <option key={value} value={value}>
                {formatChallenge(value)}
              </option>
            ))}
          </select>
        </div>
        <p className={panelStyles.hint}>
          Найдено: {found.length}. Перетащите существо на карту или нажмите,
          чтобы посмотреть описание.
        </p>
        <ul className={styles.list} aria-label="Бестиарий">
          {found.map((monster) => (
            <li key={monster.id}>
              <button
                className={styles.item}
                draggable
                aria-expanded={monster.id === openId}
                onClick={() =>
                  setOpenId(monster.id === openId ? null : monster.id)
                }
                onDragStart={(event) =>
                  setDragSource(event, { kind: 'monster', id: monster.id })
                }
              >
                <Icon id={monster.iconId} size={22} />
                <span className={styles.name}>{monster.name}</span>
                <span className={styles.challenge} title="Опасность">
                  {formatChallenge(monster.challenge)}
                </span>
              </button>
              {monster.id === openId && <MonsterDetails monster={monster} />}
            </li>
          ))}
        </ul>
      </section>
      <p className={panelStyles.hint}>
        По материалам{' '}
        <a
          href="https://dnd.wizards.com/resources/systems-reference-document"
          target="_blank"
          rel="noreferrer"
        >
          SRD 5.1
        </a>{' '}
        © Wizards of the Coast LLC, лицензия{' '}
        <a
          href="https://creativecommons.org/licenses/by/4.0/legalcode"
          target="_blank"
          rel="noreferrer"
        >
          CC BY 4.0
        </a>
        . Перевод неофициальный, описания сокращены.
      </p>
    </>
  );
}

function MonsterDetails({ monster }: { monster: Monster }) {
  const { state } = useParty();
  const { add } = useCharacterActions([]);
  const [count, setCount] = useState('1');
  const total = parseInteger(count, 1, maxCount);

  const handleAdd = () => {
    if (total === null) return;
    const names = state.characters.map(({ name }) => name);
    const created = Array.from({ length: total }, (): Character => {
      const character = createFromMonster(createId(), monster, names);
      names.push(character.name);
      return character;
    });
    add(created);
  };

  return (
    <div className={styles.details}>
      <div className={styles.add}>
        <input
          type="number"
          aria-label="Сколько добавить"
          min={1}
          max={maxCount}
          value={count}
          onChange={(event) => setCount(event.target.value)}
        />
        <button
          data-variant="primary"
          title="Появится в панели «Персонажи»"
          disabled={total === null}
          onClick={handleAdd}
        >
          Добавить
        </button>
      </div>
      {monster.link && (
        <a href={monster.link} target="_blank" rel="noreferrer">
          Полное описание на dnd.su
        </a>
      )}
      <p className={styles.notes}>
        {monster.nameEn}. КД {monster.ac}
        {'\n'}
        {monster.notes}
      </p>
    </div>
  );
}
