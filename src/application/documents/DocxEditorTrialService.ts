import {
  MAX_DOCUMENT_BYTES,
  readDocumentFile,
  validateDocumentFile,
  type DocumentSource,
} from './DocumentService'
import { downloadOriginalFile } from './WordEditorService'
import { downloadBlob, getEditedFileName } from './WordExportService'

export const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

export interface DocxTrialDocument {
  source: DocumentSource
  file: File
}

export function createTrialEditorFile(source: DocumentSource): File {
  return new File([source.data], source.fileName, {
    type: DOCX_MIME,
    lastModified: source.lastModified ?? Date.now(),
  })
}

export async function prepareDocxTrialDocument(file: File): Promise<DocxTrialDocument> {
  const validation = validateDocumentFile(file, 'docx')
  if (!validation.ok) throw new Error(validation.error)

  const source = await readDocumentFile(file, 'docx')
  if (source.size > MAX_DOCUMENT_BYTES) {
    throw new Error('Ukuran berkas melebihi batas 10 MB.')
  }
  return { source, file: createTrialEditorFile(source) }
}

export function downloadTrialOriginal(source: DocumentSource): void {
  downloadOriginalFile(source)
}

export function downloadTrialEdit(blob: Blob, originalName: string): void {
  downloadBlob(blob, getEditedFileName(originalName))
}

export function confirmDiscardChanges(message: string): boolean {
  return window.confirm(message)
}
