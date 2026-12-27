import { useState } from 'react';
import { CenteredCard } from '../CenteredCard.tsx';
import { NameForm } from '../NameForm.tsx';
import { loadRecentParties } from '../storage.ts';
import { UpdatedAt } from '../UpdatedAt.tsx';
import styles from './HomePage.module.css';
import { ImportParty } from './ImportParty.tsx';

async function createParty(name: string): Promise<string> {
  const response = await fetch('/api/parties', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const party = (await response.json()) as { id: string };
  return party.id;
}

export function HomePage() {
  const [recentParties] = useState(loadRecentParties);
  const [creating, setCreating] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleCreate = async (name: string) => {
    setCreating(true);
    setFailed(false);
    try {
      location.assign(`/p/${await createParty(name)}`);
    } catch {
      setCreating(false);
      setFailed(true);
    }
  };

  return (
    <CenteredCard title="Партии D&D">
      <NameForm
        label="Название новой партии"
        submitText="Создать"
        disabled={creating}
        onSubmit={handleCreate}
      />
      {failed && (
        <p className={styles.error} role="alert">
          Не удалось создать партию. Попробуйте позже.
        </p>
      )}
      <ImportParty />
      {recentParties.length > 0 && (
        <section className={styles.recent}>
          <h2>Недавние</h2>
          <ul>
            {recentParties.map((party) => (
              <li key={party.id}>
                <a href={`/p/${party.id}`}>{party.name}</a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <UpdatedAt />
    </CenteredCard>
  );
}
