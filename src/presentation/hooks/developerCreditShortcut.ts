export const DEVELOPER_CREDIT_SEQUENCE = [
  'ArrowUp',
  'ArrowRight',
  'ArrowLeft',
  'ArrowDown',
  's',
  'p',
  'i',
] as const

export const DEVELOPER_CREDIT_TIMEOUT_MS = 4000

const MODIFIER_ONLY_KEYS = new Set([
  'Shift',
  'Control',
  'Alt',
  'Meta',
  'CapsLock',
  'AltGraph',
])

export interface ShortcutKeyInput {
  key: string
  ctrlKey?: boolean
  altKey?: boolean
  metaKey?: boolean
  repeat?: boolean
}

export interface SequenceTrackerState {
  buffer: readonly string[]
  lastTimestamp: number
}

export interface SequenceStepResult {
  state: SequenceTrackerState
  matched: boolean
}

export function createInitialSequenceState(): SequenceTrackerState {
  return { buffer: [], lastTimestamp: 0 }
}

/**
 * Normalisasi tombol keyboard untuk pencocokan urutan shortcut.
 * Mengembalikan null bila event harus diabaikan (modifier, repeat, atau kombinasi Ctrl/Alt/Meta).
 */
export function normalizeShortcutKey(input: ShortcutKeyInput): string | null {
  if (input.repeat) return null
  if (input.ctrlKey || input.altKey || input.metaKey) return null
  if (!input.key || MODIFIER_ONLY_KEYS.has(input.key)) return null
  return input.key.length === 1 ? input.key.toLowerCase() : input.key
}

/**
 * Cek apakah elemen target sedang menerima input teks agar mengetik di formulir
 * atau editor dokumen tidak memicu shortcut.
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false
  const element = target as {
    tagName?: unknown
    isContentEditable?: unknown
    getAttribute?: (name: string) => string | null
    closest?: (selector: string) => unknown
  }

  if (element.isContentEditable === true) return true

  const tagName = typeof element.tagName === 'string' ? element.tagName.toUpperCase() : ''
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true
  }

  if (typeof element.getAttribute === 'function') {
    const contentEditable = element.getAttribute('contenteditable')
    if (contentEditable === '' || contentEditable === 'true' || contentEditable === 'plaintext-only') {
      return true
    }
    const role = element.getAttribute('role')
    if (role === 'textbox' || role === 'searchbox' || role === 'combobox') {
      return true
    }
  }

  if (typeof element.closest === 'function') {
    if (element.closest('[contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"]')) {
      return true
    }
  }

  return false
}

/**
 * Memproses satu tombol masuk ke dalam buffer geser (sliding window) sepanjang
 * urutan target. Mengembalikan matched = true saat 7 tombol terakhir cocok persis.
 */
export function advanceKeySequence(
  current: SequenceTrackerState,
  input: ShortcutKeyInput,
  now: number,
  sequence: readonly string[] = DEVELOPER_CREDIT_SEQUENCE,
  timeoutMs: number = DEVELOPER_CREDIT_TIMEOUT_MS,
): SequenceStepResult {
  const normalized = normalizeShortcutKey(input)
  if (normalized === null) {
    return { state: current, matched: false }
  }

  const isExpired = current.lastTimestamp > 0 && now - current.lastTimestamp > timeoutMs
  const baseBuffer = isExpired ? [] : current.buffer
  const nextBuffer = [...baseBuffer, normalized].slice(-sequence.length)

  const matched =
    nextBuffer.length === sequence.length &&
    sequence.every((expected, index) => nextBuffer[index] === expected)

  if (matched) {
    return {
      state: createInitialSequenceState(),
      matched: true,
    }
  }

  return {
    state: {
      buffer: nextBuffer,
      lastTimestamp: now,
    },
    matched: false,
  }
}
