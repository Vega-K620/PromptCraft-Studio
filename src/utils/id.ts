let fallbackCounter = 0

/**
 * Generates a compact unique identifier for client-side tokens and entities.
 */
export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`
  }
  fallbackCounter += 1
  return `${prefix}_${Date.now().toString(36)}_${fallbackCounter}`
}
