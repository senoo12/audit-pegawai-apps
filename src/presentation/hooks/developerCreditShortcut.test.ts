import { describe, expect, it } from 'vitest'
import {
  advanceKeySequence,
  createInitialSequenceState,
  DEVELOPER_CREDIT_SEQUENCE,
  DEVELOPER_CREDIT_TIMEOUT_MS,
  isEditableTarget,
  normalizeShortcutKey,
} from './developerCreditShortcut'

function runKeys(keys: Array<string | { key: string; deltaMs?: number; shiftKey?: boolean; ctrlKey?: boolean }>) {
  let state = createInitialSequenceState()
  let now = 1000
  let matchedCount = 0

  for (const item of keys) {
    const entry = typeof item === 'string' ? { key: item } : item
    now += entry.deltaMs ?? 120
    const res = advanceKeySequence(state, { key: entry.key, ctrlKey: entry.ctrlKey }, now)
    state = res.state
    if (res.matched) matchedCount += 1
  }

  return { state, matchedCount }
}

describe('developerCreditShortcut', () => {
  it('memicu shortcut untuk urutan ArrowUp, ArrowRight, ArrowLeft, ArrowDown, s, p, i', () => {
    const result = runKeys([...DEVELOPER_CREDIT_SEQUENCE])
    expect(result.matchedCount).toBe(1)
    expect(result.state.buffer).toEqual([])
  })

  it('menerima huruf besar S P I maupun campuran dan mengabaikan tombol Shift', () => {
    const result = runKeys([
      'ArrowUp',
      'ArrowRight',
      'ArrowLeft',
      'ArrowDown',
      'Shift',
      'S',
      'P',
      'i',
    ])
    expect(result.matchedCount).toBe(1)
  })

  it('tetap cocok bila pengguna menekan awalan berulang atau salah sebelum urutan benar', () => {
    const result = runKeys([
      'ArrowDown',
      'ArrowUp',
      'ArrowUp',
      'ArrowRight',
      'ArrowLeft',
      'ArrowDown',
      's',
      'p',
      'i',
    ])
    expect(result.matchedCount).toBe(1)
  })

  it('tidak memicu bila urutan tombol salah', () => {
    const result = runKeys([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      's',
      'p',
      'i',
    ])
    expect(result.matchedCount).toBe(0)
  })

  it('mereset urutan bila jeda antar tombol melewati batas waktu', () => {
    const result = runKeys([
      { key: 'ArrowUp', deltaMs: 100 },
      { key: 'ArrowRight', deltaMs: 100 },
      { key: 'ArrowLeft', deltaMs: 100 },
      { key: 'ArrowDown', deltaMs: 100 },
      { key: 's', deltaMs: DEVELOPER_CREDIT_TIMEOUT_MS + 50 },
      { key: 'p', deltaMs: 100 },
      { key: 'i', deltaMs: 100 },
    ])
    expect(result.matchedCount).toBe(0)
  })

  it('mengabaikan event repeat dan kombinasi modifier Ctrl/Alt/Meta', () => {
    expect(normalizeShortcutKey({ key: 'ArrowUp', repeat: true })).toBeNull()
    expect(normalizeShortcutKey({ key: 's', ctrlKey: true })).toBeNull()
    expect(normalizeShortcutKey({ key: 'p', altKey: true })).toBeNull()
    expect(normalizeShortcutKey({ key: 'i', metaKey: true })).toBeNull()
    expect(normalizeShortcutKey({ key: 'Shift' })).toBeNull()
  })

  it('mendeteksi elemen editable agar tidak mengganggu saat mengetik', () => {
    expect(isEditableTarget({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true)
    expect(isEditableTarget({ tagName: 'textarea' } as unknown as EventTarget)).toBe(true)
    expect(isEditableTarget({ tagName: 'SELECT' } as unknown as EventTarget)).toBe(true)
    expect(isEditableTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)).toBe(true)
    expect(
      isEditableTarget({
        tagName: 'DIV',
        getAttribute: (name: string) => (name === 'role' ? 'textbox' : null),
      } as unknown as EventTarget),
    ).toBe(true)
    expect(isEditableTarget({ tagName: 'DIV', isContentEditable: false } as unknown as EventTarget)).toBe(false)
    expect(isEditableTarget(null)).toBe(false)
  })
})
