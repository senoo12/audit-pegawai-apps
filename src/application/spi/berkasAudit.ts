import type { BerkasAudit } from './spiTypes'
import { penugasanIdDariNamaDokumen } from './prosedurDokumen'

export type StatusHapusBerkas = 'berkas_dan_penugasan' | 'penugasan' | 'berkas' | null

export interface RiwayatHapusMeta {
  tanggal: string
  nama: string
}

export interface BerkasMentah {
  id: string
  nama: string
  namaDokumen?: string | null
  jenis: number
  langkahId: string | null
  tindakLanjutId: string | null
  statecode: number
  createdOn?: string
  modifiedOn?: string
}

export interface LangkahMentah {
  id: string
  kode: string
  rincian: string
  penugasanId: string
}

export interface TemuanMentah {
  id: string
  kode: string
  judul: string
  penugasanId: string
}

export interface TindakLanjutMentah {
  id: string
  temuanId: string
}

export interface PenugasanMentah {
  id: string
  nama: string
  statecode: number
  modifiedOn?: string
}

export interface BangunBerkasAuditInput {
  berkas: BerkasMentah[]
  langkah: LangkahMentah[]
  tindakLanjut: TindakLanjutMentah[]
  temuan: TemuanMentah[]
  penugasan: PenugasanMentah[]
  riwayatHapusBerkas?: (berkasId: string) => RiwayatHapusMeta | null
  riwayatHapusPenugasan?: (penugasanId: string) => RiwayatHapusMeta | null
}

/** True bila berkas sendiri dihapus (soft delete) atau penugasannya sudah dihapus. */
export function isBerkasRiwayatHapus(item: BerkasAudit): boolean {
  return Boolean(item.berkasDihapus || item.penugasanDihapus)
}

/** Berkas dapat dilihat/diunduh langsung jika memang terhubung ke data penugasan. */
export function bisaLihatBerkas(item: BerkasAudit): boolean {
  return Boolean(item.id && item.penugasanId)
}

export function statusHapusBerkas(item: BerkasAudit): StatusHapusBerkas {
  if (item.berkasDihapus && item.penugasanDihapus) return 'berkas_dan_penugasan'
  if (item.penugasanDihapus) return 'penugasan'
  if (item.berkasDihapus) return 'berkas'
  return null
}

export function labelStatusHapusBerkas(status: StatusHapusBerkas): string {
  if (status === 'berkas_dan_penugasan') return 'Berkas & penugasan dihapus'
  if (status === 'penugasan') return 'Penugasan dihapus'
  if (status === 'berkas') return 'Berkas dihapus'
  return ''
}

/** Memisahkan berkas aktif dan riwayat berkas dihapus (terbaru di atas). */
export function pisahkanBerkasAudit(items: BerkasAudit[]): {
  aktif: BerkasAudit[]
  riwayat: BerkasAudit[]
} {
  const aktif: BerkasAudit[] = []
  const riwayat: BerkasAudit[] = []
  for (const item of items) {
    if (isBerkasRiwayatHapus(item)) riwayat.push(item)
    else aktif.push(item)
  }
  riwayat.sort((a, b) => (b.tanggalDihapus ?? '').localeCompare(a.tanggalDihapus ?? ''))
  return { aktif, riwayat }
}

/**
 * Menggabungkan data mentah berkas dengan langkah, temuan, dan penugasan
 * (baik aktif maupun yang sudah soft-deleted) sehingga riwayat berkas
 * tetap menampilkan nama penugasan dan waktu/pelaku penghapusannya.
 */
export function bangunBerkasAudit(input: BangunBerkasAuditInput): BerkasAudit[] {
  const penugasanMap = new Map<string, { nama: string; dihapus: boolean; modifiedOn?: string }>()
  for (const row of input.penugasan) {
    penugasanMap.set(row.id, {
      nama: row.nama || '',
      dihapus: row.statecode === 1,
      modifiedOn: row.modifiedOn,
    })
  }

  const langkahMap = new Map<string, { label: string; penugasanId: string }>()
  for (const row of input.langkah) {
    langkahMap.set(row.id, {
      label: `Langkah ${row.kode ? `${row.kode} ` : ''}${row.rincian}`.trim(),
      penugasanId: row.penugasanId,
    })
  }

  const temuanMap = new Map<string, { label: string; penugasanId: string }>()
  for (const row of input.temuan) {
    temuanMap.set(row.id, {
      label: `Temuan ${row.kode} ${row.judul}`.trim(),
      penugasanId: row.penugasanId,
    })
  }

  const temuanDariTindak = new Map<string, string>()
  for (const row of input.tindakLanjut) {
    temuanDariTindak.set(row.id, row.temuanId)
  }

  return input.berkas.map((row) => {
    const langkahId = row.langkahId || null
    const tindakId = row.tindakLanjutId || ''
    const temuanId = tindakId ? (temuanDariTindak.get(tindakId) ?? null) : null
    const dariLangkah = langkahId ? langkahMap.get(langkahId) : undefined
    const dariTemuan = temuanId ? temuanMap.get(temuanId) : undefined
    const penugasanDariDokumen = penugasanIdDariNamaDokumen(row.namaDokumen)
    const penugasanId = dariLangkah?.penugasanId ?? dariTemuan?.penugasanId ?? penugasanDariDokumen ?? ''
    const infoPenugasan = penugasanId ? penugasanMap.get(penugasanId) : undefined
    const berkasDihapus = row.statecode === 1
    const penugasanDihapus = infoPenugasan?.dihapus ?? false

    const metaBerkas = berkasDihapus ? (input.riwayatHapusBerkas?.(row.id) ?? null) : null
    const metaPenugasan = penugasanDihapus && penugasanId
      ? (input.riwayatHapusPenugasan?.(penugasanId) ?? null)
      : null

    let tanggalDihapus: string | undefined
    let namaPenghapus: string | undefined
    if (berkasDihapus || penugasanDihapus) {
      if (berkasDihapus) {
        tanggalDihapus = metaBerkas?.tanggal ?? row.modifiedOn ?? metaPenugasan?.tanggal ?? infoPenugasan?.modifiedOn
        namaPenghapus = metaBerkas?.nama ?? metaPenugasan?.nama ?? 'Tidak tercatat'
      } else {
        tanggalDihapus = metaPenugasan?.tanggal ?? infoPenugasan?.modifiedOn
        namaPenghapus = metaPenugasan?.nama ?? 'Tidak tercatat'
      }
    }

    return {
      id: row.id,
      nama: row.nama,
      jenis: row.jenis,
      penugasanId,
      penugasanNama: infoPenugasan?.nama || '—',
      langkahId: dariLangkah ? langkahId : null,
      langkahLabel: dariLangkah?.label ?? (penugasanDariDokumen ? 'Dokumen prosedur / langkah kerja' : ''),
      temuanId: dariTemuan ? temuanId : null,
      temuanLabel: dariTemuan?.label ?? '',
      tanggalUpload: row.createdOn || undefined,
      berkasDihapus,
      penugasanDihapus,
      ...(tanggalDihapus ? { tanggalDihapus } : {}),
      ...(namaPenghapus ? { namaPenghapus } : {}),
    }
  })
}
