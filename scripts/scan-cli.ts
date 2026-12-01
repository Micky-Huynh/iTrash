#!/usr/bin/env npx tsx
/**
 * Headless scan runner — exercises core functionality without the Electron UI.
 *
 * Usage:
 *   npm run scan                 # hotspot scan (default)
 *   npm run scan -- --mode disk  # startup-disk roots
 *   npm run scan -- --limit 30
 *   npm run scan -- --min-mb 100
 *   npm run scan -- --stale-days 30 --strong-min-gb 1
 */
import { ScanOrchestrator, formatBytes } from '../src/core'
import {
  DEFAULT_SUGGESTION_THRESHOLDS,
  type ScanMode,
  type SuggestionThresholds
} from '../src/shared/types'

function parseArgs(argv: string[]): {
  mode: ScanMode
  limit: number
  minMb: number
  budgetSec: number
  thresholds: Partial<SuggestionThresholds>
} {
  let mode: ScanMode = 'hotspots'
  let limit = 40
  let minMb = 50
  let budgetSec = 180
  const thresholds: Partial<SuggestionThresholds> = {}

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--mode' && argv[i + 1]) {
      const value = argv[++i]!
      mode = value === 'disk' || value === 'startupDisk' ? 'startupDisk' : 'hotspots'
    } else if (arg === '--limit' && argv[i + 1]) {
      limit = Number(argv[++i])
    } else if (arg === '--min-mb' && argv[i + 1]) {
      minMb = Number(argv[++i])
    } else if (arg === '--budget-sec' && argv[i + 1]) {
      budgetSec = Number(argv[++i])
    } else if (arg === '--stale-days' && argv[i + 1]) {
      thresholds.staleDays = Number(argv[++i])
    } else if (arg === '--frequent-days' && argv[i + 1]) {
      thresholds.frequentDays = Number(argv[++i])
    } else if (arg === '--strong-min-gb' && argv[i + 1]) {
      thresholds.strongSuggestMinBytes = Number(argv[++i]) * 1024 ** 3
    } else if (arg === '--frequent-min-mb' && argv[i + 1]) {
      thresholds.frequentMinBytes = Number(argv[++i]) * 1024 * 1024
    } else if (arg === '--help' || arg === '-h') {
      console.log(`iTrash scan-cli

Options:
  --mode hotspots|disk     Scan mode (default: hotspots)
  --limit N                Max rows to print (default: 40)
  --min-mb N               Minimum size in MB (default: 50)
  --budget-sec N           Soft time budget (default: 180)

Suggestion thresholds (user-adjustable):
  --stale-days N           Unused days → consider/strong delete (default: ${DEFAULT_SUGGESTION_THRESHOLDS.staleDays})
  --frequent-days N        Recent-use window for keepFrequent (default: ${DEFAULT_SUGGESTION_THRESHOLDS.frequentDays})
  --strong-min-gb N        Min size (GiB) for stronglySuggestDelete when stale (default: 1)
  --frequent-min-mb N      Min size (MB) for keepFrequent when recent (default: 100)
`)
      process.exit(0)
    }
  }

  return { mode, limit, minMb, budgetSec, thresholds }
}

async function main(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2))
  const orchestrator = new ScanOrchestrator()

  console.log(`iTrash scan — the first smart trash can`)
  console.log(
    `mode=${opts.mode} min=${opts.minMb}MB limit=${opts.limit} budget=${opts.budgetSec}s`
  )
  console.log(
    `thresholds: stale≥${opts.thresholds.staleDays ?? DEFAULT_SUGGESTION_THRESHOLDS.staleDays}d` +
      ` strong≥${((opts.thresholds.strongSuggestMinBytes ?? DEFAULT_SUGGESTION_THRESHOLDS.strongSuggestMinBytes) / 1024 ** 3).toFixed(2)}GiB` +
      ` frequent≤${opts.thresholds.frequentDays ?? DEFAULT_SUGGESTION_THRESHOLDS.frequentDays}d`
  )
  console.log('Safety: analysis only — never deletes.\n')

  let lastLine = ''
  const snapshot = await orchestrator.run({
    mode: opts.mode,
    minSizeBytes: opts.minMb * 1024 * 1024,
    maxItems: Math.max(opts.limit, 100),
    timeBudgetMs: opts.budgetSec * 1000,
    thresholds: opts.thresholds,
    onProgress: (p) => {
      const line = `[${p.phase}] roots=${p.rootsCompleted}/${p.rootsTotal} seen=${p.entriesSeen} bytes=${formatBytes(p.bytesSeen)} path=${p.currentPath ?? '-'}`
      if (line !== lastLine) {
        process.stdout.write(`\r${line.slice(0, 120).padEnd(120)}`)
        lastLine = line
      }
    }
  })

  process.stdout.write('\n\n')
  console.log(
    `Done in ${((snapshot.finishedAt - snapshot.startedAt) / 1000).toFixed(1)}s | items=${snapshot.items.length} | truncated=${snapshot.truncated}`
  )
  if (snapshot.errors.length) {
    console.log(`Errors (showing up to 5 of ${snapshot.errors.length}):`)
    for (const err of snapshot.errors.slice(0, 5)) console.log(`  - ${err}`)
  }

  console.log('\nRanked results:')
  console.log(
    [
      'RANK'.padStart(4),
      'SIZE'.padStart(10),
      'SUGGEST'.padEnd(22),
      'CATEGORY'.padEnd(16),
      'HIDDEN',
      'PATH'
    ].join('  ')
  )

  snapshot.items.slice(0, opts.limit).forEach((item, index) => {
    const used = item.lastUsedAt
      ? new Date(item.lastUsedAt).toISOString().slice(0, 10)
      : 'unknown'
    console.log(
      [
        String(index + 1).padStart(4),
        formatBytes(item.sizeBytes).padStart(10),
        item.suggestion.padEnd(22),
        item.category.padEnd(16),
        item.isHiddenHotspot ? 'yes' : 'no ',
        item.path
      ].join('  ')
    )
    console.log(
      `      lastUsed=${used}  lastModified=${item.lastModifiedAt ? new Date(item.lastModifiedAt).toISOString().slice(0, 10) : 'unknown'}`
    )
  })
}

main().catch((err) => {
  console.error('\nScan failed:', err)
  process.exit(1)
})
