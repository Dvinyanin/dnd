import type { ReactNode } from 'react';
import { useParty } from './party/party-context.ts';
import styles from './SidePanel.module.css';

type SidePanelProps = {
  label: string;
  children: ReactNode;
};

export function SidePanel({ label, children }: SidePanelProps) {
  const { openPanel } = useParty();
  return (
    <aside className={styles.side} aria-label={label}>
      <header className={styles.header}>
        <h2>{label}</h2>
        <button
          title="Закрыть панель"
          aria-label={`Закрыть панель «${label}»`}
          onClick={() => openPanel(null)}
        >
          ✕
        </button>
      </header>
      <div className={styles.panel}>{children}</div>
    </aside>
  );
}
