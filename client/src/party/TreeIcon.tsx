const paths = {
  sheet: 'M4 1.75h5L12.25 5v9.25H4z M9 1.75V5h3.25',
  directory: 'M1.75 3.5h4.5l1.5 1.75h6.5v7.5H1.75z',
  addSheet: 'M7 14.25H3V1.75h5L11.25 5v2.5 M8 1.75V5h3.25 M12 9.5v5 M9.5 12h5',
  addDirectory: 'M8 12.75H1.75V3.5h4.5l1.5 1.75h6.5V8 M12 9.5v5 M9.5 12h5',
  rename: 'M2.5 13.5l.75-3 7.75-7.75 2.25 2.25-7.75 7.75z',
  remove: 'M4 4l8 8 M12 4l-8 8',
  select:
    'M2 4.5V2h2.5 M7 2h2 M11.5 2H14v2.5 M14 7v2 M14 11.5V14h-2.5 M9 14H7 M4.5 14H2v-2.5 M2 9V7 M5.5 8l2 2 3-4',
  opened:
    'M1.5 8S4 3.75 8 3.75 14.5 8 14.5 8 12 12.25 8 12.25 1.5 8 1.5 8z M10 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  closed:
    'M1.5 8S4 3.75 8 3.75 14.5 8 14.5 8 12 12.25 8 12.25 1.5 8 1.5 8z M3 13.5l10-11',
};

export function TreeIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
