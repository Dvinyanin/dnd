const paths = {
  pointer: 'M4.5 3l11 6-4.8 1.4L8.2 15z',
  marquee:
    'M3.5 6V3.5H6 M9 3.5h2 M14 3.5h2.5V6 M16.5 9v2 M16.5 14v2.5H14 M11 16.5H9 M6 16.5H3.5V14 M3.5 11V9',
  ruler:
    'M2.5 13.5l11-11 4 4-11 11z M6 10l1.7 1.7 M8.7 7.3l2.5 2.5 M11.4 4.6l1.7 1.7',
  circle: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0z',
  cone: 'M3 10L15.5 3.5a13 13 0 0 1 0 13z',
  line: 'M3.5 16.5l.9-3.7L13.6 3.6l2.8 2.8-9.2 9.2z M11.6 5.6l2.8 2.8',
  text: 'M4 6V4h12v2 M10 4v12 M7.5 16h5',
  erase:
    'M4.5 5.5h11 M8 5.5v-2h4v2 M5.5 5.5l.8 11h7.4l.8-11 M8.5 8.5v5 M11.5 8.5v5',
  zoomIn: 'M10 4.5v11 M4.5 10h11',
  zoomOut: 'M4.5 10h11',
  fit: 'M3.5 7.5v-4h4 M12.5 3.5h4v4 M16.5 12.5v4h-4 M7.5 16.5h-4v-4',
};

export function ToolIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
