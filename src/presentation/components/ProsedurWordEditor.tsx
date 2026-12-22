import { useEffect, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Table } from '@tiptap/extension-table'
import { TableRow } from '@tiptap/extension-table-row'
import { TableHeader } from '@tiptap/extension-table-header'
import { TableCell } from '@tiptap/extension-table-cell'
import Underline from '@tiptap/extension-underline'
import TextAlign from '@tiptap/extension-text-align'
import { Color, FontSize, TextStyle } from '@tiptap/extension-text-style'
import { downloadBlob } from '../../application/documents/WordExportService'
import {
  cssColorKeHexDocx,
  docxBytesKeHtml,
  editorJsonKeDocxBlob,
  namaBerkasProsedur,
  templateHtmlProsedur,
} from '../../application/spi/prosedurDokumen'
import { editorJsonKePdfBlob, namaBerkasPdf } from '../../application/spi/prosedurPdf'
import { formatWaktuIndonesia } from '../../application/spi/RiwayatKonfigurasiService'
import { spiDataService } from '../../infrastructure/container'
import './ProsedurWordEditor.css'

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const FONT_SIZE_PRESETS = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 72]
const COLOR_PRESETS: { hex: string; label: string }[] = [
  { hex: '#111827', label: 'Hitam' },
  { hex: '#dc2626', label: 'Merah' },
  { hex: '#ea580c', label: 'Oranye' },
  { hex: '#ca8a04', label: 'Kuning gelap' },
  { hex: '#15803d', label: 'Hijau' },
  { hex: '#0369a1', label: 'Biru' },
  { hex: '#6d28d9', label: 'Ungu' },
]

interface ProsedurWordEditorProps {
  penugasanId: string
  jenisPenugasan: number
  namaPenugasan: string
  auditee: string
  canEdit: boolean
  locked?: boolean
  onSavedStatusChange?: (tersimpan: boolean) => void
}

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : String(error)
}

function parsePtValue(fontSize: unknown): number | null {
  if (typeof fontSize !== 'string' || !fontSize.trim()) return null
  const match = /^(\d+(?:\.\d+)?)\s*(pt|px)?$/i.exec(fontSize.trim())
  if (!match) return null
  const num = Number(match[1])
  if (!Number.isFinite(num)) return null
  const unit = (match[2] ?? 'pt').toLowerCase()
  return unit === 'px' ? Math.round(num * 0.75) : Math.round(num)
}

export function ProsedurWordEditor({
  penugasanId,
  jenisPenugasan,
  namaPenugasan,
  auditee,
  canEdit,
  locked = false,
  onSavedStatusChange,
}: ProsedurWordEditorProps) {
  const editable = canEdit && !locked
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [downloadingPdf, setDownloadingPdf] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [berkasId, setBerkasId] = useState<string | null>(null)
  const [namaBerkas, setNamaBerkas] = useState(() => namaBerkasProsedur(jenisPenugasan, namaPenugasan))
  const [lastSaved, setLastSaved] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [loadedHtml, setLoadedHtml] = useState<string | null>(null)
  const [sizeDraft, setSizeDraft] = useState<string | null>(null)
  const [, setSelectionTick] = useState(0)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      TextStyle,
      Color,
      FontSize,
      Underline,
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      Table.configure({
        resizable: true,
      }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    editable,
    content: '',
    onUpdate: () => {
      setDirty(true)
      setNotice(null)
    },
    onSelectionUpdate: () => {
      setSizeDraft(null)
      setSelectionTick((n) => n + 1)
    },
  })

  useEffect(() => {
    if (editor) editor.setEditable(editable)
  }, [editor, editable])

  useEffect(() => {
    let aktif = true
    const fallbackNama = namaBerkasProsedur(jenisPenugasan, namaPenugasan)
    const fallbackHtml = templateHtmlProsedur(jenisPenugasan, { namaPenugasan, auditee })

    void (async () => {
      try {
        const record = await spiDataService.loadDokumenProsedur(penugasanId)
        if (!aktif) return
        if (record) {
          const html = await docxBytesKeHtml(record.data)
          if (!aktif) return
          setError(null)
          setNotice(null)
          setBerkasId(record.berkasId)
          setNamaBerkas(record.namaBerkas || fallbackNama)
          setLastSaved(record.modifiedOn ?? null)
          setLoadedHtml(html || fallbackHtml)
          setDirty(false)
          onSavedStatusChange?.(true)
        } else {
          setError(null)
          setNotice(null)
          setBerkasId(null)
          setNamaBerkas(fallbackNama)
          setLastSaved(null)
          setLoadedHtml(fallbackHtml)
          setDirty(false)
          onSavedStatusChange?.(false)
        }
      } catch (err) {
        if (!aktif) return
        setError(`Gagal memuat berkas dokumen: ${messageOf(err)}`)
        setBerkasId(null)
        setNamaBerkas(fallbackNama)
        setLoadedHtml(fallbackHtml)
        setDirty(false)
      } finally {
        if (aktif) setLoading(false)
      }
    })()

    return () => { aktif = false }
  }, [penugasanId, jenisPenugasan, namaPenugasan, auditee, onSavedStatusChange])

  useEffect(() => {
    if (!editor || loadedHtml === null) return
    editor.commands.setContent(loadedHtml, { emitUpdate: false })
  }, [editor, loadedHtml])

  const simpanKeDatabase = async () => {
    if (!editor || !editable || saving) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const blob = await editorJsonKeDocxBlob(editor.getJSON())
      const file = new File([blob], namaBerkas, { type: DOCX_MIME })
      const meta = await spiDataService.saveDokumenProsedur(penugasanId, file, berkasId)
      setBerkasId(meta.berkasId)
      setNamaBerkas(meta.namaBerkas)
      setLastSaved(meta.modifiedOn ?? new Date().toISOString())
      setDirty(false)
      setNotice(`Dokumen "${meta.namaBerkas}" berhasil disimpan ke database.`)
      onSavedStatusChange?.(true)
    } catch (err) {
      setError(`Gagal menyimpan dokumen ke database: ${messageOf(err)}`)
    } finally {
      setSaving(false)
    }
  }

  const unduhDocx = async () => {
    if (!editor || downloading) return
    setDownloading(true)
    setError(null)
    try {
      const blob = await editorJsonKeDocxBlob(editor.getJSON())
      downloadBlob(blob, namaBerkas)
    } catch (err) {
      setError(`Gagal mengunduh berkas .docx: ${messageOf(err)}`)
    } finally {
      setDownloading(false)
    }
  }

  const unduhPdf = () => {
    if (!editor || downloadingPdf) return
    setDownloadingPdf(true)
    setError(null)
    try {
      const blob = editorJsonKePdfBlob(editor.getJSON())
      downloadBlob(blob, namaBerkasPdf(namaBerkas))
    } catch (err) {
      setError(`Gagal mengunduh berkas .pdf: ${messageOf(err)}`)
    } finally {
      setDownloadingPdf(false)
    }
  }

  const activeBlockValue = editor?.isActive('heading', { level: 1 })
    ? 'h1'
    : editor?.isActive('heading', { level: 2 })
      ? 'h2'
      : editor?.isActive('heading', { level: 3 })
        ? 'h3'
        : 'p'

  const setBlockStyle = (value: string) => {
    if (!editor) return
    if (value === 'h1') editor.chain().focus().toggleHeading({ level: 1 }).run()
    else if (value === 'h2') editor.chain().focus().toggleHeading({ level: 2 }).run()
    else if (value === 'h3') editor.chain().focus().toggleHeading({ level: 3 }).run()
    else editor.chain().focus().setParagraph().run()
  }

  const textStyleAttrs = editor?.getAttributes('textStyle') ?? {}
  const activeFontSizePt = parsePtValue(textStyleAttrs.fontSize) ?? 11
  const activeColorHexRaw = cssColorKeHexDocx(typeof textStyleAttrs.color === 'string' ? textStyleAttrs.color : null)
  const activeColorHex = activeColorHexRaw ? `#${activeColorHexRaw.toLowerCase()}` : '#111827'

  const terapkanUkuranFont = (raw: string) => {
    if (!editor) return
    const trimmed = raw.trim()
    if (!trimmed) {
      editor.chain().focus().unsetFontSize().run()
      setSizeDraft(null)
      return
    }
    const angka = Number(trimmed)
    if (!Number.isFinite(angka)) return
    const clamped = Math.max(6, Math.min(96, Math.round(angka)))
    editor.chain().focus().setFontSize(`${clamped}pt`).run()
    setSizeDraft(null)
  }

  const geserUkuranFont = (delta: number) => {
    if (!editor) return
    const next = Math.max(6, Math.min(96, activeFontSizePt + delta))
    editor.chain().focus().setFontSize(`${next}pt`).run()
    setSizeDraft(null)
  }

  return (
    <div className="pwe-shell">
      <div className="pwe-bar">
        <div className="pwe-meta">
          <strong className="pwe-filename">{namaBerkas}</strong>
          <div className="pwe-status-row">
            {dirty ? (
              <span className="renstra-badge renstra-badge--proses">Perubahan belum disimpan</span>
            ) : berkasId ? (
              <span className="renstra-badge renstra-badge--ok">Tersimpan di database</span>
            ) : (
              <span className="renstra-badge renstra-badge--draf">Belum disimpan</span>
            )}
            {lastSaved && (
              <small className="renstra-muted">Terakhir disimpan: {formatWaktuIndonesia(lastSaved)}</small>
            )}
            {locked && (
              <small className="renstra-muted">· Penugasan sudah terealisasi (hanya baca)</small>
            )}
          </div>
        </div>
        <div className="pwe-actions">
          <button
            type="button"
            className="renstra-btn"
            disabled={loading || downloading || !editor}
            onClick={() => void unduhDocx()}
          >
            {downloading ? 'Menyiapkan…' : 'Unduh .docx'}
          </button>
          <button
            type="button"
            className="renstra-btn"
            disabled={loading || downloadingPdf || !editor}
            onClick={unduhPdf}
          >
            {downloadingPdf ? 'Menyiapkan…' : 'Unduh .pdf'}
          </button>
          {editable && (
            <button
              type="button"
              className="renstra-new"
              disabled={loading || saving || !editor}
              onClick={() => void simpanKeDatabase()}
            >
              {saving ? 'Menyimpan…' : 'Simpan dokumen'}
            </button>
          )}
        </div>
      </div>

      {error && <div className="renstra-alert pwe-feedback" role="alert">{error}</div>}
      {notice && <div className="renstra-form pwe-feedback" role="status"><span>{notice}</span></div>}

      {editable && editor && (
        <div className="pwe-toolbar" role="toolbar" aria-label="Toolbar dokumen bergaya Word">
          <div className="pwe-group">
            <button
              type="button"
              onClick={() => editor.chain().focus().undo().run()}
              disabled={!editor.can().undo()}
              title="Batalkan (Ctrl+Z)"
            >
              ↶
            </button>
            <button
              type="button"
              onClick={() => editor.chain().focus().redo().run()}
              disabled={!editor.can().redo()}
              title="Ulangi (Ctrl+Y)"
            >
              ↷
            </button>
          </div>

          <div className="pwe-group">
            <select
              className="pwe-select"
              aria-label="Gaya paragraf"
              value={activeBlockValue}
              onChange={(e) => setBlockStyle(e.target.value)}
            >
              <option value="p">Normal</option>
              <option value="h1">Judul 1 (H1)</option>
              <option value="h2">Judul 2 (H2)</option>
              <option value="h3">Judul 3 (H3)</option>
            </select>
          </div>

          <div className="pwe-group">
            <button
              type="button"
              onClick={() => geserUkuranFont(-1)}
              title="Perkecil ukuran teks"
            >
              A-
            </button>
            <span className="pwe-size-wrap" title="Ukuran teks (pt), ketik bebas atau pilih preset">
              <input
                type="number"
                className="pwe-size-input"
                aria-label="Ukuran teks (pt)"
                min={6}
                max={96}
                step={1}
                list={`pwe-font-sizes-${penugasanId}`}
                value={sizeDraft ?? String(activeFontSizePt)}
                onChange={(e) => {
                  const val = e.target.value
                  setSizeDraft(val)
                  const num = Number(val)
                  if (Number.isFinite(num) && num >= 6 && num <= 96 && FONT_SIZE_PRESETS.includes(num)) {
                    editor.chain().focus().setFontSize(`${num}pt`).run()
                  }
                }}
                onBlur={(e) => terapkanUkuranFont(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    terapkanUkuranFont((e.target as HTMLInputElement).value)
                  }
                }}
              />
              <span className="pwe-size-unit">pt</span>
              <datalist id={`pwe-font-sizes-${penugasanId}`}>
                {FONT_SIZE_PRESETS.map((pt) => (
                  <option key={pt} value={pt} />
                ))}
              </datalist>
            </span>
            <button
              type="button"
              onClick={() => geserUkuranFont(1)}
              title="Perbesar ukuran teks"
            >
              A+
            </button>
          </div>

          <div className="pwe-group">
            <button
              type="button"
              className={editor.isActive('bold') ? 'is-active' : ''}
              onClick={() => editor.chain().focus().toggleBold().run()}
              title="Tebal (Ctrl+B)"
            >
              <strong>B</strong>
            </button>
            <button
              type="button"
              className={editor.isActive('italic') ? 'is-active' : ''}
              onClick={() => editor.chain().focus().toggleItalic().run()}
              title="Miring (Ctrl+I)"
            >
              <em>I</em>
            </button>
            <button
              type="button"
              className={editor.isActive('underline') ? 'is-active' : ''}
              onClick={() => editor.chain().focus().toggleUnderline().run()}
              title="Garis bawah (Ctrl+U)"
            >
              <u>U</u>
            </button>
          </div>

          <div className="pwe-group pwe-color-group">
            <label className="pwe-color-picker" title="Pilih warna teks kustom">
              <span className="pwe-color-picker__glyph" style={{ borderBottomColor: activeColorHex }}>A</span>
              <input
                type="color"
                aria-label="Warna teks kustom"
                value={activeColorHex}
                onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
              />
            </label>
            <span className="pwe-swatches" role="group" aria-label="Preset warna teks">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  className={`pwe-swatch${activeColorHex === c.hex ? ' is-selected' : ''}`}
                  style={{ backgroundColor: c.hex }}
                  title={`Warna ${c.label}`}
                  aria-label={`Warna ${c.label}`}
                  onClick={() => editor.chain().focus().setColor(c.hex).run()}
                />
              ))}
            </span>
            <button
              type="button"
              onClick={() => editor.chain().focus().unsetColor().run()}
              title="Kembalikan warna teks default"
            >
              Reset
            </button>
          </div>

          <div className="pwe-group">
            <button
              type="button"
              className={editor.isActive({ textAlign: 'left' }) ? 'is-active' : ''}
              onClick={() => editor.chain().focus().setTextAlign('left').run()}
              title="Rata kiri"
            >
              Kiri
            </button>
            <button
              type="button"
              className={editor.isActive({ textAlign: 'center' }) ? 'is-active' : ''}
              onClick={() => editor.chain().focus().setTextAlign('center').run()}
              title="Rata tengah"
            >
              Tengah
            </button>
            <button
              type="button"
              className={editor.isActive({ textAlign: 'right' }) ? 'is-active' : ''}
              onClick={() => editor.chain().focus().setTextAlign('right').run()}
              title="Rata kanan"
            >
              Kanan
            </button>
            <button
              type="button"
              className={editor.isActive({ textAlign: 'justify' }) ? 'is-active' : ''}
              onClick={() => editor.chain().focus().setTextAlign('justify').run()}
              title="Rata kanan-kiri"
            >
              Rata
            </button>
          </div>

          <div className="pwe-group">
            <button
              type="button"
              className={editor.isActive('bulletList') ? 'is-active' : ''}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
              title="Daftar poin"
            >
              • Poin
            </button>
            <button
              type="button"
              className={editor.isActive('orderedList') ? 'is-active' : ''}
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
              title="Daftar bernomor"
            >
              1. Nomor
            </button>
            <button
              type="button"
              className={editor.isActive('blockquote') ? 'is-active' : ''}
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
              title="Kutipan / catatan"
            >
              “”
            </button>
          </div>

          <div className="pwe-group">
            <button
              type="button"
              onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
              title="Sisipkan tabel 3×3"
            >
              + Tabel
            </button>
            <button
              type="button"
              onClick={() => editor.chain().focus().addRowAfter().run()}
              disabled={!editor.can().addRowAfter()}
              title="Tambah baris"
            >
              +Baris
            </button>
            <button
              type="button"
              onClick={() => editor.chain().focus().deleteRow().run()}
              disabled={!editor.can().deleteRow()}
              title="Hapus baris"
            >
              -Baris
            </button>
            <button
              type="button"
              onClick={() => editor.chain().focus().addColumnAfter().run()}
              disabled={!editor.can().addColumnAfter()}
              title="Tambah kolom"
            >
              +Kolom
            </button>
            <button
              type="button"
              onClick={() => editor.chain().focus().deleteColumn().run()}
              disabled={!editor.can().deleteColumn()}
              title="Hapus kolom"
            >
              -Kolom
            </button>
            <button
              type="button"
              onClick={() => editor.chain().focus().deleteTable().run()}
              disabled={!editor.can().deleteTable()}
              title="Hapus tabel"
            >
              Hapus tabel
            </button>
          </div>
        </div>
      )}

      <div className="pwe-canvas">
        {loading ? (
          <div className="pwe-loading">Memuat dokumen…</div>
        ) : (
          <div className={`pwe-paper${editable ? '' : ' pwe-paper--readonly'}`}>
            <EditorContent editor={editor} />
          </div>
        )}
      </div>
    </div>
  )
}
