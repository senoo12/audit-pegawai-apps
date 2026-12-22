import { useCallback, useEffect, useState } from 'react'

export type ThemeMode = 'dark' | 'light'

export const THEME_STORAGE_KEY = 'asdp.spi.theme'
const THEME_CHANGE_EVENT = 'asdp-spi-theme-change'

export function parseThemeMode(value: string | null | undefined): ThemeMode | null {
  if (value === 'light' || value === 'dark') return value
  return null
}

/** Baca preferensi tema yang tersimpan di browser; bawaan tetap 'dark'. */
export function getSavedTheme(): ThemeMode {
  try {
    const saved = parseThemeMode(window.localStorage.getItem(THEME_STORAGE_KEY))
    if (saved) return saved
  } catch {
    // Beberapa host iframe/sandbox membatasi akses localStorage.
  }
  return 'dark'
}

/** Terapkan tema ke elemen root dokumen dan simpan preferensi pengguna. */
export function applyTheme(theme: ThemeMode, persist = true): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
  }
  if (persist) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // Abaikan jika penyimpanan lokal tidak tersedia.
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<ThemeMode>(THEME_CHANGE_EVENT, { detail: theme }))
  }
}

/** Inisialisasi tema sedini mungkin sebelum React mount agar tidak berkedip. */
export function initTheme(): ThemeMode {
  const initial = getSavedTheme()
  applyTheme(initial, false)
  return initial
}

/** Hook React untuk membaca dan mengubah tema aplikasi secara sinkron antar komponen. */
export function useTheme() {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof document !== 'undefined') {
      const current = parseThemeMode(document.documentElement.dataset.theme)
      if (current) return current
    }
    return getSavedTheme()
  })

  useEffect(() => {
    const onCustom = (event: Event) => {
      const next = parseThemeMode((event as CustomEvent<ThemeMode>).detail)
      if (next) setThemeState(next)
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) return
      const next = parseThemeMode(event.newValue) ?? 'dark'
      setThemeState(next)
      applyTheme(next, false)
    }
    window.addEventListener(THEME_CHANGE_EVENT, onCustom)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, onCustom)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next)
    applyTheme(next, true)
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark')
  }, [theme, setTheme])

  return { theme, setTheme, toggleTheme }
}
