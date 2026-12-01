import { useEffect, useMemo, useRef, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Tick02Icon } from '@hugeicons/core-free-icons'
import type { StorageItem } from '@shared/types'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { formatBytes, formatDate } from '@/lib/format'
import {
  suggestionBadgeVariant,
  suggestionLabel
} from '@/lib/suggestions'

const PAGE_SIZE = 40

interface ItemTableProps {
  items: StorageItem[]
  selectedIds: ReadonlySet<string>
  selecting: boolean
  onToggleSelect: (item: StorageItem) => void
  onOpenItem: (item: StorageItem) => void
}

export function ItemTable({
  items,
  selectedIds,
  selecting,
  onToggleSelect,
  onOpenItem
}: ItemTableProps): React.JSX.Element {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const scrollerRef = useRef<HTMLDivElement | null>(null)

  // Reset window when the filtered list identity changes (new scan / filters).
  const itemsKey = useMemo(
    () => `${items.length}:${items[0]?.id ?? ''}:${items[items.length - 1]?.id ?? ''}`,
    [items]
  )

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
    if (scrollerRef.current) scrollerRef.current.scrollTop = 0
  }, [itemsKey])

  useEffect(() => {
    const root = scrollerRef.current
    const sentinel = sentinelRef.current
    if (!root || !sentinel) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        setVisibleCount((count) =>
          count >= items.length ? count : Math.min(items.length, count + PAGE_SIZE)
        )
      },
      { root, rootMargin: '240px', threshold: 0 }
    )

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [items.length, itemsKey])

  const visibleItems = items.slice(0, visibleCount)
  const hasMore = visibleCount < items.length

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border">
      <div className="grid grid-cols-[auto_5.5rem_8.5rem_6.5rem_6.5rem_minmax(0,1fr)] gap-2 border-b bg-muted/40 px-3 py-2 text-[0.7rem] font-medium tracking-wide text-muted-foreground uppercase">
        <span className="w-7" aria-hidden />
        <span>Size</span>
        <span>Suggestion</span>
        <span>Category</span>
        <span>Last used</span>
        <span>Path</span>
      </div>

      <div ref={scrollerRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {visibleItems.map((item) => {
          const selected = selectedIds.has(item.id)
          return (
            <button
              key={item.id}
              type="button"
              className={cn(
                'grid w-full grid-cols-[auto_5.5rem_8.5rem_6.5rem_6.5rem_minmax(0,1fr)] items-center gap-2 border-b px-3 py-2.5 text-left transition-colors last:border-b-0',
                'hover:bg-muted/50 focus-visible:bg-muted/60 focus-visible:outline-none',
                selected && 'bg-primary/5'
              )}
              onClick={() => {
                if (selecting) onToggleSelect(item)
                else onOpenItem(item)
              }}
            >
              <span
                className={cn(
                  'flex size-7 items-center justify-center rounded-full border transition-colors',
                  selecting
                    ? selected
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-muted-foreground/40 bg-background'
                    : 'border-transparent'
                )}
                aria-hidden={!selecting}
              >
                {selecting ? (
                  selected ? (
                    <HugeiconsIcon icon={Tick02Icon} className="size-3.5" />
                  ) : (
                    <span className="size-2 rounded-full bg-transparent" />
                  )
                ) : null}
              </span>

              <span className="font-mono text-xs">{formatBytes(item.sizeBytes)}</span>

              <span>
                <Badge variant={suggestionBadgeVariant(item.suggestion)}>
                  {suggestionLabel(item.suggestion)}
                </Badge>
              </span>

              <span className="truncate text-xs text-muted-foreground">
                {item.category}
                {item.isHiddenHotspot ? ' · hidden' : ''}
              </span>

              <span className="truncate text-xs text-muted-foreground">
                {formatDate(item.lastUsedAt)}
              </span>

              <span className="truncate font-mono text-xs" title={item.path}>
                {item.path}
              </span>
            </button>
          )
        })}

        <div ref={sentinelRef} className="h-8 w-full" aria-hidden />

        <div className="px-3 py-3 text-center text-xs text-muted-foreground">
          {hasMore
            ? `Showing ${visibleItems.length} of ${items.length} — scroll for more`
            : items.length === 0
              ? null
              : `${items.length} items`}
        </div>
      </div>
    </div>
  )
}
