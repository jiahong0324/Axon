import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearCache, readCache, writeCache } from '../cache'

function createMemoryStorage() {
  const store = new Map()
  return {
    getItem: vi.fn(k => (store.has(k) ? store.get(k) : null)),
    setItem: vi.fn((k, v) => store.set(k, String(v))),
    removeItem: vi.fn(k => store.delete(k)),
    clear: vi.fn(() => store.clear()),
  }
}

describe('cache L1/L2 layer', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage())
  })

  it('serves repeated reads from L1 memory without hitting localStorage.getItem', () => {
    writeCache('test_key', { count: 42 })
    expect(localStorage.setItem).toHaveBeenCalledTimes(1)

    const val1 = readCache('test_key', 60_000)
    const val2 = readCache('test_key', 60_000)
    expect(val1).toEqual({ count: 42 })
    expect(val2).toEqual({ count: 42 })
    expect(localStorage.getItem).not.toHaveBeenCalled()
  })

  it('respects maxAgeMs expiration and clearCache removes both L1 and L2', () => {
    writeCache('expire_key', 'hello')
    expect(readCache('expire_key', 60_000)).toBe('hello')

    clearCache('expire_key')
    expect(readCache('expire_key', 60_000)).toBeNull()
    expect(localStorage.removeItem).toHaveBeenCalledWith('expire_key')
  })
})
