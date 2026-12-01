import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { DEFAULT_SUGGESTION_THRESHOLDS } from '../shared/types'
import { suggest } from './suggestionEngine'

const NOW = Date.parse('2026-04-01T12:00:00Z')
const DAY = 24 * 60 * 60 * 1000
const GB = 1024 ** 3

describe('suggest', () => {
  it('strongly suggests delete for ≥1GB stale items', () => {
    const result = suggest(
      {
        sizeBytes: 2 * GB,
        lastUsedAt: NOW - 45 * DAY,
        lastAccessedAt: NOW - 45 * DAY,
        lastModifiedAt: NOW - 45 * DAY,
        category: 'cache',
        isDeniedPath: false
      },
      NOW
    )
    assert.equal(result, 'stronglySuggestDelete')
  })

  it('marks smaller stale items as considerDelete', () => {
    const result = suggest(
      {
        sizeBytes: 200 * 1024 * 1024,
        lastUsedAt: NOW - 45 * DAY,
        lastAccessedAt: NOW - 45 * DAY,
        lastModifiedAt: NOW - 45 * DAY,
        category: 'cache',
        isDeniedPath: false
      },
      NOW
    )
    assert.equal(result, 'considerDelete')
  })

  it('marks large recently used items as keepFrequent', () => {
    const result = suggest(
      {
        sizeBytes: 500 * 1024 * 1024,
        lastUsedAt: NOW - 2 * DAY,
        lastAccessedAt: NOW - 2 * DAY,
        lastModifiedAt: NOW - 2 * DAY,
        category: 'application',
        isDeniedPath: false
      },
      NOW
    )
    assert.equal(result, 'keepFrequent')
  })

  it('never suggests delete for denied paths', () => {
    const result = suggest(
      {
        sizeBytes: 9 * GB,
        lastUsedAt: NOW - 400 * DAY,
        lastAccessedAt: NOW - 400 * DAY,
        lastModifiedAt: NOW - 400 * DAY,
        category: 'other',
        isDeniedPath: true
      },
      NOW
    )
    assert.equal(result, 'neutral')
  })

  it('respects adjustable thresholds', () => {
    const result = suggest(
      {
        sizeBytes: 600 * 1024 * 1024,
        lastUsedAt: NOW - 20 * DAY,
        lastAccessedAt: NOW - 20 * DAY,
        lastModifiedAt: NOW - 20 * DAY,
        category: 'cache',
        isDeniedPath: false
      },
      NOW,
      {
        ...DEFAULT_SUGGESTION_THRESHOLDS,
        staleDays: 14,
        strongSuggestMinBytes: 500 * 1024 * 1024
      }
    )
    assert.equal(result, 'stronglySuggestDelete')
  })

  it('prefers lastUsedAt over stale atime', () => {
    const result = suggest(
      {
        sizeBytes: 2 * GB,
        lastUsedAt: NOW - 1 * DAY,
        lastAccessedAt: NOW - 400 * DAY,
        lastModifiedAt: NOW - 400 * DAY,
        category: 'application',
        isDeniedPath: false
      },
      NOW
    )
    assert.equal(result, 'keepFrequent')
  })
})
