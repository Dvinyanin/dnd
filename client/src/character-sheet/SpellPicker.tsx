import { useEffect, useState } from 'react';
import {
  describeSpell,
  findSpells,
  formatSpellLevel,
  type Spell,
} from '@dnd/shared';
import styles from './CharacterSheet.module.css';
import { loadSpells } from './load-spells.ts';

type SpellPickerProps = {
  knownNames: ReadonlySet<string>;
  onPick: (spell: Spell) => void;
};

export function SpellPicker({ knownNames, onPick }: SpellPickerProps) {
  const [spells, setSpells] = useState<Spell[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('');
  const [className, setClassName] = useState('');

  useEffect(() => {
    loadSpells().then(setSpells, () => setFailed(true));
  }, []);

  if (failed) return <p>Не удалось загрузить заклинания. Обновите страницу.</p>;
  if (!spells) return <p>Загрузка заклинаний…</p>;

  const classes = [...new Set(spells.flatMap((spell) => spell.classes))].sort(
    (a, b) => a.localeCompare(b, 'ru'),
  );
  const found = findSpells(spells, {
    query,
    className,
    level: level === '' ? undefined : Number(level),
  });

  return (
    <div className={styles.picker}>
      <div className={styles.filters}>
        <input
          type="search"
          aria-label="Поиск заклинания"
          placeholder="Огненный шар или fireball"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select
          aria-label="Уровень заклинания"
          value={level}
          onChange={(event) => setLevel(event.target.value)}
        >
          <option value="">Уровень</option>
          {Array.from({ length: 10 }, (_, value) => (
            <option key={value} value={value}>
              {formatSpellLevel(value)}
            </option>
          ))}
        </select>
        <select
          aria-label="Класс"
          value={className}
          onChange={(event) => setClassName(event.target.value)}
        >
          <option value="">Класс</option>
          {classes.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>
      <ul className={styles.found} aria-label="Справочник заклинаний">
        {found.map((spell) => (
          <li key={spell.id}>
            <button
              disabled={knownNames.has(spell.name)}
              title={describeSpell(spell)}
              onClick={() => onPick(spell)}
            >
              <span>{spell.name}</span>
              <small>{formatSpellLevel(spell.level)}</small>
            </button>
            <a href={spell.link} target="_blank" rel="noreferrer">
              описание
            </a>
          </li>
        ))}
        {found.length === 0 && <li>Ничего не нашлось.</li>}
      </ul>
      <small>
        Заклинания и параметры из{' '}
        <a
          href="https://dnd.wizards.com/resources/systems-reference-document"
          target="_blank"
          rel="noreferrer"
        >
          SRD 5.1
        </a>{' '}
        © Wizards of the Coast LLC,{' '}
        <a
          href="https://creativecommons.org/licenses/by/4.0/legalcode"
          target="_blank"
          rel="noreferrer"
        >
          CC BY 4.0
        </a>
        , перевод неофициальный. Описания открываются на dnd.su.
      </small>
    </div>
  );
}
