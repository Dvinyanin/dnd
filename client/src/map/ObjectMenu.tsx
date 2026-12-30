import { sizes, type Character, type Drawing } from '@dnd/shared';
import { HpControls } from '../characters/HpControls.tsx';
import { useCharacterActions } from '../characters/use-character-actions.ts';
import { ContextMenu } from '../ContextMenu.tsx';
import { useParty } from '../party/party-context.ts';
import { canGroup } from './groups.ts';

export type MenuTarget = { x: number; y: number; id: string | null };

type ObjectMenuProps = {
  target: MenuTarget;
  tokens: Character[];
  drawings: Drawing[];
  onGroup: () => void;
  onUngroup: () => void;
  onErase: () => void;
  onSelectAll: () => void;
  onFit: () => void;
  onClose: () => void;
};

export function ObjectMenu({
  target,
  tokens,
  drawings,
  onGroup,
  onUngroup,
  onErase,
  onSelectAll,
  onFit,
  onClose,
}: ObjectMenuProps) {
  const { state, isMaster, canControl, act, openPanel, showProperties } =
    useParty();
  const actions = useCharacterActions(tokens);
  const { combat } = state;
  const objects = [...tokens, ...drawings];
  const token = tokens.find(({ id }) => id === target.id);
  const ids = tokens.map(({ id }) => id);
  const fighters = ids.filter((id) => combat?.participantIds.includes(id));
  const newcomers = ids.filter((id) => !fighters.includes(id));
  const size = tokens.every(({ sizeFeet }) => sizeFeet === tokens[0]?.sizeFeet)
    ? tokens[0]?.sizeFeet
    : undefined;

  const item = (text: string, run: () => void, variant?: 'danger') => (
    <button
      data-variant={variant}
      onClick={() => {
        onClose();
        run();
      }}
    >
      {text}
    </button>
  );

  const renderContent = () => {
    if (target.id === null) {
      return (
        <>
          {item('Выделить всё', onSelectAll)}
          {item('Показать всю карту', onFit)}
        </>
      );
    }
    if (!isMaster) {
      return (
        <>
          {token && item('Свойства', () => showProperties(token.id))}
          {tokens.length > 0 && tokens.every(canControl) && (
            <HpControls ids={ids} />
          )}
          {item('Показать всю карту', onFit)}
        </>
      );
    }
    return (
      <>
        {token && item('Свойства', () => showProperties(token.id))}
        {tokens.length > 0 && (
          <>
            <HpControls ids={ids} />
            <label>
              Размер
              <select
                value={size ?? ''}
                onChange={(event) => {
                  onClose();
                  actions.resize(Number(event.target.value));
                }}
              >
                {size === undefined && <option value="">разный</option>}
                {sizes.map(({ feet, name }) => (
                  <option key={feet} value={feet}>
                    {name}, {feet.toLocaleString('ru')} фт
                  </option>
                ))}
              </select>
            </label>
            <hr />
            {!combat && item('Начать бой…', () => openPanel('combat'))}
            {combat &&
              newcomers.length > 0 &&
              item('Добавить в бой', () =>
                act({ type: 'combat.add', ids: newcomers }),
              )}
            {fighters.length > 0 &&
              item('Убрать из боя', () =>
                act({ type: 'combat.remove', ids: fighters }),
              )}
            {actions.canHide &&
              item(
                actions.allHidden ? 'Показать игрокам' : 'Скрыть от игроков',
                actions.toggleHidden,
              )}
            {item('Копировать', actions.copy)}
            {item(
              actions.allLocked ? 'Открепить' : 'Закрепить',
              actions.toggleLock,
            )}
          </>
        )}
        {canGroup(objects) && item('Сгруппировать', onGroup)}
        {objects.some(({ groupId }) => groupId) &&
          item('Разгруппировать', onUngroup)}
        <hr />
        {drawings.length > 0 && item('Стереть рисунки', onErase)}
        {tokens.length > 0 && (
          <>
            {item('Убрать с карты', actions.unplace)}
            {item('Удалить персонажа', actions.remove, 'danger')}
          </>
        )}
      </>
    );
  };

  const title =
    target.id === null
      ? 'Карта'
      : objects.length > 1
        ? `Выбрано: ${objects.length}`
        : (token?.name ?? 'Рисунок');

  return (
    <ContextMenu label={title} x={target.x} y={target.y} onClose={onClose}>
      <h3>{title}</h3>
      {renderContent()}
    </ContextMenu>
  );
}
