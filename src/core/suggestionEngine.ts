import type { Suggestion, SuggestionThresholds } from '../shared/types'
import { DEFAULT_SUGGESTION_THRESHOLDS } from '../shared/types'
import { daysSince } from './format'

export interface SuggestionInput {
  sizeBytes: number
  /** Prefer lastUsedAt heuristic; atime/mtime are fallbacks. */
  lastUsedAt?: number | null
  lastAccessedAt: number | null
  lastModifiedAt: number | null
  category: string
  isDeniedPath: boolean
}

/**
 * Pure suggestion policy. Never deletes — only labels.
 *
 * Priority:
 * 1. denied → neutral
 * 2. recent + large enough → keepFrequent
 * 3. stale + ≥ strongSuggestMinBytes → stronglySuggestDelete
 * 4. stale → considerDelete
 */
export function suggest(
  input: SuggestionInput,
  now = Date.now(),
  thresholds: SuggestionThresholds = DEFAULT_SUGGESTION_THRESHOLDS
): Suggestion {
  if (input.isDeniedPath) return 'neutral'

  const activity =
    input.lastUsedAt ?? input.lastAccessedAt ?? input.lastModifiedAt
  const ageDays = daysSince(activity, now)

  if (
    ageDays != null &&
    ageDays <= thresholds.frequentDays &&
    input.sizeBytes >= thresholds.frequentMinBytes
  ) {
    return 'keepFrequent'
  }

  if (ageDays != null && ageDays >= thresholds.staleDays) {
    if (input.sizeBytes >= thresholds.strongSuggestMinBytes) {
      return 'stronglySuggestDelete'
    }
    return 'considerDelete'
  }

  // No usable timestamps: stay neutral rather than guess
  return 'neutral'
}
