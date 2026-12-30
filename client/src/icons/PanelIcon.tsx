import { panelIconPaths } from './panel-icon-paths.ts';

export function PanelIcon({ name }: { name: keyof typeof panelIconPaths }) {
  return (
    <svg
      viewBox="0 0 512 512"
      width="20"
      height="20"
      fill="currentColor"
      aria-hidden
    >
      <path d={panelIconPaths[name]} />
    </svg>
  );
}
