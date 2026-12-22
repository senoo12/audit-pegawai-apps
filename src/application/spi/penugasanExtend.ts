import { formatTanggalIndonesia } from './berandaCalculator'

export const KUNCI_EXTEND_DEADLINE = 'EXTEND_DEADLINE'
export const PREFIKS_LARANGAN_EXTEND = '[EXTEND_DEADLINE]'
export const PREFIKS_EXTEND_PENUGASAN = '[Extend deadline]'
export const PREFIKS_EXTEND_LANGKAH = '[Extend langkah]'
const TAG_EXTEND_META = '[EXTEND_META]'
const CATATAN_EXTEND_MAKS = 1900

export type ExtendApprovalMeta =
  | {
      mode: 'penugasan'
      tanggalBaru: string
      ikutLangkah: boolean
      deadlineLama?: string
      alasan: string
    }
  | {
      mode: 'langkah'
      langkahId: string
      langkahKode?: string
      tanggalBaru: string
      deadlineLama?: string
      rencanaPenugasanSaatIni?: string
      alasan: string
    }

export function adalahExtendPenugasan(persetujuan: { judul: string }): boolean {
  return persetujuan.judul.startsWith(PREFIKS_EXTEND_PENUGASAN)
}

export function adalahExtendLangkah(persetujuan: { judul: string }): boolean {
  return persetujuan.judul.startsWith(PREFIKS_EXTEND_LANGKAH)
}

export function adalahExtendDeadline(persetujuan: { judul: string }): boolean {
  return adalahExtendPenugasan(persetujuan) || adalahExtendLangkah(persetujuan)
}

/**
 * Format catatan log pengajuan awal untuk Extend Deadline (penugasan maupun langkah).
 * Menyertakan ringkasan yang mudah dibaca penyetuju serta tag `[EXTEND_META]` untuk
 * eksekusi otomatis saat tahap persetujuan akhir menyetujui.
 */
export function formatCatatanExtend(meta: ExtendApprovalMeta, pengajuNama?: string): string {
  const alasanBersih = meta.alasan.replace(/\r\n/g, '\n').trim()
  const header =
    meta.mode === 'penugasan'
      ? `Perpanjangan deadline penugasan ke ${formatTanggalIndonesia(meta.tanggalBaru)}${
          meta.deadlineLama ? ` (deadline lama: ${formatTanggalIndonesia(meta.deadlineLama)})` : ''
        }. Sesuaikan langkah terlambat: ${meta.ikutLangkah ? 'Ya' : 'Tidak'}.`
      : `Perpanjangan deadline langkah ${meta.langkahKode ? `${meta.langkahKode} ` : ''}ke ${formatTanggalIndonesia(meta.tanggalBaru)}${
          meta.deadlineLama ? ` (deadline lama: ${formatTanggalIndonesia(meta.deadlineLama)})` : ''
        }.`

  const payload =
    meta.mode === 'penugasan'
      ? {
          mode: 'penugasan' as const,
          tanggalBaru: meta.tanggalBaru,
          ikutLangkah: meta.ikutLangkah,
          ...(meta.deadlineLama ? { deadlineLama: meta.deadlineLama } : {}),
        }
      : {
          mode: 'langkah' as const,
          langkahId: meta.langkahId,
          ...(meta.langkahKode ? { langkahKode: meta.langkahKode } : {}),
          tanggalBaru: meta.tanggalBaru,
          ...(meta.deadlineLama ? { deadlineLama: meta.deadlineLama } : {}),
          ...(meta.rencanaPenugasanSaatIni ? { rencanaPenugasanSaatIni: meta.rencanaPenugasanSaatIni } : {}),
        }

  const metaLine = `${TAG_EXTEND_META} ${JSON.stringify(payload)}`
  const prefixAlasan = pengajuNama?.trim()
    ? `Alasan extend (diajukan oleh ${pengajuNama.trim()}): `
    : 'Alasan extend: '
  const sisaUntukAlasan = Math.max(0, CATATAN_EXTEND_MAKS - header.length - prefixAlasan.length - metaLine.length - 4)
  const alasanPotong =
    alasanBersih.length > sisaUntukAlasan
      ? `${alasanBersih.slice(0, Math.max(0, sisaUntukAlasan - 1)).trimEnd()}…`
      : alasanBersih
  return [header, `${prefixAlasan}${alasanPotong}`, metaLine].join('\n')
}

/** Baca kembali metadata pengajuan Extend Deadline dari catatan log pengajuan awal. */
export function parseCatatanExtend(catatan: string | null | undefined): ExtendApprovalMeta | null {
  if (!catatan?.trim()) return null
  const lines = catatan.split(/\r?\n/)
  const metaLine = lines.find((line) => line.trim().startsWith(TAG_EXTEND_META))
  if (!metaLine) return null
  const jsonPart = metaLine.trim().slice(TAG_EXTEND_META.length).trim()
  let parsed: unknown
  try {
    parsed = JSON.parse(jsonPart)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object') return null
  const obj = parsed as Record<string, unknown>

  // Ekstrak alasan (semua baris mulai "Alasan extend..." sebelum baris TAG_EXTEND_META).
  const alasanLines: string[] = []
  let mulaiAlasan = false
  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (trimmed.startsWith(TAG_EXTEND_META)) break
    if (!mulaiAlasan) {
      const match = /^Alasan extend(?:\s*\([^)]*\))?:\s*(.*)$/i.exec(trimmed)
      if (match) {
        mulaiAlasan = true
        if (match[1]) alasanLines.push(match[1])
      }
    } else if (trimmed) {
      alasanLines.push(trimmed)
    }
  }
  const alasan = alasanLines.join('\n').trim()

  if (obj.mode === 'penugasan' && typeof obj.tanggalBaru === 'string' && obj.tanggalBaru.trim()) {
    return {
      mode: 'penugasan',
      tanggalBaru: obj.tanggalBaru.trim().slice(0, 10),
      ikutLangkah: obj.ikutLangkah !== false,
      ...(typeof obj.deadlineLama === 'string' && obj.deadlineLama.trim()
        ? { deadlineLama: obj.deadlineLama.trim().slice(0, 10) }
        : {}),
      alasan,
    }
  }
  if (
    obj.mode === 'langkah'
    && typeof obj.langkahId === 'string'
    && obj.langkahId.trim()
    && typeof obj.tanggalBaru === 'string'
    && obj.tanggalBaru.trim()
  ) {
    return {
      mode: 'langkah',
      langkahId: obj.langkahId.trim(),
      ...(typeof obj.langkahKode === 'string' && obj.langkahKode.trim()
        ? { langkahKode: obj.langkahKode.trim() }
        : {}),
      tanggalBaru: obj.tanggalBaru.trim().slice(0, 10),
      ...(typeof obj.deadlineLama === 'string' && obj.deadlineLama.trim()
        ? { deadlineLama: obj.deadlineLama.trim().slice(0, 10) }
        : {}),
      ...(typeof obj.rencanaPenugasanSaatIni === 'string' && obj.rencanaPenugasanSaatIni.trim()
        ? { rencanaPenugasanSaatIni: obj.rencanaPenugasanSaatIni.trim().slice(0, 10) }
        : {}),
      alasan,
    }
  }
  return null
}

/** Hapus baris `[EXTEND_META] ...` agar catatan log tampil bersih bagi pengguna. */
export function bersihkanCatatanExtend(catatan: string | null | undefined): string {
  if (!catatan?.trim()) return ''
  return catatan
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith(TAG_EXTEND_META))
    .join('\n')
    .trim()
}

/**
 * ID penugasan lama yang pengajuan extend deadline-nya sudah disetujui (data penugasan baru
 * telah ditambahkan sehingga deadline lama sudah mati/tergantikan dan tombol Extend harus nonaktif).
 */
export function penugasanSudahExtendIds(
  persetujuan: { penugasanId: string | null; judul: string; status: number }[],
): Set<string> {
  return new Set(
    persetujuan
      .filter((item) => item.penugasanId && adalahExtendPenugasan(item) && item.status === 20)
      .map((item) => item.penugasanId as string),
  )
}

/** Pengajuan extend deadline penugasan yang sedang menunggu persetujuan (`status === 10`). */
export function pengajuanExtendPenugasanAktif<
  T extends { penugasanId: string | null; judul: string; status: number; tanggalDiajukan: string },
>(persetujuan: T[], penugasanId: string): T | null {
  return (
    persetujuan
      .filter((item) => item.penugasanId === penugasanId && adalahExtendPenugasan(item) && item.status === 10)
      .sort((a, b) => a.tanggalDiajukan.localeCompare(b.tanggalDiajukan))
      .at(-1) ?? null
  )
}

/** Pengajuan extend deadline langkah tertentu yang sedang menunggu persetujuan (`status === 10`). */
export function pengajuanExtendLangkahAktif<
  T extends { penugasanId: string | null; langkahId?: string | null; judul: string; status: number; tanggalDiajukan: string },
>(persetujuan: T[], penugasanId: string, langkahId: string): T | null {
  return (
    persetujuan
      .filter(
        (item) =>
          item.penugasanId === penugasanId
          && item.langkahId === langkahId
          && adalahExtendLangkah(item)
          && item.status === 10,
      )
      .sort((a, b) => a.tanggalDiajukan.localeCompare(b.tanggalDiajukan))
      .at(-1) ?? null
  )
}

export interface SumberPenugasanExtend {
  nama: string
  jenis: number
  auditee: string
  picAuditee: string
  mulai: string
  statusPersetujuan: number
  biaya: number | null
  itemRenstraId: string | null
}

export interface SumberLangkahExtend {
  id: string
  kode: string
  rincian: string
  deliverable: string
  fase: string
  kelompokPersetujuan: string
  subKegiatanDari: string
  urutanFase: number
  urutanLangkah: number
  perluPersetujuan: boolean
  statusPersetujuan: number
  rencanaSelesai: string
  realisasiSelesai: string
  penandaQa: boolean
  tanggalQa: string
  petugasQaId: string
  ringkasanOutput: string
}

const STATUS_LANGKAH_PROSES = 10
const STATUS_LANGKAH_BELUM = 0
const STATUS_TEMUAN_MENUNGGU = 30
const STATUS_TEMUAN_PROSES = 20

/**
 * True bila error berasal dari Alternate Key Dataverse pada `asdp_spi_item_renstra`
 * (satu item PKAIT/Renstra hanya boleh tertaut pada satu baris penugasan).
 */
export function adalahErrorKunciAlternatifRenstra(error: unknown): boolean {
  const raw = error instanceof Error && error.message ? error.message : String(error)
  return (
    raw.includes('0x80060892')
    || raw.includes('DuplicateRecordEntityKey')
    || raw.includes('Kunci alternatif item_renstra')
  )
}

/**
 * Menentukan `rencanaSelesai` untuk salinan langkah pada penugasan hasil extend.
 * Langkah yang belum selesai dan sedang terlambat diperpanjang ke `rencanaSelesaiBaru`
 * bila `perpanjangLangkahTerlambat` aktif; selain itu mempertahankan tanggal lama.
 */
export function hitungRencanaSelesaiLangkahExtend(input: {
  rencanaSelesai: string
  realisasiSelesai: string
  rencanaSelesaiBaru: string
  perpanjangLangkahTerlambat: boolean
  hariIni: string
}): { rencanaSelesai: string; diperpanjang: boolean } {
  const realisasi = input.realisasiSelesai.trim().slice(0, 10)
  const rencanaLama = input.rencanaSelesai.trim().slice(0, 10)
  if (input.perpanjangLangkahTerlambat && !realisasi && (!rencanaLama || rencanaLama < input.hariIni)) {
    return { rencanaSelesai: input.rencanaSelesaiBaru, diperpanjang: true }
  }
  return { rencanaSelesai: input.rencanaSelesai.trim() || input.rencanaSelesaiBaru, diperpanjang: false }
}

/**
 * Langkah yang sedang "Proses pengajuan" (10) dikembalikan ke "Belum diajukan" (0) pada salinan baru
 * agar tidak terkunci tanpa catatan persetujuan aktif; status Disetujui (20) dan Ditolak (30) tetap dipertahankan.
 */
export function statusLangkahUntukSalinan(status: number): number {
  return status === STATUS_LANGKAH_PROSES ? STATUS_LANGKAH_BELUM : status
}

/**
 * Temuan yang sedang "Menunggu verifikasi" (30) dikembalikan ke "Dalam proses" (20) pada salinan baru
 * agar tidak terkunci tanpa catatan persetujuan aktif; status Open (10), Dalam proses (20), dan Closed (40) dipertahankan.
 */
export function statusTemuanUntukSalinan(status: number): number {
  return status === STATUS_TEMUAN_MENUNGGU ? STATUS_TEMUAN_PROSES : status
}

/** Bangun payload `asdp_spi_penugasans` untuk penugasan baru hasil extend (identik dengan sumber, beda di deadline). */
export function bangunPayloadPenugasanExtend(
  sumber: SumberPenugasanExtend,
  rencanaSelesaiBaru: string,
  opsi: { sertakanItemRenstra?: boolean } = {},
): Record<string, unknown> {
  const sertakanItemRenstra = opsi.sertakanItemRenstra ?? true
  return {
    asdp_spi_nama_penugasan: sumber.nama,
    asdp_spi_jenis: sumber.jenis,
    asdp_spi_auditee: sumber.auditee,
    asdp_spi_mulai: sumber.mulai,
    asdp_spi_rencana_selesai: rencanaSelesaiBaru,
    asdp_spi_status_persetujuan: sumber.statusPersetujuan,
    statecode: 0,
    ...(sumber.picAuditee ? { asdp_spi_pic_auditee: sumber.picAuditee } : {}),
    ...(sumber.biaya !== null && Number.isFinite(sumber.biaya) ? { asdp_spi_realisasi_biaya: sumber.biaya } : {}),
    ...(sertakanItemRenstra && sumber.itemRenstraId
      ? { 'asdp_spi_item_renstra@odata.bind': `/asdp_spi_renstra_items(${sumber.itemRenstraId})` }
      : {}),
  }
}

/** Bangun payload `asdp_spi_langkahs` untuk salinan satu langkah pada penugasan hasil extend. */
export function bangunPayloadLangkahExtend(input: {
  sumber: SumberLangkahExtend
  newPenugasanId: string
  urutanLangkah: number
  rencanaSelesaiBaru: string
  perpanjangLangkahTerlambat: boolean
  hariIni: string
}): { record: Record<string, unknown>; diperpanjang: boolean } {
  const { sumber, newPenugasanId, urutanLangkah, rencanaSelesaiBaru, perpanjangLangkahTerlambat, hariIni } = input
  const hasilTanggal = hitungRencanaSelesaiLangkahExtend({
    rencanaSelesai: sumber.rencanaSelesai,
    realisasiSelesai: sumber.realisasiSelesai,
    rencanaSelesaiBaru,
    perpanjangLangkahTerlambat,
    hariIni,
  })

  const record: Record<string, unknown> = {
    asdp_spi_fase: sumber.fase,
    asdp_spi_urutan_fase: sumber.urutanFase,
    asdp_spi_urutan_langkah: urutanLangkah,
    asdp_spi_rincian_prosedur: sumber.rincian,
    asdp_spi_perlu_persetujuan: sumber.perluPersetujuan,
    asdp_spi_kelompok_persetujuan: sumber.kelompokPersetujuan || '-',
    asdp_spi_rencana_selesai: hasilTanggal.rencanaSelesai,
    asdp_spi_status_persetujuan: statusLangkahUntukSalinan(sumber.statusPersetujuan),
    'asdp_spi_penugasan@odata.bind': `/asdp_spi_penugasans(${newPenugasanId})`,
    statecode: 0,
    ...(sumber.kode ? { asdp_spi_kode: sumber.kode } : {}),
    ...(sumber.deliverable ? { asdp_spi_deliverable: sumber.deliverable } : {}),
    ...(sumber.subKegiatanDari ? { asdp_spi_sub_kegiatan_dari: sumber.subKegiatanDari } : {}),
    ...(sumber.realisasiSelesai ? { asdp_spi_realisasi_selesai: sumber.realisasiSelesai } : {}),
    ...(sumber.ringkasanOutput ? { asdp_spi_ringkasan_output: sumber.ringkasanOutput } : {}),
    ...(sumber.penandaQa ? { asdp_spi_penanda_qa: true } : {}),
    ...(sumber.tanggalQa ? { asdp_spi_tanggal_qa: sumber.tanggalQa } : {}),
    ...(sumber.petugasQaId ? { 'asdp_spi_petugas_qa@odata.bind': `/asdp_spi_pegawais(${sumber.petugasQaId})` } : {}),
  }
  return { record, diperpanjang: hasilTanggal.diperpanjang }
}

/** Tentukan nama file yang sesuai dari magic bytes saat menyalin bukti realisasi biaya. */
export function namaFileBuktiBiayaDariBytes(bytes: Uint8Array): string {
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return 'bukti-realisasi-biaya.pdf'
  }
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'bukti-realisasi-biaya.png'
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'bukti-realisasi-biaya.jpg'
  }
  return 'bukti-realisasi-biaya.pdf'
}
