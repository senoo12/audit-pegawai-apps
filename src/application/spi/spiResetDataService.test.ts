import { describe, expect, it } from 'vitest'
import {
  RESET_TABLE_ORDER,
  SpiResetDataService,
  type ResetTableKey,
  type SpiResetDataRepository,
} from './SpiResetDataService'

const PROTECTED_TABLES = [
  'asdp_spi_perans',
  'asdp_spi_akses_perans',
  'asdp_spi_peran_tims',
  'asdp_spi_jabatan_perans',
  'asdp_spi_pegawais',
  'asdp_spi_jabatans',
  'asdp_spi_divisis',
  'asdp_spi_alur_tahaps',
  'asdp_asdp_spi_larangan_pengajus',
  'asdp_spi_templat_fases',
  'asdp_spi_templat_langkahs',
]

function createMemoryRepo(
  initial: Partial<Record<ResetTableKey, string[]>>,
  failingIds: Record<string, string> = {},
) {
  const store = new Map<ResetTableKey, string[]>()
  for (const item of RESET_TABLE_ORDER) {
    store.set(item.key, [...(initial[item.key] ?? [])])
  }
  const deletedOrder: string[] = []

  const repo: SpiResetDataRepository = {
    async listIds(key) {
      return [...(store.get(key) ?? [])]
    },
    async deleteById(key, id) {
      const marker = `${key}:${id}`
      if (failingIds[marker]) {
        throw new Error(failingIds[marker])
      }
      deletedOrder.push(marker)
      const list = store.get(key) ?? []
      store.set(key, list.filter((x) => x !== id))
    },
  }

  return { repo, store, deletedOrder }
}

describe('SpiResetDataService', () => {
  it('tidak pernah menyertakan tabel role, pegawai, alur persetujuan, atau templat prosedur', () => {
    const targets = RESET_TABLE_ORDER.map((item) => item.tableName)
    for (const kept of PROTECTED_TABLES) {
      expect(targets).not.toContain(kept)
    }
    expect(targets).toHaveLength(16)
  })

  it('menghapus anak sebelum induk sesuai urutan relasi lookup', async () => {
    const { repo, store, deletedOrder } = createMemoryRepo({
      logAi: ['la-1'],
      komentar: ['km-1'],
      persetujuanLog: ['pl-1'],
      persetujuanTahap: ['pt-1'],
      persetujuan: ['ps-1'],
      berkas: ['bk-1'],
      tindakLanjut: ['tl-1'],
      temuan: ['tm-1'],
      langkah: ['lk-1'],
      timPenugasan: ['tp-1'],
      penugasanAlur: ['pa-1'],
      penugasan: ['pn-1'],
      renstraItem: ['ri-1'],
      renstra: ['rn-1'],
      auditUniverse: ['au-1'],
      universeVersi: ['uv-1'],
    })

    const service = new SpiResetDataService(repo)
    const before = await service.hitungRingkasan()
    expect(before.total).toBe(16)

    const result = await service.hapusSemuaDataTransaksi()
    expect(result.totalDihapus).toBe(16)
    expect(result.totalGagal).toBe(0)

    const idx = (entry: string) => deletedOrder.indexOf(entry)
    expect(idx('logAi:la-1')).toBeLessThan(idx('berkas:bk-1'))
    expect(idx('berkas:bk-1')).toBeLessThan(idx('tindakLanjut:tl-1'))
    expect(idx('berkas:bk-1')).toBeLessThan(idx('langkah:lk-1'))
    expect(idx('persetujuanLog:pl-1')).toBeLessThan(idx('persetujuan:ps-1'))
    expect(idx('persetujuanTahap:pt-1')).toBeLessThan(idx('persetujuan:ps-1'))
    expect(idx('persetujuan:ps-1')).toBeLessThan(idx('penugasan:pn-1'))
    expect(idx('tindakLanjut:tl-1')).toBeLessThan(idx('temuan:tm-1'))
    expect(idx('temuan:tm-1')).toBeLessThan(idx('penugasan:pn-1'))
    expect(idx('langkah:lk-1')).toBeLessThan(idx('penugasan:pn-1'))
    expect(idx('timPenugasan:tp-1')).toBeLessThan(idx('penugasan:pn-1'))
    expect(idx('penugasanAlur:pa-1')).toBeLessThan(idx('penugasan:pn-1'))
    expect(idx('penugasan:pn-1')).toBeLessThan(idx('renstraItem:ri-1'))
    expect(idx('renstraItem:ri-1')).toBeLessThan(idx('renstra:rn-1'))
    expect(idx('renstraItem:ri-1')).toBeLessThan(idx('auditUniverse:au-1'))
    expect(idx('auditUniverse:au-1')).toBeLessThan(idx('universeVersi:uv-1'))

    for (const item of RESET_TABLE_ORDER) {
      expect(store.get(item.key)).toEqual([])
    }
  })

  it('menganggap galat 404/does not exist sebagai sudah terhapus dan tidak loop tak terbatas bila ada gagal', async () => {
    const { repo } = createMemoryRepo(
      {
        komentar: ['km-404', 'km-err', 'km-ok'],
      },
      {
        'komentar:km-404': 'Record does not exist (404)',
        'komentar:km-err': 'Privilege denied',
      },
    )

    const service = new SpiResetDataService(repo)
    const result = await service.hapusSemuaDataTransaksi()
    const komentar = result.rincian.find((r) => r.key === 'komentar')

    expect(komentar?.dihapus).toBe(2)
    expect(komentar?.gagal).toBe(1)
    expect(komentar?.galat[0]).toContain('Privilege denied')
    expect(result.totalDihapus).toBe(2)
    expect(result.totalGagal).toBe(1)
  })
})
