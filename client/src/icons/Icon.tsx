import { iconViewSize, useIconPath } from './use-icon-path.ts';

export function Icon({ id, size }: { id: string; size: number }) {
  const path = useIconPath(id);
  return (
    <svg
      viewBox={`0 0 ${iconViewSize} ${iconViewSize}`}
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden
    >
      {path && <path d={path} />}
    </svg>
  );
}
