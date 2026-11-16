import type { ChangeEvent, DragEvent, KeyboardEvent, RefObject } from 'react'
import type { DocumentKind } from '../../application/documents/DocumentService'
import './DropZone.css'

interface DropZoneProps {
  kind: DocumentKind
  accept: string
  fileName?: string
  fileSize?: number
  isDragOver: boolean
  reading: boolean
  error: string | null
  inputRef: RefObject<HTMLInputElement | null>
  onInputChange: (event: ChangeEvent<HTMLInputElement>) => void
  onDrop: (event: DragEvent<HTMLElement>) => void
  onDragOver: (event: DragEvent<HTMLElement>) => void
  onDragLeave: (event: DragEvent<HTMLElement>) => void
  onSelect: () => void
  onClear: () => void
}

export function DropZone({
  kind,
  accept,
  fileName,
  fileSize,
  isDragOver,
  reading,
  error,
  inputRef,
  onInputChange,
  onDrop,
  onDragOver,
  onDragLeave,
  onSelect,
  onClear,
}: DropZoneProps) {
  const isWord = kind === 'docx'
  const label = isWord ? 'Word (.docx)' : 'Excel (.xlsx)'

  const openPicker = () => {
    if (!reading) onSelect()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openPicker()
    }
  }

  return (
    <div className="drop-zone">
      <input
        ref={inputRef}
        id={`file-input-${kind}`}
        type="file"
        accept={accept}
        onChange={onInputChange}
        disabled={reading}
        className="file-input-hidden"
        tabIndex={-1}
      />

      <div className="drop-actions">
        <button type="button" className="btn btn-primary" onClick={openPicker} disabled={reading}>
          Pilih file dari komputer
        </button>
        <span className="drop-hint">
          {label} · maksimal 10 MB · bisa juga diseret ke area di bawah
        </span>
      </div>

      <div
        className={`drop-area ${isDragOver ? 'drag-over' : ''} ${fileName ? 'has-file' : ''}`}
        role="button"
        tabIndex={0}
        aria-label={`${fileName ? 'Ganti' : 'Pilih'} berkas ${label} atau seret ke sini`}
        aria-describedby={`drop-hint-${kind}`}
        aria-disabled={reading}
        onClick={openPicker}
        onKeyDown={handleKeyDown}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
      >
        <div className="drop-content">
          <svg
            className="drop-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>

          {fileName ? (
            <>
              <p className="drop-text">
                <strong>{fileName}</strong>
                {typeof fileSize === 'number' && (
                  <span className="file-size">({formatSize(fileSize)})</span>
                )}
              </p>
              <p className="drop-text drop-text-sub">
                Klik area ini atau tombol di atas untuk mengganti berkas.
              </p>
            </>
          ) : (
            <p className="drop-text">
              Seret berkas {label} ke sini, atau klik untuk memilih dari komputer.
            </p>
          )}

          <p id={`drop-hint-${kind}`} className="drop-hint">
            Hanya berkas {accept} · batas 10 MB
          </p>
        </div>
      </div>

      {reading && (
        <p className="drop-loading" role="status">
          Membaca berkas…
        </p>
      )}

      {error && (
        <p className="drop-error" role="alert">
          {error}
        </p>
      )}

      {fileName && !reading && (
        <div className="drop-footer">
          <button type="button" className="btn btn-ghost" onClick={onClear}>
            Hapus pratinjau
          </button>
        </div>
      )}
    </div>
  )
}

function formatSize(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`
}
