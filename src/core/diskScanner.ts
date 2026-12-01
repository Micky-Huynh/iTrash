import { lstat, opendir, realpath, stat } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { computeLastUsedAt, maxTimestamp } from './lastUsed'
import type { PathPolicy } from './pathPolicy'

export interface RawScanEntry {
  path: string
  name: string
  sizeBytes: number
  lastAccessedAt: number | null
  lastModifiedAt: number | null
  lastUsedAt: number | null
  isDirectory: boolean
}

export interface WalkProgress {
  currentPath: string
  entriesSeen: number
  bytesSeen: number
  rootsCompleted: number
  rootsTotal: number
}

export interface WalkOptions {
  policy: PathPolicy
  roots: string[]
  /** How deep to list children as separate ranked items under each root */
  itemDepth: number
  minSizeBytes: number
  timeBudgetMs: number
  /**
   * First N roots are “priority” and get a reserved share of the budget
   * so Library/hotspots finish before Homebrew eats the clock.
   */
  priorityRootCount?: number
  signal?: AbortSignal
  onProgress?: (p: WalkProgress) => void
}

export interface MeasureResult {
  sizeBytes: number
  atime: number | null
  mtime: number | null
  lastUsedAt: number | null
}

const BLOB_DIR_NAMES = new Set([
  'node_modules',
  'DerivedData',
  'CoreSimulator',
  'iOS DeviceSupport',
  'Caches',
  'Cellar',
  'Caskroom',
  '.venv',
  'site-packages',
  '.git',
  '.svn',
  '.hg',
  'Time Machine Backups',
  'Backups.backupdb'
])

const BLOB_DIR_SUFFIXES = [
  '.app',
  '.framework',
  '.photoslibrary',
  '.sparsebundle',
  '.dmg'
]

function isBlobDirectory(name: string, policy: PathPolicy): boolean {
  if (BLOB_DIR_NAMES.has(name)) return true
  if (policy.skipDirNames().has(name)) return true
  return BLOB_DIR_SUFFIXES.some((suffix) => name.endsWith(suffix))
}

function toEpochMs(value: Date | undefined): number | null {
  if (!value) return null
  const ms = value.getTime()
  return Number.isFinite(ms) && ms > 0 ? ms : null
}

/**
 * Recursively sum apparent size. Skips denied paths and does not follow symlinks.
 * lastUsedAt = max(mtime, child activity, atime) across the tree.
 */
export async function measureTree(
  rootPath: string,
  policy: PathPolicy,
  signal?: AbortSignal,
  state?: { entriesSeen: number; bytesSeen: number },
  deadlineMs?: number
): Promise<MeasureResult> {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError')
  }
  if (deadlineMs != null && Date.now() >= deadlineMs) {
    throw new DOMException('BudgetExceeded', 'AbortError')
  }

  let st
  try {
    st = await lstat(rootPath)
  } catch {
    return { sizeBytes: 0, atime: null, mtime: null, lastUsedAt: null }
  }

  if (st.isSymbolicLink()) {
    const atime = toEpochMs(st.atime)
    const mtime = toEpochMs(st.mtime)
    return {
      sizeBytes: 0,
      atime,
      mtime,
      lastUsedAt: computeLastUsedAt({ lastAccessedAt: atime, lastModifiedAt: mtime })
    }
  }

  const atime = toEpochMs(st.atime)
  const mtime = toEpochMs(st.mtime)

  if (!st.isDirectory()) {
    const size = st.size
    if (state) {
      state.entriesSeen += 1
      state.bytesSeen += size
    }
    return {
      sizeBytes: size,
      atime,
      mtime,
      lastUsedAt: computeLastUsedAt({ lastAccessedAt: atime, lastModifiedAt: mtime })
    }
  }

  if (policy.isDenied(rootPath)) {
    return {
      sizeBytes: 0,
      atime,
      mtime,
      lastUsedAt: computeLastUsedAt({ lastAccessedAt: atime, lastModifiedAt: mtime })
    }
  }

  let total = st.size
  let maxChildUsed: number | null = null
  let dir
  try {
    dir = await opendir(rootPath)
  } catch {
    return {
      sizeBytes: total,
      atime,
      mtime,
      lastUsedAt: computeLastUsedAt({ lastAccessedAt: atime, lastModifiedAt: mtime })
    }
  }

  for await (const entry of dir) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    if (deadlineMs != null && Date.now() >= deadlineMs) {
      // Partial measure — return what we have so far rather than failing the root.
      break
    }
    if (entry.name === '.' || entry.name === '..') continue
    const childPath = join(rootPath, entry.name)
    if (policy.isDenied(childPath)) continue
    const child = await measureTree(childPath, policy, signal, state, deadlineMs)
    total += child.sizeBytes
    maxChildUsed = maxTimestamp(maxChildUsed, child.lastUsedAt)
  }

  return {
    sizeBytes: total,
    atime,
    mtime,
    lastUsedAt: computeLastUsedAt({
      lastAccessedAt: atime,
      lastModifiedAt: mtime,
      childLastUsedAt: maxChildUsed
    })
  }
}

/**
 * Walk roots and emit sizable entries at itemDepth (blob dirs counted as leaves).
 * Uses fair per-root budgets so priority roots are not starved by Homebrew trees.
 */
export async function walkRoots(options: WalkOptions): Promise<{
  entries: RawScanEntry[]
  truncated: boolean
  errors: string[]
}> {
  const {
    policy,
    roots,
    itemDepth,
    minSizeBytes,
    timeBudgetMs,
    signal,
    onProgress
  } = options

  const priorityRootCount = Math.min(
    options.priorityRootCount ?? Math.ceil(roots.length * 0.7),
    roots.length
  )

  const started = Date.now()
  const hardDeadline = started + timeBudgetMs
  const entries: RawScanEntry[] = []
  const errors: string[] = []
  const seen = new Set<string>()
  const state = { entriesSeen: 0, bytesSeen: 0 }
  let truncated = false
  let rootsCompleted = 0

  const emit = (entry: RawScanEntry): void => {
    const key = resolve(entry.path)
    if (seen.has(key)) return
    if (entry.sizeBytes < minSizeBytes) return
    seen.add(key)
    entries.push({ ...entry, path: key })
  }

  const report = (currentPath: string): void => {
    onProgress?.({
      currentPath,
      entriesSeen: state.entriesSeen,
      bytesSeen: state.bytesSeen,
      rootsCompleted,
      rootsTotal: roots.length
    })
  }

  function rootDeadline(index: number): number {
    const now = Date.now()
    const remaining = Math.max(0, hardDeadline - now)
    const rootsLeft = roots.length - index
    if (rootsLeft <= 0 || remaining <= 0) return now

    // Reserve ~70% of the original budget for priority roots, split fairly among them.
    // Non-priority roots share whatever is left so Cellar/Homebrew can't consume everything.
    if (index < priorityRootCount) {
      const priorityLeft = priorityRootCount - index
      const priorityReserve = Math.max(
        remaining * 0.55,
        (timeBudgetMs * 0.7 * priorityLeft) / Math.max(priorityRootCount, 1)
      )
      const share = Math.min(remaining, priorityReserve / priorityLeft)
      return now + share
    }

    const secondaryLeft = roots.length - index
    const share = remaining / secondaryLeft
    return now + share
  }

  async function visit(
    dirPath: string,
    depthFromRoot: number,
    deadline: number
  ): Promise<void> {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    if (Date.now() >= deadline) {
      truncated = true
      return
    }

    if (policy.isDenied(dirPath)) return

    let st
    try {
      st = await lstat(dirPath)
    } catch (err) {
      errors.push(`${dirPath}: ${errorMessage(err)}`)
      return
    }

    if (st.isSymbolicLink()) return

    report(dirPath)

    const atime = toEpochMs(st.atime)
    const mtime = toEpochMs(st.mtime)

    if (!st.isDirectory()) {
      emit({
        path: dirPath,
        name: basename(dirPath),
        sizeBytes: st.size,
        lastAccessedAt: atime,
        lastModifiedAt: mtime,
        lastUsedAt: computeLastUsedAt({ lastAccessedAt: atime, lastModifiedAt: mtime }),
        isDirectory: false
      })
      state.entriesSeen += 1
      state.bytesSeen += st.size
      return
    }

    const name = basename(dirPath)
    const treatAsBlob = depthFromRoot >= itemDepth || isBlobDirectory(name, policy)

    if (treatAsBlob && depthFromRoot > 0) {
      try {
        const measured = await measureTree(dirPath, policy, signal, state, deadline)
        emit({
          path: dirPath,
          name,
          sizeBytes: measured.sizeBytes,
          lastAccessedAt: measured.atime,
          lastModifiedAt: measured.mtime,
          lastUsedAt: measured.lastUsedAt,
          isDirectory: true
        })
        report(dirPath)
      } catch (err) {
        if (isUserAbort(err)) throw err
        if (isBudgetAbort(err)) {
          truncated = true
          return
        }
        errors.push(`${dirPath}: ${errorMessage(err)}`)
      }
      return
    }

    let dir
    try {
      dir = await opendir(dirPath)
    } catch (err) {
      errors.push(`${dirPath}: ${errorMessage(err)}`)
      return
    }

    for await (const entry of dir) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      if (Date.now() >= deadline) {
        truncated = true
        return
      }
      if (entry.name === '.' || entry.name === '..') continue

      const childPath = join(dirPath, entry.name)
      if (policy.isDenied(childPath)) continue

      try {
        const childStat = await lstat(childPath)
        if (childStat.isSymbolicLink()) continue

        const childAtime = toEpochMs(childStat.atime)
        const childMtime = toEpochMs(childStat.mtime)

        if (!childStat.isDirectory()) {
          emit({
            path: childPath,
            name: entry.name,
            sizeBytes: childStat.size,
            lastAccessedAt: childAtime,
            lastModifiedAt: childMtime,
            lastUsedAt: computeLastUsedAt({
              lastAccessedAt: childAtime,
              lastModifiedAt: childMtime
            }),
            isDirectory: false
          })
          state.entriesSeen += 1
          state.bytesSeen += childStat.size
          continue
        }

        if (isBlobDirectory(entry.name, policy) || depthFromRoot + 1 >= itemDepth) {
          const measured = await measureTree(childPath, policy, signal, state, deadline)
          emit({
            path: childPath,
            name: entry.name,
            sizeBytes: measured.sizeBytes,
            lastAccessedAt: measured.atime,
            lastModifiedAt: measured.mtime,
            lastUsedAt: measured.lastUsedAt,
            isDirectory: true
          })
          report(childPath)
        } else {
          await visit(childPath, depthFromRoot + 1, deadline)
        }
      } catch (err) {
        if (isUserAbort(err)) throw err
        if (isBudgetAbort(err)) {
          truncated = true
          return
        }
        errors.push(`${childPath}: ${errorMessage(err)}`)
      }
    }
  }

  for (let index = 0; index < roots.length; index++) {
    if (signal?.aborted) break
    if (Date.now() >= hardDeadline) {
      truncated = true
      break
    }

    const absolute = resolve(roots[index]!)
    const deadline = rootDeadline(index)

    try {
      await realpath(absolute)
    } catch {
      // still try if it exists as a path
    }

    try {
      await stat(absolute)
    } catch {
      errors.push(`${absolute}: path does not exist or is inaccessible`)
      rootsCompleted += 1
      report(absolute)
      continue
    }

    // Hotspot exceptions (/opt, /usr/local) are already admitted by rootsForMode.
    if (policy.isDenied(absolute) && !policy.isHotspotExceptionPublic(absolute)) {
      rootsCompleted += 1
      continue
    }

    await visit(absolute, 0, deadline)
    rootsCompleted += 1
    report(absolute)
  }

  return { entries, truncated, errors }
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  return String(err)
}

function isUserAbort(err: unknown): boolean {
  return (
    err instanceof Error &&
    err.name === 'AbortError' &&
    err.message === 'Aborted'
  )
}

function isBudgetAbort(err: unknown): boolean {
  return (
    err instanceof Error &&
    err.name === 'AbortError' &&
    err.message === 'BudgetExceeded'
  )
}
