export function normalizeSelectedNodeIds(input: {
  selectedNodeId?: string | null
  selectedNodeIds?: string[] | null
}): string[] {
  const source = Array.isArray(input.selectedNodeIds)
    ? input.selectedNodeIds
    : input.selectedNodeId
      ? [input.selectedNodeId]
      : []

  const seen = new Set<string>()
  const result: string[] = []
  for (const id of source) {
    if (typeof id === 'string' && id.length > 0 && !seen.has(id)) {
      seen.add(id)
      result.push(id)
    }
  }
  return result
}

export function getSingleSelectedNodeId(
  selectedNodeIds: readonly string[],
): string | null {
  return selectedNodeIds.length === 1 ? selectedNodeIds[0] : null
}

export function areSelectedNodeIdsEqual(
  a: readonly string[],
  b: readonly string[],
): boolean {
  if (a.length !== b.length) {
    return false
  }
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      return false
    }
  }
  return true
}
