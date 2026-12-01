import { useEffect, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Delete02Icon, FolderOpenIcon } from '@hugeicons/core-free-icons'
import { toast } from 'sonner'
import type { StorageItem } from '@shared/types'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle
} from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { daysSince, formatBytes, formatDate } from '@/lib/format'
import {
  suggestionBadgeVariant,
  suggestionLabel
} from '@/lib/suggestions'

interface ItemDetailSheetProps {
  item: StorageItem | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onTrashed?: (path: string) => void
}

export function ItemDetailSheet({
  item,
  open,
  onOpenChange,
  onTrashed
}: ItemDetailSheetProps): React.JSX.Element {
  const age = item ? daysSince(item.lastUsedAt) : null
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [trashing, setTrashing] = useState(false)
  const [trashBlocked, setTrashBlocked] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !item || !window.iTrash) {
      setTrashBlocked(null)
      return
    }
    let cancelled = false
    void window.iTrash.canTrash(item.path).then((result) => {
      if (cancelled) return
      setTrashBlocked(result.ok ? null : (result.reason ?? 'Trash blocked'))
    })
    return () => {
      cancelled = true
    }
  }, [open, item?.path])

  useEffect(() => {
    if (!open) {
      setConfirmOpen(false)
      setTrashing(false)
    }
  }, [open])

  async function handleMoveToTrash(): Promise<void> {
    if (!item || !window.iTrash) return
    setTrashing(true)
    try {
      const result = await window.iTrash.moveToTrash(item.path)
      if (!result.ok) {
        toast.error(result.reason ?? 'Could not move to Trash')
        return
      }
      toast.success(`Moved “${item.name}” to Trash`)
      setConfirmOpen(false)
      onOpenChange(false)
      onTrashed?.(result.path)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      toast.error(message)
    } finally {
      setTrashing(false)
    }
  }

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="flex w-full flex-col gap-4 sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="truncate">{item?.name ?? 'Item'}</SheetTitle>
            <SheetDescription>
              Never auto-deletes. Move to Trash only after you confirm.
            </SheetDescription>
          </SheetHeader>

          {item ? (
            <div className="flex flex-1 flex-col gap-4 overflow-auto px-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={suggestionBadgeVariant(item.suggestion)}>
                  {suggestionLabel(item.suggestion)}
                </Badge>
                {item.isHiddenHotspot ? (
                  <Badge variant="outline">Hidden hotspot</Badge>
                ) : null}
              </div>

              <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Size</dt>
                <dd className="font-mono">{formatBytes(item.sizeBytes)}</dd>

                <dt className="text-muted-foreground">Category</dt>
                <dd>{item.category}</dd>

                <dt className="text-muted-foreground">Last used</dt>
                <dd>
                  {formatDate(item.lastUsedAt)}
                  {age != null ? ` · ${Math.floor(age)}d ago` : ''}
                </dd>

                <dt className="text-muted-foreground">Modified</dt>
                <dd>{formatDate(item.lastModifiedAt)}</dd>
              </dl>

              <Separator />

              <div className="flex flex-col gap-1.5">
                <span className="text-xs text-muted-foreground">Full path</span>
                <code className="rounded-md bg-muted px-2 py-2 font-mono text-xs break-all">
                  {item.path}
                </code>
              </div>

              {trashBlocked ? (
                <p className="text-xs text-muted-foreground">{trashBlocked}</p>
              ) : null}
            </div>
          ) : null}

          <SheetFooter className="flex flex-row flex-wrap gap-2 sm:justify-start">
            <Button
              variant="outline"
              disabled={!item || !window.iTrash}
              onClick={() => {
                if (item) void window.iTrash.revealInFinder(item.path)
              }}
            >
              <HugeiconsIcon icon={FolderOpenIcon} data-icon="inline-start" />
              Reveal in Finder
            </Button>
            <Button
              variant="destructive"
              disabled={!item || !window.iTrash || trashBlocked != null}
              onClick={() => setConfirmOpen(true)}
            >
              <HugeiconsIcon icon={Delete02Icon} data-icon="inline-start" />
              Move to Trash
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent size="default">
          <AlertDialogHeader>
            <AlertDialogTitle>Move to Trash?</AlertDialogTitle>
            <AlertDialogDescription>
              {item
                ? `“${item.name}” (${formatBytes(item.sizeBytes)}) will go to the macOS Trash. You can restore it from Finder → Trash. System paths stay blocked.`
                : 'This item will go to the macOS Trash.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={trashing}>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={trashing || !item}
              onClick={() => {
                void handleMoveToTrash()
              }}
            >
              {trashing ? <Spinner /> : null}
              {trashing ? 'Moving…' : 'Move to Trash'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
