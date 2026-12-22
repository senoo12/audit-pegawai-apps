import type { StatusInfo } from './berandaTypes'
import type { LangkahDetail } from './spiTypes'

const STATUS_LANGKAH_DISETUJUI = 20

export const LABEL_BELUM_ADA_REALISASI_BIAYA = 'Belum ada realisasi biaya'

export interface TampilanRealisasiBiaya {
  ada: boolean
  teks: string
}

export function formatRupiah(nominal: number): string {
  return `Rp ${nominal.toLocaleString('id-ID')}`
}

/**
 * Menentukan tampilan realisasi biaya pada daftar penugasan.
 * Bila penugasan belum selesai (status bukan `selesai` maupun `terealisasi`)
 * atau nilai biaya belum diisi, tampilkan status "Belum ada realisasi biaya".
 */
export function tampilanRealisasiBiaya(
  statusKind: StatusInfo['kind'] | null | undefined,
  biaya: number | null | undefined,
): TampilanRealisasiBiaya {
  const sudahSelesai = statusKind === 'selesai' || statusKind === 'terealisasi'
  if (!sudahSelesai || biaya === null || biaya === undefined || !Number.isFinite(biaya)) {
    return { ada: false, teks: LABEL_BELUM_ADA_REALISASI_BIAYA }
  }
  return { ada: true, teks: formatRupiah(biaya) }
}

/** Daftar kode langkah (maks. 5) untuk pesan galat. */
function sebutKode(daftar: LangkahDetail[]): string {
  return `${daftar.slice(0, 5).map((item) => item.kode).join(', ')}${daftar.length > 5 ? ', …' : ''}`
}

/**
 * Alasan penugasan belum dapat diselesaikan, atau null bila boleh: semua output
 * yang perlu persetujuan sudah disetujui, serta tiap langkah punya output dan lampiran.
 */
export function alasanBelumBisaSelesai(langkah: LangkahDetail[]): string | null {
  const belumDisetujui = langkah.filter((item) => item.perluPersetujuan && item.statusPersetujuan !== STATUS_LANGKAH_DISETUJUI)
  const tanpaOutput = langkah.filter((item) => item.output.length === 0)
  const tanpaLampiran = langkah.filter((item) => item.lampiran.length === 0)
  const alasan: string[] = []
  if (belumDisetujui.length > 0) alasan.push(`${belumDisetujui.length} output langkah belum disetujui (${sebutKode(belumDisetujui)})`)
  if (tanpaOutput.length > 0) alasan.push(`${tanpaOutput.length} langkah belum punya output (${sebutKode(tanpaOutput)})`)
  if (tanpaLampiran.length > 0) alasan.push(`${tanpaLampiran.length} langkah belum punya lampiran (${sebutKode(tanpaLampiran)})`)
  return alasan.length > 0 ? `${alasan.join('; ')}.` : null
}

export interface ProgresDokumen {
  /** Jumlah lampiran dan output yang sudah dihitung. */
  selesai: number
  /** Dua butir per langkah: satu lampiran dan satu output. */
  total: number
  persen: number
}

/**
 * Progres penugasan dari kelengkapan dokumen: tiap langkah punya satu butir lampiran dan
 * satu butir output. Output yang perlu persetujuan baru dihitung bila sudah disetujui.
 */
export function hitungProgresDokumen(langkah: LangkahDetail[]): ProgresDokumen {
  const total = langkah.length * 2
  let selesai = 0
  for (const item of langkah) {
    if (item.lampiran.length > 0) selesai += 1
    const outputSah = !item.perluPersetujuan || item.statusPersetujuan === STATUS_LANGKAH_DISETUJUI
    if (item.output.length > 0 && outputSah) selesai += 1
  }
  return { selesai, total, persen: total === 0 ? 0 : Math.round((selesai / total) * 100) }
}
