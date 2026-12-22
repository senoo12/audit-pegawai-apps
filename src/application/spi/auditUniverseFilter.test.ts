import { describe, expect, it } from 'vitest'
import {
  FILTER_AUDIT_UNIVERSE_DEFAULT,
  adaFilterAuditUniverseAktif,
  adaFilterPenyaringanAktif,
  daftarUnitAuditUniverse,
  filterAuditUniverse,
  tingkatDariSkor,
} from './auditUniverseFilter'
import type { AuditUniverseRecord } from './spiTypes'

const KATEGORI: Record<number, string> = {
  10: 'Operasional',
  20: 'Keuangan',
  30: 'Teknologi',
  50: 'Kepatuhan',
}

const SAMPLE: AuditUniverseRecord[] = [
  {
    id: 'au-1',
    versiId: 'v-1',
    versiNama: 'Daftar 2026',
    namaObjek: 'Operasional Pelabuhan Merak',
    unitFungsi: 'Cabang Merak',
    kategori: 10,
    tingkatRisiko: 10,
    kemungkinan: 5,
    dampak: 4,
    skorRisiko: 20,
    ditambahkanOleh: 'Budi Santoso',
    jabatanPembuat: 'Auditor Madya',
  },
  {
    id: 'au-2',
    versiId: 'v-1',
    versiNama: 'Daftar 2026',
    namaObjek: 'Pengelolaan Kas Harian',
    unitFungsi: 'Divisi Keuangan',
    kategori: 20,
    tingkatRisiko: 20,
    kemungkinan: 3,
    dampak: 3,
    skorRisiko: 9,
    ditambahkanOleh: 'Siti Rahma',
    jabatanPembuat: 'Auditor Muda',
  },
  {
    id: 'au-3',
    versiId: 'v-1',
    versiNama: 'Daftar 2026',
    namaObjek: 'Keamanan Aplikasi Tiket',
    unitFungsi: 'Divisi TI',
    kategori: 30,
    tingkatRisiko: 30,
    kemungkinan: 2,
    dampak: 3,
    skorRisiko: 6,
    ditambahkanOleh: 'Andi Wijaya',
    jabatanPembuat: 'Auditor TI',
  },
  {
    id: 'au-4',
    versiId: 'v-1',
    versiNama: 'Daftar 2026',
    namaObjek: 'Kepatuhan Keselamatan Kapal',
    unitFungsi: 'Cabang Merak',
    kategori: 50,
    tingkatRisiko: null,
    kemungkinan: 4,
    dampak: 4,
    skorRisiko: null,
    ditambahkanOleh: '',
    jabatanPembuat: '',
  },
]

const RENSTRA_MAP = new Map<string, number[]>([
  ['au-1', [2025, 2026]],
  ['au-3', [2026]],
])

describe('auditUniverseFilter', () => {
  it('menghitung tingkat risiko dari skor', () => {
    expect(tingkatDariSkor(20)).toBe('tinggi')
    expect(tingkatDariSkor(15)).toBe('tinggi')
    expect(tingkatDariSkor(14)).toBe('sedang')
    expect(tingkatDariSkor(8)).toBe('sedang')
    expect(tingkatDariSkor(7)).toBe('rendah')
  })

  it('mengekstrak daftar unit unik terurut alfabetis', () => {
    expect(daftarUnitAuditUniverse(SAMPLE)).toEqual(['Cabang Merak', 'Divisi Keuangan', 'Divisi TI'])
  })

  it('menyaring berdasarkan teks query termasuk pembuat, jabatan, kategori, dan tahun Renstra', () => {
    expect(
      filterAuditUniverse(SAMPLE, { ...FILTER_AUDIT_UNIVERSE_DEFAULT, query: 'siti' }, RENSTRA_MAP, KATEGORI).map((i) => i.id),
    ).toEqual(['au-2'])

    expect(
      filterAuditUniverse(SAMPLE, { ...FILTER_AUDIT_UNIVERSE_DEFAULT, query: 'auditor ti' }, RENSTRA_MAP, KATEGORI).map((i) => i.id),
    ).toEqual(['au-3'])

    expect(
      filterAuditUniverse(SAMPLE, { ...FILTER_AUDIT_UNIVERSE_DEFAULT, query: '2025' }, RENSTRA_MAP, KATEGORI).map((i) => i.id),
    ).toEqual(['au-1'])

    expect(
      filterAuditUniverse(SAMPLE, { ...FILTER_AUDIT_UNIVERSE_DEFAULT, query: 'kepatuhan' }, RENSTRA_MAP, KATEGORI).map((i) => i.id),
    ).toEqual(['au-4'])
  })

  it('menyaring berdasarkan kategori, tingkat risiko, unit, dan status Renstra sekaligus', () => {
    expect(
      filterAuditUniverse(SAMPLE, { ...FILTER_AUDIT_UNIVERSE_DEFAULT, tingkatRisiko: 'tinggi' }, RENSTRA_MAP, KATEGORI).map((i) => i.id),
    ).toEqual(['au-1', 'au-4'])

    expect(
      filterAuditUniverse(
        SAMPLE,
        { ...FILTER_AUDIT_UNIVERSE_DEFAULT, unitFungsi: 'Cabang Merak', statusRenstra: 'belum' },
        RENSTRA_MAP,
        KATEGORI,
      ).map((i) => i.id),
    ).toEqual(['au-4'])

    expect(
      filterAuditUniverse(
        SAMPLE,
        { ...FILTER_AUDIT_UNIVERSE_DEFAULT, kategori: '30', statusRenstra: 'masuk' },
        RENSTRA_MAP,
        KATEGORI,
      ).map((i) => i.id),
    ).toEqual(['au-3'])
  })

  it('mengurutkan berdasarkan skor atau nama', () => {
    expect(
      filterAuditUniverse(SAMPLE, { ...FILTER_AUDIT_UNIVERSE_DEFAULT, urut: 'skor_desc' }, RENSTRA_MAP, KATEGORI).map((i) => i.id),
    ).toEqual(['au-1', 'au-4', 'au-2', 'au-3'])

    expect(
      filterAuditUniverse(SAMPLE, { ...FILTER_AUDIT_UNIVERSE_DEFAULT, urut: 'skor_asc' }, RENSTRA_MAP, KATEGORI).map((i) => i.id),
    ).toEqual(['au-3', 'au-2', 'au-4', 'au-1'])

    expect(
      filterAuditUniverse(SAMPLE, { ...FILTER_AUDIT_UNIVERSE_DEFAULT, urut: 'nama_asc' }, RENSTRA_MAP, KATEGORI).map((i) => i.id),
    ).toEqual(['au-3', 'au-4', 'au-1', 'au-2'])

    expect(
      filterAuditUniverse(SAMPLE, { ...FILTER_AUDIT_UNIVERSE_DEFAULT, urut: 'nama_desc' }, RENSTRA_MAP, KATEGORI).map((i) => i.id),
    ).toEqual(['au-2', 'au-1', 'au-4', 'au-3'])
  })

  it('mendeteksi status filter aktif', () => {
    expect(adaFilterPenyaringanAktif(FILTER_AUDIT_UNIVERSE_DEFAULT)).toBe(false)
    expect(adaFilterAuditUniverseAktif(FILTER_AUDIT_UNIVERSE_DEFAULT)).toBe(false)
    expect(adaFilterPenyaringanAktif({ ...FILTER_AUDIT_UNIVERSE_DEFAULT, urut: 'nama_asc' })).toBe(false)
    expect(adaFilterAuditUniverseAktif({ ...FILTER_AUDIT_UNIVERSE_DEFAULT, urut: 'nama_asc' })).toBe(true)
    expect(adaFilterPenyaringanAktif({ ...FILTER_AUDIT_UNIVERSE_DEFAULT, statusRenstra: 'masuk' })).toBe(true)
  })
})
