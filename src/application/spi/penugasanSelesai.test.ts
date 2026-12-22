import { describe, expect, it } from 'vitest'
import {
  formatRupiah,
  LABEL_BELUM_ADA_REALISASI_BIAYA,
  tampilanRealisasiBiaya,
} from './penugasanSelesai'

describe('tampilanRealisasiBiaya', () => {
  it('menampilkan "Belum ada realisasi biaya" jika penugasan belum selesai meski nilai biaya ada', () => {
    for (const statusKind of ['belumDisetujui', 'belumAdaLangkah', 'berjalan', 'terlambat'] as const) {
      expect(tampilanRealisasiBiaya(statusKind, 25_000_000)).toEqual({
        ada: false,
        teks: LABEL_BELUM_ADA_REALISASI_BIAYA,
      })
      expect(tampilanRealisasiBiaya(statusKind, null)).toEqual({
        ada: false,
        teks: LABEL_BELUM_ADA_REALISASI_BIAYA,
      })
    }
  })

  it('menampilkan nominal rupiah jika status selesai atau terealisasi dan biaya terisi', () => {
    expect(tampilanRealisasiBiaya('selesai', 284_715_000)).toEqual({
      ada: true,
      teks: formatRupiah(284_715_000),
    })
    expect(tampilanRealisasiBiaya('terealisasi', 15_000_000)).toEqual({
      ada: true,
      teks: formatRupiah(15_000_000),
    })
    expect(tampilanRealisasiBiaya('terealisasi', 0)).toEqual({
      ada: true,
      teks: formatRupiah(0),
    })
  })

  it('menampilkan "Belum ada realisasi biaya" jika sudah selesai namun biaya kosong atau tidak valid', () => {
    expect(tampilanRealisasiBiaya('selesai', null)).toEqual({
      ada: false,
      teks: LABEL_BELUM_ADA_REALISASI_BIAYA,
    })
    expect(tampilanRealisasiBiaya('terealisasi', undefined)).toEqual({
      ada: false,
      teks: LABEL_BELUM_ADA_REALISASI_BIAYA,
    })
    expect(tampilanRealisasiBiaya('selesai', Number.NaN)).toEqual({
      ada: false,
      teks: LABEL_BELUM_ADA_REALISASI_BIAYA,
    })
  })
})
