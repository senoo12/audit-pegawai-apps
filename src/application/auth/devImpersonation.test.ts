import { describe, expect, it } from 'vitest'
import type { AccountRecord } from './AccountRepository'
import { buildSimulatedAuthUser, filterSimulatedAccounts } from './devImpersonation'
import type { AuthUser } from '../../domain/auth/authTypes'
import { SpiAccessService } from '../spi/SpiAccessService'
import { SPI_LEVEL, SPI_PAGES, type SpiAccessRepository } from '../spi/spiTypes'

const baseUser: AuthUser = {
  displayName: 'Admin Asli',
  employeeName: 'Admin Asli',
  role: 'Superuser',
  roles: ['Superuser'],
  employeeId: 'peg-admin',
}

describe('devImpersonation', () => {
  it('menyusun AuthUser simulasi lengkap dengan employeeId, nama, dan peran efektif', () => {
    const target: AccountRecord = {
      id: 'peg-ketua-1',
      employeeId: 'peg-ketua-1',
      employeeName: 'Budi Santoso',
      email: 'budi@asdp.id',
      role: 3,
      roleNames: ['Auditor Pelaksana Audit', 'Inspektur Audit TI'],
      status: 1,
      jabatanNama: 'Inspektur Audit TI',
      divisiNama: 'SPI',
    }

    const simulated = buildSimulatedAuthUser(target, baseUser)
    expect(simulated).toEqual({
      displayName: 'Budi Santoso',
      employeeName: 'Budi Santoso',
      role: 'Auditor Pelaksana Audit',
      roles: ['Auditor Pelaksana Audit', 'Inspektur Audit TI'],
      employeeId: 'peg-ketua-1',
    })
  })

  it('tetap menyelesaikan peran SPI gabungan untuk pegawai simulasi tanpa email login', async () => {
    const repo: SpiAccessRepository = {
      load: async () => ({
        roles: [
          { id: 'r-su', nama: 'Superuser', bawaanSistem: true },
          { id: 'r-ti', nama: 'Inspektur Audit TI', bawaanSistem: false },
          { id: 'r-au', nama: 'Auditor Pelaksana Audit', bawaanSistem: false },
        ],
        rules: [
          { id: 'a1', namaAturan: 'TI-Persetujuan', peranId: 'r-ti', halaman: 'Persetujuan', level: SPI_LEVEL.ubah },
          { id: 'a2', namaAturan: 'AU-Beranda', peranId: 'r-au', halaman: 'Beranda', level: SPI_LEVEL.lihat },
        ],
        identitasPeran: [],
        jabatanPeran: [],
      }),
      aturLevel: async () => undefined,
      buatPeran: async () => undefined,
      ubahNamaPeran: async () => undefined,
      hapusPeran: async () => undefined,
    }
    const access = new SpiAccessService(repo)
    await access.load(true)

    const simulated = buildSimulatedAuthUser(
      {
        id: 'peg-tanpa-email',
        email: '',
        role: 0,
        roleNames: ['Inspektur Audit TI', 'Auditor Pelaksana Audit'],
        status: 1,
        employeeName: 'Siti Rahma',
      },
      baseUser,
    )

    const resolved = access.resolveRole(simulated, null, null)
    expect(resolved?.nama).toBe('Inspektur Audit TI + Auditor Pelaksana Audit')
    expect(access.canEdit(resolved, 'Persetujuan')).toBe(true)
    expect(access.canView(resolved, 'Beranda')).toBe(true)
  })

  it('memfilter daftar pegawai berdasarkan nama, jabatan, peran, atau email', () => {
    const list: AccountRecord[] = [
      {
        id: '1',
        email: 'budi@asdp.id',
        role: 0,
        roleNames: ['Inspektur Audit TI'],
        status: 1,
        employeeName: 'Budi Santoso',
        jabatanNama: 'Ketua Tim IT',
      },
      {
        id: '2',
        email: 'siti@asdp.id',
        role: 0,
        roleNames: ['Kepala SPI'],
        status: 1,
        employeeName: 'Siti Rahma',
        jabatanNama: 'Kepala Satuan Pengawasan Intern',
      },
    ]

    expect(filterSimulatedAccounts(list, 'ketua tim')).toHaveLength(1)
    expect(filterSimulatedAccounts(list, 'kepala spi').map((x) => x.id)).toEqual(['2'])
    expect(filterSimulatedAccounts(list, '')).toHaveLength(2)
  })

  it('mencocokkan peran pegawai simulasi berdasarkan pegawaiId (mis. Fevi -> Kepala SPI) meski email kosong atau sama', async () => {
    const repo: SpiAccessRepository = {
      load: async () => ({
        roles: [
          { id: 'r-su', nama: 'Superuser', bawaanSistem: true },
          { id: 'r-kspi', nama: 'Kepala SPI', bawaanSistem: false },
        ],
        rules: [
          { id: 'a1', namaAturan: 'KSPI-Persetujuan', peranId: 'r-kspi', halaman: 'Persetujuan', level: SPI_LEVEL.ubah },
          { id: 'a2', namaAturan: 'KSPI-Prosedur', peranId: 'r-kspi', halaman: 'Pengaturan Prosedur', level: SPI_LEVEL.tidakAda },
        ],
        identitasPeran: [
          { pegawaiId: 'peg-admin', email: 'shared@asdp.id', peranId: 'r-su' },
          { pegawaiId: 'peg-fevi', email: '', peranId: '', jabatanId: 'jab-kspi' },
        ],
        jabatanPeran: [
          { jabatanId: 'jab-kspi', peranId: 'r-kspi' },
        ],
      }),
      aturLevel: async () => undefined,
      buatPeran: async () => undefined,
      ubahNamaPeran: async () => undefined,
      hapusPeran: async () => undefined,
    }
    const access = new SpiAccessService(repo)
    await access.load(true)

    const fevi = buildSimulatedAuthUser(
      {
        id: 'peg-fevi',
        employeeId: 'peg-fevi',
        employeeName: 'Fevi',
        email: '',
        role: 0,
        roleNames: ['Kepala SPI'],
        status: 1,
        jabatanNama: 'Kepala SPI',
      },
      baseUser,
    )

    const resolved = access.resolveRole(fevi, null, 'shared@asdp.id')
    expect(resolved?.nama).toBe('Kepala SPI')
    expect(resolved?.bawaanSistem).toBe(false)
    expect(access.canEdit(resolved, 'Persetujuan')).toBe(true)
    expect(access.canView(resolved, 'Pengaturan Prosedur')).toBe(false)
    expect(access.canView(resolved, SPI_PAGES.dataAkun)).toBe(false)

    // Superuser (bawaanSistem) selalu punya akses Ubah pada Data Akun meski belum ada baris aturan khusus.
    const suRole = access.resolveRole(baseUser, null, 'shared@asdp.id')
    expect(access.canView(suRole, SPI_PAGES.dataAkun)).toBe(true)
    expect(access.canEdit(suRole, SPI_PAGES.dataAkun)).toBe(true)
  })
})
