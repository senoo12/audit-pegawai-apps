import { describe, expect, it } from 'vitest'
import { susunDataGrafikBeranda } from './berandaCharts'
import type { BerandaData } from './berandaTypes'

const DATA_CONTOH: BerandaData = {
  penugasan: [
    {
      id: 'p-1',
      nama: 'Audit Operasional',
      mulai: '2026-10-01',
      rencanaSelesai: '2026-12-30',
      statusPersetujuan: 30,
      statusPersetujuanLabel: 'Disetujui',
      langkah: [
        {
          id: 'l-1', penugasanId: 'p-1', kode: '1.1', nama: 'Persiapan', fase: 'F1',
          rencanaSelesai: '2026-12-10', realisasiSelesai: '2026-12-09', statusPersetujuan: 20, urutanFase: 1, urutanLangkah: 1,
        },
        {
          id: 'l-2', penugasanId: 'p-1', kode: '1.2', nama: 'Pelaksanaan', fase: 'F2',
          rencanaSelesai: '2026-12-25', realisasiSelesai: null, statusPersetujuan: 0, urutanFase: 2, urutanLangkah: 2,
        },
      ],
    },
    {
      id: 'p-2',
      nama: 'Audit Keuangan',
      mulai: '2026-09-01',
      rencanaSelesai: '2026-11-30',
      statusPersetujuan: 30,
      statusPersetujuanLabel: 'Disetujui',
      langkah: [
        {
          id: 'l-3', penugasanId: 'p-2', kode: '2.1', nama: 'Pengujian', fase: 'F1',
          rencanaSelesai: '2026-12-10', realisasiSelesai: null, statusPersetujuan: 0, urutanFase: 1, urutanLangkah: 1,
        },
      ],
    },
    {
      id: 'p-3',
      nama: 'Audit TI',
      mulai: '2026-08-01',
      rencanaSelesai: '2026-10-15',
      statusPersetujuan: 30,
      statusPersetujuanLabel: 'Disetujui',
      langkah: [
        {
          id: 'l-4', penugasanId: 'p-3', kode: '3.1', nama: 'Laporan', fase: 'F1',
          rencanaSelesai: '2026-10-15', realisasiSelesai: '2026-10-14', statusPersetujuan: 20, urutanFase: 1, urutanLangkah: 1,
        },
      ],
    },
  ],
  temuan: [
    { id: 't-1', kode: 'T-01', judul: 'Temuan 1', target: '2026-12-20', status: 10, statusLabel: 'Open', tingkatRisiko: 10, risikoLabel: 'Tinggi' },
    { id: 't-2', kode: 'T-02', judul: 'Temuan 2', target: '2026-12-20', status: 40, statusLabel: 'Closed', tingkatRisiko: 20, risikoLabel: 'Sedang' },
    { id: 't-3', kode: 'T-03', judul: 'Temuan 3', target: '2026-12-20', status: 20, statusLabel: 'Dalam proses', tingkatRisiko: 10, risikoLabel: 'Tinggi' },
  ],
  persetujuan: [
    { id: 'ps-1', judul: 'Penugasan 1', jenisDokumen: 30, status: 20, tanggalDiajukan: '2026-11-05', penugasanId: 'p-1', temuanId: null },
    { id: 'ps-2', judul: 'Output 1', jenisDokumen: 40, status: 10, tanggalDiajukan: '2026-12-01', penugasanId: 'p-1', temuanId: null },
    { id: 'ps-3', judul: 'Dihapus', jenisDokumen: 30, status: 50, tanggalDiajukan: '2026-11-01', penugasanId: 'p-x', temuanId: null },
  ],
  tahap: [],
  log: [
    { id: 'lg-1', persetujuanId: 'ps-1', pembuat: 'Auditor', keputusan: 10, keputusanLabel: 'Diajukan', tanggal: '2026-11-05', waktuAsli: '2026-11-05' },
    { id: 'lg-2', persetujuanId: 'ps-1', pembuat: 'Kepala SPI', keputusan: 20, keputusanLabel: 'Disetujui', tanggal: '2026-11-06', waktuAsli: '2026-11-06' },
    { id: 'lg-3', persetujuanId: 'ps-2', pembuat: 'Auditor', keputusan: 10, keputusanLabel: 'Diajukan', tanggal: '2026-12-01', waktuAsli: '2026-12-01' },
  ],
  roles: [],
}

describe('susunDataGrafikBeranda', () => {
  it('menghitung distribusi status penugasan, temuan, tren 6 bulan, dan persetujuan per dokumen secara akurat', () => {
    const charts = susunDataGrafikBeranda(DATA_CONTOH, '2026-12-16')

    expect(charts.totalPenugasan).toBe(3)
    expect(charts.statusPenugasan.map((s) => [s.key, s.nilai])).toEqual([
      ['berjalan', 1],
      ['terlambat', 1],
      ['selesai', 1],
      ['belum', 0],
    ])

    expect(charts.totalTemuan).toBe(3)
    expect(charts.persenTemuanClosed).toBe(33)
    expect(charts.risikoTemuan.map((r) => [r.key, r.nilai])).toEqual([
      ['tinggi', 2],
      ['sedang', 1],
      ['rendah', 0],
    ])

    expect(charts.trenAktivitas).toHaveLength(6)
    expect(charts.trenAktivitas.at(-1)).toMatchObject({ bulanKey: '2026-12', diajukan: 1, disetujui: 0, ditolak: 0 })
    expect(charts.trenAktivitas.at(-2)).toMatchObject({ bulanKey: '2026-11', diajukan: 1, disetujui: 1, ditolak: 0 })

    // Persetujuan status 50 (dihapus) tidak ikut dihitung
    const penugasanDok = charts.persetujuanPerDokumen.find((d) => d.jenis === 30)
    expect(penugasanDok).toMatchObject({ disetujui: 1, menunggu: 0, ditolak: 0, total: 1 })

    expect(charts.progresPenugasan[0]).toMatchObject({ id: 'p-3', progres: 100 })
    expect(charts.progresPenugasan[1]).toMatchObject({ id: 'p-1', progres: 50 })
  })

  it('menghitung penugasan yang diselesaikan lewat langkah akhir atau realisasi biaya disetujui sebagai Selesai', () => {
    const dataSelesai: BerandaData = {
      ...DATA_CONTOH,
      penugasan: [
        // Selesai lewat tombol "Selesaikan penugasan" (hanya langkah akhir yg terisi realisasiSelesai)
        {
          id: 'p-akhir',
          nama: 'Audit Selesai Langkah Akhir',
          mulai: '2026-10-01',
          rencanaSelesai: '2026-12-30',
          statusPersetujuan: 30,
          statusPersetujuanLabel: 'Disetujui',
          langkah: [
            {
              id: 'la-1', penugasanId: 'p-akhir', kode: '1.1', nama: 'Awal', fase: 'F1',
              rencanaSelesai: '2026-12-20', realisasiSelesai: null, statusPersetujuan: 20, urutanFase: 1, urutanLangkah: 1,
            },
            {
              id: 'la-2', penugasanId: 'p-akhir', kode: '1.2', nama: 'Laporan Akhir', fase: 'F2',
              rencanaSelesai: '2026-12-30', realisasiSelesai: '2026-12-15', statusPersetujuan: 20, urutanFase: 2, urutanLangkah: 2,
            },
          ],
        },
        // Selesai lewat persetujuan Realisasi biaya disetujui (Terealisasi)
        {
          id: 'p-biaya',
          nama: 'Audit Terealisasi Biaya',
          mulai: '2026-10-01',
          rencanaSelesai: '2026-12-30',
          statusPersetujuan: 30,
          statusPersetujuanLabel: 'Disetujui',
          langkah: [
            {
              id: 'lb-1', penugasanId: 'p-biaya', kode: '1.1', nama: 'Langkah', fase: 'F1',
              rencanaSelesai: '2026-12-20', realisasiSelesai: null, statusPersetujuan: 20, urutanFase: 1, urutanLangkah: 1,
            },
          ],
        },
      ],
      persetujuan: [
        {
          id: 'ps-biaya',
          judul: '[Realisasi biaya] Audit Terealisasi Biaya',
          jenisDokumen: 30,
          status: 20,
          tanggalDiajukan: '2026-12-14',
          penugasanId: 'p-biaya',
          temuanId: null,
        },
      ],
    }

    const charts = susunDataGrafikBeranda(dataSelesai, '2026-12-16')
    expect(charts.statusPenugasan.find((s) => s.key === 'selesai')?.nilai).toBe(2)
    expect(charts.statusPenugasan.find((s) => s.key === 'berjalan')?.nilai).toBe(0)
    expect(charts.progresPenugasan.every((p) => p.progres === 100)).toBe(true)
  })
})
