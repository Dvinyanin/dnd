import type { ReactNode } from 'react';
import styles from './CenteredCard.module.css';

type CenteredCardProps = {
  title: string;
  wide?: boolean;
  children: ReactNode;
};

export function CenteredCard({
  title,
  wide = false,
  children,
}: CenteredCardProps) {
  return (
    <main className={styles.page}>
      <section className={styles.card} data-wide={wide || undefined}>
        <h1>{title}</h1>
        {children}
      </section>
    </main>
  );
}
