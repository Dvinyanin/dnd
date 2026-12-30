import { useEffect, useState } from 'react';
import type { PartySummary } from '@dnd/shared';
import { AccountSection } from '../account/AccountSection.tsx';
import { getErrorText, request, type ApiResult } from '../api.ts';
import { CenteredCard } from '../CenteredCard.tsx';
import { NameForm } from '../NameForm.tsx';
import { UpdatedAt } from '../UpdatedAt.tsx';
import styles from './HomePage.module.css';
import { ImportParty } from './ImportParty.tsx';

function getRoleText({ isOwner, isMaster }: PartySummary) {
  if (isOwner) return 'ваша';
  return isMaster ? 'вы мастер' : 'вы игрок';
}

export function HomePage() {
  const [parties, setParties] = useState<ApiResult<PartySummary[]> | null>(
    null,
  );
  const [creating, setCreating] = useState(false);
  const [failedStatus, setFailedStatus] = useState<number | null>(null);

  useEffect(() => {
    void request<PartySummary[]>('GET', '/api/parties').then(setParties);
  }, []);

  const handleCreate = async (name: string) => {
    setCreating(true);
    setFailedStatus(null);
    const result = await request<{ id: string }>('POST', '/api/parties', {
      name,
    });
    if (result.ok) return location.assign(`/p/${result.data.id}`);
    setCreating(false);
    setFailedStatus(result.status);
  };

  return (
    <CenteredCard title="Партии D&D" wide>
      <div className={styles.columns}>
        <div className={styles.column}>
          {parties && !parties.ok && (
            <p className={styles.error} role="alert">
              Список партий не загрузился. Обновите страницу.
            </p>
          )}
          {parties?.ok && parties.data.length === 0 && (
            <p>
              Партий пока нет. Создайте свою или попросите мастера прислать
              приглашение.
            </p>
          )}
          {parties?.ok && parties.data.length > 0 && (
            <section className={styles.parties}>
              <h2>Мои партии</h2>
              <ul>
                {parties.data.map((party) => (
                  <li key={party.id}>
                    <a href={`/p/${party.id}`}>
                      <span>{party.name}</span>
                      <small>{getRoleText(party)}</small>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <NameForm
            label="Название новой партии"
            submitText="Создать"
            disabled={creating}
            onSubmit={handleCreate}
          />
          {failedStatus !== null && (
            <p className={styles.error} role="alert">
              {getErrorText(failedStatus)}
            </p>
          )}
          <ImportParty />
        </div>
        <div className={styles.column}>
          <AccountSection />
        </div>
      </div>
      <UpdatedAt />
    </CenteredCard>
  );
}
