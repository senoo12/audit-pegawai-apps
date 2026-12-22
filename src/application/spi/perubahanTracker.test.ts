import { describe, expect, it } from 'vitest'
import {
  bersihkanTampilanCatatan,
  cariBatasWaktuPersetujuanSebelumnya,
  deteksiPerubahanDariTimestamp,
  formatCatatanPerubahan,
  hitungDiffRenstra,
  hitungDiffUniverse,
  parsePerubahanPenugasan,
  parseRingkasanPerubahan,
  snapshotAuditUniverse,
  snapshotRenstraItems,
} from './perubahanTracker'
import type { AuditUniverseRecord, RenstraItemRecord } from './spiTypes'

function au(overrides: Partial<AuditUniverseRecord> = {}): AuditUniverseRecord {
  return {
    id: overrides.id ?? 'au-1',
    namaObjek: overrides.namaObjek ?? 'Operasional Pelabuhan',
    unitFungsi: overrides.unitFungsi ?? 'Divisi Operasi',
    kategori: overrides.kategori ?? 10,
    tingkatRisiko: overrides.tingkatRisiko ?? 10,
    dampak: overrides.dampak ?? 4,
    kemungkinan: overrides.kemungkinan ?? 3,
    skorRisiko: overrides.skorRisiko ?? 12,
    versiId: overrides.versiId ?? 'v-1',
    versiNama: overrides.versiNama ?? 'Versi 2026',
    ditambahkanOleh: '',
    jabatanPembuat: '',
  }
}

function ri(overrides: Partial<RenstraItemRecord> = {}): RenstraItemRecord {
  return {
    id: overrides.id ?? 'ri-1',
    renstraId: overrides.renstraId ?? 'r-1',
    judul: overrides.judul ?? 'Audit Pelabuhan Merak',
    jenisPenugasan: overrides.jenisPenugasan ?? 10,
    triwulan: overrides.triwulan ?? 10,
    hariKerja: overrides.hariKerja ?? 20,
    auditUniverseId: overrides.auditUniverseId ?? 'au-1',
    namaObjek: overrides.namaObjek ?? 'Operasional Pelabuhan',
  }
}

describe('perubahanTracker', () => {
  it('menghitung, memformat, dan mem-parsing diff Audit Universe (tambah, ubah, hapus)', () => {
    const lama = snapshotAuditUniverse([
      au({ id: 'au-1', namaObjek: 'Pelabuhan Merak', dampak: 3, kemungkinan: 3, skorRisiko: 9 }),
      au({ id: 'au-2', namaObjek: 'Administrasi Lama', unitFungsi: 'Umum', dampak: 2, kemungkinan: 2, skorRisiko: 4 }),
    ])
    const baru = [
      au({ id: 'au-1', namaObjek: 'Pelabuhan Merak', dampak: 5, kemungkinan: 3, skorRisiko: 15 }),
      au({ id: 'au-3', namaObjek: 'Keamanan Siber', unitFungsi: 'Divisi TI', dampak: 4, kemungkinan: 4, skorRisiko: 16 }),
    ]

    const diff = hitungDiffUniverse(lama, baru)
    expect(diff.ditambah.map((x) => x.id)).toEqual(['au-3'])
    expect(diff.diubah.map((x) => x.id)).toEqual(['au-1'])
    expect(diff.dihapus.map((x) => x.id)).toEqual(['au-2'])
    expect(diff.diubah[0].rincian).toContain('Dampak 3 → 5')
    expect(diff.diubah[0].rincian).toContain('Skor 9 → 15')

    const teks = formatCatatanPerubahan(diff)
    const parsed = parseRingkasanPerubahan(teks)
    expect(parsed.hasDiff).toBe(true)
    expect(parsed.ditambahIds.has('au-3')).toBe(true)
    expect(parsed.diubahById.get('au-1')?.rincian).toContain('Dampak 3 → 5')
    expect(parsed.dihapus.map((x) => x.nama)).toEqual(['Administrasi Lama'])

    const bersih = bersihkanTampilanCatatan(teks)
    expect(bersih).not.toContain('[id:')
    expect(bersih).toContain('[Ditambah] Keamanan Siber')
    expect(bersih).toContain('[Diubah] Pelabuhan Merak')
    expect(bersih).toContain('[Dihapus] Administrasi Lama')
  })

  it('menghitung dan mem-parsing diff Renstra Tahunan', () => {
    const lama = snapshotRenstraItems([
      ri({ id: 'ri-1', judul: 'Audit A', triwulan: 10, hariKerja: 20 }),
      ri({ id: 'ri-2', judul: 'Audit B', triwulan: 20, hariKerja: 15 }),
    ])
    const baru = [
      ri({ id: 'ri-1', judul: 'Audit A', triwulan: 30, hariKerja: 25 }),
      ri({ id: 'ri-3', judul: 'Advisori C', jenisPenugasan: 20, triwulan: 40, hariKerja: 10 }),
    ]

    const diff = hitungDiffRenstra(lama, baru)
    expect(diff.ditambah.map((x) => x.id)).toEqual(['ri-3'])
    expect(diff.diubah.map((x) => x.id)).toEqual(['ri-1'])
    expect(diff.dihapus.map((x) => x.id)).toEqual(['ri-2'])

    const parsed = parseRingkasanPerubahan(formatCatatanPerubahan(diff))
    expect(parsed.ditambahIds.has('ri-3')).toBe(true)
    expect(parsed.diubahById.get('ri-1')?.rincian).toContain('Alokasi 20 → 25 hari')
    expect(parsed.dihapus[0].nama).toBe('Audit B')
  })

  it('mem-parsing catatan perubahan Penugasan menjadi field yang berubah', () => {
    const parsed = parsePerubahanPenugasan(
      'Perubahan penugasan: Auditee: "Cabang A" → "Cabang B"; Rencana selesai: 10 Mei 2026 → 20 Mei 2026; Tim penugasan: Budi → Budi, Sari',
    )
    expect(parsed.hasDiff).toBe(true)
    expect(parsed.changedKeys.has('auditee')).toBe(true)
    expect(parsed.changedKeys.has('periode')).toBe(true)
    expect(parsed.changedKeys.has('anggota')).toBe(true)
    expect(parsed.changedKeys.has('nama')).toBe(false)
    expect(parsed.detailsByKey.auditee).toEqual(['"Cabang A" → "Cabang B"'])
  })

  it('mendeteksi objek baru dan diubah dari createdon/modifiedon dibanding persetujuan sebelumnya', () => {
    const lama = {
      id: 'ps-1',
      judul: 'Audit Universe Versi 2026',
      jenisDokumen: 10,
      status: 20,
      tanggalDiajukan: '2026-04-01',
      penugasanId: null,
      temuanId: null,
      universeVersiId: 'v-1',
    }
    const baru = {
      id: 'ps-2',
      judul: 'Perubahan Audit Universe Versi 2026',
      jenisDokumen: 10,
      status: 10,
      tanggalDiajukan: '2026-04-05',
      penugasanId: null,
      temuanId: null,
      universeVersiId: 'v-1',
    }
    const logs = [
      { id: 'l1', persetujuanId: 'ps-1', pembuat: 'A', keputusan: 10, keputusanLabel: 'Diajukan', tanggal: '2026-04-01', waktuAsli: '2026-04-01', createdOn: '2026-04-01T08:00:00Z' },
      { id: 'l2', persetujuanId: 'ps-1', pembuat: 'B', keputusan: 20, keputusanLabel: 'Disetujui', tanggal: '2026-04-02', waktuAsli: '2026-04-02', createdOn: '2026-04-02T10:00:00Z' },
      { id: 'l3', persetujuanId: 'ps-2', pembuat: 'A', keputusan: 10, keputusanLabel: 'Diajukan', tanggal: '2026-04-05', waktuAsli: '2026-04-05', createdOn: '2026-04-05T09:00:00Z' },
    ]
    const batas = cariBatasWaktuPersetujuanSebelumnya(baru, [lama, baru], logs)
    expect(batas).not.toBeNull()

    const diff = deteksiPerubahanDariTimestamp(
      [
        { id: 'au-lama', nama: 'Lama', createdOn: '2026-03-01T08:00:00Z', modifiedOn: '2026-03-01T08:00:00Z' },
        { id: 'au-ubah', nama: 'Diubah', createdOn: '2026-03-01T08:00:00Z', modifiedOn: '2026-04-04T11:00:00Z' },
        { id: 'au-baru', nama: 'Baru', createdOn: '2026-04-05T08:30:00Z', modifiedOn: '2026-04-05T08:30:00Z' },
      ],
      batas,
    )
    expect(diff.ditambahIds.has('au-baru')).toBe(true)
    expect(diff.diubahById.has('au-ubah')).toBe(true)
    expect(diff.ditambahIds.has('au-lama')).toBe(false)
    expect(diff.diubahById.has('au-lama')).toBe(false)
  })
})
