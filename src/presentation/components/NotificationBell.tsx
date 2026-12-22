import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { hariIniJakarta } from '../../application/spi/berandaCalculator'
import {
  bacaNotifikasiDibaca,
  hitungNotifikasiPenugasan,
  langgananPenugasanBerubah,
  simpanNotifikasiDibaca,
  type NotifikasiKategori,
  type NotifikasiPenugasanItem,
} from '../../application/spi/penugasanNotifications'
import { berandaService, spiDataService } from '../../infrastructure/container'
import './NotificationBell.css'

interface NotificationBellProps {
  /** Hanya mulai memuat dari Dataverse setelah SDK/akses siap. */
  enabled: boolean
  userEmployeeId?: string
  userEmployeeName?: string
  userEmail: string | null
  userDisplayName: string
  userFullName: string | null
  canOpenPenugasan: boolean
  onOpenPenugasan: (penugasanId: string) => void
}

type FilterTab = 'semua' | NotifikasiKategori

const POLL_MS = 60_000

function BellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0v1a3 3 0 1 1-6 0v-1m6 0H9"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function RefreshIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M13.5 8a5.5 5.5 0 1 1-1.4-3.7M13.5 2.5v2.8h-2.8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function NotificationBell({
  enabled,
  userEmployeeId,
  userEmployeeName,
  userEmail,
  userDisplayName,
  userFullName,
  canOpenPenugasan,
  onOpenPenugasan,
}: NotificationBellProps) {
  const userKey = userEmail || userEmployeeId || userEmployeeName || userDisplayName || userFullName || 'default'
  const labelAkun = [userEmployeeName || userDisplayName || userFullName, userEmail].filter(Boolean).join(' · ')
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState<FilterTab>('semua')
  const [items, setItems] = useState<NotifikasiPenugasanItem[]>([])
  const [dibaca, setDibaca] = useState<Set<string>>(() => bacaNotifikasiDibaca(userKey))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<NotifikasiPenugasanItem | null>(null)

  const wrapRef = useRef<HTMLDivElement>(null)
  const sudahMuatAwalRef = useRef(false)
  const sidikSebelumnyaRef = useRef<Set<string>>(new Set())

  const ambilData = useCallback(async () => {
    const [penugasan, beranda, pegawai] = await Promise.all([
      spiDataService.listPenugasan(),
      berandaService.load().catch(() => null),
      spiDataService.listPegawaiOptions().catch(() => []),
    ])
    return hitungNotifikasiPenugasan({
      penugasan,
      penugasanBeranda: beranda?.penugasan ?? [],
      persetujuanBeranda: beranda?.persetujuan ?? [],
      pegawai,
      user: {
        employeeId: userEmployeeId,
        employeeName: userEmployeeName,
        email: userEmail,
        displayName: userDisplayName,
        fullName: userFullName,
      },
      hariIni: hariIniJakarta(),
    })
  }, [userDisplayName, userEmail, userEmployeeId, userEmployeeName, userFullName])

  const terapkanHasil = useCallback((baru: NotifikasiPenugasanItem[]) => {
    if (sudahMuatAwalRef.current) {
      const sudahDibaca = bacaNotifikasiDibaca(userKey)
      const notifikasiBaru = baru.find(
        (item) => !sidikSebelumnyaRef.current.has(item.fingerprint) && !sudahDibaca.has(item.fingerprint),
      )
      if (notifikasiBaru) setToast(notifikasiBaru)
    }
    sudahMuatAwalRef.current = true
    sidikSebelumnyaRef.current = new Set(baru.map((item) => item.fingerprint))
    setItems(baru)
  }, [userKey])

  const muat = useCallback(async (diam = false) => {
    if (!enabled) return
    if (!diam) setLoading(true)
    setError(null)
    try {
      const baru = await ambilData()
      terapkanHasil(baru)
    } catch (err) {
      if (!diam) setError(err instanceof Error ? err.message : 'Gagal memuat notifikasi penugasan.')
    } finally {
      if (!diam) setLoading(false)
    }
  }, [ambilData, enabled, terapkanHasil])

  useEffect(() => {
    if (!enabled) return
    let active = true
    const sinkron = async () => {
      try {
        const baru = await ambilData()
        if (active) {
          setError(null)
          terapkanHasil(baru)
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Gagal memuat notifikasi penugasan.')
        }
      }
    }
    void sinkron()
    const unsub = langgananPenugasanBerubah(() => {
      void sinkron()
    })
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void sinkron()
    }, POLL_MS)
    return () => {
      active = false
      unsub()
      window.clearInterval(interval)
    }
  }, [ambilData, enabled, terapkanHasil])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 8000)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const tandaiSatuDibaca = (fingerprint: string) => {
    setDibaca((prev) => {
      if (prev.has(fingerprint)) return prev
      const next = new Set(prev)
      next.add(fingerprint)
      simpanNotifikasiDibaca(userKey, next)
      return next
    })
  }

  const tandaiSemuaDibaca = () => {
    if (items.length === 0) return
    setDibaca((prev) => {
      const next = new Set(prev)
      for (const item of items) next.add(item.fingerprint)
      simpanNotifikasiDibaca(userKey, next)
      return next
    })
  }

  const jumlahTerlambat = useMemo(
    () => items.filter((item) => item.kategori === 'terlambat').length,
    [items],
  )
  const jumlahBerjalan = useMemo(
    () => items.filter((item) => item.kategori === 'berjalan').length,
    [items],
  )
  const belumDibaca = useMemo(
    () => items.filter((item) => !dibaca.has(item.fingerprint)),
    [items, dibaca],
  )
  const adaTerlambatBelumDibaca = belumDibaca.some((item) => item.kategori === 'terlambat')

  const tampil = useMemo(() => {
    if (filter === 'semua') return items
    return items.filter((item) => item.kategori === filter)
  }, [items, filter])

  const bukaPenugasan = (item: NotifikasiPenugasanItem) => {
    tandaiSatuDibaca(item.fingerprint)
    setOpen(false)
    setToast(null)
    if (canOpenPenugasan) onOpenPenugasan(item.penugasanId)
  }

  return (
    <>
      <div className="notif-wrap" ref={wrapRef}>
        <button
          type="button"
          className={`notif-bell${open ? ' is-open' : ''}${adaTerlambatBelumDibaca ? ' has-urgent' : ''}`}
          aria-label={
            belumDibaca.length > 0
              ? `Notifikasi penugasan (${belumDibaca.length} belum dibaca)`
              : 'Notifikasi penugasan'
          }
          aria-expanded={open}
          aria-haspopup="dialog"
          title="Notifikasi penugasan Anda"
          onClick={() => {
            const next = !open
            setOpen(next)
            if (next) void muat(false)
          }}
        >
          <BellIcon />
          {belumDibaca.length > 0 && (
            <span className={`notif-bell__badge${adaTerlambatBelumDibaca ? ' is-urgent' : ''}`}>
              {belumDibaca.length > 99 ? '99+' : belumDibaca.length}
            </span>
          )}
          {belumDibaca.length === 0 && jumlahTerlambat > 0 && (
            <span className="notif-bell__dot" aria-hidden="true" />
          )}
        </button>

        {open && (
          <div className="notif-panel" role="dialog" aria-label="Notifikasi penugasan Anda">
            <div className="notif-panel__head">
              <div>
                <h2 className="notif-panel__title">Notifikasi Penugasan</h2>
                <p className="notif-panel__sub">
                  {jumlahTerlambat > 0 ? `${jumlahTerlambat} deadline lewat` : 'Tidak ada yang lewat deadline'}
                  {' · '}
                  {jumlahBerjalan} dalam pengerjaan
                </p>
              </div>
              <div className="notif-panel__head-actions">
                <button
                  type="button"
                  className="notif-icon-btn"
                  disabled={loading}
                  aria-label="Muat ulang notifikasi"
                  title="Muat ulang"
                  onClick={() => void muat(false)}
                >
                  <RefreshIcon />
                </button>
                {belumDibaca.length > 0 && (
                  <button
                    type="button"
                    className="notif-text-btn"
                    onClick={tandaiSemuaDibaca}
                  >
                    Tandai dibaca
                  </button>
                )}
              </div>
            </div>

            <div className="notif-filters" role="tablist" aria-label="Filter notifikasi">
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'semua'}
                className={`notif-filter${filter === 'semua' ? ' is-active' : ''}`}
                onClick={() => setFilter('semua')}
              >
                Semua <span>{items.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'terlambat'}
                className={`notif-filter notif-filter--urgent${filter === 'terlambat' ? ' is-active' : ''}`}
                onClick={() => setFilter('terlambat')}
              >
                Deadline lewat <span>{jumlahTerlambat}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'berjalan'}
                className={`notif-filter${filter === 'berjalan' ? ' is-active' : ''}`}
                onClick={() => setFilter('berjalan')}
              >
                Pengerjaan <span>{jumlahBerjalan}</span>
              </button>
            </div>

            {error && <div className="notif-error" role="alert">{error}</div>}

            <div className="notif-list">
              {loading && items.length === 0 ? (
                <p className="notif-empty">Memuat notifikasi…</p>
              ) : tampil.length === 0 ? (
                <p className="notif-empty">
                  {items.length === 0
                    ? 'Tidak ada penugasan aktif atau melewati deadline untuk akun Anda saat ini.'
                    : 'Tidak ada notifikasi pada kategori ini.'}
                </p>
              ) : (
                tampil.map((item) => {
                  const unread = !dibaca.has(item.fingerprint)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`notif-item notif-item--${item.kategori}${unread ? ' is-unread' : ''}`}
                      onClick={() => bukaPenugasan(item)}
                    >
                      <div className="notif-item__top">
                        <span className={`notif-badge notif-badge--${item.kategori}`}>{item.badgeLabel}</span>
                        <span className="notif-item__role">{item.peranTim}</span>
                        {unread && <span className="notif-item__unread" aria-label="Belum dibaca" />}
                      </div>
                      <div className="notif-item__title">{item.judul}</div>
                      {item.auditee && <div className="notif-item__auditee">Auditee: {item.auditee}</div>}
                      <div className="notif-item__summary">{item.ringkasan}</div>
                      {item.detail && <div className="notif-item__detail">{item.detail}</div>}
                      {item.langkahTotal > 0 && (
                        <div className="notif-item__bar" aria-hidden="true">
                          <div className="notif-item__bar-fill" style={{ width: `${item.progres}%` }} />
                        </div>
                      )}
                    </button>
                  )
                })
              )}
            </div>

            <div className="notif-panel__foot">
              <div>Hanya menampilkan penugasan aktif &amp; lewat deadline yang ditugaskan kepada akun Anda.</div>
              {labelAkun && <div className="notif-panel__account">Akun aktif: {labelAkun}</div>}
            </div>
          </div>
        )}
      </div>

      {toast && (
        <div className={`notif-toast notif-toast--${toast.kategori}`} role="status" aria-live="polite">
          <div className="notif-toast__body">
            <div className="notif-toast__top">
              <span className={`notif-badge notif-badge--${toast.kategori}`}>{toast.badgeLabel}</span>
              <button
                type="button"
                className="notif-toast__close"
                aria-label="Tutup notifikasi"
                onClick={() => setToast(null)}
              >
                ×
              </button>
            </div>
            <strong>{toast.judul}</strong>
            <p>{toast.ringkasan}</p>
            {canOpenPenugasan && (
              <button type="button" className="notif-toast__open" onClick={() => bukaPenugasan(toast)}>
                Buka penugasan →
              </button>
            )}
          </div>
        </div>
      )}
    </>
  )
}
