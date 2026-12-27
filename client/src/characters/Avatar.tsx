import { isIconId, type CharacterTemplate } from '@dnd/shared';
import { Icon } from '../icons/Icon.tsx';
import styles from './characters.module.css';

type AvatarProps = {
  character: Pick<
    CharacterTemplate,
    'name' | 'color' | 'iconId' | 'portraitId'
  >;
};

export function Avatar({ character }: AvatarProps) {
  const { name, color, iconId, portraitId } = character;
  return (
    <span className={styles.avatar} style={{ color }} aria-hidden>
      {portraitId ? (
        <img src={`/api/images/${portraitId}`} alt="" draggable={false} />
      ) : iconId && isIconId(iconId) ? (
        <Icon id={iconId} size={20} />
      ) : (
        name.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}
