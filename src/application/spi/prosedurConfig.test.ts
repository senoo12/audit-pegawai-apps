import { describe, expect, it } from 'vitest'
import bawaan from '../../config/prosedurBawaan.json'
import { parseKonfigurasi, ringkasImpor, serialisasiKonfigurasi } from './prosedurConfig'

const CONTOH = {
  versi: 2,
  roles: ['Auditor Tata Kelola', 'Kepala SPI', 'Superuser'],
  akses: { 'Auditor Tata Kelola': { beranda: 'lihat', renstra: 'edit', alur: '' } },
  pegawai: ['Arief Rahardjo'],
  peranTim: ['Ketua Tim Audit'],
  tpl: {
    Assurance: [
      ['Perencanaan', [
        ['6.1.10', 'Pembuatan KAK', 'Dokumen pre-audit', '', '', 1],
        ['6.1.12', 'Pembuatan SPRINT', 'Dokumen SPRINT'],
      ]],
    ],
  },
  final: { Assurance: '6.1.12' },
  flows: { 'Audit Universe': ['Kepala SPI'] },
}

describe('parseKonfigurasi', () => {
  it('menerima konfigurasi valid dan menormalkan baris langkah', () => {
    const hasil = parseKonfigurasi(JSON.stringify(CONTOH))
    expect(hasil.ok).toBe(true)
    if (!hasil.ok) return
    const langkah = hasil.config.tpl.Assurance?.[0].langkah ?? []
    expect(langkah[0].perluPersetujuan).toBe(false)
    expect(langkah[1].perluPersetujuan).toBe(true)
    expect(hasil.config.akses['Auditor Tata Kelola'].renstra).toBe(2)
    expect(hasil.config.akses['Auditor Tata Kelola'].alur).toBe(0)
  })

  it('round-trip: serialisasi stabil dan isi tidak berubah', () => {
    const awal = parseKonfigurasi(JSON.stringify(CONTOH))
    if (!awal.ok) throw new Error('contoh harus valid')
    const ulang = parseKonfigurasi(serialisasiKonfigurasi(awal.config))
    if (!ulang.ok) throw new Error('hasil serialisasi harus valid')
    // Halaman yang tidak disebut dilengkapi dengan level 0 saat serialisasi.
    expect(ulang.config.akses['Auditor Tata Kelola']).toMatchObject({ beranda: 1, renstra: 2, alur: 0, ai: 0 })
    expect({ ...ulang.config, akses: {} }).toEqual({ ...awal.config, akses: {} })
    expect(parseKonfigurasi(serialisasiKonfigurasi(ulang.config))).toEqual(ulang)
  })

  it('menolak JSON rusak, jenis/halaman/dokumen tidak dikenal, dan kode ganda', () => {
    expect(parseKonfigurasi('{').ok).toBe(false)
    expect(parseKonfigurasi('').ok).toBe(false)
    const buruk = {
      ...CONTOH,
      akses: { 'Auditor Tata Kelola': { halamanAneh: 'edit' } },
      tpl: { Lain: [] },
      flows: { Aneh: ['Kepala SPI'] },
    }
    const hasil = parseKonfigurasi(JSON.stringify(buruk))
    expect(hasil.ok).toBe(false)
    if (hasil.ok) return
    expect(hasil.errors.length).toBeGreaterThanOrEqual(3)

    const ganda = { ...CONTOH, tpl: { Assurance: [['F', [['1', 'a'], ['1', 'b']]]] } }
    expect(parseKonfigurasi(JSON.stringify(ganda)).ok).toBe(false)
  })

  it('menolak final yang menunjuk kode tidak ada dan peran yang tidak terdaftar', () => {
    expect(parseKonfigurasi(JSON.stringify({ ...CONTOH, final: { Assurance: '9.9' } })).ok).toBe(false)
    expect(parseKonfigurasi(JSON.stringify({ ...CONTOH, flows: { 'Audit Universe': ['Tidak Ada'] } })).ok).toBe(false)
  })
})

describe('ringkasImpor', () => {
  it('menghitung yang akan dibuat', () => {
    const hasil = parseKonfigurasi(JSON.stringify(CONTOH))
    if (!hasil.ok) throw new Error('contoh harus valid')
    const ringkas = ringkasImpor(hasil.config, { peran: ['kepala spi', 'Superuser'], pegawai: [], peranTim: ['Ketua Tim Audit'] })
    expect(ringkas.peranPerluDibuat).toEqual(['Auditor Tata Kelola'])
    expect(ringkas.pegawaiBaru).toEqual(['Arief Rahardjo'])
    expect(ringkas.peranTimBaru).toEqual([])
    expect(ringkas.fase).toBe(1)
    expect(ringkas.langkah).toBe(2)
  })
})

describe('kode langkah kosong', () => {
  it('diizinkan, tetapi kode terisi yang ganda ditolak', () => {
    const kosong = { ...CONTOH, tpl: { Advisory: [['F', [['', 'a'], ['', 'b']]]] }, final: {} }
    expect(parseKonfigurasi(JSON.stringify(kosong)).ok).toBe(true)
  })
})

describe('konfigurasi bawaan', () => {
  it('lolos validasi dan memuat tiga jenis templat', () => {
    const hasil = parseKonfigurasi(JSON.stringify(bawaan))
    expect(hasil.ok).toBe(true)
    if (!hasil.ok) return
    expect(Object.keys(hasil.config.tpl).sort()).toEqual(['Advisory', 'Assurance', 'Investigatif'])
    expect(hasil.config.final.Assurance).toBe('6.3.4')
  })
})
