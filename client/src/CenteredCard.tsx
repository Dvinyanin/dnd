import type { ReactNode } from 'react';
import styles from './CenteredCard.module.css';

type CenteredCardProps = {
  title: string;
  children: ReactNode;
};

export function CenteredCard({ title, children }: CenteredCardProps) {
  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <h1>{title}</h1>
        {children}
      </section>
    </main>
  );
}
