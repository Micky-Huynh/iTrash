import { HugeiconsIcon } from '@hugeicons/react'
import {
  Cancel01Icon,
  HardDriveIcon,
  PlayIcon,
  Search01Icon
} from '@hugeicons/core-free-icons'
import type { ScanMode } from '@shared/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  ToggleGroup,
  ToggleGroupItem
} from '@/components/ui/toggle-group'
import { Spinner } from '@/components/ui/spinner'

interface ScanToolbarProps {
  mode: ScanMode
  onModeChange: (mode: ScanMode) => void
  running: boolean
  onStart: () => void
  onCancel: () => void
  hiddenOnly: boolean
  onHiddenOnlyChange: (value: boolean) => void
  query: string
  onQueryChange: (value: string) => void
  staleDays: number
  onStaleDaysChange: (value: number) => void
  strongMinGb: number
  onStrongMinGbChange: (value: number) => void
}

export function ScanToolbar({
  mode,
  onModeChange,
  running,
  onStart,
  onCancel,
  hiddenOnly,
  onHiddenOnlyChange,
  query,
  onQueryChange,
  staleDays,
  onStaleDaysChange,
  strongMinGb,
  onStrongMinGbChange
}: ScanToolbarProps): React.JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            type="single"
            value={mode}
            onValueChange={(value) => {
              if (value === 'hotspots' || value === 'startupDisk') {
                onModeChange(value)
              }
            }}
            variant="outline"
            size="sm"
            disabled={running}
          >
            <ToggleGroupItem value="hotspots" aria-label="Scan hidden hotspots">
              <HugeiconsIcon icon={Search01Icon} data-icon="inline-start" />
              Hotspots
            </ToggleGroupItem>
            <ToggleGroupItem value="startupDisk" aria-label="Scan startup disk">
              <HugeiconsIcon icon={HardDriveIcon} data-icon="inline-start" />
              Startup disk
            </ToggleGroupItem>
          </ToggleGroup>

          {running ? (
            <Button variant="outline" onClick={onCancel}>
              <HugeiconsIcon icon={Cancel01Icon} data-icon="inline-start" />
              Cancel scan
            </Button>
          ) : (
            <Button onClick={onStart}>
              <HugeiconsIcon icon={PlayIcon} data-icon="inline-start" />
              Start scan
            </Button>
          )}
          {running ? <Spinner /> : null}
        </div>

        <div className="flex items-center gap-2">
          <Switch
            id="hidden-only"
            checked={hiddenOnly}
            onCheckedChange={onHiddenOnlyChange}
          />
          <Label htmlFor="hidden-only">Hidden only</Label>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-56 flex-1 flex-col gap-1.5">
          <Label htmlFor="path-filter">Filter path</Label>
          <Input
            id="path-filter"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Caches, Chrome, Downloads…"
          />
        </div>
        <div className="flex w-28 flex-col gap-1.5">
          <Label htmlFor="stale-days">Stale days</Label>
          <Input
            id="stale-days"
            type="number"
            min={1}
            value={staleDays}
            disabled={running}
            onChange={(event) => onStaleDaysChange(Number(event.target.value) || 30)}
          />
        </div>
        <div className="flex w-36 flex-col gap-1.5">
          <Label htmlFor="strong-min">Strong min (GiB)</Label>
          <Input
            id="strong-min"
            type="number"
            min={0.1}
            step={0.1}
            value={strongMinGb}
            disabled={running}
            onChange={(event) =>
              onStrongMinGbChange(Number(event.target.value) || 1)
            }
          />
        </div>
      </div>
    </div>
  )
}
