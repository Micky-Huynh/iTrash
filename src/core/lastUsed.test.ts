import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { computeLastUsedAt, maxTimestamp } from './lastUsed'

describe('lastUsed', () => {
  it('maxTimestamp ignores nulls', () => {
    assert.equal(maxTimestamp(null, 10, undefined, 5), 10)
    assert.equal(maxTimestamp(null, undefined), null)
  })

  it('computeLastUsedAt prefers newest activity', () => {
    assert.equal(
      computeLastUsedAt({
        lastAccessedAt: 100,
        lastModifiedAt: 200,
        childLastUsedAt: 250
      }),
      250
    )
  })
})
