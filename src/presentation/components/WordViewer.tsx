import { useEffect, useRef, useState } from 'react'
import type { DocumentSource } from '../../application/documents/DocumentService'
import './WordViewer.css'

interface WordViewerProps {
  source: DocumentSource
}

type ViewerStatus = 'loading' | 'ready' | 'error'

/**
 * Pratinjau .docx hanya-baca memakai docx-preview.
 *
 * Catatan keamanan: altChunk (HTML tertanam) tidak dirender dan setelah proses
 * render, elemen aktif (script/iframe/object/embed) serta atribut on* dibuang.
 * Placeholder seperti {nama} sengaja tidak diganti; docx-preview hanya
 * menampilkan teks apa adanya.
 */
export function WordViewer({ source }: WordViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<ViewerStatus>('loading')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let cancelled = false
    container.innerHTML = ''

    void (async () => {
      try {
        const { renderAsync } = await import('docx-preview')
        if (cancelled) return

        await renderAsync(source.data, container, undefined, {
          className: 'docx',
          inWrapper: true,
          breakPages: true,
          ignoreWidth: false,
          ignoreHeight: false,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
          renderEndnotes: true,
          renderComments: false,
          renderChanges: false,
          renderAltChunks: false,
          useBase64URL: true,
        })

        if (cancelled) return

        sanitizeRenderedDocument(container)
        setStatus('ready')
      } catch {
        if (cancelled) return
        container.innerHTML = ''
        setError(
          'Dokumen Word tidak dapat ditampilkan. Pastikan berkas .docx valid dan tidak rusak.',
        )
        setStatus('error')
      }
    })()

    return () => {
      cancelled = true
    }
  }, [source])

  return (
    <section className="viewer-card" aria-label={`Pratinjau Word ${source.fileName}`}>
      <header className="viewer-header">
        <div className="viewer-title">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
            width="20"
            height="20"
          >
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
          </svg>
          <span>{source.fileName}</span>
        </div>
        <div className="viewer-meta">
          <span className="viewer-kind">Word · hanya baca</span>
          <span className="viewer-size">{formatSize(source.size)}</span>
        </div>
      </header>

      {error && (
        <div className="viewer-error" role="alert">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            width="18"
            height="18"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          {error}
        </div>
      )}

      {status === 'loading' && (
        <div className="viewer-loading" role="status">
          Memuat dokumen Word…
        </div>
      )}

      <div
        ref={containerRef}
        className="viewer-content word-content"
        role="document"
        aria-label={`Isi dokumen ${source.fileName}`}
        aria-busy={status === 'loading'}
        hidden={status !== 'ready'}
      />

      <p className="viewer-note">
        Pratinjau statis: teks placeholder seperti <code>{'{nama}'}</code> tampil apa adanya
        dan dokumen tidak bisa diubah di sini. Konten aktif (makro, skrip, altChunk) tidak
        dijalankan.
      </p>
    </section>
  )
}

function formatSize(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`
}

const BLOCKED_ELEMENTS = 'script, iframe, object, embed, form, meta, link'

function sanitizeRenderedDocument(container: HTMLElement) {
  container.querySelectorAll(BLOCKED_ELEMENTS).forEach((element) => element.remove())

  container.querySelectorAll('*').forEach((element) => {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase()
      const value = attribute.value.trim().toLowerCase()

      if (name.startsWith('on')) {
        element.removeAttribute(attribute.name)
      } else if (
        (name === 'href' || name === 'src' || name === 'xlink:href') &&
        value.startsWith('javascript:')
      ) {
        element.removeAttribute(attribute.name)
      } else if (name === 'srcdoc') {
        element.removeAttribute(attribute.name)
      }
    }
  })
}
