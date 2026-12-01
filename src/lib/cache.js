const memoryCache = new Map()
const MAX_MEMORY_ENTRIES = 100

function setMemoryEntry(key, entry) {
  if (memoryCache.size >= MAX_MEMORY_ENTRIES && !memoryCache.has(key)) {
    const oldestKey = memoryCache.keys().next().value
    if (oldestKey !== undefined) memoryCache.delete(oldestKey)
  }
  memoryCache.set(key, entry)
}

export function readCache(key, maxAgeMs = 5 * 60 * 1000) {
  const now = Date.now()
  const memEntry = memoryCache.get(key)
  if (memEntry) {
    if (memEntry.timestamp && now - memEntry.timestamp <= maxAgeMs) {
      return memEntry.value
    }
  }

  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const cached = JSON.parse(raw)
    if (!cached?.timestamp || now - cached.timestamp > maxAgeMs) return null
    setMemoryEntry(key, cached)
    return cached.value
  } catch {
    return null
  }
}

export function writeCache(key, value) {
  const entry = { timestamp: Date.now(), value }
  setMemoryEntry(key, entry)
  try {
    localStorage.setItem(key, JSON.stringify(entry))
  } catch {
    // Ignore storage quota and privacy-mode failures.
  }
}

export function clearCache(key) {
  memoryCache.delete(key)
  try {
    localStorage.removeItem(key)
  } catch {
    // Ignore storage failures.
  }
}
