import { useTheme } from '../theme/theme'
import './AppHeader.css'

/** Judul aplikasi di header; ubah di sini bila nama aplikasi berganti. */
export const APP_TITLE = 'SPI Audit Workspace'

function SunIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z" />
    </svg>
  )
}

interface AppHeaderProps {
  /** Pencarian hanya ditampilkan di halaman yang memakainya (Data Pegawai). */
  showSearch?: boolean
  searchValue?: string
  onSearchChange?: (value: string) => void
  searchPlaceholder?: string
  /** Nama tampilan pengguna aktif (atau pegawai simulasi di DEV). */
  activeUserLabel?: string
  /** Peran aktif yang mengikuti akun login / pegawai simulasi (read-only). */
  activeRoleLabel?: string
  /** Slot tombol/ikon notifikasi di sisi kanan header. */
  notifications?: React.ReactNode
  /** Slot alat bantu pengembangan (hanya diisi pada mode DEV). */
  devTools?: React.ReactNode
}

/**
 * Header global: judul aplikasi di kiri, pilihan tema, notifikasi,
 * alat DEV (saat pengembangan), dan indikator peran aktif (read-only) di kanan.
 */
export function AppHeader({
  showSearch = false,
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Cari…',
  activeUserLabel,
  activeRoleLabel,
  notifications,
  devTools,
}: AppHeaderProps) {
  const { theme, setTheme } = useTheme()

  return (
    <header className="app-header">
      <span className="app-header__title">{APP_TITLE}</span>

      <div className="app-header__right">
        {showSearch && onSearchChange && (
          <input
            type="search"
            className="app-header__search"
            placeholder={searchPlaceholder}
            value={searchValue}
            onChange={(event) => onSearchChange(event.target.value)}
            aria-label="Cari"
          />
        )}
        <div className="theme-switch" role="group" aria-label="Pilih tema tampilan">
          <button
            type="button"
            className={`theme-switch__btn${theme === 'light' ? ' is-active' : ''}`}
            aria-pressed={theme === 'light'}
            title="Tema terang (Light)"
            onClick={() => setTheme('light')}
          >
            <SunIcon />
            <span className="theme-switch__label">Terang</span>
          </button>
          <button
            type="button"
            className={`theme-switch__btn${theme === 'dark' ? ' is-active' : ''}`}
            aria-pressed={theme === 'dark'}
            title="Tema gelap (Dark)"
            onClick={() => setTheme('dark')}
          >
            <MoonIcon />
            <span className="theme-switch__label">Gelap</span>
          </button>
        </div>
        {notifications}
        {devTools}
        {(activeUserLabel || activeRoleLabel) && (
          <div className="app-header__identity" title={activeRoleLabel ? `Peran aktif: ${activeRoleLabel}` : undefined}>
            {activeUserLabel && <span className="app-header__user">{activeUserLabel}</span>}
            {activeRoleLabel && <span className="app-header__role-badge">{activeRoleLabel}</span>}
          </div>
        )}
      </div>
    </header>
  )
}
