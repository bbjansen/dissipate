export function findOverlappingAccounts(
  graphA: { nodes: { id: string }[] },
  graphB: { nodes: { id: string }[] }
): string[] {
  const setA = new Set(graphA.nodes.map((n) => n.id));
  return graphB.nodes.filter((n) => setA.has(n.id)).map((n) => n.id);
}

export function findSharedItems<T extends string>(listA: T[], listB: T[]): T[] {
  const lower = new Set(listA.map((p) => p.toLowerCase()));
  return listB.filter((p) => lower.has(p.toLowerCase()));
}
