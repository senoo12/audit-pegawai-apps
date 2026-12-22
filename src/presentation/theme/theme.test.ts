import { describe, expect, it } from 'vitest'
import { parseThemeMode, THEME_STORAGE_KEY } from './theme'

describe('theme helper', () => {
  it('menerima mode dark dan light secara valid', () => {
    expect(parseThemeMode('dark')).toBe('dark')
    expect(parseThemeMode('light')).toBe('light')
  })

  it('menolak nilai tema yang tidak dikenal', () => {
    expect(parseThemeMode(null)).toBeNull()
    expect(parseThemeMode(undefined)).toBeNull()
    expect(parseThemeMode('')).toBeNull()
    expect(parseThemeMode('system')).toBeNull()
  })

  it('memiliki kunci penyimpanan stabil', () => {
    expect(THEME_STORAGE_KEY).toBe('asdp.spi.theme')
  })
})
