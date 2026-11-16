import { useCallback, useRef, useState } from 'react'
import type { DocumentKind, DocumentSource } from '../../application/documents/DocumentService'
import type { BerkasAuditHistoryItem } from '../../application/documents/BerkasAuditService'
import { berkasAuditService } from '../../infrastructure/container'

export type PreviewState =
  | { state: 'idle' }
  | { state: 'loading'; item: BerkasAuditHistoryItem }
  | { state: 'ready'; item: BerkasAuditHistoryItem; source: DocumentSource }
  | { state: 'error'; item: BerkasAuditHistoryItem; message: string }

/**
 * Mengunduh berkas (Word/Excel) tersimpan dari Berkas Audit untuk pratinjau.
 * Pemanggil hanya menampilkan tombol pratinjau jika canView = true
 * (pembatas UI saja; batas keamanan = security role Dataverse).
 */
export function useBerkasAuditPreview(kind: DocumentKind = 'docx') {
  const [preview, setPreview] = useState<PreviewState>({ state: 'idle' })
  const requestRef = useRef(0)

  const open = useCallback(async (item: BerkasAuditHistoryItem) => {
    const requestId = ++requestRef.current
    setPreview({ state: 'loading', item })
    try {
      const data = await berkasAuditService.downloadBerkas(item.id)
      if (requestRef.current !== requestId) return
      setPreview({
        state: 'ready',
        item,
        source: { fileName: item.namaBerkas, kind, data, size: data.byteLength },
      })
    } catch (error) {
      if (requestRef.current !== requestId) return
      const message = error instanceof Error && error.message ? error.message : String(error)
      setPreview({ state: 'error', item, message: `Gagal memuat pratinjau: ${message}` })
    }
  }, [kind])

  const close = useCallback(() => {
    requestRef.current++
    setPreview({ state: 'idle' })
  }, [])

  return { preview, open, close }
}
