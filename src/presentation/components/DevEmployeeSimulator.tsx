import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AccountRecord } from '../../application/auth/AccountRepository'
import { filterSimulatedAccounts } from '../../application/auth/devImpersonation'
import { accountService } from '../../infrastructure/container'

interface DevEmployeeSimulatorProps {
  /** Pegawai yang sedang disimulasikan; null berarti memakai akun Microsoft asli. */
  activeAccount: AccountRecord | null
  /** Label akun asli untuk tombol kembali. */
  realUserLabel: string
  /** Dipanggil saat pengguna memilih pegawai simulasi (atau null untuk kembali ke akun asli). */
  onSelect: (account: AccountRecord | null) => void
}

function UserSwitchIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  )
}

/**
 * Tombol & popover Simulasi Pegawai khusus mode pengembangan (`import.meta.env.DEV`).
 * Memungkinkan pengujian peran dan Ketua Tim penugasan sebagai pegawai lain tanpa
 * mengganti akun Microsoft atau mengubah data Dataverse.
 */
export function DevEmployeeSimulator({
  activeAccount,
  realUserLabel,
  onSelect,
}: DevEmployeeSimulatorProps) {
  const [open, setOpen] = useState(false)
  const [accounts, setAccounts] = useState<AccountRecord[]>([])
  const [loaded, setLoaded] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const loadAccounts = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const list = await accountService.list()
      setAccounts(list)
      setLoaded(true)
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Gagal memuat daftar pegawai.')
    } finally {
      setLoading(false)
    }
  }, [])

  const toggleOpen = () => {
    const next = !open
    setOpen(next)
    if (next && !loading) {
      void loadAccounts()
    }
  }

  useEffect(() => {
    if (!open) return
    searchRef.current?.focus()
    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const filtered = useMemo(() => filterSimulatedAccounts(accounts, query), [accounts, query])

  if (!import.meta.env.DEV) return null

  const activeName = activeAccount?.employeeName?.trim() || activeAccount?.email || null

  const choose = (account: AccountRecord | null) => {
    onSelect(account)
    setOpen(false)
  }

  return (
    <div className="dev-sim" ref={rootRef}>
      <button
        type="button"
        className={`dev-sim__btn${activeAccount ? ' is-active' : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Simulasi Pegawai (khusus mode pengembangan)"
        onClick={toggleOpen}
      >
        <span className="dev-sim__tag">DEV</span>
        <UserSwitchIcon />
        <span className="dev-sim__label">
          {activeName ? activeName : 'Simulasi Pegawai'}
        </span>
      </button>

      {open && (
        <div className="dev-sim__popover" role="dialog" aria-label="Simulasi Pegawai (DEV)">
          <div className="dev-sim__head">
            <div>
              <strong>Simulasi Pegawai (DEV)</strong>
              <p>Ganti identitas pegawai sesi UI (termasuk ID Ketua Tim &amp; peran efektif). Hanya tersedia saat pengembangan.</p>
            </div>
            <button
              type="button"
              className="dev-sim__refresh"
              disabled={loading}
              onClick={() => void loadAccounts()}
              title="Muat ulang daftar pegawai"
            >
              {loading ? '…' : 'Muat ulang'}
            </button>
          </div>

          <input
            ref={searchRef}
            type="search"
            className="dev-sim__search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama, jabatan, peran, atau email…"
            aria-label="Cari pegawai untuk simulasi"
          />

          <button
            type="button"
            className={`dev-sim__item dev-sim__item--reset${!activeAccount ? ' is-selected' : ''}`}
            onClick={() => choose(null)}
          >
            <div className="dev-sim__item-top">
              <strong>Akun asli ({realUserLabel})</strong>
              {!activeAccount && <span className="dev-sim__pill">Aktif</span>}
            </div>
            <span className="dev-sim__item-meta">Kembali ke identitas Microsoft yang login</span>
          </button>

          {error && <div className="dev-sim__error" role="alert">{error}</div>}

          <div className="dev-sim__list" role="listbox" aria-label="Daftar pegawai">
            {loading && !loaded && (
              <p className="dev-sim__empty">Memuat daftar pegawai…</p>
            )}
            {!loading && filtered.length === 0 && (
              <p className="dev-sim__empty">
                {accounts.length === 0 ? 'Belum ada data pegawai.' : 'Tidak ada pegawai yang cocok.'}
              </p>
            )}
            {filtered.map((item) => {
              const isSelected = activeAccount?.id === item.id
              const nama = item.employeeName?.trim() || item.email || 'Tanpa nama'
              const roles = item.roleNames && item.roleNames.length > 0 ? item.roleNames.join(', ') : 'Tanpa peran'
              const metaParts = [item.jabatanNama, item.divisiNama].filter(Boolean).join(' · ')
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`dev-sim__item${isSelected ? ' is-selected' : ''}`}
                  onClick={() => choose(item)}
                >
                  <div className="dev-sim__item-top">
                    <strong>{nama}</strong>
                    {item.status !== 1 && <span className="dev-sim__pill dev-sim__pill--muted">Nonaktif</span>}
                    {isSelected && <span className="dev-sim__pill">Aktif</span>}
                  </div>
                  <span className="dev-sim__item-role">{roles}</span>
                  {(metaParts || item.email) && (
                    <span className="dev-sim__item-meta">
                      {[metaParts, item.email || '(tanpa email)'].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
