import { describe, expect, it, vi } from 'vitest'
import { SpiDataService } from './SpiDataService'
import {
  indeksPegawaiDuplikat,
  peranPegawaiDiBarisLain,
  validasiAnggotaTim,
} from './penugasanTimValidation'
import type { PenugasanEdit, PenugasanTemplate, SpiDataRepository } from './spiTypes'

const PEGAWAI_MAP = new Map<string, string>([
  ['peg-1', 'Arief Rahardjo'],
  ['peg-2', 'Cahyo Amali'],
  ['peg-3', 'Bayu Susilo'],
])

const PERAN_MAP = new Map<string, string>([
  ['role-ketua', 'Ketua Tim Audit'],
  ['role-audit', 'Tim Audit'],
  ['role-qa', 'Tim QA'],
])

const TEMPLATE_KOSONG: PenugasanTemplate = { fases: [] }

function buatEdit(anggota: PenugasanEdit['anggota']): PenugasanEdit {
  return {
    jenis: 10,
    nama: 'Audit Tata Kelola TI',
    auditee: 'Divisi TI',
    picAuditee: 'Kepala Divisi TI',
    mulai: '2026-04-01',
    rencanaSelesai: '2026-06-30',
    itemRenstraId: null,
    anggota,
  }
}

describe('validasiAnggotaTim', () => {
  it('menolak daftar anggota kosong', () => {
    expect(validasiAnggotaTim([])).toBe('Tambahkan minimal satu anggota tim.')
  })

  it('menolak baris dengan pegawai atau peran kosong', () => {
    expect(
      validasiAnggotaTim([{ pegawaiId: '', peranTimId: 'role-ketua' }]),
    ).toBe('Pilih pegawai dan peran untuk setiap anggota.')
    expect(
      validasiAnggotaTim([{ pegawaiId: 'peg-1', peranTimId: '' }]),
    ).toBe('Pilih pegawai dan peran untuk setiap anggota.')
  })

  it('meloloskan tim bila setiap pegawai hanya memiliki satu peran', () => {
    expect(
      validasiAnggotaTim(
        [
          { pegawaiId: 'peg-1', peranTimId: 'role-ketua' },
          { pegawaiId: 'peg-2', peranTimId: 'role-audit' },
          { pegawaiId: 'peg-3', peranTimId: 'role-qa' },
        ],
        { pegawaiNamaById: PEGAWAI_MAP, peranNamaById: PERAN_MAP },
      ),
    ).toBeNull()
  })

  it('menolak satu pegawai yang merangkap dua peran berbeda (mis. Ketua Tim Audit dan Tim QA)', () => {
    const hasil = validasiAnggotaTim(
      [
        { pegawaiId: 'peg-1', peranTimId: 'role-ketua' },
        { pegawaiId: 'peg-2', peranTimId: 'role-audit' },
        { pegawaiId: 'peg-1', peranTimId: 'role-qa' },
      ],
      { pegawaiNamaById: PEGAWAI_MAP, peranNamaById: PERAN_MAP },
    )
    expect(hasil).toBe(
      'Satu pegawai hanya boleh memiliki satu peran dalam satu penugasan: Arief Rahardjo (Ketua Tim Audit, Tim QA).',
    )
  })

  it('menolak satu pegawai dengan peran yang sama dua kali', () => {
    const hasil = validasiAnggotaTim(
      [
        { pegawaiId: 'peg-2', peranTimId: 'role-audit' },
        { pegawaiId: 'peg-2', peranTimId: 'role-audit' },
      ],
      { pegawaiNamaById: PEGAWAI_MAP, peranNamaById: PERAN_MAP },
    )
    expect(hasil).toBe(
      'Satu pegawai hanya boleh memiliki satu peran dalam satu penugasan: Cahyo Amali (Tim Audit).',
    )
  })

  it('mendeteksi duplikat pegawai tanpa membedakan huruf besar-kecil pada ID', () => {
    const hasil = validasiAnggotaTim(
      [
        { pegawaiId: 'PEG-1', peranTimId: 'role-ketua', pegawaiNama: 'Arief Rahardjo' },
        { pegawaiId: 'peg-1', peranTimId: 'role-audit', pegawaiNama: 'Arief Rahardjo' },
      ],
      { peranNamaById: PERAN_MAP },
    )
    expect(hasil).toContain('Arief Rahardjo')
    expect(hasil).toContain('Ketua Tim Audit, Tim Audit')
  })

  it('menampilkan semua pegawai yang merangkap bila ada lebih dari satu duplikat', () => {
    const hasil = validasiAnggotaTim(
      [
        { pegawaiId: 'peg-1', peranTimId: 'role-ketua' },
        { pegawaiId: 'peg-1', peranTimId: 'role-audit' },
        { pegawaiId: 'peg-3', peranTimId: 'role-audit' },
        { pegawaiId: 'peg-3', peranTimId: 'role-qa' },
      ],
      { pegawaiNamaById: PEGAWAI_MAP, peranNamaById: PERAN_MAP },
    )
    expect(hasil).toBe(
      'Satu pegawai hanya boleh memiliki satu peran dalam satu penugasan: Arief Rahardjo (Ketua Tim Audit, Tim Audit); Bayu Susilo (Tim Audit, Tim QA).',
    )
  })
})

describe('indeksPegawaiDuplikat & peranPegawaiDiBarisLain', () => {
  it('mengembalikan indeks baris yang bentrok dan mengabaikan pegawai kosong', () => {
    const hasil = indeksPegawaiDuplikat([
      { pegawaiId: 'peg-1' },
      { pegawaiId: '' },
      { pegawaiId: 'peg-2' },
      { pegawaiId: 'PEG-1' },
      { pegawaiId: '' },
    ])
    expect([...hasil]).toEqual([0, 3])
  })

  it('memetakan pegawai yang sudah dipakai pada baris lain beserta nama perannya', () => {
    const anggota = [
      { pegawaiId: 'peg-1', peranTimId: 'role-ketua' },
      { pegawaiId: 'peg-2', peranTimId: 'role-audit' },
      { pegawaiId: '', peranTimId: 'role-qa' },
    ]
    const dipakaiUntukBaris2 = peranPegawaiDiBarisLain(anggota, 2, PERAN_MAP)
    expect(dipakaiUntukBaris2.get('peg-1')).toBe('Ketua Tim Audit')
    expect(dipakaiUntukBaris2.get('peg-2')).toBe('Tim Audit')
    expect(dipakaiUntukBaris2.size).toBe(2)

    const dipakaiUntukBaris0 = peranPegawaiDiBarisLain(anggota, 0, PERAN_MAP)
    expect(dipakaiUntukBaris0.has('peg-1')).toBe(false)
    expect(dipakaiUntukBaris0.get('peg-2')).toBe('Tim Audit')
  })
})

describe('SpiDataService penugasan tim validation', () => {
  it('menolak createPenugasan bila satu pegawai diberi dua peran', async () => {
    const createPenugasan = vi.fn().mockResolvedValue('pen-1')
    const repo = { createPenugasan } as unknown as SpiDataRepository
    const service = new SpiDataService(repo)

    await expect(
      service.createPenugasan(
        buatEdit([
          { pegawaiId: 'peg-1', pegawaiNama: 'Arief Rahardjo', peranTimId: 'role-ketua' },
          { pegawaiId: 'peg-1', pegawaiNama: 'Arief Rahardjo', peranTimId: 'role-qa' },
        ]),
        TEMPLATE_KOSONG,
      ),
    ).rejects.toThrow(/Satu pegawai hanya boleh memiliki satu peran/i)
    expect(createPenugasan).not.toHaveBeenCalled()
  })

  it('menolak updatePenugasan bila satu pegawai diberi dua peran', async () => {
    const updatePenugasan = vi.fn().mockResolvedValue(undefined)
    const repo = { updatePenugasan } as unknown as SpiDataRepository
    const service = new SpiDataService(repo)

    await expect(
      service.updatePenugasan(
        'pen-1',
        buatEdit([
          { pegawaiId: 'peg-1', pegawaiNama: 'Arief Rahardjo', peranTimId: 'role-ketua' },
          { pegawaiId: 'peg-1', pegawaiNama: 'Arief Rahardjo', peranTimId: 'role-audit' },
        ]),
        [],
      ),
    ).rejects.toThrow(/Satu pegawai hanya boleh memiliki satu peran/i)
    expect(updatePenugasan).not.toHaveBeenCalled()
  })

  it('meneruskan createPenugasan bila seluruh pegawai memiliki peran unik', async () => {
    const createPenugasan = vi.fn().mockResolvedValue('pen-1')
    const repo = { createPenugasan } as unknown as SpiDataRepository
    const service = new SpiDataService(repo)

    const edit = buatEdit([
      { pegawaiId: 'peg-1', pegawaiNama: 'Arief Rahardjo', peranTimId: 'role-ketua' },
      { pegawaiId: 'peg-2', pegawaiNama: 'Cahyo Amali', peranTimId: 'role-audit' },
      { pegawaiId: 'peg-3', pegawaiNama: 'Bayu Susilo', peranTimId: 'role-qa' },
    ])
    const id = await service.createPenugasan(edit, TEMPLATE_KOSONG)
    expect(id).toBe('pen-1')
    expect(createPenugasan).toHaveBeenCalledWith(edit, TEMPLATE_KOSONG)
  })
})
