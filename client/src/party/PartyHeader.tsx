import styles from './PartyHeader.module.css';

export const panels = {
  characters: 'Персонажи',
  bestiary: 'Бестиарий',
  combat: 'Бой',
  dice: 'Кубики',
  map: 'Карта',
  agent: 'Агент',
};

export type Panel = keyof typeof panels;

type PartyHeaderProps = {
  title: string;
  followedName: string | null;
  canShow: boolean;
  hasMap: boolean;
  panel: Panel | null;
  onPanelChange: (panel: Panel | null) => void;
  onShow: () => void;
  onStopFollowing: () => void;
};

export function PartyHeader({
  title,
  followedName,
  canShow,
  hasMap,
  panel,
  onPanelChange,
  onShow,
  onStopFollowing,
}: PartyHeaderProps) {
  const visiblePanels = (Object.keys(panels) as Panel[]).filter(
    (name) => name !== 'map' || hasMap,
  );

  return (
    <header className={styles.header}>
      <h2>{title}</h2>
      {followedName !== null && (
        <p className={styles.following} role="status">
          Вы видите экран: {followedName}
          <button onClick={onStopFollowing}>Перестать</button>
        </p>
      )}
      {canShow && (
        <button title="Открыть этот лист у всех в партии" onClick={onShow}>
          Показать всем
        </button>
      )}
      <nav className={styles.panels} aria-label="Панели">
        {visiblePanels.map((name) => (
          <button
            key={name}
            aria-pressed={panel === name}
            onClick={() => onPanelChange(panel === name ? null : name)}
          >
            {panels[name]}
          </button>
        ))}
      </nav>
    </header>
  );
}
