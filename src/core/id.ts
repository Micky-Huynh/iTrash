import { createHash } from 'node:crypto'

export function pathId(absolutePath: string): string {
  return createHash('sha1').update(absolutePath).digest('hex').slice(0, 16)
}
