import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { formatBytes } from './format'

describe('formatBytes', () => {
  it('formats common magnitudes', () => {
    assert.equal(formatBytes(0), '0 B')
    assert.equal(formatBytes(512), '512 B')
    assert.equal(formatBytes(1024), '1.0 KB')
    assert.equal(formatBytes(1024 ** 3), '1.0 GB')
  })
})
