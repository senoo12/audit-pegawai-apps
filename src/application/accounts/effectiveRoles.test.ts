import { describe, expect, it } from 'vitest'
import { peranEfektifIds } from './effectiveRoles'

const links = [
  { jabatanId: 'j1', peranId: 'p-kepala' },
  { jabatanId: 'j1', peranId: 'p-tata' },
  { jabatanId: 'j2', peranId: 'p-pelaksana' },
]

describe('peranEfektifIds', () => {
  it('mengambil semua peran dari jabatan', () => {
    expect(peranEfektifIds({ jabatanId: 'j1', links })).toEqual(['p-kepala', 'p-tata'])
  })

  it('menambahkan peran tambahan tanpa duplikat', () => {
    expect(peranEfektifIds({ jabatanId: 'j1', tambahanId: 'p-super', links })).toEqual([
      'p-kepala',
      'p-tata',
      'p-super',
    ])
    expect(peranEfektifIds({ jabatanId: 'j1', tambahanId: 'p-tata', links })).toEqual([
      'p-kepala',
      'p-tata',
    ])
  })

  it('pegawai tanpa jabatan tetap memakai peran tambahan', () => {
    expect(peranEfektifIds({ tambahanId: 'p-super', links })).toEqual(['p-super'])
  })

  it('tanpa jabatan dan tanpa peran tambahan hasilnya kosong', () => {
    expect(peranEfektifIds({ links })).toEqual([])
  })
})
