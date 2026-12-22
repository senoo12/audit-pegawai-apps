import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Asdp_spi_penugasansasdp_spi_jenis as JENIS_PENUGASAN,
  Asdp_spi_penugasansasdp_spi_status_persetujuan as STATUS_PERSETUJUAN,
} from '../../generated/models/Asdp_spi_penugasansModel'
import {
  formatTanggalIndonesia,
  hariIniJakarta,
  statusPenugasan,
} from '../../application/spi/berandaCalculator'
import { WARNA_STATUS, type BerandaData, type StatusInfo } from '../../application/spi/berandaTypes'
import type { PenugasanRecord, PersetujuanRingkas } from '../../application/spi/spiTypes'
import {
  availableTimelineYears,
  buildMonthWeekSegments,
  buildYearCalendar,
  computeYearBarPosition,
  countItemsByYear,
  HARI_MINGGU_MINI_ID,
  HARI_MINGGU_SINGKAT_ID,
  itemsInYear,
  itemsOnDate,
  NAMA_BULAN_ID,
  NAMA_BULAN_SINGKAT_ID,
  pickInitialYear,
  todayPositionInYear,
  toneKeyForItem,
  toTimelineItem,
  type CalendarDayCell,
  type TimelineColorMode,
  type TimelinePenugasanItem,
  type TimelineToneKey,
} from '../../application/spi/timelinePenugasan'
import { berandaService, spiDataService } from '../../infrastructure/container'
import './SpiPages.css'
import './RenstraTahunanPage.css'
import './AuditUniversePage.css'
import './PenugasanPage.css'
import './TimelinePenugasanPage.css'

interface TimelinePenugasanPageProps {
  /** Membuka detail penugasan langsung di halaman Penugasan. */
  onBukaPenugasan?: (penugasanId: string) => void
}

type ViewMode = 'tahun' | 'timeline' | 'bulan'

const STATUS_TEREALISASI: StatusInfo = { kind: 'terealisasi', label: 'Terealisasi', tone: 'hijau' }

const JENIS_BADGE: Record<number, string> = {
  10: 'pn-jenis--assurance',
  20: 'pn-jenis--advisory',
  30: 'pn-jenis--investigatif',
}

const LEGEND_BY_MODE: Record<TimelineColorMode, { key: TimelineToneKey; label: string }[]> = {
  status: [
    { key: 'biru', label: 'Berjalan' },
    { key: 'merah', label: 'Terlambat / Ditolak' },
    { key: 'hijau', label: 'Selesai / Terealisasi' },
    { key: 'kuning', label: 'Proses pengajuan' },
    { key: 'abu', label: 'Draf / Belum ada langkah' },
  ],
  jenis: [
    { key: 'assurance', label: 'Assurance' },
    { key: 'advisory', label: 'Advisory' },
    { key: 'investigatif', label: 'Investigatif' },
  ],
}

const MAX_MONTH_LANES = 3

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : String(error)
}

function StatusBadge({ status }: { status: StatusInfo }) {
  const warna = WARNA_STATUS[status.tone]
  return (
    <span
      className={`beranda-badge beranda-badge--${status.tone}`}
      style={{ background: warna.background, color: warna.color }}
    >
      {status.label}
    </span>
  )
}

function formatHariTanggal(iso: string): string {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-').map(Number)
  const utcDate = new Date(Date.UTC(y, m - 1, d))
  const hariNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
  const namaHari = hariNames[utcDate.getUTCDay()] ?? ''
  return `${namaHari}, ${formatTanggalIndonesia(iso)}`
}

function formatRentangSingkat(mulaiIso: string, selesaiIso: string): string {
  if (!mulaiIso) return '—'
  const [, m1, d1] = mulaiIso.split('-').map(Number)
  const [, m2, d2] = selesaiIso.split('-').map(Number)
  const b1 = NAMA_BULAN_SINGKAT_ID[(m1 || 1) - 1] ?? ''
  const b2 = NAMA_BULAN_SINGKAT_ID[(m2 || 1) - 1] ?? ''
  if (mulaiIso === selesaiIso) return `${d1} ${b1}`
  if (mulaiIso.slice(0, 7) === selesaiIso.slice(0, 7)) return `${d1}–${d2} ${b1}`
  return `${d1} ${b1}–${d2} ${b2}`
}

export default function TimelinePenugasanPage({ onBukaPenugasan }: TimelinePenugasanPageProps) {
  const hariIni = useMemo(() => hariIniJakarta(), [])
  const currentYear = Number(hariIni.slice(0, 4))
  const currentMonth = Math.max(0, Number(hariIni.slice(5, 7)) - 1)

  const [records, setRecords] = useState<PenugasanRecord[]>([])
  const [persetujuan, setPersetujuan] = useState<PersetujuanRingkas[]>([])
  const [beranda, setBeranda] = useState<BerandaData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [warning, setWarning] = useState<string | null>(null)

  const [selectedYear, setSelectedYear] = useState<number>(currentYear)
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth)
  const [viewMode, setViewMode] = useState<ViewMode>('tahun')
  const [colorMode, setColorMode] = useState<TimelineColorMode>('status')

  const [query, setQuery] = useState('')
  const [filterJenis, setFilterJenis] = useState('')
  const [filterStatus, setFilterStatus] = useState('')

  const [selectedDate, setSelectedDate] = useState<string>(hariIni)
  const [pinnedId, setPinnedId] = useState<string | null>(null)
  const [activeModalItem, setActiveModalItem] = useState<TimelinePenugasanItem | null>(null)
  const autoFocusedRef = useRef(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    setWarning(null)
    try {
      const [penugasanRes, persetujuanRes, berandaRes] = await Promise.allSettled([
        spiDataService.listPenugasan(),
        spiDataService.listPersetujuan(),
        berandaService.load(),
      ])

      const berandaData = berandaRes.status === 'fulfilled' ? berandaRes.value : null
      setBeranda(berandaData)
      setPersetujuan(persetujuanRes.status === 'fulfilled' ? persetujuanRes.value : [])

      let loadedRecords: PenugasanRecord[] = []
      if (penugasanRes.status === 'fulfilled') {
        loadedRecords = penugasanRes.value
        setRecords(loadedRecords)
        if (berandaRes.status === 'rejected' || persetujuanRes.status === 'rejected') {
          setWarning('Sebagian data status/progres gagal dimuat; jadwal penugasan tetap ditampilkan.')
        }
      } else if (berandaData) {
        // Fallback aman: tampilkan daftar penugasan dari Beranda bila kueri detail tim/renstra gagal.
        loadedRecords = berandaData.penugasan.map((p) => ({
          id: p.id,
          nama: p.nama,
          jenis: 10,
          auditee: '',
          mulai: p.mulai,
          rencanaSelesai: p.rencanaSelesai,
          statusPersetujuan: p.statusPersetujuan,
          picAuditee: '',
          biaya: null,
          itemRenstraId: null,
          itemRenstraJudul: '',
          anggota: [],
        }))
        setRecords(loadedRecords)
        setWarning(`Sebagian rincian penugasan gagal dimuat (${messageOf(penugasanRes.reason)}); menampilkan jadwal dasar.`)
      } else {
        setRecords([])
        setError(`Gagal memuat Timeline Penugasan: ${messageOf(penugasanRes.reason)}`)
      }

      // Saat pemuatan awal selesai, arahkan ke tahun & tanggal yang memiliki penugasan
      // agar kalender tidak tampak kosong bila data berada di tahun/tanggal lain.
      if (!autoFocusedRef.current && loadedRecords.length > 0) {
        autoFocusedRef.current = true
        const previewItems = loadedRecords.map((r) =>
          toTimelineItem(r, { kind: 'belumDisetujui', label: 'Draf', tone: 'abu' }),
        )
        const bestYear = pickInitialYear(previewItems, currentYear)
        const itemsBestYear = itemsInYear(previewItems, bestYear)
        setSelectedYear(bestYear)
        const activeToday = bestYear === currentYear ? itemsOnDate(itemsBestYear, hariIni) : []
        if (activeToday.length === 0 && itemsBestYear.length > 0) {
          const first = itemsBestYear[0]
          const yearStart = `${bestYear}-01-01`
          const focusDate = first.mulaiIso < yearStart ? yearStart : first.mulaiIso
          setSelectedDate(focusDate)
          setSelectedMonth(Math.max(0, Number(focusDate.slice(5, 7)) - 1))
        }
      }
    } finally {
      setLoading(false)
    }
  }, [currentYear, hariIni])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  // Penugasan yang realisasi biayanya sudah disetujui berstatus Terealisasi.
  const terealisasi = useMemo(
    () =>
      new Set(
        persetujuan
          .filter((p) => p.penugasanId && p.judul.startsWith('[Realisasi biaya]') && p.status === 20)
          .map((p) => p.penugasanId as string),
      ),
    [persetujuan],
  )

  const statById = useMemo(() => {
    const map = new Map<string, { status: StatusInfo; progres: number; langkah: number; temuan: number }>()
    if (!beranda) return map
    for (const item of beranda.penugasan) {
      const total = item.langkah.length
      const selesai = item.langkah.filter((l) => l.realisasiSelesai).length
      const temuan = beranda.temuan.filter((t) => t.penugasanId === item.id).length
      map.set(item.id, {
        status: statusPenugasan(item, hariIni, terealisasi),
        progres: total === 0 ? 0 : Math.round((selesai / total) * 100),
        langkah: total,
        temuan,
      })
    }
    return map
  }, [beranda, hariIni, terealisasi])

  const allItems = useMemo<TimelinePenugasanItem[]>(() => {
    return records.map((record) => {
      const stats = statById.get(record.id)
      const status: StatusInfo = terealisasi.has(record.id)
        ? STATUS_TEREALISASI
        : stats?.status ?? {
            kind: 'belumDisetujui',
            label: STATUS_PERSETUJUAN[record.statusPersetujuan as keyof typeof STATUS_PERSETUJUAN] ?? 'Draf',
            tone: 'abu',
          }
      return toTimelineItem(record, status, stats)
    })
  }, [records, statById, terealisasi])

  const statusOptions = useMemo(
    () => [...new Set(allItems.map((item) => item.status.label))].sort((a, b) => a.localeCompare(b, 'id')),
    [allItems],
  )

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allItems.filter((item) => {
      if (filterJenis && String(item.record.jenis) !== filterJenis) return false
      if (filterStatus && item.status.label !== filterStatus) return false
      if (!q) return true
      const cocokNama = item.record.nama.toLowerCase().includes(q)
      const cocokAuditee = item.record.auditee.toLowerCase().includes(q)
      const cocokTim = item.record.anggota.some((a) => a.nama.toLowerCase().includes(q))
      return cocokNama || cocokAuditee || cocokTim
    })
  }, [allItems, query, filterJenis, filterStatus])

  const yearOptions = useMemo(
    () => availableTimelineYears(allItems, currentYear),
    [allItems, currentYear],
  )

  const countsByYear = useMemo(
    () => countItemsByYear(filteredItems, yearOptions),
    [filteredItems, yearOptions],
  )

  const yearsWithData = useMemo(
    () => yearOptions.filter((y) => (countsByYear[y] ?? 0) > 0),
    [yearOptions, countsByYear],
  )

  const yearItems = useMemo(
    () => itemsInYear(filteredItems, selectedYear),
    [filteredItems, selectedYear],
  )

  const tanpaTanggalCount = useMemo(
    () => filteredItems.filter((item) => !item.mulaiIso).length,
    [filteredItems],
  )

  const yearMonths = useMemo(
    () => buildYearCalendar(selectedYear, yearItems, hariIni),
    [selectedYear, yearItems, hariIni],
  )

  const activeMonthGrid = yearMonths[selectedMonth] ?? yearMonths[0]

  const selectedDateItems = useMemo(
    () => itemsOnDate(yearItems, selectedDate),
    [yearItems, selectedDate],
  )

  const todayLinePct = useMemo(
    () => todayPositionInYear(hariIni, selectedYear),
    [hariIni, selectedYear],
  )

  // Statistik KPI untuk tahun terpilih.
  const kpi = useMemo(() => {
    let berjalan = 0
    let terlambat = 0
    let selesai = 0
    for (const item of yearItems) {
      if (item.status.kind === 'berjalan') berjalan++
      else if (item.status.kind === 'terlambat') terlambat++
      else if (item.status.kind === 'selesai' || item.status.kind === 'terealisasi') selesai++
    }
    return { total: yearItems.length, berjalan, terlambat, selesai }
  }, [yearItems])

  const hasActiveFilter = Boolean(query.trim() || filterJenis || filterStatus)

  const changeYear = (nextYear: number) => {
    setSelectedYear(nextYear)
    setPinnedId(null)
    if (nextYear === currentYear) {
      setSelectedDate(hariIni)
    } else {
      setSelectedDate(`${nextYear}-01-01`)
    }
  }

  const goToday = () => {
    setSelectedYear(currentYear)
    setSelectedMonth(currentMonth)
    setSelectedDate(hariIni)
    setPinnedId(null)
  }

  const stepPrev = () => {
    if (viewMode === 'bulan') {
      if (selectedMonth === 0) {
        changeYear(selectedYear - 1)
        setSelectedMonth(11)
      } else {
        setSelectedMonth(selectedMonth - 1)
      }
      return
    }
    changeYear(selectedYear - 1)
  }

  const stepNext = () => {
    if (viewMode === 'bulan') {
      if (selectedMonth === 11) {
        changeYear(selectedYear + 1)
        setSelectedMonth(0)
      } else {
        setSelectedMonth(selectedMonth + 1)
      }
      return
    }
    changeYear(selectedYear + 1)
  }

  const openMonthDetail = (monthIndex: number) => {
    setSelectedMonth(monthIndex)
    setViewMode('bulan')
  }

  const handleSelectDay = (cell: CalendarDayCell) => {
    setSelectedDate(cell.iso)
    if (cell.iso.slice(0, 4) !== String(selectedYear)) {
      const y = Number(cell.iso.slice(0, 4))
      if (Number.isInteger(y)) setSelectedYear(y)
    }
  }

  const togglePinItem = (item: TimelinePenugasanItem) => {
    if (pinnedId === item.record.id) {
      setPinnedId(null)
      return
    }
    setPinnedId(item.record.id)
    // Arahkan tanggal terpilih ke awal penugasan (di dalam tahun terpilih) agar langsung terlihat di panel hari.
    const yearStart = `${selectedYear}-01-01`
    const targetDate = item.mulaiIso < yearStart ? yearStart : item.mulaiIso
    setSelectedDate(targetDate)
  }

  const renderDayTooltip = (cell: CalendarDayCell): string => {
    const header = formatHariTanggal(cell.iso)
    if (cell.items.length === 0) return `${header} — Tidak ada penugasan`
    const preview = cell.items.slice(0, 3).map((i) => `• ${i.record.nama}`).join('\n')
    const more = cell.items.length > 3 ? `\n+${cell.items.length - 3} lainnya` : ''
    return `${header} (${cell.items.length} penugasan)\n${preview}${more}`
  }

  const dayRelationTag = (item: TimelinePenugasanItem, iso: string): string | null => {
    if (item.mulaiIso === iso && item.selesaiIso === iso) return 'Mulai & target selesai hari ini'
    if (item.mulaiIso === iso) return 'Mulai hari ini'
    if (item.selesaiIso === iso) return 'Target selesai hari ini'
    return null
  }

  const activeHeading = viewMode === 'bulan'
    ? `${NAMA_BULAN_ID[selectedMonth]} ${selectedYear}`
    : `Tahun ${selectedYear}`

  return (
    <div className="renstra-page tl-page">
      <header className="renstra-head tl-head">
        <div className="tl-head__row">
          <div>
            <h1>Timeline Penugasan</h1>
            <p>
              Kalender tahunan bergaya Google Calendar yang terhubung langsung ke data Penugasan Dataverse.
            </p>
          </div>
          <div className="tl-head__meta">
            {!loading && (
              <span className="tl-source-pill">
                Dataverse · {records.length} total penugasan ({yearItems.length} di {selectedYear})
              </span>
            )}
            <button
              type="button"
              className="renstra-btn"
              onClick={() => void load()}
              disabled={loading}
            >
              {loading ? 'Memuat…' : 'Muat ulang'}
            </button>
          </div>
        </div>
      </header>

      {error && <div className="renstra-alert" role="alert">{error}</div>}
      {warning && <div className="tl-warning" role="status">{warning}</div>}
      {!loading && !error && records.length > 0 && yearItems.length === 0 && yearsWithData.length > 0 && (
        <div className="tl-empty-year-banner" role="status">
          <span>
            Tidak ada penugasan pada tahun <strong>{selectedYear}</strong>. Data penugasan tersedia di tahun lain:
          </span>
          <div className="tl-empty-year-banner__actions">
            {yearsWithData.map((y) => (
              <button
                key={y}
                type="button"
                className="renstra-btn"
                onClick={() => changeYear(y)}
              >
                Tahun {y} ({countsByYear[y]})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Ringkasan KPI tahun terpilih */}
      <section className="renstra-tiles au-tiles" aria-label={`Ringkasan penugasan tahun ${selectedYear}`}>
        <div className="renstra-tile">
          <span>Penugasan di {selectedYear}</span>
          <strong>{kpi.total}</strong>
          <small>
            {tanpaTanggalCount > 0
              ? `${tanpaTanggalCount} penugasan lain belum punya tanggal`
              : 'Beririsan dengan tahun terpilih'}
          </small>
        </div>
        <div className="renstra-tile tl-tile--biru">
          <span>Sedang berjalan</span>
          <strong>{kpi.berjalan}</strong>
          <small>Aktif sesuai jadwal</small>
        </div>
        <div className="renstra-tile tl-tile--merah">
          <span>Terlambat</span>
          <strong>{kpi.terlambat}</strong>
          <small>Melewati rencana selesai</small>
        </div>
        <div className="renstra-tile tl-tile--hijau">
          <span>Selesai / Terealisasi</span>
          <strong>{kpi.selesai}</strong>
          <small>Tuntas pada periode {selectedYear}</small>
        </div>
      </section>

      {/* Toolbar utama bergaya Google Calendar */}
      <section className="tl-gcal-bar" aria-label="Navigasi kalender">
        <div className="tl-gcal-bar__left">
          <button type="button" className="tl-today-btn" onClick={goToday}>
            Hari Ini
          </button>

          <div className="tl-nav-arrows" role="group" aria-label="Navigasi periode">
            <button
              type="button"
              className="tl-icon-btn"
              onClick={stepPrev}
              aria-label={viewMode === 'bulan' ? 'Bulan sebelumnya' : 'Tahun sebelumnya'}
              title={viewMode === 'bulan' ? 'Bulan sebelumnya' : 'Tahun sebelumnya'}
            >
              ‹
            </button>
            <button
              type="button"
              className="tl-icon-btn"
              onClick={stepNext}
              aria-label={viewMode === 'bulan' ? 'Bulan berikutnya' : 'Tahun berikutnya'}
              title={viewMode === 'bulan' ? 'Bulan berikutnya' : 'Tahun berikutnya'}
            >
              ›
            </button>
          </div>

          <h2 className="tl-period-title">{activeHeading}</h2>

          <label className="tl-year-select-wrap">
            <span className="tl-sr-only">Pilih tahun</span>
            <select
              className="pn-select tl-year-select"
              value={selectedYear}
              onChange={(e) => changeYear(Number(e.target.value))}
              aria-label="Pilih tahun"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  Tahun {y}{countsByYear[y] ? ` (${countsByYear[y]})` : ''}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="tl-gcal-bar__right">
          <div className="tl-segmented" role="tablist" aria-label="Mode tampilan kalender">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'tahun'}
              className={`tl-segmented__btn${viewMode === 'tahun' ? ' is-active' : ''}`}
              onClick={() => setViewMode('tahun')}
            >
              Tahun
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'timeline'}
              className={`tl-segmented__btn${viewMode === 'timeline' ? ' is-active' : ''}`}
              onClick={() => setViewMode('timeline')}
            >
              Timeline
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'bulan'}
              className={`tl-segmented__btn${viewMode === 'bulan' ? ' is-active' : ''}`}
              onClick={() => setViewMode('bulan')}
            >
              Bulan
            </button>
          </div>

          <label className="tl-color-select">
            <span>Warna</span>
            <select
              className="pn-select"
              value={colorMode}
              onChange={(e) => setColorMode(e.target.value as TimelineColorMode)}
              aria-label="Mode pewarnaan kalender"
            >
              <option value="status">Menurut status</option>
              <option value="jenis">Menurut jenis</option>
            </select>
          </label>
        </div>
      </section>

      {/* Filter & legenda warna */}
      <section className="au-toolbar tl-filters" aria-label="Filter penugasan">
        <input
          type="search"
          className="au-search"
          placeholder="Cari nama penugasan, auditee, atau tim…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Cari penugasan"
        />
        <select
          className="pn-select"
          value={filterJenis}
          onChange={(e) => setFilterJenis(e.target.value)}
          aria-label="Filter jenis penugasan"
        >
          <option value="">Semua jenis</option>
          {Object.entries(JENIS_PENUGASAN).map(([val, label]) => (
            <option key={val} value={val}>{label}</option>
          ))}
        </select>
        <select
          className="pn-select"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          aria-label="Filter status penugasan"
        >
          <option value="">Semua status</option>
          {statusOptions.map((label) => (
            <option key={label} value={label}>{label}</option>
          ))}
        </select>
        {hasActiveFilter && (
          <button
            type="button"
            className="renstra-btn"
            onClick={() => {
              setQuery('')
              setFilterJenis('')
              setFilterStatus('')
            }}
          >
            Reset filter
          </button>
        )}

        <div className="tl-legend" aria-label="Legenda warna">
          {LEGEND_BY_MODE[colorMode].map((item) => (
            <span className="tl-legend__item" key={item.key}>
              <span className={`tl-dot tl-tone--${item.key}`} aria-hidden="true" />
              {item.label}
            </span>
          ))}
        </div>
      </section>

      {loading ? (
        <div className="tl-loading" role="status">
          Memuat kalender penugasan tahun {selectedYear}…
        </div>
      ) : (
        <>
          {/* ================= MODE 1: KALENDER TAHUNAN (GOOGLE CALENDAR YEAR VIEW) ================= */}
          {viewMode === 'tahun' && (
            <div className="tl-year-layout">
              <div className="tl-year-grid" role="region" aria-label={`Kalender 12 bulan tahun ${selectedYear}`}>
                {yearMonths.map((month) => (
                  <article className="tl-month-card" key={month.month}>
                    <header className="tl-month-card__head">
                      <button
                        type="button"
                        className="tl-month-card__title"
                        onClick={() => openMonthDetail(month.month)}
                        title={`Buka tampilan bulanan ${month.name} ${month.year}`}
                      >
                        {month.name}
                      </button>
                      {month.itemCount > 0 && (
                        <span className="tl-month-card__count" title={`${month.itemCount} penugasan pada ${month.name}`}>
                          {month.itemCount}
                        </span>
                      )}
                    </header>

                    <div className="tl-weekdays" aria-hidden="true">
                      {HARI_MINGGU_MINI_ID.map((h, i) => (
                        <span className={`tl-weekday${i >= 5 ? ' is-weekend' : ''}`} key={i}>
                          {h}
                        </span>
                      ))}
                    </div>

                    <div className="tl-days-grid">
                      {month.weeks.flat().map((cell) => {
                        const isSelected = cell.inMonth && cell.iso === selectedDate
                        const isPinnedHit = Boolean(
                          pinnedId && cell.inMonth && cell.items.some((i) => i.record.id === pinnedId),
                        )
                        const hasEvents = cell.inMonth && cell.items.length > 0
                        const isEdge = cell.inMonth && (cell.startIds.length > 0 || cell.endIds.length > 0)
                        const visibleItems = cell.inMonth ? cell.items.slice(0, 3) : []
                        const overflow = cell.inMonth ? Math.max(0, cell.items.length - 3) : 0
                        const primaryTone = hasEvents ? toneKeyForItem(cell.items[0], colorMode) : null

                        return (
                          <button
                            type="button"
                            key={cell.iso}
                            className={[
                              'tl-day',
                              !cell.inMonth ? 'is-outside' : '',
                              cell.isWeekend ? 'is-weekend' : '',
                              cell.isToday && cell.inMonth ? 'is-today' : '',
                              isSelected ? 'is-selected' : '',
                              hasEvents ? 'has-events' : '',
                              hasEvents && primaryTone ? `tl-day--tint-${primaryTone}` : '',
                              isEdge ? 'is-edge' : '',
                              isPinnedHit ? 'is-pinned' : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                            onClick={() => handleSelectDay(cell)}
                            title={renderDayTooltip(cell)}
                            aria-label={`${formatHariTanggal(cell.iso)}, ${cell.items.length} penugasan`}
                            aria-pressed={isSelected}
                          >
                            <span className="tl-day__num">{cell.day}</span>
                            {hasEvents && (
                              <span className="tl-day__dots" aria-hidden="true">
                                {visibleItems.map((ev) => (
                                  <span
                                    key={ev.record.id}
                                    className={`tl-day__dot tl-tone--${toneKeyForItem(ev, colorMode)}`}
                                  />
                                ))}
                                {overflow > 0 && <span className="tl-day__more">+</span>}
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>

                    {month.items.length > 0 && (
                      <div className="tl-month-events" aria-label={`Penugasan pada ${month.name} ${month.year}`}>
                        {month.items.slice(0, 3).map((ev) => {
                          const tone = toneKeyForItem(ev, colorMode)
                          const isPinned = pinnedId === ev.record.id
                          return (
                            <button
                              type="button"
                              key={ev.record.id}
                              className={`tl-month-event tl-bar--${tone}${isPinned ? ' is-pinned' : ''}`}
                              onClick={() => setActiveModalItem(ev)}
                              title={`${ev.record.nama} (${formatTanggalIndonesia(ev.mulaiIso)} – ${formatTanggalIndonesia(ev.selesaiIso)})`}
                            >
                              <span className="tl-month-event__name">{ev.record.nama}</span>
                              <span className="tl-month-event__date">
                                {formatRentangSingkat(ev.mulaiIso, ev.selesaiIso)}
                              </span>
                            </button>
                          )
                        })}
                        {month.items.length > 3 && (
                          <button
                            type="button"
                            className="tl-month-event-more"
                            onClick={() => openMonthDetail(month.month)}
                          >
                            +{month.items.length - 3} penugasan lainnya di {month.shortName}
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>

              {/* Panel samping: Agenda tanggal terpilih + Daftar penugasan tahun ini */}
              <aside className="tl-side-panel" aria-label="Detail tanggal dan daftar penugasan">
                <section className="tl-side-card">
                  <div className="tl-side-card__head">
                    <div>
                      <span className="tl-side-card__eyebrow">Agenda Tanggal</span>
                      <h3>{formatHariTanggal(selectedDate)}</h3>
                    </div>
                    <span className="tl-pill-count">{selectedDateItems.length}</span>
                  </div>

                  {selectedDateItems.length === 0 ? (
                    <p className="tl-side-empty">
                      Tidak ada penugasan aktif pada tanggal ini. Klik tanggal bertanda warna di kalender untuk melihat detailnya.
                    </p>
                  ) : (
                    <ul className="tl-agenda-list">
                      {selectedDateItems.map((item) => {
                        const tone = toneKeyForItem(item, colorMode)
                        const tag = dayRelationTag(item, selectedDate)
                        const isPinned = pinnedId === item.record.id
                        return (
                          <li
                            key={item.record.id}
                            className={`tl-agenda-item tl-border--${tone}${isPinned ? ' is-pinned' : ''}`}
                          >
                            <div className="tl-agenda-item__top">
                              <strong className="tl-agenda-item__title">{item.record.nama}</strong>
                              <StatusBadge status={item.status} />
                            </div>
                            <div className="tl-agenda-item__meta">
                              <span className={`pn-jenis ${JENIS_BADGE[item.record.jenis] ?? ''}`}>
                                {JENIS_PENUGASAN[item.record.jenis as keyof typeof JENIS_PENUGASAN] ?? '—'}
                              </span>
                              <span>{item.record.auditee || 'Tanpa auditee'}</span>
                            </div>
                            <div className="tl-agenda-item__dates">
                              {formatTanggalIndonesia(item.mulaiIso)} – {formatTanggalIndonesia(item.selesaiIso)}
                              {' · '}
                              <span>{item.durasiHari} hari</span>
                            </div>
                            {tag && <div className="tl-agenda-item__tag">{tag}</div>}
                            <div className="tl-agenda-item__prog">
                              <div className="tl-prog-bar" aria-hidden="true">
                                <span style={{ width: `${item.progres}%` }} />
                              </div>
                              <span>{item.progres}%</span>
                            </div>
                            <div className="tl-agenda-item__actions">
                              <button
                                type="button"
                                className="renstra-btn"
                                onClick={() => togglePinItem(item)}
                              >
                                {isPinned ? 'Lepas sorotan' : 'Sorot di kalender'}
                              </button>
                              <button
                                type="button"
                                className="renstra-btn"
                                onClick={() => setActiveModalItem(item)}
                              >
                                Ringkasan
                              </button>
                              {onBukaPenugasan && (
                                <button
                                  type="button"
                                  className="renstra-btn tl-btn-open"
                                  onClick={() => onBukaPenugasan(item.record.id)}
                                >
                                  Buka detail →
                                </button>
                              )}
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </section>

                <section className="tl-side-card">
                  <div className="tl-side-card__head">
                    <div>
                      <span className="tl-side-card__eyebrow">Daftar Penugasan</span>
                      <h3>Sepanjang {selectedYear}</h3>
                    </div>
                    <span className="tl-pill-count">{yearItems.length}</span>
                  </div>
                  {pinnedId && (
                    <div className="tl-pin-notice">
                      <span>Menyorot 1 penugasan di kalender 12 bulan.</span>
                      <button type="button" className="tl-link-btn" onClick={() => setPinnedId(null)}>
                        Hapus sorotan
                      </button>
                    </div>
                  )}

                  {yearItems.length === 0 ? (
                    <p className="tl-side-empty">
                      Belum ada penugasan yang terjadwal pada tahun {selectedYear} sesuai filter aktif.
                    </p>
                  ) : (
                    <ul className="tl-year-list">
                      {yearItems.map((item) => {
                        const tone = toneKeyForItem(item, colorMode)
                        const isPinned = pinnedId === item.record.id
                        return (
                          <li key={item.record.id}>
                            <button
                              type="button"
                              className={`tl-year-list__item${isPinned ? ' is-pinned' : ''}`}
                              onClick={() => togglePinItem(item)}
                            >
                              <span className={`tl-dot tl-tone--${tone}`} aria-hidden="true" />
                              <span className="tl-year-list__body">
                                <strong>{item.record.nama}</strong>
                                <small>
                                  {formatTanggalIndonesia(item.mulaiIso)} – {formatTanggalIndonesia(item.selesaiIso)}
                                </small>
                              </span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </section>
              </aside>
            </div>
          )}

          {/* ================= MODE 2: TIMELINE HORIZONTAL TAHUNAN (JAN–DES) ================= */}
          {viewMode === 'timeline' && (
            <section className="tl-gantt-card" aria-label={`Timeline horizontal penugasan tahun ${selectedYear}`}>
              <div className="tl-gantt-scroll">
                <div className="tl-gantt-head">
                  <div className="tl-gantt-label-col">Penugasan ({yearItems.length})</div>
                  <div className="tl-gantt-months">
                    {NAMA_BULAN_SINGKAT_ID.map((label, idx) => (
                      <button
                        type="button"
                        key={label}
                        className="tl-gantt-month-col"
                        onClick={() => openMonthDetail(idx)}
                        title={`Buka kalender ${NAMA_BULAN_ID[idx]} ${selectedYear}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {yearItems.length === 0 ? (
                  <div className="renstra-empty">
                    Tidak ada penugasan pada tahun {selectedYear} yang cocok dengan filter saat ini.
                  </div>
                ) : (
                  <div className="tl-gantt-body">
                    {yearItems.map((item) => {
                      const pos = computeYearBarPosition(item, selectedYear)
                      if (!pos) return null
                      const tone = toneKeyForItem(item, colorMode)
                      return (
                        <div className="tl-gantt-row" key={item.record.id}>
                          <div className="tl-gantt-info">
                            <button
                              type="button"
                              className="tl-gantt-name"
                              onClick={() => setActiveModalItem(item)}
                            >
                              {item.record.nama}
                            </button>
                            <div className="tl-gantt-sub">
                              <span>{item.record.auditee || 'Tanpa auditee'}</span>
                              <StatusBadge status={item.status} />
                            </div>
                          </div>

                          <div className="tl-gantt-track">
                            <div className="tl-gantt-gridlines" aria-hidden="true">
                              {NAMA_BULAN_SINGKAT_ID.map((m) => (
                                <span key={m} />
                              ))}
                            </div>

                            {todayLinePct !== null && (
                              <span
                                className="tl-today-line"
                                style={{ left: `${todayLinePct}%` }}
                                title={`Hari ini: ${formatTanggalIndonesia(hariIni)}`}
                                aria-hidden="true"
                              />
                            )}

                            <button
                              type="button"
                              className={[
                                'tl-gantt-bar',
                                `tl-bar--${tone}`,
                                pos.clippedStart ? 'is-clipped-start' : '',
                                pos.clippedEnd ? 'is-clipped-end' : '',
                              ]
                                .filter(Boolean)
                                .join(' ')}
                              style={{ left: `${pos.leftPct}%`, width: `${pos.widthPct}%` }}
                              onClick={() => setActiveModalItem(item)}
                              title={`${item.record.nama}\n${formatTanggalIndonesia(item.mulaiIso)} – ${formatTanggalIndonesia(item.selesaiIso)} (${pos.durasiHari} hari)\nStatus: ${item.status.label} · Progres: ${item.progres}%`}
                            >
                              <span className="tl-gantt-bar__text">
                                {pos.clippedStart ? '← ' : ''}
                                {item.record.nama}
                                {pos.clippedEnd ? ' →' : ''}
                              </span>
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* ================= MODE 3: KALENDER BULANAN (GOOGLE CALENDAR MONTH VIEW) ================= */}
          {viewMode === 'bulan' && activeMonthGrid && (
            <section className="tl-month-view" aria-label={`Kalender ${activeMonthGrid.name} ${selectedYear}`}>
              <div className="tl-month-switcher">
                <button
                  type="button"
                  className="renstra-btn"
                  onClick={() => setViewMode('tahun')}
                >
                  ← Kembali ke 12 bulan
                </button>
                <div className="tl-month-pills" role="tablist" aria-label="Pilih bulan">
                  {NAMA_BULAN_SINGKAT_ID.map((short, idx) => (
                    <button
                      type="button"
                      key={short}
                      role="tab"
                      aria-selected={selectedMonth === idx}
                      className={`tl-month-pill${selectedMonth === idx ? ' is-active' : ''}`}
                      onClick={() => setSelectedMonth(idx)}
                    >
                      {short}
                      {yearMonths[idx]?.itemCount > 0 && (
                        <span className="tl-month-pill__badge">{yearMonths[idx].itemCount}</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className="tl-fullcal">
                <div className="tl-fullcal__head">
                  {HARI_MINGGU_SINGKAT_ID.map((hari, i) => (
                    <div className={`tl-fullcal__dow${i >= 5 ? ' is-weekend' : ''}`} key={hari}>
                      {hari}
                    </div>
                  ))}
                </div>

                <div className="tl-fullcal__body">
                  {activeMonthGrid.weeks.map((week, wIdx) => {
                    const segments = buildMonthWeekSegments(week, yearItems)
                    const visibleSegments = segments.filter((s) => s.lane < MAX_MONTH_LANES)
                    const hiddenByCol = week.map((_, col) =>
                      segments.filter(
                        (s) => s.lane >= MAX_MONTH_LANES && col >= s.startCol && col < s.startCol + s.spanCols,
                      ).length,
                    )

                    return (
                      <div className="tl-fullcal__week" key={wIdx}>
                        {/* Latar belakang 7 sel tanggal */}
                        <div className="tl-fullcal__cells">
                          {week.map((cell, colIdx) => (
                            <div
                              key={cell.iso}
                              className={[
                                'tl-fullcal__cell',
                                !cell.inMonth ? 'is-outside' : '',
                                cell.isWeekend ? 'is-weekend' : '',
                                cell.isToday ? 'is-today' : '',
                                cell.iso === selectedDate ? 'is-selected' : '',
                              ]
                                .filter(Boolean)
                                .join(' ')}
                              onClick={() => handleSelectDay(cell)}
                            >
                              <div className="tl-fullcal__cell-top">
                                <span className={`tl-fullcal__date${cell.isToday ? ' is-today' : ''}`}>
                                  {cell.day}
                                  {cell.day === 1 && !cell.inMonth
                                    ? ` ${NAMA_BULAN_SINGKAT_ID[cell.month]}`
                                    : ''}
                                </span>
                                {hiddenByCol[colIdx] > 0 && (
                                  <button
                                    type="button"
                                    className="tl-fullcal__more"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleSelectDay(cell)
                                      setViewMode('tahun')
                                    }}
                                  >
                                    +{hiddenByCol[colIdx]} lainnya
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Lapisan bar event multi-hari bergaya Google Calendar */}
                        <div className="tl-fullcal__events">
                          {visibleSegments.map((seg) => {
                            const tone = toneKeyForItem(seg.item, colorMode)
                            return (
                              <button
                                type="button"
                                key={`${seg.item.record.id}-${wIdx}`}
                                className={[
                                  'tl-fullcal__event',
                                  `tl-bar--${tone}`,
                                  seg.continuesLeft ? 'is-cont-left' : '',
                                  seg.continuesRight ? 'is-cont-right' : '',
                                ]
                                  .filter(Boolean)
                                  .join(' ')}
                                style={{
                                  gridColumn: `${seg.startCol + 1} / span ${seg.spanCols}`,
                                  gridRow: seg.lane + 1,
                                }}
                                onClick={() => setActiveModalItem(seg.item)}
                                title={`${seg.item.record.nama} (${formatTanggalIndonesia(seg.item.mulaiIso)} – ${formatTanggalIndonesia(seg.item.selesaiIso)})`}
                              >
                                <span className="tl-fullcal__event-label">
                                  {seg.continuesLeft ? '‹ ' : ''}
                                  {seg.item.record.nama}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </section>
          )}
        </>
      )}

      {/* Modal ringkasan penugasan */}
      {activeModalItem && (
        <div
          className="overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Ringkasan ${activeModalItem.record.nama}`}
          onClick={() => setActiveModalItem(null)}
        >
          <div className="modal au-modal tl-modal" onClick={(e) => e.stopPropagation()}>
            <div className="au-modal__head">
              <div>
                <div className="tl-modal__badges">
                  <span className={`pn-jenis ${JENIS_BADGE[activeModalItem.record.jenis] ?? ''}`}>
                    {JENIS_PENUGASAN[activeModalItem.record.jenis as keyof typeof JENIS_PENUGASAN] ?? '—'}
                  </span>
                  <StatusBadge status={activeModalItem.status} />
                </div>
                <h2>{activeModalItem.record.nama}</h2>
              </div>
              <button
                type="button"
                className="renstra-btn renstra-btn--lg"
                onClick={() => setActiveModalItem(null)}
              >
                Tutup
              </button>
            </div>

            <div className="tl-modal__grid">
              <div className="tl-modal__field">
                <span>Auditee</span>
                <strong>{activeModalItem.record.auditee || '—'}</strong>
              </div>
              <div className="tl-modal__field">
                <span>PIC Auditee</span>
                <strong>{activeModalItem.record.picAuditee || '—'}</strong>
              </div>
              <div className="tl-modal__field">
                <span>Mulai (SPRINT)</span>
                <strong>{formatTanggalIndonesia(activeModalItem.mulaiIso)}</strong>
              </div>
              <div className="tl-modal__field">
                <span>Rencana selesai</span>
                <strong>
                  {formatTanggalIndonesia(activeModalItem.selesaiIso)} ({activeModalItem.durasiHari} hari)
                </strong>
              </div>
              <div className="tl-modal__field">
                <span>Progres langkah</span>
                <strong>
                  {activeModalItem.progres}% ({activeModalItem.jumlahLangkah} langkah · {activeModalItem.jumlahTemuan} temuan)
                </strong>
              </div>
              <div className="tl-modal__field">
                <span>Relasi PKAIT</span>
                <strong>{activeModalItem.record.itemRenstraJudul || 'Di luar PKAIT'}</strong>
              </div>
            </div>

            {activeModalItem.record.anggota.length > 0 && (
              <div className="tl-modal__team">
                <span>Tim Penugasan ({activeModalItem.record.anggota.length})</span>
                <div className="tl-modal__chips">
                  {activeModalItem.record.anggota.map((a) => (
                    <span className="pn-chip" key={a.id}>
                      {a.nama}{a.peranTim ? ` · ${a.peranTim}` : ''}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="au-modal__actions">
              <button
                type="button"
                className="renstra-btn renstra-btn--lg"
                onClick={() => setActiveModalItem(null)}
              >
                Tutup
              </button>
              {onBukaPenugasan && (
                <button
                  type="button"
                  className="renstra-new"
                  onClick={() => {
                    const id = activeModalItem.record.id
                    setActiveModalItem(null)
                    onBukaPenugasan(id)
                  }}
                >
                  Buka di halaman Penugasan →
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
