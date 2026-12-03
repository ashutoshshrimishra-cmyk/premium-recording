import { describe, expect, it } from 'vitest'
import { ShortcutSuspensionOwners } from '../src/main/shortcuts/suspensionOwners'

describe('ShortcutSuspensionOwners', () => {
  it('keeps shortcuts suspended until every renderer releases its ownership', () => {
    const owners = new ShortcutSuspensionOwners()
    expect(owners.suspended).toBe(false)
    expect(owners.set(10, true)).toBe(true)
    expect(owners.set(11, true)).toBe(false)
    expect(owners.set(10, false)).toBe(false)
    expect(owners.suspended).toBe(true)
    expect(owners.set(11, false)).toBe(true)
    expect(owners.suspended).toBe(false)
  })

  it('is idempotent for duplicate focus and blur events', () => {
    const owners = new ShortcutSuspensionOwners()
    expect(owners.set(10, true)).toBe(true)
    expect(owners.set(10, true)).toBe(false)
    expect(owners.set(10, false)).toBe(true)
    expect(owners.set(10, false)).toBe(false)
  })

  it('clears renderer ownership during shutdown', () => {
    const owners = new ShortcutSuspensionOwners()
    owners.set(10, true)
    owners.set(11, true)
    expect(owners.clear()).toBe(true)
    expect(owners.suspended).toBe(false)
    expect(owners.clear()).toBe(false)
  })
})
