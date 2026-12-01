import { access } from 'node:fs/promises'
import { constants } from 'node:fs'
import { resolve } from 'node:path'
import { shell } from 'electron'
import type { TrashResult } from '../shared/types'
import type { PathPolicy } from './pathPolicy'

/**
 * Moves a path to the macOS Trash after PathPolicy approval.
 * Never permanent-deletes. Caller must have already confirmed with the user.
 */
export async function moveToTrash(
  targetPath: string,
  policy: PathPolicy,
  extraProtected: string[] = []
): Promise<TrashResult> {
  const absolute = resolve(targetPath)
  const blocked = policy.trashBlockedReason(absolute, extraProtected)
  if (blocked) {
    return { ok: false, path: absolute, reason: blocked }
  }

  try {
    await access(absolute, constants.F_OK)
  } catch {
    return { ok: false, path: absolute, reason: 'Path does not exist' }
  }

  try {
    await shell.trashItem(absolute)
    return { ok: true, path: absolute }
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err)
    return { ok: false, path: absolute, reason }
  }
}
