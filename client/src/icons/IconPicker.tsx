import { useState } from 'react';
import { iconGroups } from '@dnd/shared';
import { Icon } from './Icon.tsx';
import styles from './IconPicker.module.css';

type IconPickerProps = {
  iconId: string | null;
  color: string;
  hiddenByPortrait: boolean;
  onPick: (iconId: string | null) => void;
};

const normalize = (text: string) => text.toLowerCase().replaceAll('ё', 'е');

export function IconPicker({
  iconId,
  color,
  hiddenByPortrait,
  onPick,
}: IconPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const words = normalize(query).trim();
  const groups = iconGroups
    .map(({ name, icons }) => ({
      name,
      icons: icons.filter((icon) => normalize(icon.name).includes(words)),
    }))
    .filter(({ icons }) => icons.length > 0);
  const current = iconGroups
    .flatMap(({ icons }) => icons)
    .find(({ id }) => id === iconId);

  return (
    <details
      className={styles.picker}
      onToggle={(event) => setIsOpen(event.currentTarget.open)}
    >
      <summary>Иконка: {current?.name ?? 'нет'}</summary>
      {isOpen && (
        <div className={styles.content}>
          {hiddenByPortrait && (
            <p>Сейчас виден портрет. Иконка появится, если его убрать.</p>
          )}
          <input
            type="search"
            aria-label="Поиск иконки"
            placeholder="Волк, жрец, торговец"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {iconId && (
            <button onClick={() => onPick(null)}>Убрать иконку</button>
          )}
          <div className={styles.groups} style={{ color }}>
            {groups.map(({ name, icons }) => (
              <div key={name} role="group" aria-label={name}>
                <h4>{name}</h4>
                <div className={styles.icons}>
                  {icons.map((icon) => (
                    <button
                      key={icon.id}
                      title={icon.name}
                      aria-label={icon.name}
                      aria-pressed={icon.id === iconId}
                      onClick={() => onPick(icon.id)}
                    >
                      <Icon id={icon.id} size={30} />
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {groups.length === 0 && <p>Такой иконки нет.</p>}
          </div>
          <p>
            Иконки:{' '}
            <a href="https://game-icons.net" target="_blank" rel="noreferrer">
              game-icons.net
            </a>
            , авторы Lorc, Delapouite и{' '}
            <a
              href="https://github.com/Dvinyanin/dnd/blob/master/client/src/icons/icons-license.md"
              target="_blank"
              rel="noreferrer"
            >
              другие
            </a>
            , лицензия{' '}
            <a
              href="https://creativecommons.org/licenses/by/3.0/"
              target="_blank"
              rel="noreferrer"
            >
              CC BY 3.0
            </a>
            .
          </p>
        </div>
      )}
    </details>
  );
}
