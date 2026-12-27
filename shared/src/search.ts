const normalize = (text: string) => text.toLowerCase().replaceAll('ё', 'е');

export function hasWords(text: string, query: string): boolean {
  const normalized = normalize(text);
  return normalize(query)
    .split(/\s+/)
    .every((word) => normalized.includes(word));
}
