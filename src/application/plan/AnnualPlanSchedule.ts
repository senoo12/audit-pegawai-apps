import type { AnnualPlanRecord } from './AnnualPlanService'

/**
 * Perhitungan tampilan jadwal Annual Plan (murni, tanpa I/O).
 * Semua tanggal dibaca dalam waktu lokal pengguna, sama seperti Quartile.
 */

function yearStart(year: number): number {
  return new Date(year, 0, 1).getTime()
}

function quarterRange(year: number, q: number): [number, number] {
  return [new Date(year, (q - 1) * 3, 1).getTime(), new Date(year, q * 3, 1).getTime()]
}

function span(record: AnnualPlanRecord): [number, number] | null {
  const s = Date.parse(record.startDate)
  const e = Date.parse(record.endDate)
  if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return null
  return [s, e]
}

/** Tahun-tahun yang disentuh proyek (urut naik). */
export function planYears(records: AnnualPlanRecord[]): number[] {
  const years = new Set<number>()
  for (const r of records) {
    const range = span(r)
    if (!range) continue
    for (let y = new Date(range[0]).getFullYear(); y <= new Date(range[1]).getFullYear(); y++) years.add(y)
  }
  return [...years].sort((a, b) => a - b)
}

/** Proyek yang rentangnya beririsan dengan tahun tersebut. */
export function recordsInYear(records: AnnualPlanRecord[], year: number): AnnualPlanRecord[] {
  const from = yearStart(year)
  const to = yearStart(year + 1)
  return records.filter((r) => {
    const range = span(r)
    return range !== null && range[0] < to && range[1] > from
  })
}

/**
 * Posisi bar Gantt dalam tahun (persen 0–100). Bagian di luar tahun dipotong;
 * `clippedStart/End` = true bila proyek berlanjut dari/ke tahun lain.
 */
export function barPosition(record: AnnualPlanRecord, year: number) {
  const range = span(record)
  if (!range) return null
  const from = yearStart(year)
  const to = yearStart(year + 1)
  const s = Math.max(range[0], from)
  const e = Math.min(range[1], to)
  if (e <= s) return null
  const total = to - from
  return {
    left: ((s - from) / total) * 100,
    width: Math.max(((e - s) / total) * 100, 0.8), // minimal terlihat
    clippedStart: range[0] < from,
    clippedEnd: range[1] > to,
  }
}

/**
 * Jam per triwulan pada tahun tersebut. Jam proyek dibagi proporsional
 * terhadap lama waktu proyek di tiap triwulan.
 */
export function hoursByQuarter(records: AnnualPlanRecord[], year: number): number[] {
  const result = [0, 0, 0, 0]
  for (const r of records) {
    const range = span(r)
    if (!range || !Number.isFinite(r.hours)) continue
    const duration = range[1] - range[0]
    for (let q = 1; q <= 4; q++) {
      const [qs, qe] = quarterRange(year, q)
      const overlap = Math.min(range[1], qe) - Math.max(range[0], qs)
      if (overlap > 0) result[q - 1] += (r.hours * overlap) / duration
    }
  }
  return result.map((h) => Math.round(h))
}
