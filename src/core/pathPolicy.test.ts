import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { PathPolicy } from './pathPolicy'

describe('PathPolicy', () => {
  const policy = new PathPolicy('/Users/testuser')

  it('denies system prefixes', () => {
    assert.equal(policy.isDenied('/System/Library'), true)
    assert.equal(policy.isDenied('/usr/bin'), true)
    assert.equal(policy.isDenied('/Users/testuser/Library/Keychains'), true)
  })

  it('allows home and Applications', () => {
    assert.equal(policy.isDenied('/Users/testuser/Documents'), false)
    assert.equal(policy.isDenied('/Applications/Safari.app'), false)
  })

  it('allows homebrew / opt exceptions', () => {
    assert.equal(policy.isDenied('/opt/homebrew/Cellar'), false)
    assert.equal(policy.isDenied('/usr/local/Cellar'), false)
  })

  it('returns hotspot roots under home', () => {
    const roots = policy.rootsForMode('hotspots')
    assert.ok(roots.some((r) => r.endsWith('/Library/Caches')))
    assert.ok(roots.some((r) => r === '/Applications' || r.endsWith('/Applications')))
    assert.ok(roots.some((r) => r.endsWith('/Projects')))
  })

  it('blocks trash for system trees and top-level roots', () => {
    assert.equal(policy.canTrash('/System/Library'), false)
    assert.equal(policy.canTrash('/usr/bin'), false)
    assert.equal(policy.canTrash('/Applications'), false)
    assert.equal(policy.canTrash('/Users/testuser'), false)
    assert.equal(policy.canTrash('/Users/testuser/Library'), false)
    assert.equal(policy.canTrash('/Users/testuser/Library/Keychains'), false)
  })

  it('allows trash for apps, documents, and hotspot children after confirm', () => {
    assert.equal(policy.canTrash('/Applications/Slack.app'), true)
    assert.equal(policy.canTrash('/Users/testuser/Documents/old.zip'), true)
    assert.equal(policy.canTrash('/Users/testuser/Desktop'), true)
    assert.equal(
      policy.canTrash('/Users/testuser/Library/Caches/com.example.big'),
      true
    )
    assert.equal(policy.canTrash('/opt/homebrew/Cellar/foo'), true)
  })

  it('blocks trash for the running app paths', () => {
    assert.equal(
      policy.canTrash('/Users/testuser/Library/Application Support/itrash', [
        '/Users/testuser/Library/Application Support/itrash'
      ]),
      false
    )
  })
})
