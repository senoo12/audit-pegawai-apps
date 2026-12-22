import { describe, expect, it } from 'vitest'
import { hitungNotifikasiPenugasan } from './penugasanNotifications'
import type { PenugasanBeranda } from './berandaTypes'
import type { PegawaiOption, PenugasanRecord } from './spiTypes'

const PEGAWAI: PegawaiOption[] = [
  { id: 'peg-1', nama: 'Budi Santoso', emailLogin: 'budi.santoso@asdp.co.id' },
  { id: 'peg-2', nama: 'Siti Aminah', emailLogin: 'siti.aminah@asdp.co.id' },
  { id: 'peg-3', nama: 'Andi Wijaya', emailLogin: '' },
]

function buatPenugasan(override: Partial<PenugasanRecord> & { id: string; nama: string }): PenugasanRecord {
  return {
    jenis: 10,
    auditee: 'Divisi Keuangan',
    mulai: '2026-12-01',
    rencanaSelesai: '2026-12-25',
    statusPersetujuan: 30,
    picAuditee: 'Rina',
    biaya: null,
    itemRenstraId: null,
    itemRenstraJudul: '—',
    anggota: [{ id: 'ang-1', pegawaiId: 'peg-1', nama: 'Budi Santoso', peranTimId: 'pt-1', peranTim: 'Ketua Tim' }],
    ...override,
  }
}

function buatBeranda(id: string, langkah: PenugasanBeranda['langkah']): PenugasanBeranda {
  return {
    id,
    nama: id,
    mulai: '2026-12-01',
    rencanaSelesai: '2026-12-25',
    statusPersetujuan: 30,
    statusPersetujuanLabel: 'Disetujui',
    langkah,
  }
}

describe('hitungNotifikasiPenugasan', () => {
  it('hanya mengembalikan penugasan yang ditugaskan kepada user login (cocok email)', () => {
    const hasil = hitungNotifikasiPenugasan({
      pegawai: PEGAWAI,
      user: { email: 'BUDI.SANTOSO@ASDP.CO.ID', displayName: 'Budi Santoso' },
      hariIni: '2026-12-16',
      penugasan: [
        buatPenugasan({ id: 'p-1', nama: 'Audit Kas Budi' }),
        buatPenugasan({
          id: 'p-2',
          nama: 'Audit IT Siti',
          anggota: [{ id: 'ang-2', pegawaiId: 'peg-2', nama: 'Siti Aminah', peranTimId: 'pt-1', peranTim: 'Anggota Tim' }],
        }),
      ],
      penugasanBeranda: [
        buatBeranda('p-1', [
          {
            id: 'l-1', penugasanId: 'p-1', kode: '1.1', nama: 'Persiapan', fase: 'Persiapan',
            rencanaSelesai: '2026-12-20', realisasiSelesai: null, statusPersetujuan: 10, urutanFase: 1, urutanLangkah: 1,
          },
        ]),
      ],
    })

    expect(hasil).toHaveLength(1)
    expect(hasil[0].penugasanId).toBe('p-1')
    expect(hasil[0].kategori).toBe('berjalan')
    expect(hasil[0].peranTim).toBe('Ketua Tim')
    expect(hasil[0].ringkasan).toContain('0/1 langkah')
  })

  it('menandai penugasan yang lewat deadline penugasan maupun langkah sebagai terlambat dan menaruhnya di urutan teratas', () => {
    const hasil = hitungNotifikasiPenugasan({
      pegawai: PEGAWAI,
      user: { email: 'budi.santoso@asdp.co.id', displayName: 'Budi Santoso' },
      hariIni: '2026-12-16',
      penugasan: [
        buatPenugasan({ id: 'p-berjalan', nama: 'Audit Berjalan', rencanaSelesai: '2026-12-22' }),
        buatPenugasan({ id: 'p-lewat-langkah', nama: 'Audit Langkah Telat', rencanaSelesai: '2026-12-28' }),
        buatPenugasan({ id: 'p-lewat-penugasan', nama: 'Audit Deadline Lewat', rencanaSelesai: '2026-12-12' }),
      ],
      penugasanBeranda: [
        buatBeranda('p-berjalan', [
          {
            id: 'l-b', penugasanId: 'p-berjalan', kode: '1.1', nama: 'Cek', fase: 'F1',
            rencanaSelesai: '2026-12-20', realisasiSelesai: null, statusPersetujuan: 10, urutanFase: 1, urutanLangkah: 1,
          },
        ]),
        buatBeranda('p-lewat-langkah', [
          {
            id: 'l-t', penugasanId: 'p-lewat-langkah', kode: '2.1', nama: 'Pengujian', fase: 'F2',
            rencanaSelesai: '2026-12-14', realisasiSelesai: null, statusPersetujuan: 10, urutanFase: 1, urutanLangkah: 1,
          },
        ]),
        buatBeranda('p-lewat-penugasan', [
          {
            id: 'l-p', penugasanId: 'p-lewat-penugasan', kode: '3.1', nama: 'Laporan', fase: 'F3',
            rencanaSelesai: '2026-12-12', realisasiSelesai: null, statusPersetujuan: 10, urutanFase: 1, urutanLangkah: 1,
          },
        ]),
      ],
    })

    expect(hasil.map((item) => [item.penugasanId, item.kategori])).toEqual([
      ['p-lewat-penugasan', 'terlambat'],
      ['p-lewat-langkah', 'terlambat'],
      ['p-berjalan', 'berjalan'],
    ])
    expect(hasil[0].ringkasan).toContain('lewat 4 hari')
    expect(hasil[1].ringkasan).toContain('2.1 Pengujian')
  })

  it('mengecualikan penugasan yang sudah selesai semua langkahnya dan yang dihapus', () => {
    const hasil = hitungNotifikasiPenugasan({
      pegawai: PEGAWAI,
      user: { email: 'budi.santoso@asdp.co.id', displayName: 'Budi Santoso' },
      hariIni: '2026-12-16',
      penugasan: [
        buatPenugasan({ id: 'p-selesai', nama: 'Audit Selesai', rencanaSelesai: '2026-12-10' }),
        buatPenugasan({ id: 'p-hapus', nama: 'Audit Dihapus', dihapus: true }),
      ],
      penugasanBeranda: [
        buatBeranda('p-selesai', [
          {
            id: 'l-ok', penugasanId: 'p-selesai', kode: '1.1', nama: 'Final', fase: 'F1',
            rencanaSelesai: '2026-12-10', realisasiSelesai: '2026-12-09', statusPersetujuan: 30, urutanFase: 1, urutanLangkah: 1,
          },
        ]),
      ],
    })

    expect(hasil).toEqual([])
  })

  it('fallback mencocokkan nama saat emailLogin pegawai belum diisi', () => {
    const hasil = hitungNotifikasiPenugasan({
      pegawai: PEGAWAI,
      user: { email: 'andi.wijaya@asdp.co.id', displayName: 'Andi Wijaya' },
      hariIni: '2026-12-16',
      penugasan: [
        buatPenugasan({
          id: 'p-andi',
          nama: 'Audit Cabang',
          anggota: [{ id: 'ang-3', pegawaiId: 'peg-3', nama: 'Andi Wijaya', peranTimId: 'pt-2', peranTim: 'Anggota Tim' }],
        }),
      ],
      penugasanBeranda: [],
    })

    expect(hasil).toHaveLength(1)
    expect(hasil[0].penugasanId).toBe('p-andi')
  })

  it('mencocokkan lewat employeeId (case-insensitive) dan nama pegawai duplikat tanpa emailLogin', () => {
    const hasil = hitungNotifikasiPenugasan({
      pegawai: [
        ...PEGAWAI,
        { id: 'peg-1-dup', nama: 'Budi Santoso', emailLogin: '' },
      ],
      user: {
        employeeId: 'PEG-1',
        email: 'budi.santoso@asdp.co.id',
        employeeName: 'Budi Santoso',
        displayName: 'Budi (AD)',
      },
      hariIni: '2026-12-16',
      penugasan: [
        buatPenugasan({
          id: 'p-dup',
          nama: 'Audit Duplikat Pegawai',
          anggota: [{ id: 'ang-d', pegawaiId: 'peg-1-dup', nama: 'Budi Santoso', peranTimId: 'pt-1', peranTim: 'Anggota Tim' }],
        }),
      ],
      penugasanBeranda: [],
    })

    expect(hasil).toHaveLength(1)
    expect(hasil[0].penugasanId).toBe('p-dup')
  })
})
