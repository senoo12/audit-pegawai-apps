import { describe, expect, it, vi } from 'vitest'
import { SpiDataService } from './SpiDataService'
import type { SpiDataRepository, TemuanBaruEdit } from './spiTypes'

const EDIT_CONTOH: TemuanBaruEdit = {
  kode: 'T-01',
  judul: 'Kontrol akses belum terdokumentasi',
  kondisi: 'Akses diberikan tanpa form persetujuan',
  kriteria: 'SOP TI pasal 4',
  rekomendasi: 'Terapkan persetujuan akses tertulis',
  picAuditee: 'Kepala Divisi TI',
  target: '2026-12-31',
  tingkatRisiko: 10,
}

describe('SpiDataService.createTemuan', () => {
  it('mengambil nama dan jabatan pegawai dari tabel pegawai berdasarkan email login', async () => {
    const createTemuan = vi.fn().mockResolvedValue(undefined)
    const findPembuat = vi.fn().mockResolvedValue({ nama: 'Budi Santoso', jabatan: 'Auditor Senior' })
    const repo = { createTemuan, findPembuat } as unknown as SpiDataRepository
    const service = new SpiDataService(repo)

    await service.createTemuan('pen-1', EDIT_CONTOH, {
      email: 'budi@asdp.co.id',
      employeeName: 'Budi Santoso',
    })

    expect(findPembuat).toHaveBeenCalledWith('budi@asdp.co.id')
    expect(createTemuan).toHaveBeenCalledWith('pen-1', EDIT_CONTOH, {
      nama: 'Budi Santoso',
      jabatan: 'Auditor Senior',
    })
  })

  it('memakai employeeName dari sesi login bila findPembuat tidak menemukan baris', async () => {
    const createTemuan = vi.fn().mockResolvedValue(undefined)
    const findPembuat = vi.fn().mockResolvedValue(null)
    const repo = { createTemuan, findPembuat } as unknown as SpiDataRepository
    const service = new SpiDataService(repo)

    await service.createTemuan('pen-1', EDIT_CONTOH, {
      email: 'baru@asdp.co.id',
      employeeName: 'Siti Aminah',
    })

    expect(createTemuan).toHaveBeenCalledWith('pen-1', EDIT_CONTOH, {
      nama: 'Siti Aminah',
      jabatan: '',
    })
  })

  it('tidak mencatat nama apa pun bila employeeName dan data pegawai kosong', async () => {
    const createTemuan = vi.fn().mockResolvedValue(undefined)
    const findPembuat = vi.fn().mockResolvedValue(null)
    const repo = { createTemuan, findPembuat } as unknown as SpiDataRepository
    const service = new SpiDataService(repo)

    await service.createTemuan('pen-1', EDIT_CONTOH, {
      email: null,
      employeeName: null,
    })

    expect(createTemuan).toHaveBeenCalledWith('pen-1', EDIT_CONTOH, undefined)
  })
})

describe('SpiDataService.ajukanTindakLanjutTemuan', () => {
  it('menolak pengajuan bila alur persetujuan tindak lanjut kosong', async () => {
    const ajukanTindakLanjutTemuan = vi.fn().mockResolvedValue(undefined)
    const repo = { ajukanTindakLanjutTemuan } as unknown as SpiDataRepository
    const service = new SpiDataService(repo)

    await expect(
      service.ajukanTindakLanjutTemuan({
        temuanId: 't-1',
        penugasanId: 'pen-1',
        judul: 'T-01 Kontrol akses',
        tanggal: '2026-12-18',
        pembuat: 'Auditor Pelaksana Audit',
        tahap: [],
      }),
    ).rejects.toThrow(/belum diatur/i)
    expect(ajukanTindakLanjutTemuan).not.toHaveBeenCalled()
  })

  it('meneruskan pengajuan tindak lanjut temuan saat tahap tersedia', async () => {
    const ajukanTindakLanjutTemuan = vi.fn().mockResolvedValue(undefined)
    const repo = { ajukanTindakLanjutTemuan } as unknown as SpiDataRepository
    const service = new SpiDataService(repo)

    const payload = {
      temuanId: 't-1',
      penugasanId: 'pen-1',
      judul: 'T-01 Kontrol akses',
      tanggal: '2026-12-18',
      pembuat: 'Auditor Pelaksana Audit',
      tahap: [{ urutan: 1, peranId: '__KETUA_TIM_PENUGASAN__', nama: 'Ketua Tim Penugasan' }],
    }
    await service.ajukanTindakLanjutTemuan(payload)
    expect(ajukanTindakLanjutTemuan).toHaveBeenCalledWith(payload)
  })
})
