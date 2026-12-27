const memory = new Map()

export function getCached(key, fallback = null) {
  if (memory.has(key)) return memory.get(key)
  try {
    const raw = localStorage.getItem(`crm_cache:${key}`)
    if (raw) {
      const parsed = JSON.parse(raw)
      memory.set(key, parsed)
      return parsed
    }
  } catch {
    // ignore storage errors
  }
  return fallback
}

export function setCached(key, value) {
  memory.set(key, value)
  try {
    localStorage.setItem(`crm_cache:${key}`, JSON.stringify(value))
  } catch {
    // ignore storage errors
  }
}

export function clearCache() {
  memory.clear()
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('crm_cache:'))
      .forEach((k) => localStorage.removeItem(k))
  } catch {
    // ignore storage errors
  }
}
