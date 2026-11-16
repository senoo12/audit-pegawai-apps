import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react'
import type { DocumentSource } from '../../application/documents/DocumentService'
import {
  confirmDiscardChanges,
  createTrialEditorFile,
  DOCX_MIME,
  downloadTrialEdit,
  downloadTrialOriginal,
} from '../../application/documents/DocxEditorTrialService'
import type { UserRole } from '../../domain/auth/authTypes'
import { BerkasAuditHistory, SaveStatusMessage } from '../components/BerkasAuditHistory'
import { downloadBlob } from '../../application/documents/WordExportService'
import { DropZone } from '../components/DropZone'
import { WordViewer } from '../components/WordViewer'
import { useBerkasAuditPreview } from '../hooks/useBerkasAuditPreview'
import { useBerkasAuditSave } from '../hooks/useBerkasAuditSave'
import { useFileUpload } from '../hooks/useFileUpload'
import { useFilePermissions } from '../hooks/useFilePermissions'
import './DocumentsPage.css'
import './DocxTrial.css'

interface SuperDocTrialPageProps {
  onBack: () => void
  /** Role pengguna login; dipakai untuk pembatas UI simpan/riwayat. */
  userRole: UserRole
  /** Dipanggil saat status perubahan belum disimpan berubah (untuk konfirmasi navigasi). */
  onDirtyChange?: (dirty: boolean) => void
}

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === 'string' && error) return error
  return String(error)
}

// Sumber: package.json paket terpasang (diinjeksi saat build via vite define).
declare const __BUILD_SUPERDOC_CHUNK__: string
declare const __SUPERDOC_REACT_PKG__: { version?: string; license?: string }
declare const __SUPERDOC_PKG__: { version?: string; license?: string }
const BUILD_BUNDLE_SIZE = __BUILD_SUPERDOC_CHUNK__

type EditorProps = Record<string, unknown>
type SuperDocInstance = { export?: (o: unknown) => Promise<Blob | null> }

function ModuleErrorPanel({ name, error }: { name: string; error: string }) {
  return (
    <div className="docx-trial-card">
      <div className="docx-trial-error" role="alert" style={{ whiteSpace: 'pre-wrap' }}>
        <strong>Gagal memuat / error modul</strong>
        <div>Modul: <code>{name}</code></div>
        <div>Pesan: {error}</div>
      </div>
    </div>
  )
}

export default function SuperDocTrialPage({ onBack, userRole, onDirtyChange }: SuperDocTrialPageProps) {
  const [source, setSource] = useState<DocumentSource | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [dirty, setDirty] = useState(false)
  const [ready, setReady] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [editorError, setEditorError] = useState<string | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)
  const [Editor, setEditor] = useState<ComponentType<EditorProps> | null>(null)
  const [moduleError, setModuleError] = useState<{ name: string; message: string } | null>(null)

  const dirtyRef = useRef(false)
  const readyRef = useRef(false)
  const editorRef = useRef<{ getInstance?: () => SuperDocInstance } | null>(null)

  // Pembatas UI saja; batas keamanan sebenarnya adalah security role Dataverse.
  const permissions = useFilePermissions(userRole)
  const berkas = useBerkasAuditSave('Word', permissions.canView)
  const berkasPreview = useBerkasAuditPreview()
  const preview = berkasPreview.preview

  // Import standar (literal specifier, tanpa @vite-ignore) di halaman React.lazy
  // → chunk terpisah dari halaman utama. Dependency resmi: @superdoc-dev/react, superdoc.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        await import('@superdoc-dev/react/style.css')
        const mod = await import('@superdoc-dev/react')
        if (cancelled) return
        const m = mod as { SuperDocEditor?: ComponentType<EditorProps>; default?: ComponentType<EditorProps> }
        const Comp = m.SuperDocEditor ?? m.default
        if (!Comp) throw new Error('Ekspor SuperDocEditor/default tidak ditemukan.')
        setEditor(() => Comp)
      } catch (e) {
        if (cancelled) return
        const msg = messageOf(e)
        console.error('Gagal memuat @superdoc-dev/react:', e)
        setModuleError({ name: '@superdoc-dev/react (+ superdoc)', message: msg })
      }
    })()
    return () => { cancelled = true }
  }, [])

  const markDirty = useCallback((value: boolean) => {
    dirtyRef.current = value
    setDirty(value)
  }, [])

  const resetEditorState = useCallback(() => {
    readyRef.current = false
    setReady(false)
    setEditorError(null)
    setExportError(null)
    markDirty(false)
  }, [markDirty])

  const handleSource = useCallback(
    (next: DocumentSource | null) => {
      if (!next) return
      if (dirtyRef.current && !confirmDiscardChanges('Ada perubahan SuperDoc belum disimpan. Ganti berkas?')) return
      resetEditorState()
      berkas.resetStatus()
      setSource(next)
      setFile(createTrialEditorFile(next))
    },
    [resetEditorState, berkas.resetStatus],
  )

  const upload = useFileUpload({ kind: 'docx', onSource: handleSource })

  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  /** Ekspor isi editor saat ini; dipakai tombol Unduh dan Simpan perubahan. */
  const getExportedBlob = async (): Promise<Blob> => {
    const instance = editorRef.current?.getInstance?.()
    if (!instance?.export) throw new Error('Editor SuperDoc belum siap atau API ekspor tidak tersedia.')
    const blob = await instance.export({ exportType: ['docx'], triggerDownload: false })
    if (!blob || blob.size === 0) throw new Error('Ekspor menghasilkan berkas kosong.')
    return blob
  }

  const handleSaveOriginal = () => {
    if (!permissions.canSave || !source || !file) return
    void berkas.save('Asli', source.fileName, async () => file)
  }

  const handleSaveEdited = async () => {
    if (!permissions.canSave || !source) return
    const ok = await berkas.save('Perubahan', source.fileName, getExportedBlob)
    if (ok) markDirty(false)
  }

  const handleExport = async () => {
    if (!source) return
    setExporting(true)
    setExportError(null)
    try {
      const blob = await getExportedBlob()
      downloadTrialEdit(blob, source.fileName)
      markDirty(false)
    } catch (error) {
      const msg = messageOf(error)
      console.error('SuperDoc export error:', error)
      setExportError(msg)
    } finally {
      setExporting(false)
    }
  }

  const handleBack = () => {
    if (dirtyRef.current && !confirmDiscardChanges('Ada perubahan SuperDoc belum disimpan. Yakin ingin keluar?')) return
    onBack()
  }

  const handleClear = () => {
    if (dirtyRef.current && !confirmDiscardChanges('Ada perubahan SuperDoc belum disimpan. Hapus dokumen?')) return
    upload.clear()
    setSource(null)
    setFile(null)
    resetEditorState()
    berkas.resetStatus()
  }

  const reactLicense = __SUPERDOC_REACT_PKG__.license ?? '(tidak tercantum di package.json)'
  const coreLicense = __SUPERDOC_PKG__.license ?? '(tidak tercantum di package.json)'

  return (
    <div className="docx-trial documents-page">
      <header className="page-header">
        <div>
          <h1>Uji Editor DOCX (SuperDoc)</h1>
          <p className="subtitle">Admin · mode pengembangan. Halaman di-lazy-load (bundel terpisah dari halaman utama).</p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-ghost" onClick={handleBack}>Kembali</button>
        </div>
      </header>

      <div className="docx-trial-card">
        <div className="docx-trial-meta">
          <span className="docx-trial-badge">
            <strong>@superdoc-dev/react</strong> v{__SUPERDOC_REACT_PKG__.version} · lisensi (package.json): <strong>{reactLicense}</strong>
          </span>
          <span className="docx-trial-badge">
            <strong>superdoc</strong> v{__SUPERDOC_PKG__.version} · lisensi (package.json): <strong>{coreLicense}</strong>
          </span>
          <span className="docx-trial-badge">
            Ukuran bundel hasil build (chunk halaman uji): <strong>{BUILD_BUNDLE_SIZE}</strong>
          </span>
          <span className="docx-trial-badge">Dep resmi (npm): @superdoc-dev/react, superdoc</span>
        </div>
      </div>

      <div className="docx-trial-card">
        <div className="documents-security-note" role="note">
          Info lisensi dep: <code>@superdoc/docx-engine</code> (terpasang, digunakan oleh superdoc) — field <code>license</code> di
          package.json: <strong>&quot;SEE LICENSE IN DOCX-ENGINE-LICENSE.md&quot;</strong> (proprietary, bukan open-source).
        </div>
      </div>
      {moduleError && <ModuleErrorPanel name={moduleError.name} error={moduleError.message} />}

      <div className="docx-trial-card">
        <DropZone
          kind="docx"
          accept=".docx"
          fileName={source?.fileName}
          fileSize={source?.size}
          isDragOver={upload.isDragOver}
          reading={upload.reading}
          error={upload.error}
          inputRef={upload.inputRef}
          onInputChange={upload.handleInputChange}
          onDrop={upload.handleDrop}
          onDragOver={upload.handleDragOver}
          onDragLeave={upload.handleDragLeave}
          onSelect={upload.triggerFileSelect}
          onClear={handleClear}
        />
      </div>

      {source && file && !moduleError && (
        <>
          <div className="docx-trial-card">
            <div className="docx-trial-toolbar">
              <div className="docx-trial-status">
                <span>Mode: <strong>editing</strong> (toolbar bawaan)</span>
                <span>Berkas: <strong>{source.fileName}</strong> ({(source.size / 1024).toFixed(1)} KB)</span>
                <span>{ready ? 'Editor siap' : Editor ? 'Memuat editor…' : 'Memuat modul…'}</span>
              </div>
              <div className="docx-trial-actions">
                <button type="button" className="btn btn-ghost" onClick={() => downloadTrialOriginal(source)}>
                  Unduh file asli
                </button>
                <button type="button" className="btn btn-primary" onClick={() => void handleExport()} disabled={!ready || exporting}>
                  {exporting ? 'Mengekspor…' : 'Unduh .docx'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={handleSaveOriginal}
                  disabled={!permissions.canSave || berkas.saving}
                >
                  {berkas.status.state === 'saving' && berkas.status.tipe === 'Asli' ? 'Menyimpan…' : 'Simpan file asli'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleSaveEdited()}
                  disabled={!permissions.canSave || !ready || exporting || berkas.saving}
                >
                  {berkas.status.state === 'saving' && berkas.status.tipe === 'Perubahan' ? 'Menyimpan…' : 'Simpan file perubahan'}
                </button>
              </div>
            </div>
            {!permissions.loading && !permissions.canSave && (
              <div className="docx-trial-status" role="note">
                Akses ditolak: role {userRole} tidak diizinkan menyimpan berkas ke Dataverse.
              </div>
            )}
            <SaveStatusMessage status={berkas.status} />
          </div>

          {dirty && <div className="dirty-indicator">● Ada perubahan belum disimpan</div>}
          {exportError && <ModuleErrorPanel name="SuperDoc export" error={exportError} />}

          <div className="docx-trial-frame" aria-label="Editor SuperDoc">
            {Editor ? (
              <Editor
                ref={editorRef}
                document={file}
                documentMode="editing"
                role="editor"
                contained
                telemetry={{ enabled: false }}
                onReady={() => { readyRef.current = true; setReady(true); setEditorError(null) }}
                onEditorUpdate={() => { if (readyRef.current) markDirty(true) }}
                onContentError={({ error }: { error: unknown }) => {
                  const msg = `Gagal membuka dokumen: ${messageOf(error)}`
                  console.error('SuperDoc content error:', error)
                  setEditorError(msg)
                }}
                onException={({ error }: { error: unknown }) => {
                  const msg = `SuperDoc exception: ${messageOf(error)}`
                  console.error('SuperDoc exception:', error)
                  setEditorError(msg)
                }}
                renderLoading={() => (
                  <div className="docx-trial-placeholder"><div><div className="docx-trial-spinner" aria-hidden="true" /><p>Memuat SuperDoc…</p></div></div>
                )}
              />
            ) : (
              <div className="docx-trial-placeholder"><div><p>Memuat modul SuperDoc…</p></div></div>
            )}
          </div>

          {editorError && <ModuleErrorPanel name="@superdoc-dev/react / superdoc" error={editorError} />}
        </>
      )}

      {permissions.loading ? (
        <div className="docx-trial-card"><div className="docx-trial-status" role="status">Memeriksa hak akses…</div></div>
      ) : permissions.canView ? (
        <BerkasAuditHistory
          title="Riwayat berkas Word tersimpan"
          items={berkas.history}
          loading={berkas.historyLoading}
          error={berkas.historyError}
          onRefresh={() => void berkas.refreshHistory()}
          onPreview={(item) => void berkasPreview.open(item)}
          activePreviewId={preview.state === 'idle' ? undefined : preview.item.id}
          previewLoading={preview.state === 'loading'}
        />
      ) : (
        <div className="docx-trial-card">
          <div className="docx-trial-status" role="note">
            Akses ditolak: role {userRole} tidak diizinkan melihat riwayat berkas.
          </div>
        </div>
      )}

      {permissions.canView && preview.state !== 'idle' && (
        <div className="docx-trial-card" aria-label="Pratinjau berkas tersimpan">
          <div className="docx-trial-toolbar">
            <div className="docx-trial-status">
              <span>Pratinjau: <strong>{preview.item.namaBerkas}</strong> (hanya-baca)</span>
            </div>
            <div className="docx-trial-actions">
              {/* Pembatas UI saja; keamanan sebenarnya = security role Dataverse. */}
              {preview.state === 'ready' && permissions.canDownload && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => downloadBlob(new Blob([preview.source.data], { type: DOCX_MIME }), preview.source.fileName)}
                >
                  Unduh berkas
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={berkasPreview.close}>Tutup pratinjau</button>
            </div>
          </div>
          {preview.state === 'ready' && !permissions.canDownload && (
            <div className="docx-trial-status" role="note">
              Akses ditolak: role {userRole} hanya boleh melihat pratinjau, tidak boleh mengunduh berkas.
            </div>
          )}
          {preview.state === 'loading' && <div className="docx-trial-status" role="status">Memuat pratinjau…</div>}
          {preview.state === 'error' && <div className="docx-trial-error" role="alert">{preview.message}</div>}
          {preview.state === 'ready' && <WordViewer source={preview.source} key={preview.item.id} />}
        </div>
      )}

      <p className="docx-trial-note">
        <strong>Local Play / host Power Apps:</strong> SuperDoc dapat memakai Web Worker modul + aset same-origin. Jika
        CSP host memblokir <code>worker-src</code>/<code>blob:</code>/<code>script-src</code>, font eksternal, atau request jaringan,
        fitur dapat gagal — <strong>jangan menonaktifkan batasan keamanan</strong>; laporkan error console & request yang diblokir.
        Telemetry dimatikan; byte dokumen hanya diunggah ke Dataverse saat tombol Simpan ditekan.
      </p>
      <p className="documents-security-note" role="note">
        Batas buka 10 MB; batas simpan ke Dataverse 5 MB. Hasil ekspor disimpan sebagai <code>_edit.docx</code> (file baru), file asli tidak ditimpa.
      </p>
    </div>
  )
}
