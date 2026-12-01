import { basename } from 'node:path'
import type { StorageCategory } from '../shared/types'

export interface ClassifiedMeta {
  category: StorageCategory
  isHiddenHotspot: boolean
}

/**
 * Assigns category + hotspot flag from path shape only.
 * Does not touch the filesystem.
 */
export function classifyPath(path: string, homeDir: string): ClassifiedMeta {
  const p = path
  const name = basename(p)
  const lower = p.toLowerCase()

  const isHiddenHotspot =
    lower.includes('/library/caches') ||
    lower.includes('/library/containers') ||
    lower.includes('/library/group containers') ||
    lower.includes('/library/developer') ||
    lower.includes('/.npm') ||
    lower.includes('/.cache') ||
    lower.includes('/.docker') ||
    lower.includes('/mobilesync/backup') ||
    lower.includes('/application support/google/chrome') ||
    lower.includes('/application support/bravesoftware') ||
    lower.includes('/application support/firefox') ||
    lower.includes('/application support/arc/') ||
    lower.includes('/application support/microsoft/teams') ||
    lower.includes('/application support/slack') ||
    lower.includes('/application support/discord') ||
    lower.includes('/application support/spotify') ||
    lower.includes('/application support/cursor') ||
    lower.includes('/application support/code') ||
    name === 'node_modules' ||
    name.endsWith('.docker.raw') ||
    name === 'docker.raw' ||
    lower.includes('deriveddata') ||
    lower.includes('coresimulator')

  if (
    name.endsWith('.app') ||
    p.startsWith('/Applications') ||
    p.startsWith(`${homeDir}/Applications`)
  ) {
    return { category: 'application', isHiddenHotspot }
  }

  if (
    lower.includes('/library/caches') ||
    lower.includes('/.cache') ||
    lower.includes('/cache/') ||
    name.toLowerCase().includes('cache')
  ) {
    return { category: 'cache', isHiddenHotspot: true }
  }

  if (
    lower.includes('/application support/google/chrome') ||
    lower.includes('/application support/bravesoftware') ||
    lower.includes('/application support/firefox') ||
    lower.includes('/application support/arc/') ||
    lower.includes('/application support/microsoft/teams') ||
    lower.includes('/application support/slack') ||
    lower.includes('/application support/discord') ||
    lower.includes('/application support/spotify') ||
    lower.includes('/application support/cursor') ||
    lower.includes('/application support/code') ||
    lower.includes('/application support/notion')
  ) {
    // Browser/app data profiles — large, often “hidden” from System Settings.
    return { category: 'container', isHiddenHotspot: true }
  }

  if (lower.includes('/library/containers') || lower.includes('/group containers')) {
    return { category: 'container', isHiddenHotspot: true }
  }

  if (
    lower.includes('/library/developer') ||
    lower.includes('deriveddata') ||
    lower.includes('coresimulator') ||
    lower.includes('/.cargo') ||
    lower.includes('/.rustup')
  ) {
    return { category: 'developer', isHiddenHotspot: true }
  }

  if (
    name === 'node_modules' ||
    lower.includes('/.npm') ||
    lower.includes('/caches/homebrew') ||
    lower.includes('/.pnpm-store') ||
    lower.includes('/.yarn') ||
    lower.includes('/opt/homebrew') ||
    lower.includes('/usr/local/cellar')
  ) {
    return { category: 'packageManager', isHiddenHotspot: true }
  }

  if (
    lower.includes('/.docker') ||
    lower.includes('com.docker.docker') ||
    name.toLowerCase().includes('docker.raw') ||
    lower.includes('/utm/') ||
    name.endsWith('.vmdk') ||
    name.endsWith('.qcow2')
  ) {
    return { category: 'virtualization', isHiddenHotspot: true }
  }

  if (
    /\.(mov|mp4|mkv|avi|m4v|mp3|wav|flac|aac|jpg|jpeg|png|heic|raw|dng)$/i.test(name) ||
    name.endsWith('.photoslibrary') ||
    p.startsWith(`${homeDir}/Movies`) ||
    p.startsWith(`${homeDir}/Music`) ||
    p.startsWith(`${homeDir}/Pictures`)
  ) {
    return { category: 'media', isHiddenHotspot }
  }

  if (
    p.startsWith(`${homeDir}/Documents`) ||
    p.startsWith(`${homeDir}/Desktop`) ||
    p.startsWith(`${homeDir}/Downloads`) ||
    /\.(pdf|doc|docx|xls|xlsx|ppt|pptx|txt|md|pages|numbers|key)$/i.test(name)
  ) {
    return { category: 'document', isHiddenHotspot }
  }

  return { category: 'other', isHiddenHotspot }
}
