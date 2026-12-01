const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const

/** Format byte count into a human-readable string (base 1024). */
export function formatBytes(bytes: number, digits = 1): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes === 0) return '0 B'
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), UNITS.length - 1)
  const value = bytes / 1024 ** exp
  const rounded = exp === 0 ? String(Math.round(value)) : value.toFixed(digits)
  return `${rounded} ${UNITS[exp]}`
}

export function daysSince(epochMs: number | null, now = Date.now()): number | null {
  if (epochMs == null || !Number.isFinite(epochMs) || epochMs <= 0) return null
  return Math.max(0, (now - epochMs) / (1000 * 60 * 60 * 24))
}
