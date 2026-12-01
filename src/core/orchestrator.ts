import { basename } from 'node:path'
import {
  DEFAULT_MAX_ITEMS,
  DEFAULT_MIN_SIZE_BYTES,
  mergeSuggestionThresholds,
  type ScanOptions,
  type ScanProgress,
  type ScanSnapshot,
  type StorageItem
} from '../shared/types'
import { classifyPath } from './classifier'
import { walkRoots } from './diskScanner'
import { pathId } from './id'
import { PathPolicy } from './pathPolicy'
import { rankItems } from './ranker'
import { ScanResultStore } from './scanResultStore'
import { suggest } from './suggestionEngine'

const DEFAULT_TIME_BUDGET_MS = 10 * 60 * 1000

/**
 * Coordinates policy → walk → classify → rank → suggest → store.
 * Does not perform deletes.
 */
export class ScanOrchestrator {
  private readonly store: ScanResultStore
  private readonly policy: PathPolicy
  private activeAbort: AbortController | null = null

  constructor(store = new ScanResultStore(), policy = new PathPolicy()) {
    this.store = store
    this.policy = policy
  }

  getStore(): ScanResultStore {
    return this.store
  }

  getPolicy(): PathPolicy {
    return this.policy
  }

  cancel(): void {
    this.activeAbort?.abort()
  }

  async run(options: ScanOptions): Promise<ScanSnapshot> {
    this.cancel()
    const abort = new AbortController()
    this.activeAbort = abort

    if (options.signal) {
      if (options.signal.aborted) abort.abort()
      else {
        options.signal.addEventListener('abort', () => abort.abort(), { once: true })
      }
    }

    const mode = options.mode
    const minSizeBytes = options.minSizeBytes ?? DEFAULT_MIN_SIZE_BYTES
    const maxItems = options.maxItems ?? DEFAULT_MAX_ITEMS
    const timeBudgetMs = options.timeBudgetMs ?? DEFAULT_TIME_BUDGET_MS
    const thresholds = mergeSuggestionThresholds(options.thresholds)
    const policy =
      options.homeDir != null ? new PathPolicy(options.homeDir) : this.policy
    const roots = policy.rootsForMode(mode)
    const startedAt = Date.now()

    // Library / home hotspots come first in PathPolicy; reserve most of them as priority.
    const priorityRootCount =
      mode === 'hotspots'
        ? roots.findIndex((r) => r === '/Applications' || r.endsWith('/Applications'))
        : Math.max(1, Math.ceil(roots.length * 0.6))
    const resolvedPriority =
      priorityRootCount > 0 ? priorityRootCount : Math.ceil(roots.length * 0.7)

    const publish = (progress: ScanProgress): void => {
      this.store.setProgress(progress)
      options.onProgress?.(progress)
    }

    publish({
      phase: 'starting',
      rootsCompleted: 0,
      rootsTotal: roots.length,
      currentPath: null,
      entriesSeen: 0,
      bytesSeen: 0,
      message: `Preparing ${mode} scan (${roots.length} roots)`
    })

    try {
      publish({
        phase: 'scanning',
        rootsCompleted: 0,
        rootsTotal: roots.length,
        currentPath: roots[0] ?? null,
        entriesSeen: 0,
        bytesSeen: 0
      })

      // Shallow aggregation; blob dirs (node_modules, Cellar, .app) are leaves.
      const itemDepth = 2

      const { entries, truncated, errors } = await walkRoots({
        policy,
        roots,
        itemDepth,
        minSizeBytes,
        timeBudgetMs,
        priorityRootCount: resolvedPriority,
        signal: abort.signal,
        onProgress: (p) => {
          publish({
            phase: 'scanning',
            rootsCompleted: p.rootsCompleted,
            rootsTotal: p.rootsTotal,
            currentPath: p.currentPath,
            entriesSeen: p.entriesSeen,
            bytesSeen: p.bytesSeen
          })
        }
      })

      publish({
        phase: 'aggregating',
        rootsCompleted: roots.length,
        rootsTotal: roots.length,
        currentPath: null,
        entriesSeen: entries.length,
        bytesSeen: entries.reduce((sum, e) => sum + e.sizeBytes, 0),
        message: 'Ranking and scoring'
      })

      const now = Date.now()
      const items: StorageItem[] = entries.map((entry) => {
        const { category, isHiddenHotspot } = classifyPath(entry.path, policy.homeDir)
        const suggestion = suggest(
          {
            sizeBytes: entry.sizeBytes,
            lastUsedAt: entry.lastUsedAt,
            lastAccessedAt: entry.lastAccessedAt,
            lastModifiedAt: entry.lastModifiedAt,
            category,
            isDeniedPath: policy.isDenied(entry.path)
          },
          now,
          thresholds
        )

        return {
          id: pathId(entry.path),
          path: entry.path,
          name: entry.name || basename(entry.path),
          sizeBytes: entry.sizeBytes,
          lastAccessedAt: entry.lastAccessedAt,
          lastModifiedAt: entry.lastModifiedAt,
          lastUsedAt: entry.lastUsedAt,
          category,
          isHiddenHotspot,
          suggestion,
          rankScore: 0
        }
      })

      const ranked = rankItems(items, now, thresholds.staleDays).slice(0, maxItems)
      const totalBytes = ranked.reduce((sum, item) => sum + item.sizeBytes, 0)

      const snapshot: ScanSnapshot = {
        startedAt,
        finishedAt: Date.now(),
        mode,
        roots,
        items: ranked,
        totalBytes,
        truncated,
        errors: errors.slice(0, 50),
        thresholds
      }

      this.store.setSnapshot(snapshot)
      publish({
        phase: 'done',
        rootsCompleted: roots.length,
        rootsTotal: roots.length,
        currentPath: null,
        entriesSeen: ranked.length,
        bytesSeen: totalBytes
      })

      return snapshot
    } catch (err) {
      if (abort.signal.aborted) {
        publish({
          phase: 'cancelled',
          rootsCompleted: 0,
          rootsTotal: roots.length,
          currentPath: null,
          entriesSeen: 0,
          bytesSeen: 0,
          message: 'Scan cancelled'
        })
        throw err
      }

      const message = err instanceof Error ? err.message : String(err)
      publish({
        phase: 'error',
        rootsCompleted: 0,
        rootsTotal: roots.length,
        currentPath: null,
        entriesSeen: 0,
        bytesSeen: 0,
        message
      })
      throw err
    } finally {
      if (this.activeAbort === abort) this.activeAbort = null
    }
  }
}
