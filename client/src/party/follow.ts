import type { Live } from '@dnd/shared';

export function canFollow(
  lives: Record<string, Live>,
  selfId: string,
  targetId: string,
): boolean {
  const visited = new Set<string>();
  let current: string | null | undefined = targetId;
  while (current && !visited.has(current)) {
    if (current === selfId) return false;
    visited.add(current);
    current = lives[current]?.followingId;
  }
  return true;
}
