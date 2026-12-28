const store = new Map();

export function getCached(key, fallback = undefined) {
  return store.has(key) ? store.get(key) : fallback;
}

export function setCached(key, value) {
  store.set(key, value);
}

export function clearCache() {
  store.clear();
}
