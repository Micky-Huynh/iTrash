import { useEffect, useMemo, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Delete02Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { toast } from 'sonner'
import type { StorageItem, Suggestion } from '@shared/types'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle
} from '@/components/ui/empty'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Spinner } from '@/components/ui/spinner'
import { ItemDetailSheet } from '@/components/ItemDetailSheet'
import { ItemTable } from '@/components/ItemTable'
import { ScanProgressBar } from '@/components/ScanProgressBar'
import { ScanToolbar } from '@/components/ScanToolbar'
import { SelectionBar } from '@/components/SelectionBar'
import { useScan } from '@/hooks/useScan'
import { formatBytes } from '@/lib/format'

type SuggestionFilter = 'all' | Suggestion

export function Dashboard(): React.JSX.Element {
  const scan = useScan()
  const [hiddenOnly, setHiddenOnly] = useState(false)
  const [query, setQuery] = useState('')
  const [suggestionFilter, setSuggestionFilter] =
    useState<SuggestionFilter>('all')
  const [selected, setSelected] = useState<StorageItem | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [staleDays, setStaleDays] = useState(30)
  const [strongMinGb, setStrongMinGb] = useState(1)
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false)
  const [bulkBusy, setBulkBusy] = useState(false)

  const running = scan.status === 'running'

  const filteredItems = useMemo(() => {
    const items = scan.snapshot?.items ?? []
    const q = query.trim().toLowerCase()
    return items.filter((item) => {
      if (hiddenOnly && !item.isHiddenHotspot) return false
      if (suggestionFilter !== 'all' && item.suggestion !== suggestionFilter) {
        return false
      }
      if (!q) return true
      return (
        item.path.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      )
    })
  }, [scan.snapshot?.items, hiddenOnly, query, suggestionFilter])

  const itemsById = useMemo(() => {
    const map = new Map<string, StorageItem>()
    for (const item of scan.snapshot?.items ?? []) {
      map.set(item.id, item)
    }
    return map
  }, [scan.snapshot?.items])

  // Drop selection entries that no longer exist after trash / rescan.
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev
      let changed = false
      const next = new Set<string>()
      for (const id of prev) {
        if (itemsById.has(id)) next.add(id)
        else changed = true
      }
      return changed ? next : prev
    })
  }, [itemsById])

  const selectedItems = useMemo(() => {
    const items: StorageItem[] = []
    for (const id of selectedIds) {
      const item = itemsById.get(id)
      if (item) items.push(item)
    }
    return items
  }, [selectedIds, itemsById])

  const selectedBytes = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.sizeBytes, 0),
    [selectedItems]
  )

  const totals = useMemo(() => {
    const items = scan.snapshot?.items ?? []
    return {
      count: items.length,
      bytes: scan.snapshot?.totalBytes ?? 0,
      strong: items.filter((i) => i.suggestion === 'stronglySuggestDelete')
        .length,
      consider: items.filter((i) => i.suggestion === 'considerDelete').length
    }
  }, [scan.snapshot])

  function exitSelectMode(): void {
    setSelecting(false)
    setSelectedIds(new Set())
    setBulkConfirmOpen(false)
  }

  function toggleSelect(item: StorageItem): void {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(item.id)) next.delete(item.id)
      else next.add(item.id)
      return next
    })
  }

  function selectAllFiltered(): void {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      for (const item of filteredItems) next.add(item.id)
      return next
    })
  }

  async function handleBulkTrash(): Promise<void> {
    if (!window.iTrash || selectedItems.length === 0) return
    setBulkBusy(true)
    try {
      const results = await window.iTrash.moveToTrashMany(
        selectedItems.map((item) => item.path)
      )
      const ok = results.filter((result) => result.ok)
      const failed = results.filter((result) => !result.ok)

      for (const result of ok) {
        void scan.removeTrashedPath(result.path)
      }

      if (ok.length) {
        toast.success(
          ok.length === 1
            ? 'Moved 1 item to Trash'
            : `Moved ${ok.length} items to Trash`
        )
      }
      if (failed.length) {
        toast.error(
          failed.length === 1
            ? (failed[0]?.reason ?? 'Could not move 1 item to Trash')
            : `${failed.length} items could not be moved to Trash`
        )
      }

      setBulkConfirmOpen(false)
      setSelectedIds(new Set())
      if (ok.length > 0 && failed.length === 0) {
        setSelecting(false)
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      toast.error(message)
    } finally {
      setBulkBusy(false)
    }
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col gap-5 px-6 py-6">
      <header className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">iTrash</h1>
            <p className="text-sm text-muted-foreground">
              Find large and hidden storage, then decide what to keep.
            </p>
          </div>
          <p className="text-xs text-muted-foreground">Confirm before Trash</p>
        </div>
        <Separator />
      </header>

      <Alert>
        <AlertTitle>Never auto-deletes</AlertTitle>
        <AlertDescription>because I am trash.</AlertDescription>
      </Alert>

      <Card>
        <CardHeader className="gap-1">
          <CardTitle>Scan</CardTitle>
          <CardDescription>
            Hotspots first for speed. Startup disk covers user-visible areas
            with system paths denied.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ScanToolbar
            mode={scan.mode}
            onModeChange={scan.setMode}
            running={running}
            onStart={() => {
              exitSelectMode()
              void scan.start({
                staleDays,
                strongSuggestMinBytes: strongMinGb * 1024 ** 3
              })
            }}
            onCancel={() => {
              void scan.cancel()
            }}
            hiddenOnly={hiddenOnly}
            onHiddenOnlyChange={setHiddenOnly}
            query={query}
            onQueryChange={setQuery}
            staleDays={staleDays}
            onStaleDaysChange={setStaleDays}
            strongMinGb={strongMinGb}
            onStrongMinGbChange={setStrongMinGb}
          />
          <ScanProgressBar progress={scan.progress} running={running} />
          {scan.error ? (
            <p className="text-sm text-destructive">{scan.error}</p>
          ) : null}
          {!scan.apiAvailable ? (
            <p className="text-sm text-muted-foreground">
              Bridge offline — open with <code>npm run dev</code> (Electron),
              not a plain browser tab.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <section className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium">Ranked storage</h2>
            <p className="text-xs text-muted-foreground">
              {totals.count} items · {formatBytes(totals.bytes)}
              {totals.strong ? ` · ${totals.strong} strong delete` : ''}
              {totals.consider ? ` · ${totals.consider} consider` : ''}
              {scan.snapshot?.truncated ? ' · truncated by time budget' : ''}
              {selecting && selectedIds.size
                ? ` · ${selectedIds.size} selected`
                : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={suggestionFilter}
              onValueChange={(value) =>
                setSuggestionFilter(value as SuggestionFilter)
              }
            >
              <SelectTrigger className="w-48" size="sm">
                <SelectValue placeholder="Suggestion filter" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="all">All suggestions</SelectItem>
                  <SelectItem value="stronglySuggestDelete">
                    Strong delete
                  </SelectItem>
                  <SelectItem value="considerDelete">Consider delete</SelectItem>
                  <SelectItem value="keepFrequent">Keep frequent</SelectItem>
                  <SelectItem value="neutral">Neutral</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
            {selecting ? (
              <Button variant="outline" size="sm" onClick={exitSelectMode}>
                Done
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                disabled={filteredItems.length === 0}
                onClick={() => {
                  setSelecting(true)
                  setDetailOpen(false)
                  setSelected(null)
                }}
              >
                <HugeiconsIcon icon={Tick02Icon} data-icon="inline-start" />
                Select
              </Button>
            )}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon icon={Delete02Icon} />
              </EmptyMedia>
              <EmptyTitle>
                {scan.snapshot ? 'No matching items' : 'No scan yet'}
              </EmptyTitle>
              <EmptyDescription>
                {scan.snapshot
                  ? 'Relax filters or run a broader scan.'
                  : 'Start a hotspot scan to rank large and hidden storage.'}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ItemTable
            items={filteredItems}
            selectedIds={selectedIds}
            selecting={selecting}
            onToggleSelect={toggleSelect}
            onOpenItem={(item) => {
              setSelected(item)
              setDetailOpen(true)
            }}
          />
        )}
      </section>

      {selecting ? (
        <SelectionBar
          count={selectedItems.length}
          totalBytes={selectedBytes}
          onSelectAll={selectAllFiltered}
          onClear={() => setSelectedIds(new Set())}
          onCancel={exitSelectMode}
          onTrash={() => setBulkConfirmOpen(true)}
          busy={bulkBusy}
        />
      ) : null}

      <ItemDetailSheet
        item={selected}
        open={detailOpen && !selecting}
        onOpenChange={(next) => {
          setDetailOpen(next)
          if (!next) setSelected(null)
        }}
        onTrashed={(path) => {
          void scan.removeTrashedPath(path)
          setSelected(null)
          setSelectedIds((prev) => {
            if (prev.size === 0) return prev
            const next = new Set(prev)
            for (const item of itemsById.values()) {
              if (item.path === path) next.delete(item.id)
            }
            return next
          })
        }}
      />

      <AlertDialog open={bulkConfirmOpen} onOpenChange={setBulkConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Move {selectedItems.length} item
              {selectedItems.length === 1 ? '' : 's'} to Trash?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {formatBytes(selectedBytes)} will go to the macOS Trash. You can
              restore from Finder → Trash. System paths stay blocked; any
              blocked item is skipped.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkBusy}>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={bulkBusy || selectedItems.length === 0}
              onClick={() => {
                void handleBulkTrash()
              }}
            >
              {bulkBusy ? <Spinner /> : null}
              {bulkBusy ? 'Moving…' : 'Move to Trash'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
