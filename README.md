# iTrash

**The first smart trash can.**

Mac desktop disk analyzer (Electron + React). Finds large and “hidden” storage, ranks by size/recency, and **suggests** cleanup. **Never auto-deletes.**

## Status

- Core pipeline implemented: `PathPolicy` → scan → classify → rank → suggest
- Headless CLI for verification: `npm run scan`
- Minimal MVP UI (shadcn/mira): scan controls, progress, ranked table, filters, detail sheet, Reveal in Finder, **Move to Trash** (confirm first)
- User-adjustable thresholds in UI + CLI (`stale days`, `strong min GiB`)

## Setup

```bash
cd ~/Projects/iTrash
npm run setup
# or just:
npm install
```

`postinstall`, `predev`, and `prebuild` all run `scripts/ensure-tooling.mjs`. That script repairs a half-installed Electron (common with npm 12+): missing `path.txt`, stub binary without `Electron Framework.framework`, or skipped postinstall.

### Electron install (the crash you hit)

A broken Electron install looks like: app opens then dies, or never opens, with `Electron Framework.framework` / DYLD errors. On Apple Silicon you still want the **darwin-arm64** build; “no discrete GPU” is unrelated — Chromium still starts a GPU helper, which we disable in `src/main/index.ts`.

**Normal path (preferred):**

```bash
cd ~/Projects/iTrash
npm run setup
npm run dev
```

**If Electron breaks after `npm install` / dependency updates:**

```bash
npm run fix:electron
# same as:
npm run ensure-tooling
npm run dev
```

**Nuclear reset (Terminal, not Cursor sandbox):**

```bash
rm -rf node_modules/electron
npm install-scripts approve --no-allow-scripts-pin electron esbuild
npm install electron@35.7.5 --save-dev
npm run ensure-tooling
npm run dev
```

### Install scripts (npm 12+)

This repo keeps **unpinned** approvals in `package.json`:

```json
"allowScripts": {
  "electron": true,
  "esbuild": true
}
```

Even with that, Electron’s own installer can exit early on a stub binary. `ensure-tooling` checks Frameworks and re-extracts/downloads when incomplete.

### Cursor / agent note

`npm warn Unknown env config "devdir"` can appear inside Cursor’s sandbox. It is harmless and unrelated to iTrash. Use a normal Terminal for day-to-day `npm` if the warning is noisy.

## Headless scan (functionality)

```bash
npm run scan
npm run scan -- --mode disk --min-mb 100 --limit 50
```

Options:

| Flag | Meaning |
|---|---|
| `--mode hotspots\|disk` | Hotspot roots (default) or startup-disk user-visible roots |
| `--min-mb N` | Minimum size to keep (default 50) |
| `--limit N` | Rows to print (default 40) |
| `--budget-sec N` | Soft time budget (default 180) |
| `--stale-days N` | Unused days before consider/strong delete (default 30) |
| `--frequent-days N` | Recent-use window for keepFrequent (default 7) |
| `--strong-min-gb N` | Min GiB for `stronglySuggestDelete` when stale (default 1) |
| `--frequent-min-mb N` | Min MB for keepFrequent when recent (default 100) |

Example — stricter cleanup hints:

```bash
npm run scan -- --stale-days 14 --strong-min-gb 0.5
```

macOS may require **Full Disk Access** for Terminal/Electron to see some Library paths.

## Dev app (MVP UI)

```bash
npm run dev
```

In the window: pick Hotspots or Startup disk → Start scan → scroll the ranked list (loads more as you go) → click a row for detail, or tap **Select** for Photos-style multi-select (selection sticks while you scroll) → **Move to Trash** (confirm). Threshold fields feed the suggestion engine for that run.

Grant **Full Disk Access** to Electron / iTrash when Library paths look incomplete.

## Safety model

- Never auto-deletes. Scan pipeline does not call trash APIs.
- **Move to Trash** is optional: confirm dialog → `shell.trashItem` (macOS Trash, recoverable)
- System paths (`/System`, `/usr`, …), top-level roots (`/Applications`, `~/Library`, home), Keychains, and the iTrash app itself are blocked
- Stale (≥30 days, adjustable) → `considerDelete`
- Stale **and** ≥1 GiB (adjustable) → `stronglySuggestDelete`
- Large + recent (≤7 days, adjustable) → `keepFrequent`
- “Last used” = max of mtime / child activity / atime (APFS atime alone is unreliable)

## Layout

- `src/core/` — scan engine (Node-safe, CLI + Electron main)
- `src/shared/` — shared types
- `src/main/` / `src/preload/` / `src/renderer/` — Electron shell
- `scripts/scan-cli.ts` — headless runner
- `scripts/ensure-tooling.mjs` — verifies electron/esbuild binaries after install
