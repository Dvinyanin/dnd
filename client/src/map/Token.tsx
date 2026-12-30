import type { Character } from '@dnd/shared';
import type Konva from 'konva';
import { Circle, Group, Image, Line, Path, Rect, Text } from 'react-konva';
import { getHpColor } from '../characters/hp-color.ts';
import { iconViewSize, useIconPath } from '../icons/use-icon-path.ts';
import type { Point } from './camera.ts';
import { useImage } from './use-image.ts';

type DragHandler = (event: Konva.KonvaEventObject<DragEvent>) => void;

export type MenuHandler = (event: Konva.KonvaEventObject<PointerEvent>) => void;

type TokenProps = {
  character: Character;
  position: Point;
  selected: boolean;
  current: boolean;
  stats: string;
  draggable: boolean;
  onSelect: (add: boolean) => void;
  onOpen: () => void;
  onMenu: MenuHandler;
  onDragStart: DragHandler;
  onDragMove: DragHandler;
  onDragEnd: DragHandler;
};

const designSize = 64;

const getLabelScale = (sizeFeet: number) =>
  Math.min(1, Math.sqrt(5 / sizeFeet));

export const getLabelFeet = (sizeFeet: number) =>
  sizeFeet * getLabelScale(sizeFeet);

function Portrait({ id }: { id: string }) {
  const { image } = useImage(`/api/images/${id}`);
  if (!image) return null;
  return (
    <Group
      listening={false}
      clipFunc={(context) => context.arc(0, 0, 26.5, 0, Math.PI * 2)}
    >
      <Image image={image} x={-27} y={-27} width={54} height={54} />
    </Group>
  );
}

const iconSize = 40;

function TokenIcon({ path, color }: { path: string; color: string }) {
  const scale = iconSize / iconViewSize;
  return (
    <Group
      listening={false}
      clipFunc={(context) => context.arc(0, 0, 26.5, 0, Math.PI * 2)}
    >
      <Path
        data={path}
        x={-iconSize / 2}
        y={-iconSize / 2}
        scaleX={scale}
        scaleY={scale}
        fill={color}
      />
    </Group>
  );
}

export function Token({
  character,
  position,
  selected,
  current,
  stats,
  draggable,
  onSelect,
  onOpen,
  onMenu,
  onDragStart,
  onDragMove,
  onDragEnd,
}: TokenProps) {
  const { name, color, hp, maxHp, conditions, portraitId, hidden } = character;
  const iconPath = useIconPath(portraitId ? null : character.iconId);
  const scale = character.sizeFeet / designSize;
  const labelScale = getLabelScale(character.sizeFeet);

  const handleClick = (event: Konva.KonvaEventObject<MouseEvent>) => {
    event.cancelBubble = true;
    if (event.evt.button !== 0) return;
    const { ctrlKey, metaKey, shiftKey } = event.evt;
    onSelect(ctrlKey || metaKey || shiftKey);
  };

  return (
    <Group
      x={position.x}
      y={position.y}
      scaleX={scale}
      scaleY={scale}
      opacity={hidden ? 0.5 : hp === 0 ? 0.6 : 1}
      draggable={draggable}
      onClick={handleClick}
      onDblClick={onOpen}
      onDblTap={onOpen}
      onContextMenu={onMenu}
      onTap={(event) => {
        event.cancelBubble = true;
        onSelect(false);
      }}
      onDragStart={onDragStart}
      onDragMove={onDragMove}
      onDragEnd={onDragEnd}
    >
      {current && (
        <Circle
          radius={34}
          stroke="#ffd35c"
          strokeWidth={4}
          shadowColor="#ffd35c"
          shadowBlur={12}
          listening={false}
        />
      )}
      <Circle
        radius={28}
        fill="#201812"
        stroke={color}
        strokeWidth={3}
        {...(hidden && { dash: [8, 6] })}
      />
      {portraitId ? (
        <Portrait key={portraitId} id={portraitId} />
      ) : iconPath ? (
        <TokenIcon path={iconPath} color={color} />
      ) : (
        <Text
          listening={false}
          text={name.slice(0, 1).toUpperCase()}
          x={-28}
          y={-28}
          width={56}
          height={58}
          align="center"
          verticalAlign="middle"
          fontFamily="system-ui, sans-serif"
          fontStyle="bold"
          fontSize={28}
          fill={color}
        />
      )}
      {selected && (
        <Circle
          radius={31}
          stroke="#ffffff"
          strokeWidth={2}
          dash={[6, 4]}
          listening={false}
        />
      )}
      {hp === 0 && (
        <Group listening={false}>
          <Line points={[-18, -18, 18, 18]} stroke="#e36467" strokeWidth={5} />
          <Line points={[18, -18, -18, 18]} stroke="#e36467" strokeWidth={5} />
        </Group>
      )}
      <Group listening={false}>
        <Rect x={-28} y={26} width={56} height={6} fill="#542e39" />
        <Rect
          x={-28}
          y={26}
          width={(56 * hp) / maxHp}
          height={6}
          fill={getHpColor(hp, maxHp)}
        />
        <Group y={34} scaleX={labelScale} scaleY={labelScale}>
          <Text
            text={name}
            x={-60}
            width={120}
            align="center"
            wrap="none"
            ellipsis
            fontFamily="system-ui, sans-serif"
            fontSize={13}
            fill="#ffffff"
            stroke="#14171c"
            strokeWidth={3}
            fillAfterStrokeEnabled
          />
          {stats && (
            <Text
              text={stats}
              x={-60}
              y={15}
              width={120}
              align="center"
              wrap="none"
              fontFamily="system-ui, sans-serif"
              fontSize={10}
              fill="#ffcf7e"
              stroke="#14171c"
              strokeWidth={3}
              fillAfterStrokeEnabled
            />
          )}
        </Group>
        {conditions.length > 0 && (
          <>
            <Circle x={21} y={-21} radius={9} fill="#e0a84c" />
            <Text
              text={String(conditions.length)}
              x={12}
              y={-30}
              width={18}
              height={19}
              align="center"
              verticalAlign="middle"
              fontFamily="system-ui, sans-serif"
              fontStyle="bold"
              fontSize={12}
              fill="#14171c"
            />
          </>
        )}
      </Group>
    </Group>
  );
}
