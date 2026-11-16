import { getInitials, type AuthUser } from '../../domain/auth/authTypes'
import './AppHeader.css'

/** Judul aplikasi di header; ubah di sini bila nama aplikasi berganti. */
export const APP_TITLE = 'SPI Audit Workspace'

interface AppHeaderProps {
  user: AuthUser
  /** Jejak halaman aktif, mis. ['Beranda', 'Admin', 'Kelola Akun']. */
  breadcrumbs: string[]
  searchValue: string
  onSearchChange: (value: string) => void
  searchPlaceholder?: string
  searchDisabled?: boolean
}

function LogoIcon() {
  return (
    <svg className="app-header__logo" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="4" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M8 12.5l2.5 2.5L16 9.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * Header global untuk semua halaman setelah login.
 * Inisial avatar dari Employee Name (Employee Account); fallback ke nama
 * dari context Power Apps. Email tidak ditampilkan.
 */
export function AppHeader({ user, breadcrumbs, searchValue, onSearchChange, searchPlaceholder, searchDisabled }: AppHeaderProps) {
  const name = user.employeeName || user.displayName
  const initials = getInitials(name)

  return (
    <header className="app-header">
      <div className="app-header__brand">
        <LogoIcon />
        <span className="app-header__title">{APP_TITLE}</span>
      </div>

      <nav className="app-header__crumbs" aria-label="Breadcrumb">
        <ol>
          {breadcrumbs.map((crumb, index) => (
            <li key={`${crumb}-${index}`} aria-current={index === breadcrumbs.length - 1 ? 'page' : undefined}>
              {crumb}
            </li>
          ))}
        </ol>
      </nav>

      <div className="app-header__right">
        <input
          type="search"
          className="app-header__search"
          placeholder={searchPlaceholder ?? 'Cari pegawai…'}
          value={searchValue}
          onChange={(event) => onSearchChange(event.target.value)}
          disabled={searchDisabled}
          aria-label="Cari"
        />
        <span className="app-header__role">{user.role}</span>
        <div className="app-header__avatar" role="img" title={`${name} · ${user.role}`} aria-label={`${name}, ${user.role}`}>
          {initials}
        </div>
      </div>
    </header>
  )
}
