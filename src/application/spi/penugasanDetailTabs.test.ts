import { describe, expect, it } from 'vitest'
import {
  dataProsedurKerjaContoh,
  infoKategoriUmum,
  JENIS_ADVISORY,
  JENIS_ASSURANCE,
  JENIS_INVESTIGATIF,
  KATEGORI_UMUM_OPTIONS,
  konfigurasiTabDetail,
} from './penugasanDetailTabs'

describe('konfigurasiTabDetail', () => {
  it('mengembalikan 4 tab untuk Assurance: Penugasan, Prosedur audit, Temuan, Tindak lanjut', () => {
    const cfg = konfigurasiTabDetail(JENIS_ASSURANCE)
    expect(cfg.tabPenugasan).toBe('Penugasan')
    expect(cfg.tabProsedur).toBe('Prosedur audit')
    expect(cfg.tabTemuan).toBe('Temuan')
    expect(cfg.tabTindakLanjut).toBe('Tindak lanjut')
  })

  it('mengembalikan 4 tab untuk Investigatif: Penugasan, Prosedur audit, Temuan, Tindak lanjut', () => {
    const cfg = konfigurasiTabDetail(JENIS_INVESTIGATIF)
    expect(cfg.tabPenugasan).toBe('Penugasan')
    expect(cfg.tabProsedur).toBe('Prosedur audit')
    expect(cfg.tabTemuan).toBe('Temuan')
    expect(cfg.tabTindakLanjut).toBe('Tindak lanjut')
  })

  it('mengembalikan 4 tab untuk Advisory: Penugasan, Langkah kerja, Ruang perbaikan, Saran', () => {
    const cfg = konfigurasiTabDetail(JENIS_ADVISORY)
    expect(cfg.tabPenugasan).toBe('Penugasan')
    expect(cfg.tabProsedur).toBe('Langkah kerja')
    expect(cfg.tabTemuan).toBe('Ruang perbaikan')
    expect(cfg.tabTindakLanjut).toBe('Saran')
  })
})

describe('dataProsedurKerjaContoh', () => {
  it('menyediakan data contoh berbeda untuk Assurance, Investigatif, dan Advisory', () => {
    const assurance = dataProsedurKerjaContoh(JENIS_ASSURANCE)
    const investigatif = dataProsedurKerjaContoh(JENIS_INVESTIGATIF)
    const advisory = dataProsedurKerjaContoh(JENIS_ADVISORY)
    expect(assurance.length).toBeGreaterThan(0)
    expect(investigatif.length).toBeGreaterThan(0)
    expect(advisory.length).toBeGreaterThan(0)
    expect(assurance[0].kode).not.toBe(investigatif[0].kode)
    expect(advisory[0].kode).not.toBe(assurance[0].kode)
  })
})

describe('infoKategoriUmum', () => {
  it('memetakan kode 10, 20, 30 ke Mayor, Minor, dan Catatan', () => {
    expect(KATEGORI_UMUM_OPTIONS.map((o) => [o.value, o.label])).toEqual([
      [10, 'Mayor'],
      [20, 'Minor'],
      [30, 'Catatan'],
    ])
    expect(infoKategoriUmum(10)?.label).toBe('Mayor')
    expect(infoKategoriUmum(20)?.label).toBe('Minor')
    expect(infoKategoriUmum(30)?.label).toBe('Catatan')
    expect(infoKategoriUmum(99)).toBeNull()
  })
})
