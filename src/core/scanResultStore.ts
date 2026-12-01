import type { ScanProgress, ScanSnapshot } from '../shared/types'

/**
 * Owns the latest scan snapshot and progress. Only this module mutates them.
 */
export class ScanResultStore {
  private snapshot: ScanSnapshot | null = null
  private progress: ScanProgress = {
    phase: 'starting',
    rootsCompleted: 0,
    rootsTotal: 0,
    currentPath: null,
    entriesSeen: 0,
    bytesSeen: 0
  }

  getSnapshot(): ScanSnapshot | null {
    return this.snapshot
  }

  getProgress(): ScanProgress {
    return { ...this.progress }
  }

  setProgress(progress: ScanProgress): void {
    this.progress = { ...progress }
  }

  setSnapshot(snapshot: ScanSnapshot): void {
    this.snapshot = {
      ...snapshot,
      items: snapshot.items.map((item) => ({ ...item })),
      roots: [...snapshot.roots],
      errors: [...snapshot.errors],
      thresholds: { ...snapshot.thresholds }
    }
    this.progress = {
      phase: 'done',
      rootsCompleted: snapshot.roots.length,
      rootsTotal: snapshot.roots.length,
      currentPath: null,
      entriesSeen: snapshot.items.length,
      bytesSeen: snapshot.totalBytes
    }
  }

  /** Remove a trashed item from the latest snapshot (keeps ranking otherwise intact). */
  removeItemByPath(absolutePath: string): ScanSnapshot | null {
    if (!this.snapshot) return null
    const items = this.snapshot.items.filter((item) => item.path !== absolutePath)
    if (items.length === this.snapshot.items.length) {
      return this.getSnapshot()
    }
    const totalBytes = items.reduce((sum, item) => sum + item.sizeBytes, 0)
    this.setSnapshot({
      ...this.snapshot,
      items,
      totalBytes
    })
    return this.getSnapshot()
  }

  clear(): void {
    this.snapshot = null
    this.progress = {
      phase: 'starting',
      rootsCompleted: 0,
      rootsTotal: 0,
      currentPath: null,
      entriesSeen: 0,
      bytesSeen: 0
    }
  }
}
