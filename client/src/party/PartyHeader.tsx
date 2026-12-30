import { PanelIcon } from '../icons/PanelIcon.tsx';
import styles from './PartyHeader.module.css';

export const panels = {
  characters: 'Персонажи',
  bestiary: 'Бестиарий',
  combat: 'Бой',
  dice: 'Кубики',
  map: 'Карта',
  members: 'Участники',
  agent: 'Агент',
};

export type Panel = keyof typeof panels;

export const masterPanels: Panel[] = ['bestiary', 'map', 'agent'];

type PartyHeaderProps = {
  isSidebarOpen: boolean;
  onSidebarToggle: () => void;
  title: string;
  followedName: string | null;
  isMaster: boolean;
  canShow: boolean;
  isOpen: boolean;
  hasMap: boolean;
  panel: Panel | null;
  onPanelChange: (panel: Panel | null) => void;
  onShow: () => void;
  onStopFollowing: () => void;
};

export function PartyHeader({
  isSidebarOpen,
  onSidebarToggle,
  title,
  followedName,
  isMaster,
  canShow,
  isOpen,
  hasMap,
  panel,
  onPanelChange,
  onShow,
  onStopFollowing,
}: PartyHeaderProps) {
  const visiblePanels = (Object.keys(panels) as Panel[]).filter(
    (name) =>
      (isMaster || !masterPanels.includes(name)) && (name !== 'map' || hasMap),
  );

  return (
    <header className={styles.header}>
      <button
        className={styles.menu}
        aria-label="Список листов и участников"
        aria-expanded={isSidebarOpen}
        title={
          isSidebarOpen ? 'Скрыть список листов' : 'Показать список листов'
        }
        onClick={onSidebarToggle}
      >
        ☰
      </button>
      <h2>{title}</h2>
      {canShow && (
        <button
          title={
            isOpen
              ? 'Перевести всех в партии на этот лист'
              : 'Открыть этот лист игрокам и перевести всех на него'
          }
          onClick={onShow}
        >
          {isOpen ? 'Показать всем' : 'Открыть и показать всем'}
        </button>
      )}
      {followedName !== null && (
        <p className={styles.following} role="status">
          Вы видите экран: {followedName}
          <button onClick={onStopFollowing}>Перестать</button>
        </p>
      )}
      <nav className={styles.panels} aria-label="Панели">
        {visiblePanels.map((name) => (
          <button
            key={name}
            aria-label={panels[name]}
            title={panels[name]}
            aria-pressed={panel === name}
            onClick={() => onPanelChange(panel === name ? null : name)}
          >
            <PanelIcon name={name} />
            <span>{panels[name]}</span>
          </button>
        ))}
      </nav>
    </header>
  );
}
