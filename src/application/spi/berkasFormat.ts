/** Format berkas yang diizinkan untuk lampiran dan output langkah penugasan. */
export const FORMAT_BERKAS_DIIZINKAN = ['.docx', '.pdf', '.xlsx', '.csv'] as const

export const ACCEPT_BERKAS =
  '.docx,.pdf,.xlsx,.csv,' +
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document,' +
  'application/pdf,' +
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,' +
  'text/csv'

export const BATAS_UKURAN_BERKAS = 10 * 1024 * 1024

/** Mengembalikan pesan error, atau null bila berkas valid. */
export function validasiBerkasLampiran(file: File): string | null {
  const nama = file.name.toLowerCase()
  if (!FORMAT_BERKAS_DIIZINKAN.some((ext) => nama.endsWith(ext))) {
    return `Format berkas tidak didukung. Hanya ${FORMAT_BERKAS_DIIZINKAN.join(', ')} yang diizinkan.`
  }
  if (file.size === 0) return 'Berkas kosong.'
  if (file.size > BATAS_UKURAN_BERKAS) return 'Ukuran berkas maksimal 10 MB.'
  return null
}

/** Nama berkas bukti tidak tersimpan di data penugasan; tebak ekstensinya dari isi berkas bila tidak ada. */
export function namaDariIsi(data: Uint8Array, nama?: string): string {
  if (nama) return nama
  const awal = new TextDecoder('latin1').decode(data.slice(0, 5))
  if (awal === '%PDF-') return 'bukti-realisasi-biaya.pdf'
  const kepala = new TextDecoder('latin1').decode(data.slice(0, 65536))
  if (kepala.startsWith('PK') && kepala.includes('word/')) return 'bukti-realisasi-biaya.docx'
  if (kepala.startsWith('PK') && kepala.includes('xl/')) return 'bukti-realisasi-biaya.xlsx'
  return 'bukti-realisasi-biaya'
}
