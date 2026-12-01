import { HugeiconsIcon } from '@hugeicons/react'
import { Cancel01Icon, Delete02Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { Button } from '@/components/ui/button'
import { formatBytes } from '@/lib/format'

interface SelectionBarProps {
  count: number
  totalBytes: number
  onSelectAll: () => void
  onClear: () => void
  onCancel: () => void
  onTrash: () => void
  busy?: boolean
}

export function SelectionBar({
  count,
  totalBytes,
  onSelectAll,
  onClear,
  onCancel,
  onTrash,
  busy = false
}: SelectionBarProps): React.JSX.Element {
  return (
    <div className="sticky bottom-0 z-10 -mx-6 border-t bg-background/95 px-6 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <p className="text-sm font-medium">
            {count === 0 ? 'Select items' : `${count} selected`}
          </p>
          <p className="text-xs text-muted-foreground">
            {count === 0
              ? 'Tap rows to select. Scroll freely — selection sticks.'
              : formatBytes(totalBytes)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" disabled={busy} onClick={onSelectAll}>
            <HugeiconsIcon icon={Tick02Icon} data-icon="inline-start" />
            Select all
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={busy || count === 0}
            onClick={onClear}
          >
            Clear
          </Button>
          <Button variant="outline" size="sm" disabled={busy} onClick={onCancel}>
            <HugeiconsIcon icon={Cancel01Icon} data-icon="inline-start" />
            Cancel
          </Button>
          <Button
            variant="destructive"
            size="sm"
            disabled={busy || count === 0}
            onClick={onTrash}
          >
            <HugeiconsIcon icon={Delete02Icon} data-icon="inline-start" />
            Move to Trash
          </Button>
        </div>
      </div>
    </div>
  )
}
