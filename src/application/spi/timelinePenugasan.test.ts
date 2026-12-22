import { describe, expect, it } from 'vitest'
import type { StatusInfo } from './berandaTypes'
import type { PenugasanRecord } from './spiTypes'
import {
  availableTimelineYears,
  buildMonthWeekSegments,
  buildYearCalendar,
  computeYearBarPosition,
  countItemsByYear,
  dayDiffInclusive,
  itemsInYear,
  itemsOnDate,
  normalizePenugasanSpan,
  parseIsoDate,
  pickInitialYear,
  todayPositionInYear,
  toneKeyForItem,
  toTimelineItem,
  type TimelinePenugasanItem,
} from './timelinePenugasan'

const STATUS_BERJALAN: StatusInfo = { kind: 'berjalan', label: 'Berjalan', tone: 'biru' }
const STATUS_TERLAMBAT: StatusInfo = { kind: 'terlambat', label: 'Terlambat', tone: 'merah' }
const STATUS_SELESAI: StatusInfo = { kind: 'selesai', label: 'Selesai', tone: 'hijau' }
const STATUS_DRAF: StatusInfo = { kind: 'belumDisetujui', label: 'Draf', tone: 'abu' }

function makePenugasan(overrides: Partial<PenugasanRecord> = {}): PenugasanRecord {
  return {
    id: overrides.id ?? 'p-1',
    nama: overrides.nama ?? 'Audit Operasional Cabang Merak',
    jenis: overrides.jenis ?? 10,
    auditee: overrides.auditee ?? 'Cabang Merak',
    mulai: overrides.mulai ?? '2026-03-01T00:00:00Z',
    rencanaSelesai: overrides.rencanaSelesai ?? '2026-03-15T00:00:00Z',
    statusPersetujuan: overrides.statusPersetujuan ?? 30,
    picAuditee: overrides.picAuditee ?? 'Budi',
    biaya: overrides.biaya ?? null,
    itemRenstraId: overrides.itemRenstraId ?? null,
    itemRenstraJudul: overrides.itemRenstraJudul ?? '',
    anggota: overrides.anggota ?? [],
  }
}

function makeItem(overrides: Partial<PenugasanRecord> = {}, status: StatusInfo = STATUS_BERJALAN): TimelinePenugasanItem {
  return toTimelineItem(makePenugasan(overrides), status, { progres: 45, langkah: 10, temuan: 2 })
}

describe('timelinePenugasan', () => {
  it('menormalisasi rentang tanggal dan menangani kasus kosong atau terbalik', () => {
    expect(normalizePenugasanSpan('2026-04-01T00:00:00Z', '2026-04-10T00:00:00Z')).toEqual({
      mulaiIso: '2026-04-01',
      selesaiIso: '2026-04-10',
      durasiHari: 10,
    })
    expect(normalizePenugasanSpan('2026-04-10', '2026-04-05')).toEqual({
      mulaiIso: '2026-04-10',
      selesaiIso: '2026-04-10',
      durasiHari: 1,
    })
    expect(normalizePenugasanSpan('2026-04-10', '')).toEqual({
      mulaiIso: '2026-04-10',
      selesaiIso: '2026-04-10',
      durasiHari: 1,
    })
    expect(normalizePenugasanSpan('', '')).toEqual({
      mulaiIso: '',
      selesaiIso: '',
      durasiHari: 0,
    })
    expect(dayDiffInclusive('2026-01-01', '2026-01-01')).toBe(1)
  })

  it('mengumpulkan daftar tahun yang mencakup penugasan lintas tahun dan tahun sekitar', () => {
    const items = [
      makeItem({ id: 'p-1', mulai: '2024-11-10', rencanaSelesai: '2025-02-01' }),
      makeItem({ id: 'p-2', mulai: '2028-05-01', rencanaSelesai: '2028-06-01' }),
    ]
    expect(availableTimelineYears(items, 2026)).toEqual([2024, 2025, 2026, 2027, 2028])
  })

  it('menyaring dan mengurutkan penugasan dalam tahun tertentu termasuk lintas tahun', () => {
    const items = [
      makeItem({ id: 'p-late', nama: 'B', mulai: '2026-06-01', rencanaSelesai: '2026-07-01' }),
      makeItem({ id: 'p-cross', nama: 'Cross', mulai: '2025-12-15', rencanaSelesai: '2026-01-20' }),
      makeItem({ id: 'p-other', nama: 'Other', mulai: '2025-01-01', rencanaSelesai: '2025-02-01' }),
    ]
    const result = itemsInYear(items, 2026)
    expect(result.map((i) => i.record.id)).toEqual(['p-cross', 'p-late'])
  })

  it('membangun 12 bulan kalender tahunan dengan 6 minggu x 7 hari dan penanda hari ini', () => {
    const item = makeItem({ id: 'p-1', mulai: '2026-02-27', rencanaSelesai: '2026-03-02' })
    const months = buildYearCalendar(2026, [item], '2026-03-01')

    expect(months).toHaveLength(12)
    expect(months[1].name).toBe('Februari')
    expect(months[1].itemCount).toBe(1)
    expect(months[2].name).toBe('Maret')
    expect(months[2].itemCount).toBe(1)
    expect(months[0].itemCount).toBe(0)

    for (const m of months) {
      expect(m.weeks).toHaveLength(6)
      for (const w of m.weeks) expect(w).toHaveLength(7)
    }

    const marchCells = months[2].weeks.flat().filter((c) => c.inMonth)
    const march1 = marchCells.find((c) => c.iso === '2026-03-01')
    const march2 = marchCells.find((c) => c.iso === '2026-03-02')
    expect(march1?.isToday).toBe(true)
    expect(march1?.items.map((i) => i.record.id)).toEqual(['p-1'])
    expect(march2?.endIds).toEqual(['p-1'])

    const feb27 = months[1].weeks.flat().find((c) => c.inMonth && c.iso === '2026-02-27')
    expect(feb27?.startIds).toEqual(['p-1'])
  })

  it('menyusun lane segmen mingguan tanpa tumpang tindih untuk tampilan bulanan', () => {
    const a = makeItem({ id: 'a', nama: 'A', mulai: '2026-03-02', rencanaSelesai: '2026-03-06' })
    const b = makeItem({ id: 'b', nama: 'B', mulai: '2026-03-04', rencanaSelesai: '2026-03-10' })
    const c = makeItem({ id: 'c', nama: 'C', mulai: '2026-03-07', rencanaSelesai: '2026-03-08' })
    const months = buildYearCalendar(2026, [a, b, c], '2026-03-04')
    // Minggu yang berisi 2026-03-02 (Senin) s.d. 2026-03-08 (Minggu)
    const targetWeek = months[2].weeks.find((w) => w[0].iso === '2026-03-02')
    expect(targetWeek).toBeDefined()

    const segments = buildMonthWeekSegments(targetWeek!, [a, b, c])
    const segA = segments.find((s) => s.item.record.id === 'a')!
    const segB = segments.find((s) => s.item.record.id === 'b')!
    const segC = segments.find((s) => s.item.record.id === 'c')!

    expect(segA.startCol).toBe(0)
    expect(segA.spanCols).toBe(5)
    expect(segA.lane).toBe(0)

    expect(segB.startCol).toBe(2)
    expect(segB.spanCols).toBe(5)
    expect(segB.continuesRight).toBe(true)
    expect(segB.lane).toBe(1)

    // C dimulai kolom 5 (Sabtu), jadi bisa mengisi ulang lane 0 setelah A selesai di kolom 4!
    expect(segC.startCol).toBe(5)
    expect(segC.spanCols).toBe(2)
    expect(segC.lane).toBe(0)
  })

  it('menghitung posisi bar tahunan dan memotong rentang lintas tahun', () => {
    const cross = makeItem({ id: 'x', mulai: '2025-12-01', rencanaSelesai: '2026-01-31' })
    const pos = computeYearBarPosition(cross, 2026)
    expect(pos).not.toBeNull()
    expect(pos!.clippedStart).toBe(true)
    expect(pos!.clippedEnd).toBe(false)
    expect(pos!.leftPct).toBeCloseTo(0, 4)
    expect(pos!.widthPct).toBeCloseTo((31 / 365) * 100, 3)

    expect(computeYearBarPosition(cross, 2027)).toBeNull()
    expect(todayPositionInYear('2026-01-01', 2026)).toBeCloseTo((0.5 / 365) * 100, 4)
    expect(todayPositionInYear('2026-01-01', 2025)).toBeNull()
  })

  it('memetakan warna sesuai mode status dan jenis serta menemukan penugasan per tanggal', () => {
    const i1 = makeItem({ id: '1', jenis: 10, mulai: '2026-05-01', rencanaSelesai: '2026-05-10' }, STATUS_BERJALAN)
    const i2 = makeItem({ id: '2', jenis: 20, mulai: '2026-05-05', rencanaSelesai: '2026-05-20' }, STATUS_TERLAMBAT)
    const i3 = makeItem({ id: '3', jenis: 30, statusPersetujuan: 20 }, STATUS_DRAF)
    const i4 = makeItem({ id: '4', jenis: 10 }, STATUS_SELESAI)

    expect(toneKeyForItem(i1, 'status')).toBe('biru')
    expect(toneKeyForItem(i2, 'status')).toBe('merah')
    expect(toneKeyForItem(i3, 'status')).toBe('kuning')
    expect(toneKeyForItem(i4, 'status')).toBe('hijau')

    expect(toneKeyForItem(i1, 'jenis')).toBe('assurance')
    expect(toneKeyForItem(i2, 'jenis')).toBe('advisory')
    expect(toneKeyForItem(i3, 'jenis')).toBe('investigatif')

    expect(itemsOnDate([i1, i2], '2026-05-06').map((i) => i.record.id)).toEqual(['1', '2'])
    expect(itemsOnDate([i1, i2], '2026-05-02').map((i) => i.record.id)).toEqual(['1'])
    expect(itemsOnDate([i1, i2], '2026-06-01')).toEqual([])
  })

  it('mem-parsing berbagai format tanggal dan memilih tahun awal yang memiliki data', () => {
    expect(parseIsoDate('2026-4-5')).toBe('2026-04-05')
    expect(parseIsoDate(new Date('2025-08-17T00:00:00Z'))).toBe('2025-08-17')
    expect(parseIsoDate('2025-08-17T07:30:00+07:00')).toBe('2025-08-17')
    expect(parseIsoDate('')).toBe('')

    const only2025 = [makeItem({ id: 'old', mulai: '2025-02-01', rencanaSelesai: '2025-04-01' })]
    expect(pickInitialYear(only2025, 2026)).toBe(2025)
    expect(pickInitialYear([], 2026)).toBe(2026)

    const counts = countItemsByYear(only2025, [2025, 2026])
    expect(counts).toEqual({ 2025: 1, 2026: 0 })
  })
})
