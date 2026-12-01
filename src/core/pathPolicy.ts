import { homedir } from 'node:os'
import { join, resolve, sep } from 'node:path'

/**
 * Owns allow/deny roots and SIP/system denylist.
 * Nothing else should invent scan boundaries.
 */
export class PathPolicy {
  readonly homeDir: string
  readonly startupRoot: string

  constructor(homeDir = homedir(), startupRoot = '/') {
    this.homeDir = resolve(homeDir)
    this.startupRoot = resolve(startupRoot)
  }

  /** Prefixes that must never be walked for delete suggestions / deep content. */
  denyPrefixes(): string[] {
    return [
      '/System',
      '/usr',
      '/bin',
      '/sbin',
      '/private/var/db',
      '/private/var/vm',
      '/private/preboot',
      '/dev',
      '/proc',
      '/Volumes', // other volumes out of MVP
      join(this.homeDir, 'Library', 'Keychains'),
      join(this.homeDir, '.Trash')
    ].map((p) => resolve(p))
  }

  /** Exact paths skipped even if under an allowed root. */
  denyExact(): Set<string> {
    return new Set(
      [
        '/etc',
        '/tmp',
        '/var',
        '/private',
        '/cores',
        join(this.homeDir, 'Library', 'Cookies')
      ].map((p) => resolve(p))
    )
  }

  /** High-value “hidden” storage roots prioritized in hotspot mode and classification. */
  hotspotRoots(): string[] {
    const h = this.homeDir
    // Order matters: Library / caches first so time budgets still yield useful results.
    return [
      join(h, 'Library', 'Caches'),
      join(h, 'Library', 'Application Support'),
      join(h, 'Library', 'Containers'),
      join(h, 'Library', 'Group Containers'),
      join(h, 'Library', 'Developer'),
      join(h, 'Library', 'Logs'),
      join(h, 'Library', 'Application Support', 'MobileSync', 'Backup'),
      join(h, '.npm'),
      join(h, '.cache'),
      join(h, '.docker'),
      join(h, 'Applications'),
      join(h, 'Documents'),
      join(h, 'Downloads'),
      join(h, 'Movies'),
      join(h, 'Music'),
      join(h, 'Pictures'),
      join(h, 'Desktop'),
      join(h, 'Projects'), // nested node_modules / build artifacts
      '/Applications',
      '/opt/homebrew',
      '/usr/local'
    ].map((p) => resolve(p))
  }

  /** Roots for a full startup-disk pass (user-visible areas). */
  startupDiskRoots(): string[] {
    const h = this.homeDir
    return [
      h,
      '/Applications',
      '/Library',
      '/opt',
      '/Users/Shared'
    ].map((p) => resolve(p))
  }

  rootsForMode(mode: 'hotspots' | 'startupDisk'): string[] {
    const roots = mode === 'hotspots' ? this.hotspotRoots() : this.startupDiskRoots()
    // Prefer unique existing-intent paths; existence checked at scan time
    return Array.from(new Set(roots)).filter(
      (root) => !this.isDenied(root) || this.isHotspotExceptionPublic(root)
    )
  }

  /**
   * /usr/local and /opt/homebrew are useful report targets even though /usr is denied.
   */
  isHotspotExceptionPublic(path: string): boolean {
    const p = resolve(path)
    return (
      p === resolve('/usr/local') ||
      p.startsWith(resolve('/usr/local') + sep) ||
      p === resolve('/opt/homebrew') ||
      p.startsWith(resolve('/opt/homebrew') + sep) ||
      p === resolve('/opt') ||
      p.startsWith(resolve('/opt') + sep)
    )
  }

  isDenied(path: string): boolean {
    const p = resolve(path)
    if (this.denyExact().has(p)) return true
    if (this.isHotspotExceptionPublic(p)) return false
    return this.denyPrefixes().some(
      (prefix) => p === prefix || p.startsWith(prefix + sep)
    )
  }

  /**
   * Top-level roots that may be scanned/reported but must never be moved to Trash.
   * Children under these roots can still be trashed when otherwise allowed.
   */
  trashDenyExact(): Set<string> {
    return new Set(
      [
        '/',
        this.homeDir,
        '/Applications',
        '/Library',
        '/Users',
        '/Users/Shared',
        '/opt',
        '/opt/homebrew',
        '/usr/local',
        join(this.homeDir, 'Library')
      ].map((p) => resolve(p))
    )
  }

  /**
   * Whether this path may be moved to Trash after explicit user confirmation.
   * Stricter than scan denylist: blocks system trees and whole top-level roots.
   */
  canTrash(path: string, extraProtected: string[] = []): boolean {
    return this.trashBlockedReason(path, extraProtected) == null
  }

  trashBlockedReason(path: string, extraProtected: string[] = []): string | null {
    if (!path || typeof path !== 'string') return 'Path is empty'
    if (!path.startsWith('/')) return 'Only absolute paths can be trashed'
    const p = resolve(path)

    if (this.trashDenyExact().has(p)) {
      return 'Cannot trash this top-level folder'
    }

    for (const protectedPath of extraProtected) {
      const abs = resolve(protectedPath)
      if (p === abs || p.startsWith(abs + sep)) {
        return 'Cannot trash iTrash itself'
      }
    }

    // Hotspot exceptions (/opt/homebrew children, /usr/local children) are OK.
    // Everything else that isDenied stays blocked.
    if (this.isDenied(p) && !this.isHotspotExceptionPublic(p)) {
      return 'System or protected path — trash blocked'
    }

    return null
  }

  /**
   * Directory names always measured as a single blob (not descended as ranked children).
   * Wired into the scanner via blob detection — never silently skipped.
   */
  skipDirNames(): Set<string> {
    return new Set([
      '.git',
      '.svn',
      '.hg',
      'node_modules',
      'Time Machine Backups',
      'Backups.backupdb',
      'Photo Library.photoslibrary'
    ])
  }

  isSameVolumeOnly(): boolean {
    return true
  }
}
