/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from 'react'
import type { AuthUser } from '../../domain/auth/authTypes'
import type { DocumentSource } from '../../application/documents/DocumentService'
import { canAccessDocuments } from '../../application/documents/DocumentService'
import { DropZone } from '../components/DropZone'
import { WordViewer } from '../components/WordViewer'
import { ExcelViewer } from '../components/ExcelViewer'
import { WordEditor } from '../components/WordEditor'
import { ExcelEditor } from '../components/ExcelEditor'
import { useFileUpload } from '../hooks/useFileUpload'
import { convertDocxToHtml, downloadOriginalFile } from '../../application/documents/WordEditorService'
import { exportEditorToDocx, downloadBlob, getEditedFileName } from '../../application/documents/WordExportService'
import './DocumentsPage.css'

interface DocumentsPageProps {
  user: AuthUser
  onBack: () => void
}

type DocumentsTab = 'word' | 'excel'
type Mode = 'preview' | 'edit'

export default function DocumentsPage({ user, onBack }: DocumentsPageProps) {
  if (!canAccessDocuments(user.role)) {
    return (
      <div className="documents-page">
        <div className="alert alert-error" role="alert">
          Menu Dokumen hanya tersedia untuk Admin dan Operator.
        </div>
      </div>
    )
  }

  return <DocumentsWorkspace onBack={onBack} />
}

function DocumentsWorkspace({ onBack }: { onBack: () => void }) {
  const [activeTab, setActiveTab] = useState<DocumentsTab>('word')
  const [wordSource, setWordSource] = useState<DocumentSource | null>(null)
  const [excelSource, setExcelSource] = useState<DocumentSource | null>(null)

  const [wordMode, setWordMode] = useState<Mode>('preview')
  const [excelMode, setExcelMode] = useState<Mode>('preview')

  const [initialHtml, setInitialHtml] = useState<string>('')
  const [editorJson, setEditorJson] = useState<any>(null)
  const [wordDirty, setWordDirty] = useState(false)
  const [excelDirty, setExcelDirty] = useState(false)

  const [converting, setConverting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [showEditWarning, setShowEditWarning] = useState(false)
  const [pendingEdit, setPendingEdit] = useState<'word' | 'excel' | null>(null)

  const wordUpload = useFileUpload({
    kind: 'docx',
    onSource: (src) => {
      if (wordDirty && !window.confirm('Ada perubahan Word belum disimpan. Ganti file?')) return
      setWordSource(src)
      setWordMode('preview')
      setInitialHtml('')
      setEditorJson(null)
      setWordDirty(false)
    },
  })
  const excelUpload = useFileUpload({
    kind: 'xlsx',
    onSource: (src) => {
      if (excelDirty && !window.confirm('Ada perubahan Excel belum disimpan. Ganti file?')) return
      setExcelSource(src)
      setExcelMode('preview')
      setExcelDirty(false)
    },
  })

  const requestEdit = (type: 'word' | 'excel') => {
    setPendingEdit(type)
    setShowEditWarning(true)
  }

  const confirmEdit = async () => {
    const type = pendingEdit
    setShowEditWarning(false)
    setPendingEdit(null)
    if (!type) return

    if (type === 'word') {
      if (!wordSource) return
      setConverting(true)
      try {
        const html = await convertDocxToHtml(wordSource)
        setInitialHtml(html)
        setWordMode('edit')
        setWordDirty(false)
      } catch (e) {
        alert(e instanceof Error ? e.message : 'Gagal mengkonversi dokumen')
      } finally {
        setConverting(false)
      }
    } else {
      setExcelMode('edit')
      setExcelDirty(false)
    }
  }

  const downloadWordOriginal = () => {
    if (wordSource) downloadOriginalFile(wordSource)
  }

  const exportWord = async () => {
    if (!wordSource || !editorJson) return
    setExporting(true)
    try {
      const blob = await exportEditorToDocx(editorJson)
      downloadBlob(blob, getEditedFileName(wordSource.fileName))
      setWordDirty(false)
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Gagal mengekspor')
    } finally {
      setExporting(false)
    }
  }

  const handleBack = () => {
    if ((wordDirty && wordMode === 'edit') || (excelDirty && excelMode === 'edit')) {
      if (!window.confirm('Ada perubahan belum disimpan. Yakin ingin keluar?')) return
    }
    onBack()
  }

  const clearWord = () => {
    if (wordDirty && !window.confirm('Ada perubahan belum disimpan. Hapus pratinjau?')) return
    wordUpload.clear()
    setWordMode('preview')
    setInitialHtml('')
    setEditorJson(null)
    setWordDirty(false)
  }

  const clearExcel = () => {
    if (excelDirty && !window.confirm('Ada perubahan belum disimpan. Hapus pratinjau?')) return
    excelUpload.clear()
    setExcelMode('preview')
    setExcelDirty(false)
  }

  // isDirty indicator shown inline per tab

  return (
    <div className="documents-page">
      <header className="page-header">
        <div>
          <h1>Dokumen</h1>
          <p className="subtitle">
            Pratinjau dan edit Word (.docx) serta Excel (.xlsx) langsung di dalam aplikasi.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-ghost" onClick={handleBack}>
            Kembali ke Data Pegawai
          </button>
        </div>
      </header>

      <div className="tab-bar" role="tablist" aria-label="Jenis dokumen">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'word'}
          className={`tab-btn ${activeTab === 'word' ? 'active' : ''}`}
          onClick={() => setActiveTab('word')}
        >
          Word
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'excel'}
          className={`tab-btn ${activeTab === 'excel' ? 'active' : ''}`}
          onClick={() => setActiveTab('excel')}
        >
          Excel
        </button>
      </div>

      {activeTab === 'word' && (
        <div className="documents-panel">
          <DropZone
            kind="docx"
            accept=".docx"
            fileName={wordSource?.fileName}
            fileSize={wordSource?.size}
            isDragOver={wordUpload.isDragOver}
            reading={wordUpload.reading}
            error={wordUpload.error}
            inputRef={wordUpload.inputRef}
            onInputChange={wordUpload.handleInputChange}
            onDrop={wordUpload.handleDrop}
            onDragOver={wordUpload.handleDragOver}
            onDragLeave={wordUpload.handleDragLeave}
            onSelect={wordUpload.triggerFileSelect}
            onClear={clearWord}
          />

          {wordSource && (
            <>
              <div className="word-mode-bar">
                <div className="word-mode-tabs">
                  <button type="button" className={`mode-btn ${wordMode === 'preview' ? 'active' : ''}`} onClick={() => setWordMode('preview')}>Pratinjau</button>
                  <button type="button" className={`mode-btn ${wordMode === 'edit' ? 'active' : ''}`} onClick={() => requestEdit('word')} disabled={converting}>
                    {converting ? 'Mengonversi...' : 'Edit'}
                  </button>
                </div>
                <div className="word-actions">
                  <button type="button" className="btn btn-ghost" onClick={downloadWordOriginal}>Unduh file asli</button>
                  {wordMode === 'edit' && (
                    <button type="button" className="btn btn-primary" onClick={exportWord} disabled={exporting}>
                      {exporting ? 'Mengekspor...' : 'Unduh .docx'}
                    </button>
                  )}
                </div>
              </div>
              {wordDirty && wordMode === 'edit' && <div className="dirty-indicator">● Ada perubahan belum disimpan</div>}
              {wordMode === 'preview' && <WordViewer source={wordSource} key={sourceKey(wordSource)} />}
              {wordMode === 'edit' && initialHtml && (
                <WordEditor initialHtml={initialHtml} onChange={(json) => setEditorJson(json)} onDirtyChange={setWordDirty} />
              )}
            </>
          )}
          {!wordSource && <EmptyPreview kind="word" />}
        </div>
      )}

      {activeTab === 'excel' && (
        <div className="documents-panel">
          <DropZone
            kind="xlsx"
            accept=".xlsx"
            fileName={excelSource?.fileName}
            fileSize={excelSource?.size}
            isDragOver={excelUpload.isDragOver}
            reading={excelUpload.reading}
            error={excelUpload.error}
            inputRef={excelUpload.inputRef}
            onInputChange={excelUpload.handleInputChange}
            onDrop={excelUpload.handleDrop}
            onDragOver={excelUpload.handleDragOver}
            onDragLeave={excelUpload.handleDragLeave}
            onSelect={excelUpload.triggerFileSelect}
            onClear={clearExcel}
          />

          {excelSource && (
            <>
              <div className="word-mode-bar">
                <div className="word-mode-tabs">
                  <button type="button" className={`mode-btn ${excelMode === 'preview' ? 'active' : ''}`} onClick={() => setExcelMode('preview')}>Pratinjau</button>
                  <button type="button" className={`mode-btn ${excelMode === 'edit' ? 'active' : ''}`} onClick={() => requestEdit('excel')}>Edit</button>
                </div>
              </div>
              {excelDirty && excelMode === 'edit' && <div className="dirty-indicator">● Ada perubahan belum disimpan</div>}
              {excelMode === 'preview' && <ExcelViewer source={excelSource} key={sourceKey(excelSource)} />}
              {excelMode === 'edit' && <ExcelEditor source={excelSource} key={`edit-${sourceKey(excelSource)}`} onDirtyChange={setExcelDirty} />}
            </>
          )}
          {!excelSource && <EmptyPreview kind="excel" />}
        </div>
      )}

      {showEditWarning && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <div className="modal">
            <h3>Peringatan Pengeditan</h3>
            <p>
              {pendingEdit === 'excel'
                ? 'Pengeditan Excel di app dapat mengubah sebagian format. Grafik, pivot table, dan gambar dapat hilang saat disimpan. Simpan salinan asli.'
                : 'Pengeditan di app dapat mengubah format (kop, margin, header/footer, font tertentu). Simpan salinan asli.'}
            </p>
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => { setShowEditWarning(false); setPendingEdit(null) }}>Batal</button>
              <button type="button" className="btn btn-primary" onClick={confirmEdit}>Lanjutkan Edit</button>
            </div>
          </div>
        </div>
      )}

      <p className="documents-security-note" role="note">
        Pratinjau/edit lokal di browser. Tidak mengirim isi dokumen ke layanan luar. Batas 10 MB. Excel: maks 50.000 sel.
      </p>
    </div>
  )
}

function sourceKey(source: DocumentSource): string {
  return `${source.fileName}:${source.size}:${source.lastModified ?? 0}`
}

function EmptyPreview({ kind }: { kind: 'word' | 'excel' }) {
  return (
    <div className="documents-empty" role="status">
      <p>
        Belum ada berkas {kind === 'word' ? 'Word' : 'Excel'}. Pilih berkas atau seret ke area di atas.
      </p>
    </div>
  )
}
