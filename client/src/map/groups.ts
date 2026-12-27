type Groupable = { id: string; groupId?: string | undefined };

export function withGroups(
  ids: Iterable<string>,
  objects: Groupable[],
): Set<string> {
  const result = new Set(ids);
  const groups = new Set(
    objects.filter(({ id }) => result.has(id)).map(({ groupId }) => groupId),
  );
  for (const { id, groupId } of objects) {
    if (groupId && groups.has(groupId)) result.add(id);
  }
  return result;
}

export function canGroup(objects: Groupable[]): boolean {
  const [first] = objects;
  return (
    objects.length > 1 &&
    objects.some(({ groupId }) => !groupId || groupId !== first?.groupId)
  );
}
