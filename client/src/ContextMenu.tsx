import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import styles from './ContextMenu.module.css';

type ContextMenuProps = {
  label: string;
  x: number;
  y: number;
  onClose: () => void;
  children: ReactNode;
};

const margin = 8;

export function ContextMenu({
  label,
  x,
  y,
  onClose,
  children,
}: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    const { offsetWidth, offsetHeight } = menu;
    const fit = (value: number, size: number, limit: number) =>
      `${Math.max(margin, Math.min(value, limit - size - margin))}px`;
    menu.style.left = fit(x, offsetWidth, innerWidth);
    menu.style.top = fit(y, offsetHeight, innerHeight);
  });

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, [x, y]);

  useEffect(() => {
    const closeOutside = (event: Event) => {
      if (event.target instanceof Node && ref.current?.contains(event.target)) {
        return;
      }
      onClose();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    addEventListener('pointerdown', closeOutside, true);
    addEventListener('wheel', closeOutside, true);
    addEventListener('keydown', closeOnEscape);
    addEventListener('resize', onClose);
    return () => {
      removeEventListener('pointerdown', closeOutside, true);
      removeEventListener('wheel', closeOutside, true);
      removeEventListener('keydown', closeOnEscape);
      removeEventListener('resize', onClose);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      className={styles.menu}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
    </div>
  );
}
