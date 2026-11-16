import { useCallback, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import type { DocumentKind, DocumentSource } from '../../application/documents/DocumentService'
import { readDocumentFile } from '../../application/documents/DocumentService'

interface UseFileUploadOptions {
  kind: DocumentKind
  /** Dipanggil dengan null saat pembacaan dimulai/clear, lalu source saat berhasil. */
  onSource: (source: DocumentSource | null) => void
}

/**
 * Menghubungkan input file/drag-drop dengan pembacaan berkas di application
 * layer. Hanya berkas terbaru yang dipakai (request id), sehingga memilih
 * berkas baru saat pembacaan lama masih berjalan tidak menimpa hasil.
 */
export function useFileUpload({ kind, onSource }: UseFileUploadOptions) {
  const inputRef = useRef<HTMLInputElement>(null)
  const requestRef = useRef(0)
  const [isDragOver, setIsDragOver] = useState(false)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleFile = useCallback(
    async (file: File | null | undefined) => {
      if (!file) return

      const requestId = requestRef.current + 1
      requestRef.current = requestId

      onSource(null)
      setError(null)
      setReading(true)

      try {
        const source = await readDocumentFile(file, kind)
        if (requestRef.current !== requestId) return
        onSource(source)
      } catch (err) {
        if (requestRef.current !== requestId) return
        setError(err instanceof Error ? err.message : 'Gagal membaca berkas.')
      } finally {
        if (requestRef.current === requestId) setReading(false)
      }
    },
    [kind, onSource],
  )

  const handleInputChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0]
      void handleFile(file)
      // Reset agar berkas yang sama bisa dipilih lagi setelah dihapus.
      event.target.value = ''
    },
    [handleFile],
  )

  const handleDrop = useCallback(
    (event: DragEvent<HTMLElement>) => {
      event.preventDefault()
      setIsDragOver(false)
      if (event.dataTransfer.files.length > 1) {
        setError('Pilih satu berkas saja.')
        return
      }
      void handleFile(event.dataTransfer.files[0])
    },
    [handleFile],
  )

  const handleDragOver = useCallback((event: DragEvent<HTMLElement>) => {
    event.preventDefault()
    setIsDragOver(true)
  }, [])

  const handleDragLeave = useCallback((event: DragEvent<HTMLElement>) => {
    event.preventDefault()
    setIsDragOver(false)
  }, [])

  const triggerFileSelect = useCallback(() => {
    inputRef.current?.click()
  }, [])

  const clear = useCallback(() => {
    requestRef.current += 1
    onSource(null)
    setError(null)
    setReading(false)
    if (inputRef.current) inputRef.current.value = ''
  }, [onSource])

  return {
    inputRef,
    isDragOver,
    reading,
    error,
    handleInputChange,
    handleDrop,
    handleDragOver,
    handleDragLeave,
    triggerFileSelect,
    clear,
  }
}
