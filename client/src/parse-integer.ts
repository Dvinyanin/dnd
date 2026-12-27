export function parseInteger(
  text: string,
  min: number,
  max: number,
): number | null {
  const value = Number(text);
  if (!text.trim() || !Number.isFinite(value)) return null;
  return Math.min(max, Math.max(min, Math.round(value)));
}
