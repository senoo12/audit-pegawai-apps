import { namaDariIsi } from './berkasFormat'
import type { LogPersetujuanBeranda, PersetujuanBeranda } from './berandaTypes'
import {
  PREFIKS_EXTEND_LANGKAH,
  PREFIKS_EXTEND_PENUGASAN,
  adalahExtendDeadline,
  adalahExtendLangkah,
  adalahExtendPenugasan,
  parseCatatanExtend,
  type ExtendApprovalMeta,
} from './penugasanExtend'
import {
  cariBatasWaktuPersetujuanSebelumnya,
  deteksiPerubahanDariTimestamp,
  parseRingkasanPerubahan,
  type RingkasanPerubahan,
} from './perubahanTracker'
import type {
  AuditUniverseRecord,
  LangkahDetail,
  PenugasanDetailData,
  PenugasanRecord,
  RenstraItemRecord,
  RenstraRecord,
  TemuanRecord,
  UniverseVersiRecord,
} from './spiTypes'

export const JENIS_UNIVERSE = 10
export const JENIS_RENSTRA = 20
export const JENIS_PENUGASAN = 30
export const JENIS_OUTPUT_LANGKAH = 40
export const JENIS_TINDAK_LANJUT = 50

export const PREFIKS_BIAYA = '[Realisasi biaya]'
export const PREFIKS_HAPUS = '[Hapus penugasan]'
export {
  PREFIKS_EXTEND_PENUGASAN,
  PREFIKS_EXTEND_LANGKAH,
  adalahExtendPenugasan,
  adalahExtendLangkah,
  adalahExtendDeadline,
}
export const AWALAN_BUKTI_BIAYA = 'biaya:'
const PREFIKS_LANGKAH = /^\[Langkah:([^\]]+)\]\s*/
const KEPUTUSAN_DIAJUKAN = 10

export function namaTampilPersetujuan(judul: string): string {
  return judul.replace(PREFIKS_LANGKAH, '').trim() || judul
}

export function langkahIdDariPersetujuan(persetujuan: Pick<PersetujuanBeranda, 'judul' | 'langkahId'>): string | null {
  return PREFIKS_LANGKAH.exec(persetujuan.judul)?.[1] ?? persetujuan.langkahId ?? null
}

export function adalahRealisasiBiaya(persetujuan: Pick<PersetujuanBeranda, 'judul'>): boolean {
  return persetujuan.judul.startsWith(PREFIKS_BIAYA)
}

export function adalahHapusPenugasan(persetujuan: Pick<PersetujuanBeranda, 'judul'>): boolean {
  return persetujuan.judul.startsWith(PREFIKS_HAPUS)
}

export interface RingkasanRisikoUniverse {
  total: number
  tinggi: number
  sedang: number
  rendah: number
}

export type DetailPengajuanPreview =
  | {
      kind: 'universe'
      versi: UniverseVersiRecord | null
      items: AuditUniverseRecord[]
      ringkasan: RingkasanRisikoUniverse
      perubahan: RingkasanPerubahan
    }
  | {
      kind: 'renstra'
      renstra: RenstraRecord | null
      items: RenstraItemRecord[]
      auditUniverse: AuditUniverseRecord[]
      totalHari: number
      perubahan: RingkasanPerubahan
    }
  | {
      kind: 'penugasan'
      penugasan: PenugasanRecord
      langkah: LangkahDetail[]
      catatanPengajuan: string
    }
  | {
      kind: 'realisasiBiaya'
      penugasan: PenugasanRecord
      biaya: number | null
      namaBukti: string
    }
  | {
      kind: 'extendDeadline'
      penugasan: PenugasanRecord
      langkah: LangkahDetail | null
      meta: ExtendApprovalMeta | null
      catatanPengajuan: string
    }
  | {
      kind: 'outputLangkah'
      penugasan: PenugasanRecord | null
      langkah: LangkahDetail[]
      kelompok: string
    }
  | {
      kind: 'temuan'
      temuan: TemuanRecord
    }
  | {
      kind: 'tidakTersedia'
      pesan: string
    }

export interface PreviewDataSource {
  listAuditUniverse(): Promise<AuditUniverseRecord[]>
  listUniverseVersi(): Promise<UniverseVersiRecord[]>
  listRenstra(): Promise<RenstraRecord[]>
  listRenstraItems(): Promise<RenstraItemRecord[]>
  listPenugasan(): Promise<PenugasanRecord[]>
  listRiwayatPenugasan(): Promise<PenugasanRecord[]>
  loadPenugasanDetail(penugasanId: string): Promise<PenugasanDetailData>
  downloadBuktiRealisasiBiaya(id: string): Promise<Uint8Array>
  listTemuan(): Promise<TemuanRecord[]>
}

function skorRisikoItem(item: AuditUniverseRecord): number {
  return item.skorRisiko ?? item.kemungkinan * item.dampak
}

async function cariPenugasan(
  penugasanId: string,
  source: Pick<PreviewDataSource, 'listPenugasan' | 'listRiwayatPenugasan'>,
): Promise<PenugasanRecord | null> {
  const aktif = (await source.listPenugasan()).find((item) => item.id === penugasanId)
  if (aktif) return aktif
  try {
    const arsip = (await source.listRiwayatPenugasan()).find((item) => item.id === penugasanId)
    return arsip ?? null
  } catch {
    return null
  }
}

export interface PreviewKonteksRiwayat {
  semuaPersetujuan: PersetujuanBeranda[]
  semuaLog: LogPersetujuanBeranda[]
}

/**
 * Memuat detail dokumen/entitas yang sebenarnya diajukan untuk satu baris persetujuan.
 */
export async function muatDetailPengajuanPreview(
  persetujuan: PersetujuanBeranda,
  log: LogPersetujuanBeranda[],
  source: PreviewDataSource,
  konteks?: PreviewKonteksRiwayat,
): Promise<DetailPengajuanPreview> {
  if (adalahRealisasiBiaya(persetujuan)) {
    if (!persetujuan.penugasanId) {
      return { kind: 'tidakTersedia', pesan: 'Pengajuan realisasi biaya tidak terhubung ke penugasan.' }
    }
    const penugasan = await cariPenugasan(persetujuan.penugasanId, source)
    if (!penugasan) {
      return { kind: 'tidakTersedia', pesan: 'Data penugasan untuk realisasi biaya ini tidak ditemukan.' }
    }
    let namaBukti = ''
    try {
      const isi = await source.downloadBuktiRealisasiBiaya(penugasan.id)
      if (isi.length > 0) namaBukti = namaDariIsi(isi, penugasan.buktiRealisasiBiayaNama)
    } catch {
      namaBukti = ''
    }
    return {
      kind: 'realisasiBiaya',
      penugasan,
      biaya: penugasan.biaya,
      namaBukti,
    }
  }

  if (adalahExtendDeadline(persetujuan)) {
    if (!persetujuan.penugasanId) {
      return { kind: 'tidakTersedia', pesan: 'Pengajuan extend deadline tidak terhubung ke data penugasan.' }
    }
    const penugasan = await cariPenugasan(persetujuan.penugasanId, source)
    if (!penugasan) {
      return { kind: 'tidakTersedia', pesan: 'Data penugasan untuk extend deadline ini tidak ditemukan.' }
    }
    const catatanPengajuan = log.find((entri) => entri.keputusan === KEPUTUSAN_DIAJUKAN)?.catatan?.trim() ?? ''
    const meta = parseCatatanExtend(catatanPengajuan)
    let langkah: LangkahDetail | null = null
    const targetLangkahId = meta?.mode === 'langkah' ? meta.langkahId : (adalahExtendLangkah(persetujuan) ? persetujuan.langkahId : null)
    if (targetLangkahId) {
      try {
        const detail = await source.loadPenugasanDetail(penugasan.id)
        langkah = detail.langkah.find((item) => item.id === targetLangkahId) ?? null
      } catch {
        langkah = null
      }
    }
    return {
      kind: 'extendDeadline',
      penugasan,
      langkah,
      meta,
      catatanPengajuan,
    }
  }

  if (persetujuan.jenisDokumen === JENIS_UNIVERSE) {
    const [records, versiList] = await Promise.all([
      source.listAuditUniverse(),
      source.listUniverseVersi(),
    ])
    const versi = persetujuan.universeVersiId
      ? (versiList.find((item) => item.id === persetujuan.universeVersiId) ?? null)
      : ([...versiList].sort((a, b) => b.nama.localeCompare(a.nama))[0] ?? null)

    const items = records
      .filter((item) => !versi || item.versiId === versi.id)
      .sort((a, b) => skorRisikoItem(b) - skorRisikoItem(a))

    const ringkasan = items.reduce<RingkasanRisikoUniverse>(
      (acc, item) => {
        const skor = skorRisikoItem(item)
        acc.total += 1
        if (skor >= 15) acc.tinggi += 1
        else if (skor >= 8) acc.sedang += 1
        else acc.rendah += 1
        return acc
      },
      { total: 0, tinggi: 0, sedang: 0, rendah: 0 },
    )
    const catatanPengajuan = log.find((entri) => entri.keputusan === KEPUTUSAN_DIAJUKAN)?.catatan?.trim() ?? ''
    let perubahan = parseRingkasanPerubahan(catatanPengajuan)
    if (!perubahan.hasDiff && konteks) {
      const batas = cariBatasWaktuPersetujuanSebelumnya(persetujuan, konteks.semuaPersetujuan, konteks.semuaLog)
      perubahan = deteksiPerubahanDariTimestamp(
        items.map((it) => ({ id: it.id, nama: it.namaObjek, createdOn: it.createdOn, modifiedOn: it.modifiedOn })),
        batas,
      )
    }
    return { kind: 'universe', versi, items, ringkasan, perubahan }
  }

  if (persetujuan.jenisDokumen === JENIS_RENSTRA) {
    const [renstraList, allItems, auditUniverse] = await Promise.all([
      source.listRenstra(),
      source.listRenstraItems(),
      source.listAuditUniverse(),
    ])
    let renstra = persetujuan.renstraId
      ? (renstraList.find((item) => item.id === persetujuan.renstraId) ?? null)
      : null
    if (!renstra) {
      const tahunMatch = /\b(20\d{2})\b/.exec(persetujuan.judul)
      if (tahunMatch) {
        const tahun = Number(tahunMatch[1])
        renstra = renstraList.find((item) => item.tahun === tahun) ?? null
      }
    }
    if (!renstra) {
      return { kind: 'tidakTersedia', pesan: 'Data PKAIT (Program Kerja Audit Internal Tahunan) yang diajukan tidak ditemukan.' }
    }
    const items = allItems.filter((item) => item.renstraId === renstra.id)
    const totalHari = items.reduce((sum, item) => sum + item.hariKerja, 0)
    const catatanPengajuan = log.find((entri) => entri.keputusan === KEPUTUSAN_DIAJUKAN)?.catatan?.trim() ?? ''
    let perubahan = parseRingkasanPerubahan(catatanPengajuan)
    if (!perubahan.hasDiff && konteks) {
      const batas = cariBatasWaktuPersetujuanSebelumnya(persetujuan, konteks.semuaPersetujuan, konteks.semuaLog)
      perubahan = deteksiPerubahanDariTimestamp(
        items.map((it) => ({ id: it.id, nama: it.judul, createdOn: it.createdOn, modifiedOn: it.modifiedOn })),
        batas,
      )
    }
    return { kind: 'renstra', renstra, items, auditUniverse, totalHari, perubahan }
  }

  if (persetujuan.jenisDokumen === JENIS_PENUGASAN) {
    if (!persetujuan.penugasanId) {
      return { kind: 'tidakTersedia', pesan: 'Pengajuan penugasan tidak terhubung ke data penugasan.' }
    }
    const penugasan = await cariPenugasan(persetujuan.penugasanId, source)
    if (!penugasan) {
      return { kind: 'tidakTersedia', pesan: 'Data penugasan yang diajukan tidak ditemukan.' }
    }
    let langkah: LangkahDetail[] = []
    try {
      const detail = await source.loadPenugasanDetail(penugasan.id)
      langkah = [...detail.langkah].sort(
        (a, b) => a.urutanFase - b.urutanFase || a.urutanLangkah - b.urutanLangkah,
      )
    } catch {
      langkah = []
    }
    const catatanPengajuan = log.find((entri) => entri.keputusan === KEPUTUSAN_DIAJUKAN)?.catatan?.trim() ?? ''
    return { kind: 'penugasan', penugasan, langkah, catatanPengajuan }
  }

  if (persetujuan.jenisDokumen === JENIS_OUTPUT_LANGKAH) {
    const langkahId = langkahIdDariPersetujuan(persetujuan)
    if (!persetujuan.penugasanId || !langkahId) {
      return { kind: 'tidakTersedia', pesan: 'Penanda langkah pada pengajuan output ini tidak tersedia.' }
    }
    const [detail, penugasan] = await Promise.all([
      source.loadPenugasanDetail(persetujuan.penugasanId),
      cariPenugasan(persetujuan.penugasanId, source),
    ])
    const utama = detail.langkah.find((item) => item.id === langkahId)
    if (!utama) {
      return { kind: 'tidakTersedia', pesan: 'Langkah yang diajukan tidak ditemukan pada penugasan ini.' }
    }
    const kelompok =
      utama.kelompokPersetujuan && utama.kelompokPersetujuan !== '-' ? utama.kelompokPersetujuan : ''
    const anggota = kelompok
      ? detail.langkah.filter(
          (item) =>
            item.perluPersetujuan &&
            item.fase === utama.fase &&
            item.kelompokPersetujuan === utama.kelompokPersetujuan,
        )
      : [utama]
    return {
      kind: 'outputLangkah',
      penugasan,
      langkah: anggota.sort((a, b) => a.urutanLangkah - b.urutanLangkah),
      kelompok,
    }
  }

  if (persetujuan.jenisDokumen === JENIS_TINDAK_LANJUT) {
    if (!persetujuan.temuanId) {
      return { kind: 'tidakTersedia', pesan: 'Pengajuan tindak lanjut tidak terhubung ke data temuan.' }
    }
    const temuan = (await source.listTemuan()).find((item) => item.id === persetujuan.temuanId)
    if (!temuan) {
      return { kind: 'tidakTersedia', pesan: 'Data temuan yang diajukan tidak ditemukan.' }
    }
    return { kind: 'temuan', temuan }
  }

  return { kind: 'tidakTersedia', pesan: 'Pratinjau detail belum tersedia untuk jenis dokumen ini.' }
}
