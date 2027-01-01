import { useCallback, useEffect, useRef, useState } from 'react';
import { canControl, type LogEntry } from '@dnd/shared';
import { useSession } from '../account/session.ts';
import { AgentPanel } from '../agent/AgentPanel.tsx';
import { BestiaryPanel } from '../bestiary/BestiaryPanel.tsx';
import { CenteredCard } from '../CenteredCard.tsx';
import { CharacterSheetPanel } from '../character-sheet/CharacterSheetPanel.tsx';
import { CharacterPanel } from '../characters/CharacterPanel.tsx';
import { CombatPanel } from '../combat/CombatPanel.tsx';
import { InitiativeBanner } from '../combat/InitiativeBanner.tsx';
import { DiceOverlay } from '../dice/DiceOverlay.tsx';
import { DicePanel } from '../dice/DicePanel.tsx';
import { useDiceThrows } from '../dice/use-dice-throws.ts';
import { createId } from '../create-id.ts';
import { SheetView } from '../map/SheetView.tsx';
import { SidePanel } from '../SidePanel.tsx';
import { UpdatedAt } from '../UpdatedAt.tsx';
import { useCursorSettings } from './cursor-settings.ts';
import { createCursorStore } from './cursor-store.ts';
import { MembersPanel } from './MembersPanel.tsx';
import { NameInput } from './NameInput.tsx';
import {
  initialView,
  openParty,
  type ActionError,
  type PartyView,
  type SendAction,
  type SendCursor,
  type SendLive,
} from './party-connection.ts';
import {
  PartyContext,
  type Focus,
  type PartyContextValue,
} from './party-context.ts';
import {
  masterPanels,
  PartyHeader,
  panels,
  type Panel,
} from './PartyHeader.tsx';
import styles from './PartyPage.module.css';
import { SheetTree } from './SheetTree.tsx';
import { UserList } from './UserList.tsx';

const isWideScreen = () => matchMedia('(min-width: 801px)').matches;

const errorTexts: Record<ActionError, string> = {
  invalid: 'Так сделать нельзя.',
  forbidden: 'Это может делать только мастер.',
  limit: 'В партии слишком много данных. Удалите лишнее.',
  'not-found': 'Этого уже нет: кто-то удалил или переместил.',
  'not-joined': 'Связь с партией потеряна. Обновите страницу.',
  offline: 'Нет связи с сервером, изменение не сохранено.',
};

export function PartyPage({ partyId }: { partyId: string }) {
  const { user } = useSession();
  const [view, setView] = useState<PartyView>(initialView);
  const [selectedSheetId, setSelectedSheetId] = useState<string | null>(
    () => location.hash.slice(1) || null,
  );
  const [followingId, setFollowingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const [panel, setPanel] = useState<Panel | null>(() =>
    isWideScreen() ? 'characters' : null,
  );
  const [isSidebarOpen, setIsSidebarOpen] = useState(isWideScreen);
  const [propertiesRequest, setPropertiesRequest] = useState(0);
  const [renaming, setRenaming] = useState(false);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [openSheetOf, setOpenSheetOf] = useState<string | null>(null);
  const connection = useRef<ReturnType<typeof openParty>>(null);
  const [cursors] = useState(createCursorStore);
  const [cursorSettings, changeCursorSettings] = useCursorSettings();
  const isOwnCursorHidden = cursorSettings.ownHidden;
  const throws = useDiceThrows();
  const addThrow = throws.add;
  const handleLog = useRef<(added: LogEntry[]) => void>(addThrow);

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
    handleLog.current = addThrow;
  }, [addThrow]);

  useEffect(() => {
    const handleShow = (shownId: string) => {
      setFollowingId(null);
      setFocus(null);
      setSelectedSheetId(shownId);
    };
    const current = openParty(
      partyId,
      setView,
      handleShow,
      (added) => handleLog.current(added),
      cursors,
    );
    connection.current = current;
    return () => current.close();
  }, [partyId, cursors]);

  useEffect(() => {
    connection.current?.sendLive({ sheetId, followingId });
  }, [sheetId, followingId]);

  useEffect(() => {
    if (selectedSheetId) {
      history.replaceState(null, '', `#${selectedSheetId}`);
    }
  }, [selectedSheetId]);

  useEffect(() => {
    if (partyName) document.title = partyName;
  }, [partyName]);

  const act = useCallback<SendAction>(
    (action, onSettled) => connection.current?.act(action, onSettled) ?? false,
    [],
  );
  const sendLive = useCallback<SendLive>(
    (changes) => connection.current?.sendLive(changes),
    [],
  );
  const sendCursor = useCallback<SendCursor>(
    (cursor) =>
      connection.current?.sendCursor(isOwnCursorHidden ? null : cursor),
    [isOwnCursorHidden],
  );

  if (view.status === 'not-found') {
    return (
      <CenteredCard title="Партия не найдена">
        <p>
          Такой партии нет, или вас в неё не приглашали. Приглашение может дать
          её владелец.
        </p>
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

  const isMaster = view.members.some(
    (member) => member.id === user.id && member.isMaster,
  );
  const shownPanel =
    panel && (isMaster || !masterPanels.includes(panel)) ? panel : null;

  const sheetCharacter = state.characters.find(({ id }) => id === openSheetOf);

  const stopFollowing = () => setFollowingId(null);

  const handleSelectSheet = (id: string) => {
    stopFollowing();
    setFocus(null);
    setSelectedSheetId(id);
    if (!isWideScreen()) setIsSidebarOpen(false);
  };

  const context: PartyContextValue = {
    partyId,
    userId: user.id,
    isMaster,
    canControl: (character) =>
      canControl(character, { userId: user.id, isMaster }),
    members: view.members,
    state,
    users: view.users,
    lives: view.lives,
    sheetId,
    selectedIds,
    followedId: followedUser?.id ?? null,
    followedLive: followedLive ?? null,
    act,
    sendLive,
    sendCursor,
    cursors,
    cursorSettings,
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
    focus,
    showOnMap: ({ place, sizeFeet }) => {
      if (!place) return;
      stopFollowing();
      setSelectedSheetId(place.sheetId);
      setFocus({ ...place, sizeFeet, key: createId() });
    },
    openCharacterSheet: (id) => {
      const character = state.characters.find((item) => item.id === id);
      if (character && !character.sheet) act({ type: 'sheet.create', id });
      setOpenSheetOf(id);
    },
    rollingIds: throws.rollingIds,
    isDiceAnimated: throws.isAnimated,
    setIsDiceAnimated: throws.changeIsAnimated,
  };

  return (
    <PartyContext value={context}>
      <div className={styles.page} data-sidebar={isSidebarOpen || undefined}>
        {isSidebarOpen && (
          <button
            className={styles.backdrop}
            aria-label="Закрыть список листов"
            onClick={() => setIsSidebarOpen(false)}
          />
        )}
        <aside className={styles.sidebar} hidden={!isSidebarOpen}>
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
            ) : !isMaster ? (
              <h1>{state.name}</h1>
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
            {isMaster && (
              <a
                href={`/api/parties/${partyId}/export`}
                download
                title="Сохранить листы, карты и персонажей в файл"
              >
                Скачать партию
              </a>
            )}
          </header>

          <SheetTree
            nodes={state.nodes}
            isMaster={isMaster}
            selectedId={selectedSheetId}
            onSelect={handleSelectSheet}
            onAction={act}
          />

          <footer className={styles.users}>
            <UserList
              title={view.status === 'online' ? 'В партии' : 'Нет связи…'}
              users={view.users}
              lives={view.lives}
              followingId={followingId}
              onFollow={setFollowingId}
              cursorSettings={cursorSettings}
              onCursorSettingsChange={changeCursorSettings}
            />
            <UpdatedAt />
          </footer>
        </aside>

        <main className={styles.content}>
          <PartyHeader
            isSidebarOpen={isSidebarOpen}
            onSidebarToggle={() => setIsSidebarOpen(!isSidebarOpen)}
            title={sheet?.name ?? ''}
            followedName={followedUser?.name ?? null}
            isMaster={isMaster}
            canShow={isMaster && sheet !== undefined && view.users.length > 1}
            isOpen={sheet?.open ?? false}
            hasMap={sheet?.map !== undefined}
            panel={shownPanel}
            onPanelChange={setPanel}
            onShow={() => sheetId && connection.current?.show(sheetId)}
            onStopFollowing={stopFollowing}
          />
          {view.status === 'connecting' && (
            <p className={styles.offline} role="status">
              Нет связи с сервером, подключаемся снова. Изменения пока не
              сохраняются.
            </p>
          )}
          <InitiativeBanner />
          <div className={styles.workspace}>
            <div className={styles.stage}>
              {sheet ? (
                <SheetView
                  key={sheet.id}
                  sheet={sheet}
                  panelOpen={shownPanel === 'map'}
                  onOpenPanel={() => setPanel('map')}
                />
              ) : (
                <p className={styles.empty}>
                  {isMaster
                    ? 'Выберите лист слева или создайте новый.'
                    : state.nodes.length > 0
                      ? 'Выберите лист слева.'
                      : 'Мастер ещё не открыл ни одного листа.'}
                </p>
              )}
              {sheetCharacter?.sheet && (
                <CharacterSheetPanel
                  key={sheetCharacter.id}
                  character={sheetCharacter}
                  sheet={sheetCharacter.sheet}
                  onClose={() => setOpenSheetOf(null)}
                />
              )}
            </div>
            {shownPanel !== null && shownPanel !== 'map' && (
              <SidePanel label={panels[shownPanel]}>
                {shownPanel === 'characters' && <CharacterPanel />}
                {shownPanel === 'bestiary' && <BestiaryPanel />}
                {shownPanel === 'combat' && <CombatPanel />}
                {shownPanel === 'dice' && <DicePanel />}
                {shownPanel === 'members' && <MembersPanel />}
                {shownPanel === 'agent' && <AgentPanel />}
              </SidePanel>
            )}
          </div>
        </main>

        {throws.current && (
          <DiceOverlay
            key={throws.current.id}
            diceThrow={throws.current}
            hasNext={throws.hasNext}
            onStop={throws.stop}
            onEnd={throws.end}
          />
        )}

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
