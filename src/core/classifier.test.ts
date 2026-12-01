import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { classifyPath } from './classifier'

describe('classifyPath', () => {
  const home = '/Users/testuser'

  it('detects caches as hidden hotspots', () => {
    const meta = classifyPath(`${home}/Library/Caches/com.docker.docker`, home)
    assert.equal(meta.category, 'cache')
    assert.equal(meta.isHiddenHotspot, true)
  })

  it('detects node_modules as packageManager', () => {
    const meta = classifyPath(`${home}/Projects/app/node_modules`, home)
    assert.equal(meta.category, 'packageManager')
    assert.equal(meta.isHiddenHotspot, true)
  })

  it('detects applications', () => {
    const meta = classifyPath('/Applications/Slack.app', home)
    assert.equal(meta.category, 'application')
  })

  it('flags browser app-support as hidden containers', () => {
    const meta = classifyPath(
      `${home}/Library/Application Support/Google/Chrome/Default`,
      home
    )
    assert.equal(meta.category, 'container')
    assert.equal(meta.isHiddenHotspot, true)
  })
})
