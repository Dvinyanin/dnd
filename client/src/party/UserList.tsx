import type { ConnectedUser, Live } from '@dnd/shared';
import { getCursorColor } from './cursor-color.ts';
import {
  isCursorHidden,
  toggleHiddenUser,
  type CursorSettings,
} from './cursor-settings.ts';
import { canFollow } from './follow.ts';
import { selfId } from './party-connection.ts';
import styles from './UserList.module.css';

type UserListProps = {
  title: string;
  users: ConnectedUser[];
  lives: Record<string, Live>;
  followingId: string | null;
  onFollow: (id: string | null) => void;
  cursorSettings: CursorSettings;
  onCursorSettingsChange: (settings: CursorSettings) => void;
};

function CursorIcon({ hidden }: { hidden: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path
        d="M3 2l10 5.2-4.4 1.2L6.4 13z"
        fill={hidden ? 'none' : 'currentColor'}
        stroke="currentColor"
        strokeLinejoin="round"
      />
      {hidden && (
        <path d="M2 14L14 2" stroke="currentColor" strokeWidth="1.5" />
      )}
    </svg>
  );
}

export function UserList({
  title,
  users,
  lives,
  followingId,
  onFollow,
  cursorSettings,
  onCursorSettingsChange,
}: UserListProps) {
  const { allHidden, ownHidden } = cursorSettings;

  const renderCursorButton = ({ id, userId, name }: ConnectedUser) => {
    const isSelf = id === selfId;
    const hidden = isSelf ? ownHidden : isCursorHidden(cursorSettings, userId);
    return (
      <button
        className={styles.cursor}
        style={hidden ? undefined : { color: getCursorColor(userId) }}
        aria-label={
          isSelf ? 'Показывать мой курсор другим' : `Показывать курсор: ${name}`
        }
        aria-pressed={!hidden}
        title={
          isSelf
            ? hidden
              ? 'Показать мой курсор другим'
              : 'Скрыть мой курсор от других'
            : allHidden
              ? 'Все курсоры скрыты'
              : hidden
                ? 'Показать курсор'
                : 'Скрыть курсор'
        }
        disabled={!isSelf && allHidden}
        onClick={() =>
          onCursorSettingsChange(
            isSelf
              ? { ...cursorSettings, ownHidden: !ownHidden }
              : toggleHiddenUser(cursorSettings, userId),
          )
        }
      >
        <CursorIcon hidden={hidden} />
      </button>
    );
  };

  return (
    <>
      <div className={styles.header}>
        <h2>{title}</h2>
        {users.length > 1 && (
          <button
            title="Курсоры других участников на карте, только на вашем экране"
            onClick={() =>
              onCursorSettingsChange({
                ...cursorSettings,
                allHidden: !allHidden,
              })
            }
          >
            {allHidden ? 'показать курсоры' : 'скрыть курсоры'}
          </button>
        )}
      </div>
      <ul className={styles.list}>
        {users.map((user) => (
          <li key={user.id}>
            {renderCursorButton(user)}
            <span>{user.name}</span>
            {user.id !== selfId && (
              <button
                aria-label={`Следить за экраном: ${user.name}`}
                aria-pressed={user.id === followingId}
                title="Видеть то же, что видит этот участник"
                disabled={!canFollow(lives, selfId, user.id)}
                onClick={() =>
                  onFollow(user.id === followingId ? null : user.id)
                }
              >
                {user.id === followingId ? 'не следить' : 'следить'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
