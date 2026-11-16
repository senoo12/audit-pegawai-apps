import type { Sheet } from '@fortune-sheet/core'
import { MAX_DOCUMENT_BYTES, type DocumentSource } from './DocumentService'
import { downloadOriginalFile } from './WordEditorService'
import { downloadBlob } from './WordExportService'

/**
 * Layanan uji editor XLSX (Fortune Sheet + @corbe30/fortune-excel).
 * Semua proses berjalan lokal di browser: tidak ada byte berkas yang dikirim
 * ke layanan luar. Modul pihak ketiga di-import dinamis agar tidak masuk ke
 * bundel halaman utama.
 */

export const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** Bentuk minimal API Workbook yang dibutuhkan ekspor fortune-excel. */
export interface FortuneWorkbookApi {
  getAllSheets: () => Sheet[]
  getSheet: () => { name: string }
}

export function getXlsxEditedFileName(originalName: string): string {
  if (/\.xlsx$/i.test(originalName)) return originalName.replace(/\.xlsx$/i, '_edit.xlsx')
  return `${originalName}_edit.xlsx`
}

/** Ubah berkas .xlsx (sudah divalidasi DocumentService) menjadi data sheet Fortune. */
export async function importXlsxToSheets(source: DocumentSource): Promise<Sheet[]> {
  if (source.kind !== 'xlsx') throw new Error('Berkas bukan .xlsx.')
  if (source.size > MAX_DOCUMENT_BYTES) throw new Error('Ukuran berkas melebihi batas 10 MB.')

  const { transformExcelToFortune } = await import('@corbe30/fortune-excel')
  const file = new File([source.data], source.fileName, { type: XLSX_MIME })

  let sheets: Sheet[] | null = null
  // fortune-excel memakai callback ala React; kita tangkap hasilnya saja.
  // Lebar kolom/tinggi baris sudah ada di config tiap sheet, jadi ref tidak diperlukan.
  await transformExcelToFortune(
    file,
    (s: Sheet[]) => { sheets = s },
    () => undefined,
    { current: null },
  )
  if (!sheets || (sheets as Sheet[]).length === 0) {
    throw new Error('Berkas .xlsx tidak berisi sheet yang bisa dibaca.')
  }
  return sheets
}

/** Ekspor isi editor menjadi Blob .xlsx (tanpa auto-download). */
export async function exportSheetsToXlsx(api: FortuneWorkbookApi): Promise<Blob> {
  const { transformFortuneToExcel } = await import('@corbe30/fortune-excel')
  const blob = await transformFortuneToExcel({ current: api }, undefined, false)
  if (!blob || blob.size === 0) throw new Error('Ekspor menghasilkan berkas kosong.')
  return new Blob([blob], { type: XLSX_MIME })
}

export function downloadXlsxEdit(blob: Blob, originalName: string): void {
  downloadBlob(blob, getXlsxEditedFileName(originalName))
}

export function downloadXlsxOriginal(source: DocumentSource): void {
  downloadOriginalFile(source)
}
