import type { ScanProgress } from '@shared/types'
import { Progress } from '@/components/ui/progress'
import { formatBytes } from '@/lib/format'

interface ScanProgressBarProps {
  progress: ScanProgress | null
  running: boolean
}

export function ScanProgressBar({
  progress,
  running
}: ScanProgressBarProps): React.JSX.Element | null {
  if (!progress && !running) return null

  const rootsTotal = Math.max(progress?.rootsTotal ?? 0, 1)
  const rootsCompleted = progress?.rootsCompleted ?? 0
  const value = Math.min(100, Math.round((rootsCompleted / rootsTotal) * 100))

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {progress?.phase ?? 'starting'}
          {progress?.rootsTotal
            ? ` · roots ${progress.rootsCompleted}/${progress.rootsTotal}`
            : ''}
          {progress ? ` · ${formatBytes(progress.bytesSeen)}` : ''}
        </span>
        <span className="max-w-[50%] truncate font-mono">
          {progress?.currentPath ?? 'Preparing…'}
        </span>
      </div>
      <Progress value={running && value === 0 ? undefined : value} />
    </div>
  )
}
