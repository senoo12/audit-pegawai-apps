import { useCallback, useEffect, useRef, useState } from 'react'
import { Workbook, type WorkbookInstance } from '@fortune-sheet/react'
import '@fortune-sheet/react/dist/index.css'
import type { Sheet } from '@fortune-sheet/core'
import type { DocumentSource } from '../../application/documents/DocumentService'
import { confirmDiscardChanges } from '../../application/documents/DocxEditorTrialService'
import {
  downloadXlsxEdit,
  downloadXlsxOriginal,
  exportSheetsToXlsx,
  importXlsxToSheets,
  XLSX_MIME,
} from '../../application/documents/XlsxEditorTrialService'
import type { UserRole } from '../../domain/auth/authTypes'
import { BerkasAuditHistory, SaveStatusMessage } from '../components/BerkasAuditHistory'
import { downloadBlob } from '../../application/documents/WordExportService'
import { DropZone } from '../components/DropZone'
import { ExcelViewer } from '../components/ExcelViewer'
import { useBerkasAuditPreview } from '../hooks/useBerkasAuditPreview'
import { useBerkasAuditSave } from '../hooks/useBerkasAuditSave'
import { useFileUpload } from '../hooks/useFileUpload'
import { useFilePermissions } from '../hooks/useFilePermissions'
import './DocumentsPage.css'
import './DocxTrial.css'

interface XlsxTrialPageProps {
  onBack: () => void
  /** Role pengguna login; dipakai untuk pembatas UI simpan/riwayat. */
  userRole: UserRole
  /** Dipanggil saat status perubahan belum disimpan berubah (untuk konfirmasi navigasi). */
  onDirtyChange?: (dirty: boolean) => void
}

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return String(error)
}

export default function XlsxTrialPage({ onBack, userRole, onDirtyChange }: XlsxTrialPageProps) {
  const [source, setSource] = useState<DocumentSource | null>(null)
  const [sheets, setSheets] = useState<Sheet[] | null>(null)
  const [workbookKey, setWorkbookKey] = useState(0)
  const [loading, setLoading] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const dirtyRef = useRef(false)
  const requestRef = useRef(0)
  const workbookRef = useRef<WorkbookInstance>(null)

  // Pembatas UI saja; batas keamanan sebenarnya adalah security role Dataverse.
  const permissions = useFilePermissions(userRole)
  const berkas = useBerkasAuditSave('Excel', permissions.canView)
  const berkasPreview = useBerkasAuditPreview('xlsx')
  const preview = berkasPreview.preview

  const markDirty = useCallback((value: boolean) => {
    dirtyRef.current = value
    setDirty(value)
  }, [])

  const handleSource = useCallback(
    (next: DocumentSource | null) => {
      if (!next) return
      if (dirtyRef.current && !confirmDiscardChanges('Ada perubahan XLSX belum disimpan. Ganti berkas?')) return
      const requestId = ++requestRef.current
      markDirty(false)
      setError(null)
      berkas.resetStatus()
      setSheets(null)
      setSource(next)
      setLoading(true)
      importXlsxToSheets(next)
        .then((result) => {
          if (requestRef.current !== requestId) return
          setSheets(result)
          setWorkbookKey((k) => k + 1)
        })
        .catch((e) => {
          if (requestRef.current !== requestId) return
          console.error('Import XLSX error:', e)
          setError(`Gagal membuka berkas: ${messageOf(e)}`)
        })
        .finally(() => {
          if (requestRef.current === requestId) setLoading(false)
        })
    },
    [markDirty, berkas.resetStatus],
  )

  const upload = useFileUpload({ kind: 'xlsx', onSource: handleSource })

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
    if (!workbookRef.current) throw new Error('Editor XLSX belum siap.')
    return exportSheetsToXlsx(workbookRef.current)
  }

  const handleSaveOriginal = () => {
    if (!permissions.canSave || !source) return
    // File object berkas asli, sebelum diedit.
    const original = new File([source.data], source.fileName, {
      type: XLSX_MIME,
      lastModified: source.lastModified ?? Date.now(),
    })
    void berkas.save('Asli', source.fileName, async () => original)
  }

  const handleSaveEdited = async () => {
    if (!permissions.canSave || !source) return
    const ok = await berkas.save('Perubahan', source.fileName, getExportedBlob)
    if (ok) markDirty(false)
  }

  const handleExport = async () => {
    if (!source || !workbookRef.current) return
    setExporting(true)
    setError(null)
    try {
      const blob = await getExportedBlob()
      downloadXlsxEdit(blob, source.fileName)
      markDirty(false)
    } catch (e) {
      console.error('Export XLSX error:', e)
      setError(`Gagal mengekspor: ${messageOf(e)}`)
    } finally {
      setExporting(false)
    }
  }

  const handleBack = () => {
    if (dirtyRef.current && !confirmDiscardChanges('Ada perubahan XLSX belum disimpan. Yakin ingin keluar?')) return
    onBack()
  }

  const handleClear = () => {
    if (dirtyRef.current && !confirmDiscardChanges('Ada perubahan XLSX belum disimpan. Hapus berkas?')) return
    requestRef.current++
    upload.clear()
    setSource(null)
    setSheets(null)
    setError(null)
    setLoading(false)
    markDirty(false)
    berkas.resetStatus()
  }

  return (
    <div className="docx-trial documents-page">
      <header className="page-header">
        <div>
          <h1>Uji Editor XLSX (Fortune Sheet)</h1>
          <p className="subtitle">Admin · mode pengembangan. Halaman di-lazy-load (bundel terpisah dari halaman utama).</p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-ghost" onClick={handleBack}>Kembali</button>
        </div>
      </header>

      <div className="docx-trial-card">
        <div className="docx-trial-meta">
          <span className="docx-trial-badge">Dep: <strong>@fortune-sheet/react</strong> (MIT) + <strong>@corbe30/fortune-excel</strong> (MIT)</span>
          <span className="docx-trial-badge">Import/export .xlsx di browser (exceljs), tanpa server</span>
        </div>
      </div>

      <div className="docx-trial-card">
        <DropZone
          kind="xlsx"
          accept=".xlsx"
          fileName={source?.fileName}
          fileSize={source?.size}
          isDragOver={upload.isDragOver}
          reading={upload.reading || loading}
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

      {error && (
        <div className="docx-trial-card">
          <div className="docx-trial-error" role="alert" style={{ whiteSpace: 'pre-wrap' }}>{error}</div>
        </div>
      )}

      {source && (
        <>
          <div className="docx-trial-card">
            <div className="docx-trial-toolbar">
              <div className="docx-trial-status">
                <span>Mode: <strong>editing</strong> (toolbar + formula bar)</span>
                <span>Berkas: <strong>{source.fileName}</strong> ({(source.size / 1024).toFixed(1)} KB)</span>
                <span>{sheets ? 'Editor siap' : loading ? 'Membaca berkas…' : '—'}</span>
              </div>
              <div className="docx-trial-actions">
                <button type="button" className="btn btn-ghost" onClick={() => downloadXlsxOriginal(source)}>
                  Unduh file asli
                </button>
                <button type="button" className="btn btn-primary" onClick={() => void handleExport()} disabled={!sheets || exporting}>
                  {exporting ? 'Mengekspor…' : 'Unduh .xlsx'}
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
                  disabled={!permissions.canSave || !sheets || exporting || berkas.saving}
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

          {sheets && (
            <div className="docx-trial-frame" aria-label="Editor XLSX" style={{ height: '70vh', position: 'relative' }}>
              <Workbook
                key={workbookKey}
                ref={workbookRef}
                data={sheets}
                allowEdit
                showToolbar
                showFormulaBar
                showSheetTabs
                lang="en"
                onOp={() => markDirty(true)}
              />
            </div>
          )}
        </>
      )}

      {permissions.loading ? (
        <div className="docx-trial-card"><div className="docx-trial-status" role="status">Memeriksa hak akses…</div></div>
      ) : permissions.canView ? (
        <BerkasAuditHistory
          title="Riwayat berkas Excel tersimpan"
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
                  onClick={() => downloadBlob(new Blob([preview.source.data], { type: XLSX_MIME }), preview.source.fileName)}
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
          {preview.state === 'ready' && <ExcelViewer source={preview.source} key={preview.item.id} />}
        </div>
      )}

      <p className="docx-trial-note">
        <strong>Keterbatasan:</strong> grafik, pivot, dan sebagian conditional formatting dari file asli tidak ikut
        terbawa saat ekspor. Selalu bandingkan dengan file asli.
      </p>
      <p className="documents-security-note" role="note">
        Batas buka 10 MB; batas simpan ke Dataverse 5 MB. Berkas diproses lokal di browser dan hanya diunggah ke
        Dataverse saat tombol Simpan ditekan. Hasil ekspor disimpan sebagai <code>_edit.xlsx</code>
        (file baru), file asli tidak ditimpa.
      </p>
    </div>
  )
}
