import { potongTanggal } from './berandaCalculator'
import type { StatusInfo } from './berandaTypes'
import type { PenugasanRecord } from './spiTypes'

/**
 * Perhitungan kalender & timeline penugasan tahunan (murni, tanpa I/O).
 * Semua perhitungan tanggal memakai kalender UTC murni pada string `YYYY-MM-DD`
 * agar tidak bergeser oleh zona waktu browser.
 */

export const NAMA_BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const

export const NAMA_BULAN_SINGKAT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const

/** Urutan hari Senin → Minggu (umum untuk kalender kerja di Indonesia). */
export const HARI_MINGGU_SINGKAT_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const
export const HARI_MINGGU_MINI_ID = ['S', 'S', 'R', 'K', 'J', 'S', 'M'] as const

export type TimelineColorMode = 'status' | 'jenis'

export type TimelineToneKey =
  | 'biru'
  | 'merah'
  | 'hijau'
  | 'kuning'
  | 'abu'
  | 'assurance'
  | 'advisory'
  | 'investigatif'

export interface TimelinePenugasanItem {
  record: PenugasanRecord
  status: StatusInfo
  progres: number
  jumlahLangkah: number
  jumlahTemuan: number
  /** Tanggal mulai dinormalisasi `YYYY-MM-DD` (kosong bila tidak punya tanggal). */
  mulaiIso: string
  /** Tanggal rencana selesai dinormalisasi `YYYY-MM-DD` (minimal >= mulaiIso). */
  selesaiIso: string
  /** Durasi inklusif dalam hari (0 bila tidak punya tanggal). */
  durasiHari: number
}

export interface CalendarDayCell {
  iso: string
  day: number
  month: number
  inMonth: boolean
  isToday: boolean
  isWeekend: boolean
  items: TimelinePenugasanItem[]
  startIds: string[]
  endIds: string[]
}

export interface MonthGrid {
  year: number
  /** 0..11 */
  month: number
  name: string
  shortName: string
  weeks: CalendarDayCell[][]
  /** Penugasan unik yang menyentuh bulan ini (urut mulai → selesai → nama). */
  items: TimelinePenugasanItem[]
  /** Jumlah penugasan unik yang menyentuh bulan ini. */
  itemCount: number
}

export interface WeekBarSegment {
  item: TimelinePenugasanItem
  /** 0..6 */
  startCol: number
  /** 1..7 */
  spanCols: number
  /** Baris vertikal agar bar tidak bertumpuk (0, 1, 2, ...). */
  lane: number
  continuesLeft: boolean
  continuesRight: boolean
}

export interface YearBarPosition {
  leftPct: number
  widthPct: number
  clippedStart: boolean
  clippedEnd: boolean
  durasiHari: number
}

const MS_PER_DAY = 86_400_000

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`
}

export function isoToUtcMs(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function daysInYear(year: number): number {
  return isLeapYear(year) ? 366 : 365
}

export function dayDiffInclusive(startIso: string, endIso: string): number {
  if (!startIso || !endIso) return 0
  const diff = Math.round((isoToUtcMs(endIso) - isoToUtcMs(startIso)) / MS_PER_DAY)
  return Math.max(1, diff + 1)
}

/** Ekstrak tanggal `YYYY-MM-DD` dari string ISO, format tanggal lain, atau objek Date. */
export function parseIsoDate(value: unknown): string {
  if (!value) return ''
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10)
  }
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if (!trimmed) return ''
  const direct = potongTanggal(trimmed)
  if (direct) return direct
  const ymd = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(trimmed)
  if (ymd) {
    return `${ymd[1]}-${pad2(Number(ymd[2]))}-${pad2(Number(ymd[3]))}`
  }
  const parsed = Date.parse(trimmed)
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10)
  }
  return ''
}

/** Normalisasi rentang tanggal satu penugasan. */
export function normalizePenugasanSpan(mulai: unknown, selesai: unknown): {
  mulaiIso: string
  selesaiIso: string
  durasiHari: number
} {
  const m = parseIsoDate(mulai)
  const s = parseIsoDate(selesai)
  if (!m && !s) return { mulaiIso: '', selesaiIso: '', durasiHari: 0 }
  const start = m || s
  const endRaw = s || m
  const end = endRaw < start ? start : endRaw
  return {
    mulaiIso: start,
    selesaiIso: end,
    durasiHari: dayDiffInclusive(start, end),
  }
}

export function toTimelineItem(
  record: PenugasanRecord,
  status: StatusInfo,
  stats?: { progres?: number; langkah?: number; temuan?: number },
): TimelinePenugasanItem {
  const span = normalizePenugasanSpan(record.mulai, record.rencanaSelesai)
  return {
    record,
    status,
    progres: stats?.progres ?? 0,
    jumlahLangkah: stats?.langkah ?? 0,
    jumlahTemuan: stats?.temuan ?? 0,
    ...span,
  }
}

/** Tentukan kunci warna untuk kalender/timeline berdasarkan mode warna aktif. */
export function toneKeyForItem(item: TimelinePenugasanItem, mode: TimelineColorMode): TimelineToneKey {
  if (mode === 'jenis') {
    if (item.record.jenis === 20) return 'advisory'
    if (item.record.jenis === 30) return 'investigatif'
    return 'assurance'
  }
  if (item.status.kind === 'terlambat') return 'merah'
  if (item.status.kind === 'berjalan') return 'biru'
  if (item.status.kind === 'selesai' || item.status.kind === 'terealisasi') return 'hijau'
  if (item.record.statusPersetujuan === 20) return 'kuning'
  if (item.record.statusPersetujuan === 40) return 'merah'
  return 'abu'
}

/**
 * Daftar tahun yang bisa dipilih pada pemilih tahun: semua tahun yang disentuh
 * penugasan, selalu mencakup `currentYear - 1`, `currentYear`, dan `currentYear + 1`.
 */
export function availableTimelineYears(items: TimelinePenugasanItem[], currentYear: number): number[] {
  const years = new Set<number>([currentYear - 1, currentYear, currentYear + 1])
  for (const item of items) {
    if (!item.mulaiIso || !item.selesaiIso) continue
    const yStart = Number(item.mulaiIso.slice(0, 4))
    const yEnd = Number(item.selesaiIso.slice(0, 4))
    if (!Number.isInteger(yStart) || !Number.isInteger(yEnd)) continue
    const lo = Math.max(2000, Math.min(yStart, yEnd))
    const hi = Math.min(2100, Math.max(yStart, yEnd))
    for (let y = lo; y <= hi; y++) years.add(y)
  }
  return [...years].sort((a, b) => a - b)
}

/** Penugasan yang rentangnya beririsan dengan tahun `year`, urut mulai → selesai → nama. */
export function itemsInYear(items: TimelinePenugasanItem[], year: number): TimelinePenugasanItem[] {
  const startOfYear = `${year}-01-01`
  const endOfYear = `${year}-12-31`
  return items
    .filter((item) => item.mulaiIso && item.selesaiIso && item.mulaiIso <= endOfYear && item.selesaiIso >= startOfYear)
    .sort((a, b) => {
      const cmpStart = a.mulaiIso.localeCompare(b.mulaiIso)
      if (cmpStart !== 0) return cmpStart
      const cmpEnd = a.selesaiIso.localeCompare(b.selesaiIso)
      if (cmpEnd !== 0) return cmpEnd
      return a.record.nama.localeCompare(b.record.nama, 'id')
    })
}

/** Semua penugasan yang aktif pada tanggal `isoDate` (`YYYY-MM-DD`). */
export function itemsOnDate(items: TimelinePenugasanItem[], isoDate: string): TimelinePenugasanItem[] {
  if (!isoDate) return []
  return items.filter((item) => item.mulaiIso && item.selesaiIso && item.mulaiIso <= isoDate && item.selesaiIso >= isoDate)
}

/**
 * Pilih tahun awal terbaik saat halaman dibuka: pakai `currentYear` bila ada
 * penugasan di tahun itu; jika kosong, lompat ke tahun terdekat yang berisi data.
 */
export function pickInitialYear(items: TimelinePenugasanItem[], currentYear: number): number {
  if (itemsInYear(items, currentYear).length > 0) return currentYear
  const yearsWithData = new Set<number>()
  for (const item of items) {
    if (!item.mulaiIso || !item.selesaiIso) continue
    const yStart = Number(item.mulaiIso.slice(0, 4))
    const yEnd = Number(item.selesaiIso.slice(0, 4))
    if (!Number.isInteger(yStart) || !Number.isInteger(yEnd)) continue
    for (let y = Math.min(yStart, yEnd); y <= Math.max(yStart, yEnd); y++) yearsWithData.add(y)
  }
  if (yearsWithData.size === 0) return currentYear
  const sorted = [...yearsWithData].sort((a, b) => a - b)
  const atOrBefore = sorted.filter((y) => y <= currentYear)
  return atOrBefore.length > 0 ? atOrBefore[atOrBefore.length - 1] : sorted[0]
}

/** Hitung jumlah penugasan unik yang menyentuh masing-masing tahun pada `years`. */
export function countItemsByYear(items: TimelinePenugasanItem[], years: number[]): Record<number, number> {
  const counts: Record<number, number> = {}
  for (const y of years) {
    counts[y] = itemsInYear(items, y).length
  }
  return counts
}

/**
 * Membangun 12 grid bulan untuk tampilan Google Calendar Year View (Senin–Minggu).
 * Setiap bulan selalu 6 baris x 7 kolom agar tinggi kartu 12 bulan seragam dan rapi.
 */
export function buildYearCalendar(year: number, items: TimelinePenugasanItem[], hariIni: string): MonthGrid[] {
  const yearItems = itemsInYear(items, year)
  const months: MonthGrid[] = []

  for (let month = 0; month < 12; month++) {
    const firstOfMonth = new Date(Date.UTC(year, month, 1))
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
    const monthStartIso = toIsoDate(year, month, 1)
    const monthEndIso = toIsoDate(year, month, daysInMonth)

    const monthItems = yearItems.filter(
      (item) => item.mulaiIso <= monthEndIso && item.selesaiIso >= monthStartIso,
    )

    // JS getUTCDay(): 0 = Minggu, 1 = Senin, ..., 6 = Sabtu → geser agar Senin = 0, Minggu = 6.
    const startOffset = (firstOfMonth.getUTCDay() + 6) % 7
    const gridStartMs = Date.UTC(year, month, 1 - startOffset)

    const weeks: CalendarDayCell[][] = []
    for (let w = 0; w < 6; w++) {
      const row: CalendarDayCell[] = []
      for (let col = 0; col < 7; col++) {
        const d = new Date(gridStartMs + (w * 7 + col) * MS_PER_DAY)
        const cellYear = d.getUTCFullYear()
        const cellMonth = d.getUTCMonth()
        const cellDay = d.getUTCDate()
        const iso = toIsoDate(cellYear, cellMonth, cellDay)
        const inMonth = cellYear === year && cellMonth === month

        const active = inMonth
          ? monthItems.filter((item) => item.mulaiIso <= iso && item.selesaiIso >= iso)
          : yearItems.filter((item) => item.mulaiIso <= iso && item.selesaiIso >= iso)

        row.push({
          iso,
          day: cellDay,
          month: cellMonth,
          inMonth,
          isToday: iso === hariIni,
          isWeekend: col >= 5,
          items: active,
          startIds: active.filter((item) => item.mulaiIso === iso).map((item) => item.record.id),
          endIds: active.filter((item) => item.selesaiIso === iso).map((item) => item.record.id),
        })
      }
      weeks.push(row)
    }

    months.push({
      year,
      month,
      name: NAMA_BULAN_ID[month],
      shortName: NAMA_BULAN_SINGKAT_ID[month],
      weeks,
      items: monthItems,
      itemCount: monthItems.length,
    })
  }

  return months
}

/**
 * Menghitung segmen bar multi-hari untuk satu baris minggu pada tampilan Bulanan
 * (gaya Google Calendar Month View), lengkap dengan lane packing agar tidak bertumpuk.
 */
export function buildMonthWeekSegments(
  week: CalendarDayCell[],
  items: TimelinePenugasanItem[],
): WeekBarSegment[] {
  if (week.length === 0) return []
  const weekStart = week[0].iso
  const weekEnd = week[week.length - 1].iso

  const overlapping = items
    .filter((item) => item.mulaiIso && item.selesaiIso && item.mulaiIso <= weekEnd && item.selesaiIso >= weekStart)
    .map((item) => {
      const clampedStart = item.mulaiIso < weekStart ? weekStart : item.mulaiIso
      const clampedEnd = item.selesaiIso > weekEnd ? weekEnd : item.selesaiIso
      const startCol = Math.max(0, Math.round((isoToUtcMs(clampedStart) - isoToUtcMs(weekStart)) / MS_PER_DAY))
      const endCol = Math.min(6, Math.round((isoToUtcMs(clampedEnd) - isoToUtcMs(weekStart)) / MS_PER_DAY))
      const spanCols = Math.max(1, endCol - startCol + 1)
      return {
        item,
        startCol,
        endCol,
        spanCols,
        continuesLeft: item.mulaiIso < weekStart,
        continuesRight: item.selesaiIso > weekEnd,
      }
    })
    .sort((a, b) => {
      if (a.startCol !== b.startCol) return a.startCol - b.startCol
      if (b.spanCols !== a.spanCols) return b.spanCols - a.spanCols
      return a.item.record.nama.localeCompare(b.item.record.nama, 'id')
    })

  // Setiap lane menyimpan array boolean 7 kolom (terisi atau kosong).
  const lanes: boolean[][] = []
  const segments: WeekBarSegment[] = []

  for (const seg of overlapping) {
    let assignedLane = -1
    for (let i = 0; i < lanes.length; i++) {
      let fits = true
      for (let col = seg.startCol; col <= seg.endCol; col++) {
        if (lanes[i][col]) {
          fits = false
          break
        }
      }
      if (fits) {
        assignedLane = i
        break
      }
    }
    if (assignedLane === -1) {
      assignedLane = lanes.length
      lanes.push(new Array<boolean>(7).fill(false))
    }
    for (let col = seg.startCol; col <= seg.endCol; col++) {
      lanes[assignedLane][col] = true
    }
    segments.push({
      item: seg.item,
      startCol: seg.startCol,
      spanCols: seg.spanCols,
      lane: assignedLane,
      continuesLeft: seg.continuesLeft,
      continuesRight: seg.continuesRight,
    })
  }

  return segments
}

/**
 * Posisi horizontal bar penugasan pada timeline tahunan Jan–Des (persen 0..100).
 * Bagian di luar tahun dipotong rapi dengan penanda `clippedStart`/`clippedEnd`.
 */
export function computeYearBarPosition(item: TimelinePenugasanItem, year: number): YearBarPosition | null {
  if (!item.mulaiIso || !item.selesaiIso) return null
  const yearStartIso = `${year}-01-01`
  const yearEndIso = `${year}-12-31`
  if (item.selesaiIso < yearStartIso || item.mulaiIso > yearEndIso) return null

  const yearStartMs = Date.UTC(year, 0, 1)
  const totalDays = daysInYear(year)

  const clippedStart = item.mulaiIso < yearStartIso
  const clippedEnd = item.selesaiIso > yearEndIso

  const startIso = clippedStart ? yearStartIso : item.mulaiIso
  const endIso = clippedEnd ? yearEndIso : item.selesaiIso

  const startOffset = Math.round((isoToUtcMs(startIso) - yearStartMs) / MS_PER_DAY)
  const spanDays = Math.max(1, Math.round((isoToUtcMs(endIso) - isoToUtcMs(startIso)) / MS_PER_DAY) + 1)

  const leftPct = (startOffset / totalDays) * 100
  const widthPct = Math.max((spanDays / totalDays) * 100, 1.1)

  return {
    leftPct,
    widthPct: Math.min(widthPct, 100 - leftPct),
    clippedStart,
    clippedEnd,
    durasiHari: item.durasiHari,
  }
}

/** Posisi garis vertikal "Hari ini" pada timeline tahunan (0..100), atau null bila bukan tahun ini. */
export function todayPositionInYear(hariIni: string, year: number): number | null {
  const iso = potongTanggal(hariIni)
  if (!iso || Number(iso.slice(0, 4)) !== year) return null
  const yearStartMs = Date.UTC(year, 0, 1)
  const dayIndex = Math.round((isoToUtcMs(iso) - yearStartMs) / MS_PER_DAY)
  return ((dayIndex + 0.5) / daysInYear(year)) * 100
}
