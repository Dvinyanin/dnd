import { useEffect, useRef, useState } from 'react';
import { CenteredCard } from '../CenteredCard.tsx';
import { SheetView } from '../map/SheetView.tsx';
import { saveRecentParty } from '../storage.ts';
import {
  initialView,
  openParty,
  type ActionError,
  type PartyView,
  type SendAction,
} from './party-connection.ts';
import { NameInput } from './NameInput.tsx';
import styles from './PartyPage.module.css';
import { SheetTree } from './SheetTree.tsx';

type PartyPageProps = {
  partyId: string;
  userName: string;
  onChangeName: () => void;
};

const errorTexts: Record<ActionError, string> = {
  invalid: 'Так сделать нельзя.',
  limit: 'В партии слишком много листов и директорий.',
  'not-found': 'Этого уже нет: кто-то удалил или переместил.',
  'not-joined': 'Связь с партией потеряна. Обновите страницу.',
  offline: 'Нет связи с сервером, изменение не сохранено.',
};

export function PartyPage({ partyId, userName, onChangeName }: PartyPageProps) {
  const [view, setView] = useState<PartyView>(initialView);
  const [selectedId, setSelectedId] = useState(() => location.hash.slice(1));
  const [renaming, setRenaming] = useState(false);
  const [copied, setCopied] = useState(false);
  const connection = useRef<ReturnType<typeof openParty>>(null);

  useEffect(() => {
    const current = openParty(partyId, userName, setView);
    connection.current = current;
    return () => current.close();
  }, [partyId, userName]);

  const partyName = view.party?.state.name;

  useEffect(() => {
    if (!partyName) return;
    document.title = partyName;
    saveRecentParty({ id: partyId, name: partyName });
  }, [partyId, partyName]);

  if (view.status === 'not-found') {
    return (
      <CenteredCard title="Партия не найдена">
        <p>Проверьте ссылку: возможно, она скопирована не полностью.</p>
        <a href="/">На главную</a>
      </CenteredCard>
    );
  }

  if (!view.party) {
    return (
      <CenteredCard title="Подключение…">
        <p>Открываем партию.</p>
      </CenteredCard>
    );
  }

  const { state } = view.party;
  const sheet = state.nodes.find(
    (node) => node.id === selectedId && node.kind === 'sheet',
  );

  const act: SendAction = (action, onSettled) =>
    connection.current?.act(action, onSettled) ?? false;

  const handleSelect = (id: string) => {
    setSelectedId(id);
    history.replaceState(null, '', `#${id}`);
  };

  const handleCopy = async () => {
    const link = `${location.origin}/p/${partyId}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      prompt('Ссылка на партию', link);
    }
  };

  return (
    <div className={styles.page}>
      <aside className={styles.sidebar}>
        <header className={styles.header}>
          <a href="/">Все партии</a>
          {renaming ? (
            <NameInput
              label="Название партии"
              initialName={state.name}
              onCommit={(name) => {
                setRenaming(false);
                if (name !== state.name) act({ type: 'party.rename', name });
              }}
              onCancel={() => setRenaming(false)}
            />
          ) : (
            <h1>
              <button
                className={styles.title}
                title="Переименовать партию"
                onClick={() => setRenaming(true)}
              >
                {state.name}
              </button>
            </h1>
          )}
          <button onClick={handleCopy}>
            {copied ? 'Скопировано' : 'Скопировать ссылку'}
          </button>
        </header>

        <SheetTree
          nodes={state.nodes}
          selectedId={selectedId}
          onSelect={handleSelect}
          onAction={act}
        />

        <footer className={styles.users}>
          <h2>{view.status === 'online' ? 'В партии' : 'Нет связи…'}</h2>
          <ul>
            {view.users.map((user) => (
              <li key={user.id}>
                {user.name}
                {user.id === view.selfId && (
                  <button className={styles.rename} onClick={onChangeName}>
                    сменить имя
                  </button>
                )}
              </li>
            ))}
          </ul>
        </footer>
      </aside>

      <main className={styles.content}>
        {sheet ? (
          <SheetView
            key={sheet.id}
            partyId={partyId}
            sheet={sheet}
            onAction={act}
          />
        ) : (
          <p className={styles.empty}>
            Выберите лист слева или создайте новый.
          </p>
        )}
      </main>

      {view.error && (
        <div className={styles.error} role="alert">
          {errorTexts[view.error]}
          <button onClick={() => connection.current?.dismissError()}>
            Закрыть
          </button>
        </div>
      )}
    </div>
  );
}
