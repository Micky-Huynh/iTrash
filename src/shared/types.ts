export type StorageCategory =
  | 'application'
  | 'document'
  | 'media'
  | 'cache'
  | 'container'
  | 'developer'
  | 'packageManager'
  | 'virtualization'
  | 'other'

/** Suggestion labels only — iTrash never auto-deletes. */
export type Suggestion =
  | 'stronglySuggestDelete'
  | 'considerDelete'
  | 'keepFrequent'
  | 'neutral'

export type ScanMode = 'hotspots' | 'startupDisk'

export interface StorageItem {
  id: string
  path: string
  name: string
  sizeBytes: number
  /** Raw directory/file atime when available (often unreliable on APFS). */
  lastAccessedAt: number | null
  lastModifiedAt: number | null
  /**
   * Best-effort “last used” for suggestions:
   * max(mtime, child mtimes, atime) across the measured tree.
   */
  lastUsedAt: number | null
  category: StorageCategory
  isHiddenHotspot: boolean
  suggestion: Suggestion
  rankScore: number
}

export interface ScanProgress {
  phase: 'starting' | 'scanning' | 'aggregating' | 'done' | 'cancelled' | 'error'
  rootsCompleted: number
  rootsTotal: number
  currentPath: string | null
  entriesSeen: number
  bytesSeen: number
  message?: string
}

export interface ScanSnapshot {
  startedAt: number
  finishedAt: number
  mode: ScanMode
  roots: string[]
  items: StorageItem[]
  totalBytes: number
  truncated: boolean
  errors: string[]
  thresholds: SuggestionThresholds
}

/** User-adjustable suggestion thresholds (also exposed on the CLI). */
export interface SuggestionThresholds {
  /** Days without use before consider/strong delete suggestions. Default 30. */
  staleDays: number
  /** Days since use that counts as “frequent”. Default 7. */
  frequentDays: number
  /** Min size for stronglySuggestDelete when also stale. Default 1 GiB. */
  strongSuggestMinBytes: number
  /** Min size for keepFrequent when recently used. Default 100 MiB. */
  frequentMinBytes: number
}

export interface ScanOptions {
  mode: ScanMode
  homeDir?: string
  /** Minimum bytes for a leaf/directory entry to be kept in results */
  minSizeBytes?: number
  /** Max ranked items to retain */
  maxItems?: number
  /** Soft time budget in ms; scan stops aggregating new deep walks after this */
  timeBudgetMs?: number
  /** Override suggestion thresholds (partial merge onto defaults). */
  thresholds?: Partial<SuggestionThresholds>
  signal?: AbortSignal
  onProgress?: (progress: ScanProgress) => void
}

/** IPC payload from renderer → main (no callbacks). */
export interface ScanStartRequest {
  mode?: ScanMode
  minSizeBytes?: number
  maxItems?: number
  timeBudgetMs?: number
  thresholds?: Partial<SuggestionThresholds>
}

/** Result of a user-confirmed Move to Trash request. */
export interface TrashResult {
  ok: boolean
  path: string
  /** Human-readable reason when ok is false. */
  reason?: string
}

export const DEFAULT_STALE_DAYS = 30
export const DEFAULT_FREQUENT_DAYS = 7
export const DEFAULT_MIN_SIZE_BYTES = 50 * 1024 * 1024 // 50 MB
export const DEFAULT_MAX_ITEMS = 500
export const DEFAULT_STRONG_SUGGEST_MIN_BYTES = 1024 ** 3 // 1 GiB
export const DEFAULT_FREQUENT_MIN_BYTES = 100 * 1024 * 1024 // 100 MB

export const DEFAULT_SUGGESTION_THRESHOLDS: SuggestionThresholds = {
  staleDays: DEFAULT_STALE_DAYS,
  frequentDays: DEFAULT_FREQUENT_DAYS,
  strongSuggestMinBytes: DEFAULT_STRONG_SUGGEST_MIN_BYTES,
  frequentMinBytes: DEFAULT_FREQUENT_MIN_BYTES
}

export function mergeSuggestionThresholds(
  overrides?: Partial<SuggestionThresholds>
): SuggestionThresholds {
  return {
    ...DEFAULT_SUGGESTION_THRESHOLDS,
    ...overrides
  }
}
