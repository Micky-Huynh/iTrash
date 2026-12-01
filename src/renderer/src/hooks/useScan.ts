import { useCallback, useEffect, useMemo, useState } from 'react'
import type {
  ScanMode,
  ScanProgress,
  ScanSnapshot,
  SuggestionThresholds
} from '@shared/types'

type ScanStatus = 'idle' | 'running' | 'done' | 'error' | 'cancelled'

export interface UseScanResult {
  status: ScanStatus
  progress: ScanProgress | null
  snapshot: ScanSnapshot | null
  error: string | null
  mode: ScanMode
  setMode: (mode: ScanMode) => void
  start: (thresholds?: Partial<SuggestionThresholds>) => Promise<void>
  cancel: () => Promise<void>
  /** Drop a trashed path from the local snapshot (and optionally re-pull from main). */
  removeTrashedPath: (absolutePath: string) => Promise<void>
  apiAvailable: boolean
}

const idleProgress: ScanProgress = {
  phase: 'starting',
  rootsCompleted: 0,
  rootsTotal: 0,
  currentPath: null,
  entriesSeen: 0,
  bytesSeen: 0
}

export function useScan(): UseScanResult {
  const apiAvailable = typeof window !== 'undefined' && Boolean(window.iTrash)
  const [status, setStatus] = useState<ScanStatus>('idle')
  const [progress, setProgress] = useState<ScanProgress | null>(null)
  const [snapshot, setSnapshot] = useState<ScanSnapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<ScanMode>('hotspots')

  useEffect(() => {
    if (!apiAvailable) return
    return window.iTrash.onProgress((next) => {
      setProgress(next)
      if (next.phase === 'error') {
        setStatus('error')
        setError(next.message ?? 'Scan failed')
      }
      if (next.phase === 'cancelled') {
        setStatus('cancelled')
      }
    })
  }, [apiAvailable])

  useEffect(() => {
    if (!apiAvailable) return
    void window.iTrash.getSnapshot().then((existing) => {
      if (existing) {
        setSnapshot(existing)
        setStatus('done')
        setProgress({
          ...idleProgress,
          phase: 'done',
          rootsCompleted: existing.roots.length,
          rootsTotal: existing.roots.length,
          entriesSeen: existing.items.length,
          bytesSeen: existing.totalBytes
        })
      }
    })
  }, [apiAvailable])

  const start = useCallback(
    async (thresholds?: Partial<SuggestionThresholds>) => {
      if (!apiAvailable) {
        setError(
          'iTrash bridge unavailable. Run inside the Electron app (`npm run dev`).'
        )
        setStatus('error')
        return
      }

      setError(null)
      setStatus('running')
      setProgress({ ...idleProgress, phase: 'starting' })

      try {
        const result = await window.iTrash.startScan({ mode, thresholds })
        setSnapshot(result)
        setStatus('done')
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        if (message.includes('Abort') || message.includes('cancel')) {
          setStatus('cancelled')
          return
        }
        setError(message)
        setStatus('error')
      }
    },
    [apiAvailable, mode]
  )

  const cancel = useCallback(async () => {
    if (!apiAvailable) return
    await window.iTrash.cancelScan()
    setStatus('cancelled')
  }, [apiAvailable])

  const removeTrashedPath = useCallback(
    async (absolutePath: string) => {
      setSnapshot((prev) => {
        if (!prev) return prev
        const items = prev.items.filter((item) => item.path !== absolutePath)
        if (items.length === prev.items.length) return prev
        return {
          ...prev,
          items,
          totalBytes: items.reduce((sum, item) => sum + item.sizeBytes, 0)
        }
      })
      if (!apiAvailable) return
      try {
        const next = await window.iTrash.getSnapshot()
        if (next) setSnapshot(next)
      } catch {
        // Keep optimistic local removal if snapshot refresh fails
      }
    },
    [apiAvailable]
  )

  return useMemo(
    () => ({
      status,
      progress,
      snapshot,
      error,
      mode,
      setMode,
      start,
      cancel,
      removeTrashedPath,
      apiAvailable
    }),
    [
      status,
      progress,
      snapshot,
      error,
      mode,
      start,
      cancel,
      removeTrashedPath,
      apiAvailable
    ]
  )
}
