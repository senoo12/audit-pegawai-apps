import type { AuditUniverseRecord } from './spiTypes'

export type TingkatRisikoAuditUniverse = 'tinggi' | 'sedang' | 'rendah'
export type FilterRenstraAuditUniverse = 'semua' | 'masuk' | 'belum'
export type UrutAuditUniverse = 'skor_desc' | 'skor_asc' | 'nama_asc' | 'nama_desc'

export interface AuditUniverseFilterState {
  query: string
  kategori: string
  tingkatRisiko: '' | TingkatRisikoAuditUniverse
  unitFungsi: string
  statusRenstra: FilterRenstraAuditUniverse
  urut: UrutAuditUniverse
}

export const FILTER_AUDIT_UNIVERSE_DEFAULT: AuditUniverseFilterState = {
  query: '',
  kategori: '',
  tingkatRisiko: '',
  unitFungsi: '',
  statusRenstra: 'semua',
  urut: 'skor_desc',
}

/** Hitung skor risiko objek audit (pakai skor tersimpan bila ada, else kemungkinan x dampak). */
export function skorAuditUniverse(item: Pick<AuditUniverseRecord, 'skorRisiko' | 'kemungkinan' | 'dampak'>): number {
  return item.skorRisiko ?? item.kemungkinan * item.dampak
}

/** Aturan tingkat risiko (sama dengan yang ditulis ke Dataverse): >=15 Tinggi, 8-14 Sedang, <8 Rendah. */
export function tingkatDariSkor(skor: number): TingkatRisikoAuditUniverse {
  if (skor >= 15) return 'tinggi'
  if (skor >= 8) return 'sedang'
  return 'rendah'
}

/** Bernilai true bila ada kriteria pencarian/penyaringan yang sedang mempersempit daftar. */
export function adaFilterPenyaringanAktif(filter: AuditUniverseFilterState): boolean {
  return Boolean(
    filter.query.trim()
      || filter.kategori
      || filter.tingkatRisiko
      || filter.unitFungsi
      || filter.statusRenstra !== 'semua',
  )
}

/** Bernilai true bila filter pencarian atau pengurutan berbeda dari bawaan. */
export function adaFilterAuditUniverseAktif(filter: AuditUniverseFilterState): boolean {
  return adaFilterPenyaringanAktif(filter) || filter.urut !== FILTER_AUDIT_UNIVERSE_DEFAULT.urut
}

/** Daftar unik unit/fungsi dari Audit Universe, terurut alfabetis Bahasa Indonesia. */
export function daftarUnitAuditUniverse(daftar: readonly AuditUniverseRecord[]): string[] {
  const map = new Map<string, string>()
  for (const item of daftar) {
    const trimmed = item.unitFungsi.trim()
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (!map.has(key)) map.set(key, trimmed)
  }
  return [...map.values()].sort((a, b) => a.localeCompare(b, 'id'))
}

/** Saring dan urutkan daftar Audit Universe berdasarkan kata kunci, kategori, risiko, unit, dan status Renstra. */
export function filterAuditUniverse(
  daftar: readonly AuditUniverseRecord[],
  filter: AuditUniverseFilterState,
  tahunRenstraByAu: ReadonlyMap<string, readonly number[]>,
  kategoriLabel: Readonly<Record<number, string>>,
): AuditUniverseRecord[] {
  const q = filter.query.trim().toLowerCase()
  const unitTarget = filter.unitFungsi.trim().toLowerCase()

  const tersaring = daftar.filter((item) => {
    const tahunRenstra = tahunRenstraByAu.get(item.id)
    const masukRenstra = (tahunRenstra?.length ?? 0) > 0

    if (filter.kategori && String(item.kategori) !== filter.kategori) return false

    if (filter.tingkatRisiko) {
      const tingkat = tingkatDariSkor(skorAuditUniverse(item))
      if (tingkat !== filter.tingkatRisiko) return false
    }

    if (unitTarget && item.unitFungsi.trim().toLowerCase() !== unitTarget) return false

    if (filter.statusRenstra === 'masuk' && !masukRenstra) return false
    if (filter.statusRenstra === 'belum' && masukRenstra) return false

    if (q) {
      const teksDicari = [
        item.namaObjek,
        item.unitFungsi,
        kategoriLabel[item.kategori] ?? '',
        item.ditambahkanOleh ?? '',
        item.jabatanPembuat ?? '',
        tahunRenstra ? tahunRenstra.join(' ') : '',
      ]
      if (!teksDicari.some((nilai) => nilai.toLowerCase().includes(q))) return false
    }

    return true
  })

  return [...tersaring].sort((a, b) => {
    if (filter.urut === 'skor_asc') {
      const selisih = skorAuditUniverse(a) - skorAuditUniverse(b)
      return selisih !== 0 ? selisih : a.namaObjek.localeCompare(b.namaObjek, 'id')
    }
    if (filter.urut === 'nama_asc') {
      return a.namaObjek.localeCompare(b.namaObjek, 'id')
    }
    if (filter.urut === 'nama_desc') {
      return b.namaObjek.localeCompare(a.namaObjek, 'id')
    }
    const selisih = skorAuditUniverse(b) - skorAuditUniverse(a)
    return selisih !== 0 ? selisih : a.namaObjek.localeCompare(b.namaObjek, 'id')
  })
}
