import {
  MAX_DOCUMENT_BYTES,
  readDocumentFile,
  validateDocumentFile,
} from './DocumentService'
import {
  XLSX_MIME,
  getUniverEditedFileName,
  openUniverXlsx,
  type UniverXlsxSession,
} from './univer/UniverXlsxBridge'

export { getUniverEditedFileName }

export interface UniverTrialDocument {
  session: UniverXlsxSession
}

/** Validasi + baca berkas lalu siapkan sesi editor Univer (lokal, tanpa upload). */
export async function prepareUniverTrialDocument(file: File): Promise<UniverTrialDocument> {
  const validation = validateDocumentFile(file, 'xlsx')
  if (!validation.ok) throw new Error(validation.error)

  const source = await readDocumentFile(file, 'xlsx')
  if (source.size > MAX_DOCUMENT_BYTES) {
    throw new Error('Ukuran berkas melebihi batas 10 MB.')
  }

  const session = await openUniverXlsx(source)
  return { session }
}

export function downloadUniverOriginal(session: UniverXlsxSession): void {
  downloadXlsxBlob(new Blob([session.source.data], { type: XLSX_MIME }), session.source.fileName)
}

export function downloadUniverEdit(blob: Blob, originalName: string): void {
  downloadXlsxBlob(blob, getUniverEditedFileName(originalName))
}

export function downloadXlsxBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  link.click()
  URL.revokeObjectURL(url)
}

export function confirmDiscardUniverChanges(message: string): boolean {
  return window.confirm(message)
}
