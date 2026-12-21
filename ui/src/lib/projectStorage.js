// Move stored preferences to the project name without losing an existing browser's values.
export function readProjectStorage(storage, key, legacyKey) {
  const current = storage.getItem(key);
  if (current !== null) return current;
  const previous = storage.getItem(legacyKey);
  if (previous !== null) {
    try {
      storage.setItem(key, previous);
      storage.removeItem(legacyKey);
    } catch {
      // Continue using the value even if the browser refuses a migration write.
    }
  }
  return previous;
}
