import { useCallback, useEffect, useRef, useState } from 'react';
import { AgentPanel } from '../agent/AgentPanel.tsx';
import { BestiaryPanel } from '../bestiary/BestiaryPanel.tsx';
import { CenteredCard } from '../CenteredCard.tsx';
import { CharacterPanel } from '../characters/CharacterPanel.tsx';
import { CombatPanel } from '../combat/CombatPanel.tsx';
import { CopyButton } from '../CopyButton.tsx';
import { DicePanel } from '../dice/DicePanel.tsx';
import { SheetView } from '../map/SheetView.tsx';
import { SidePanel } from '../SidePanel.tsx';
import { saveRecentParty } from '../storage.ts';
import { UpdatedAt } from '../UpdatedAt.tsx';
import { canFollow } from './follow.ts';
import { NameInput } from './NameInput.tsx';
import {
  initialView,
  openParty,
  selfId,
  type ActionError,
  type PartyView,
  type SendAction,
  type SendLive,
} from './party-connection.ts';
import { PartyContext, type PartyContextValue } from './party-context.ts';
import { PartyHeader, panels, type Panel } from './PartyHeader.tsx';
import styles from './PartyPage.module.css';
import { SheetTree } from './SheetTree.tsx';

type PartyPageProps = {
  partyId: string;
  userName: string;
  onChangeName: () => void;
};

const errorTexts: Record<ActionError, string> = {
  invalid: 'Так сделать нельзя.',
  limit: 'В партии слишком много данных. Удалите лишнее.',
  'not-found': 'Этого уже нет: кто-то удалил или переместил.',
  'not-joined': 'Связь с партией потеряна. Обновите страницу.',
  offline: 'Нет связи с сервером, изменение не сохранено.',
};

export function PartyPage({ partyId, userName, onChangeName }: PartyPageProps) {
  const [view, setView] = useState<PartyView>(initialView);
  const [selectedSheetId, setSelectedSheetId] = useState<string | null>(
    () => location.hash.slice(1) || null,
  );
  const [followingId, setFollowingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const [panel, setPanel] = useState<Panel | null>('characters');
  const [propertiesRequest, setPropertiesRequest] = useState(0);
  const [renaming, setRenaming] = useState(false);
  const connection = useRef<ReturnType<typeof openParty>>(null);

  const followedUser = view.users.find(({ id }) => id === followingId);
  const followedLive = followedUser ? view.lives[followedUser.id] : undefined;
  if (followingId && view.users.length > 0 && !followedUser) {
    setFollowingId(null);
  }
  if (followedLive?.sheetId && followedLive.sheetId !== selectedSheetId) {
    setSelectedSheetId(followedLive.sheetId);
  }

  const state = view.party?.state;
  const sheet = state?.nodes.find(
    ({ id, kind }) => id === selectedSheetId && kind === 'sheet',
  );
  const sheetId = sheet?.id ?? null;
  const partyName = state?.name;

  useEffect(() => {
    const handleShow = (shownId: string) => {
      setFollowingId(null);
      setSelectedSheetId(shownId);
    };
    const current = openParty(partyId, userName, setView, handleShow);
    connection.current = current;
    return () => current.close();
  }, [partyId, userName]);

  useEffect(() => {
    connection.current?.sendLive({ sheetId, followingId });
  }, [sheetId, followingId]);

  useEffect(() => {
    if (selectedSheetId) {
      history.replaceState(null, '', `#${selectedSheetId}`);
    }
  }, [selectedSheetId]);

  useEffect(() => {
    if (!partyName) return;
    document.title = partyName;
    saveRecentParty({ id: partyId, name: partyName });
  }, [partyId, partyName]);

  const act = useCallback<SendAction>(
    (action, onSettled) => connection.current?.act(action, onSettled) ?? false,
    [],
  );
  const sendLive = useCallback<SendLive>(
    (changes) => connection.current?.sendLive(changes),
    [],
  );

  if (view.status === 'not-found') {
    return (
      <CenteredCard title="Партия не найдена">
        <p>Проверьте ссылку: возможно, она скопирована не полностью.</p>
        <a href="/">На главную</a>
      </CenteredCard>
    );
  }

  if (!state) {
    return (
      <CenteredCard title="Подключение…">
        <p>Открываем партию.</p>
      </CenteredCard>
    );
  }

  const stopFollowing = () => setFollowingId(null);

  const handleSelectSheet = (id: string) => {
    stopFollowing();
    setSelectedSheetId(id);
  };

  const context: PartyContextValue = {
    partyId,
    state,
    users: view.users,
    lives: view.lives,
    sheetId,
    selectedIds,
    followedLive: followedLive ?? null,
    act,
    sendLive,
    select: (ids) => setSelectedIds(new Set(ids)),
    toggleSelected: (id) =>
      setSelectedIds((current) => {
        const next = new Set(current);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    openPanel: setPanel,
    propertiesRequest,
    showProperties: (id) => {
      setSelectedIds(new Set([id]));
      setPanel('characters');
      setPropertiesRequest((count) => count + 1);
    },
    stopFollowing,
  };

  return (
    <PartyContext value={context}>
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
            <CopyButton
              text={`${location.origin}/p/${partyId}`}
              label="Скопировать ссылку"
            />
            <a
              href={`/api/parties/${partyId}/export`}
              download
              title="Сохранить листы, карты и персонажей в файл"
            >
              Скачать партию
            </a>
          </header>

          <SheetTree
            nodes={state.nodes}
            selectedId={selectedSheetId}
            onSelect={handleSelectSheet}
            onAction={act}
          />

          <footer className={styles.users}>
            <h2>{view.status === 'online' ? 'В партии' : 'Нет связи…'}</h2>
            <ul>
              {view.users.map((user) => (
                <li key={user.id}>
                  <span>{user.name}</span>
                  {user.id === selfId ? (
                    <button onClick={onChangeName}>сменить имя</button>
                  ) : (
                    <button
                      aria-label={`Следить за экраном: ${user.name}`}
                      aria-pressed={user.id === followingId}
                      title="Видеть то же, что видит этот участник"
                      disabled={!canFollow(view.lives, selfId, user.id)}
                      onClick={() =>
                        setFollowingId(user.id === followingId ? null : user.id)
                      }
                    >
                      {user.id === followingId ? 'не следить' : 'следить'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <UpdatedAt />
          </footer>
        </aside>

        <main className={styles.content}>
          <PartyHeader
            title={sheet?.name ?? ''}
            followedName={followedUser?.name ?? null}
            canShow={sheet !== undefined && view.users.length > 1}
            hasMap={sheet?.map !== undefined}
            panel={panel}
            onPanelChange={setPanel}
            onShow={() => sheetId && connection.current?.show(sheetId)}
            onStopFollowing={stopFollowing}
          />
          <div className={styles.workspace}>
            {sheet ? (
              <SheetView
                key={sheet.id}
                sheet={sheet}
                panelOpen={panel === 'map'}
                onOpenPanel={() => setPanel('map')}
              />
            ) : (
              <p className={styles.empty}>
                Выберите лист слева или создайте новый.
              </p>
            )}
            {panel !== null && panel !== 'map' && (
              <SidePanel label={panels[panel]}>
                {panel === 'characters' && <CharacterPanel />}
                {panel === 'bestiary' && <BestiaryPanel />}
                {panel === 'combat' && <CombatPanel />}
                {panel === 'dice' && <DicePanel />}
                {panel === 'agent' && <AgentPanel />}
              </SidePanel>
            )}
          </div>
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
    </PartyContext>
  );
}
