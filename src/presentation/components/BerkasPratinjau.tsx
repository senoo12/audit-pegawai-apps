import { useEffect, useMemo } from 'react'
import { detectDocumentKind, type DocumentSource } from '../../application/documents/DocumentService'
import { WordViewer } from './WordViewer'
import { ExcelViewer } from './ExcelViewer'
import './BerkasPratinjau.css'

interface BerkasPratinjauProps {
  nama: string
  data: Uint8Array
  onClose: () => void
  onUnduh?: () => void
}

/** Jendela pratinjau hanya-baca untuk PDF, Word (.docx), dan Excel (.xlsx). */
export function BerkasPratinjau({ nama, data, onClose, onUnduh }: BerkasPratinjauProps) {
  const isPdf = /\.pdf$/i.test(nama)

  const pdfUrl = useMemo(() => {
    if (!isPdf) return null
    const copy = new Uint8Array(data.length)
    copy.set(data)
    return URL.createObjectURL(new Blob([copy.buffer], { type: 'application/pdf' }))
  }, [data, isPdf])

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl)
    }
  }, [pdfUrl])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const source = useMemo<DocumentSource | null>(() => {
    const kind = detectDocumentKind(nama)
    if (isPdf || !kind) return null
    const copy = new Uint8Array(data.length)
    copy.set(data)
    return { fileName: nama, kind, data: copy.buffer, size: copy.length }
  }, [data, nama, isPdf])

  const unduhLangsung = () => {
    if (onUnduh) {
      onUnduh()
      return
    }
    const copy = new Uint8Array(data.length)
    copy.set(data)
    const url = URL.createObjectURL(new Blob([copy.buffer], { type: 'application/octet-stream' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = nama
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div
      className="overlay bp-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau ${nama}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal bp-modal">
        <div className="bp-head">
          <h2>{nama}</h2>
          <div className="bp-head__actions">
            <button type="button" className="renstra-btn renstra-btn--lg" onClick={unduhLangsung}>Unduh</button>
            <button type="button" className="renstra-btn renstra-btn--lg" onClick={onClose}>Tutup</button>
          </div>
        </div>
        {pdfUrl ? (
          <iframe className="bp-pdf" src={pdfUrl} title={`Pratinjau ${nama}`} />
        ) : source?.kind === 'xlsx' ? (
          <ExcelViewer source={source} />
        ) : source ? (
          <WordViewer source={source} />
        ) : (
          <p className="renstra-muted">Pratinjau hanya tersedia untuk berkas PDF, Word (.docx), dan Excel (.xlsx); gunakan tombol Unduh di atas.</p>
        )}
      </div>
    </div>
  )
}
