import { DEFAULT_STALE_DAYS, type StorageItem } from '../shared/types'
import { daysSince } from './format'

/**
 * Rank primarily by size; boost stale items and hidden hotspots for visibility.
 * Uses lastUsedAt heuristic when present.
 */
export function computeRankScore(
  item: {
    sizeBytes: number
    lastUsedAt?: number | null
    lastAccessedAt: number | null
    lastModifiedAt: number | null
    isHiddenHotspot: boolean
    suggestion?: string
  },
  now = Date.now(),
  staleDays = DEFAULT_STALE_DAYS
): number {
  const sizeScore = item.sizeBytes
  const activity = item.lastUsedAt ?? item.lastAccessedAt ?? item.lastModifiedAt
  const age = daysSince(activity, now)
  const staleBoost = age != null && age >= staleDays ? 1.15 : 1
  const strongBoost = item.suggestion === 'stronglySuggestDelete' ? 1.1 : 1
  const hotspotBoost = item.isHiddenHotspot ? 1.05 : 1
  return sizeScore * staleBoost * strongBoost * hotspotBoost
}

export function rankItems(
  items: StorageItem[],
  now = Date.now(),
  staleDays = DEFAULT_STALE_DAYS
): StorageItem[] {
  return items
    .map((item) => ({
      ...item,
      rankScore: computeRankScore(item, now, staleDays)
    }))
    .sort((a, b) => b.rankScore - a.rankScore)
}
