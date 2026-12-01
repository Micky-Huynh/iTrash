/**
 * Combine timestamps into a best-effort “last used” signal.
 * Prefer mtime / child activity; atime is included but often stale on APFS.
 */
export function maxTimestamp(...values: Array<number | null | undefined>): number | null {
  let best: number | null = null
  for (const value of values) {
    if (value == null || !Number.isFinite(value) || value <= 0) continue
    if (best == null || value > best) best = value
  }
  return best
}

export function computeLastUsedAt(input: {
  lastAccessedAt: number | null
  lastModifiedAt: number | null
  childLastUsedAt?: number | null
}): number | null {
  return maxTimestamp(
    input.lastModifiedAt,
    input.childLastUsedAt,
    input.lastAccessedAt
  )
}
