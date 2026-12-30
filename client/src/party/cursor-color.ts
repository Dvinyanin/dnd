const colors = [
  '#ff8a80',
  '#ffb74d',
  '#fff176',
  '#aed581',
  '#4dd0c4',
  '#64b5f6',
  '#b39ddb',
  '#f48fb1',
] as const;

export function getCursorColor(userId: string): string {
  let hash = 0;
  for (const char of userId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return colors[hash % colors.length] ?? colors[0];
}
