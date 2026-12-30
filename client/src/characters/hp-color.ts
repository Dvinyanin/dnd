export function getHpColor(hp: number, maxHp: number): string {
  if (hp * 4 <= maxHp) return '#e8604f';
  if (hp * 2 <= maxHp) return '#e8b04a';
  return '#5fbf83';
}
