import './AppHeader.css'

/** Judul aplikasi di header; ubah di sini bila nama aplikasi berganti. */
export const APP_TITLE = 'SPI Audit Workspace'

interface AppHeaderProps {
  /** Pencarian hanya ditampilkan di halaman yang memakainya (Data Pegawai). */
  showSearch?: boolean
  searchValue?: string
  onSearchChange?: (value: string) => void
  searchPlaceholder?: string
  roleOptions?: string[]
  roleValue?: string
  onRoleChange?: (value: string) => void
}

/**
 * Header global (mockup "component header"): judul aplikasi di kiri,
 * pemilih peran "Masuk sebagai" di kanan. Sama di semua halaman.
 */
export function AppHeader({
  showSearch = false,
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Cari…',
  roleOptions,
  roleValue,
  onRoleChange,
}: AppHeaderProps) {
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
        {roleOptions && roleOptions.length > 0 && onRoleChange && (
          <>
            <label className="app-header__label" htmlFor="app-header-role">Masuk sebagai</label>
            <select
              id="app-header-role"
              className="app-header__role-select"
              value={roleValue ?? ''}
              onChange={(event) => onRoleChange(event.target.value)}
            >
              {roleOptions.map((role) => (
                <option key={role} value={role}>{role}</option>
              ))}
            </select>
          </>
        )}
      </div>
    </header>
  )
}
