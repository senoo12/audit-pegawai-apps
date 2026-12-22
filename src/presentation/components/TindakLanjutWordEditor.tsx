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
  namaBerkasTindakLanjut,
  ringkasanTeksDariEditorJson,
  teksBiasaKeHtml,
  templateHtmlTindakLanjut,
} from '../../application/spi/prosedurDokumen'
import { editorJsonKePdfBlob, namaBerkasPdf } from '../../application/spi/prosedurPdf'
import type { TemuanDetail } from '../../application/spi/spiTypes'
import { spiDataService } from '../../infrastructure/container'
import './ProsedurWordEditor.css'

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const STATUS_TEMUAN_OPEN = 10
const STATUS_TEMUAN_PROSES = 20
const STATUS_TEMUAN_CLOSED = 40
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

export interface TindakLanjutExisting {
  tindakLanjutId: string
  temuanId: string
  judul: string
  catatan: string
  berkasId?: string | null
  namaBerkas?: string | null
}

interface TindakLanjutWordEditorProps {
  temuanList: TemuanDetail[]
  initialTemuanId: string
  existing?: TindakLanjutExisting | null
  labelTemuan: string
  labelDokumen: string
  hariIni: string
  canEdit: boolean
  locked?: boolean
  onSaved: () => Promise<void>
  onDelete?: (info: { id: string; temuanId: string; judul: string }) => Promise<boolean>
  deleteDisabledReason?: string | null
  onClose: () => void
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

export function TindakLanjutWordEditor({
  temuanList,
  initialTemuanId,
  existing = null,
  labelTemuan,
  labelDokumen,
  hariIni,
  canEdit,
  locked = false,
  onSaved,
  onDelete,
  deleteDisabledReason = null,
  onClose,
}: TindakLanjutWordEditorProps) {
  const defaultAktifTemuanId =
    existing?.temuanId ||
    temuanList.find((t) => t.id === initialTemuanId && t.status !== STATUS_TEMUAN_CLOSED)?.id ||
    temuanList.find((t) => t.status !== STATUS_TEMUAN_CLOSED)?.id ||
    ''
  const [temuanId, setTemuanId] = useState(defaultAktifTemuanId)
  const [judulInput, setJudulInput] = useState(existing?.judul ?? '')
  const [tindakLanjutId, setTindakLanjutId] = useState<string | null>(existing?.tindakLanjutId ?? null)
  const [berkasId, setBerkasId] = useState<string | null>(existing?.berkasId ?? null)
  const [loading, setLoading] = useState(Boolean(existing?.berkasId))
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [downloadingPdf, setDownloadingPdf] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [loadedHtml, setLoadedHtml] = useState<string | null>(() => {
    if (existing?.berkasId) return null
    if (existing) return teksBiasaKeHtml(existing.catatan || existing.judul)
    const target = temuanList.find((t) => t.id === defaultAktifTemuanId)
    return templateHtmlTindakLanjut({
      kodeTemuan: target?.kode ?? '',
      judulTemuan: target?.judul ?? '',
      rekomendasi: target?.rekomendasi,
      picAuditee: target?.picAuditee,
      labelDokumen,
    })
  })
  const [sizeDraft, setSizeDraft] = useState<string | null>(null)
  const [, setSelectionTick] = useState(0)

  const temuanAktif = temuanList.find((t) => t.id === temuanId) ?? null
  const temuanSelesai = temuanAktif?.status === STATUS_TEMUAN_CLOSED
  const editable = canEdit && !locked && !temuanSelesai
  const namaBerkas = existing?.namaBerkas?.trim() ||
    namaBerkasTindakLanjut(temuanAktif?.kode ?? '', judulInput.trim() || temuanAktif?.judul, labelDokumen)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, underline: false }),
      TextStyle,
      Color,
      FontSize,
      Underline,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Table.configure({ resizable: true }),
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
    if (!existing?.berkasId) return
    let aktif = true
    const targetBerkasId = existing.berkasId
    const fallbackHtml = teksBiasaKeHtml(existing.catatan || existing.judul)
    void (async () => {
      try {
        const bytes = await spiDataService.downloadLampiran(targetBerkasId)
        if (!aktif) return
        const html = bytes.length > 0 ? await docxBytesKeHtml(bytes) : ''
        if (!aktif) return
        setError(null)
        setLoadedHtml(html || fallbackHtml)
        setDirty(false)
      } catch (err) {
        if (!aktif) return
        setError(`Gagal memuat berkas dokumen tindak lanjut: ${messageOf(err)}`)
        setLoadedHtml(fallbackHtml)
      } finally {
        if (aktif) setLoading(false)
      }
    })()
    return () => { aktif = false }
  }, [existing])

  useEffect(() => {
    if (!editor || loadedHtml === null) return
    try {
      editor.commands.setContent(loadedHtml, { emitUpdate: false })
    } catch (err) {
      const pesan = `Gagal menyiapkan isi editor: ${messageOf(err)}`
      queueMicrotask(() => setError(pesan))
    }
  }, [editor, loadedHtml])

  const ubahTemuan = (nextId: string) => {
    setTemuanId(nextId)
    setError(null)
    setNotice(null)
    if (!tindakLanjutId && !dirty) {
      const target = temuanList.find((t) => t.id === nextId)
      const nextHtml = templateHtmlTindakLanjut({
        kodeTemuan: target?.kode ?? '',
        judulTemuan: target?.judul ?? '',
        rekomendasi: target?.rekomendasi,
        picAuditee: target?.picAuditee,
        labelDokumen,
      })
      setLoadedHtml(nextHtml)
    }
  }

  const simpanKeDatabase = async () => {
    if (!editor || !editable || saving) return
    const target = temuanList.find((t) => t.id === temuanId)
    if (!target) {
      setError(`Pilih ${labelTemuan.toLowerCase()} yang akan ditindaklanjuti terlebih dahulu.`)
      return
    }
    if (target.status === STATUS_TEMUAN_CLOSED) {
      setError(`${labelTemuan} ini sudah selesai (Closed) dan tidak dapat diubah atau ditambah ${labelDokumen.toLowerCase()}.`)
      return
    }
    const json = editor.getJSON()
    const ringkasan = ringkasanTeksDariEditorJson(json, 1800)
    if (!ringkasan) {
      setError(`Isi dokumen ${labelDokumen.toLowerCase()} masih kosong.`)
      return
    }
    const barisPertama = ringkasan.split('\n').find((line) => line.trim())?.trim() ?? ''
    const judulFinal = (judulInput.trim() || barisPertama || `${labelDokumen} ${target.kode}`).slice(0, 100)
    const berkasNama = namaBerkasTindakLanjut(target.kode, judulFinal, labelDokumen)

    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const blob = await editorJsonKeDocxBlob(json)
      const file = new File([blob], berkasNama, { type: DOCX_MIME })
      const hasil = await spiDataService.saveTindakLanjutDokumen({
        tindakLanjutId,
        berkasId,
        temuanId: target.id,
        judul: judulFinal,
        catatan: ringkasan,
        tanggal: hariIni,
        file,
      })
      if (target.status === STATUS_TEMUAN_OPEN) {
        await spiDataService.updateTemuanStatus(target.id, STATUS_TEMUAN_PROSES, null)
      }
      setTindakLanjutId(hasil.tindakLanjutId)
      setBerkasId(hasil.berkasId)
      if (!judulInput.trim()) setJudulInput(judulFinal)
      setDirty(false)
      await onSaved()
      setNotice(`${labelDokumen} untuk ${target.kode} berhasil disimpan ke database (${hasil.namaBerkas}).`)
    } catch (err) {
      setError(`Gagal menyimpan ${labelDokumen.toLowerCase()}: ${messageOf(err)}`)
    } finally {
      setSaving(false)
    }
  }

  const hapusDokumen = async () => {
    if (!tindakLanjutId || !onDelete || !editable || deleting || saving) return
    setDeleting(true)
    setError(null)
    try {
      const terhapus = await onDelete({
        id: tindakLanjutId,
        temuanId,
        judul: judulInput.trim() || existing?.judul || labelDokumen,
      })
      if (terhapus) onClose()
    } catch (err) {
      setError(`Gagal menghapus ${labelDokumen.toLowerCase()}: ${messageOf(err)}`)
    } finally {
      setDeleting(false)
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

  const datalistId = `tl-font-sizes-${tindakLanjutId ?? 'baru'}`

  return (
    <div className="pwe-shell">
      <div className="pwe-bar">
        <div className="pwe-meta">
          <strong className="pwe-filename">
            {tindakLanjutId ? `${editable ? 'Edit' : 'Lihat'} ${labelDokumen}` : `Catat ${labelDokumen} Baru`}
          </strong>
          <div className="pwe-status-row">
            {dirty ? (
              <span className="renstra-badge renstra-badge--proses">Perubahan belum disimpan</span>
            ) : tindakLanjutId ? (
              <span className="renstra-badge renstra-badge--ok">Tersimpan di database</span>
            ) : (
              <span className="renstra-badge renstra-badge--draf">Belum disimpan</span>
            )}
            <small className="renstra-muted">{namaBerkas}</small>
            {temuanSelesai && (
              <small className="renstra-muted">· {labelTemuan} sudah selesai (Closed · hanya baca)</small>
            )}
          </div>
        </div>
        <div className="pwe-actions">
          <button type="button" className="renstra-btn" disabled={saving || deleting} onClick={onClose}>
            Kembali ke daftar
          </button>
          <button
            type="button"
            className="renstra-btn"
            disabled={loading || downloading || deleting || !editor}
            onClick={() => void unduhDocx()}
          >
            {downloading ? 'Menyiapkan…' : 'Unduh .docx'}
          </button>
          <button
            type="button"
            className="renstra-btn"
            disabled={loading || downloadingPdf || deleting || !editor}
            onClick={unduhPdf}
          >
            {downloadingPdf ? 'Menyiapkan…' : 'Unduh .pdf'}
          </button>
          {editable && tindakLanjutId && onDelete && (
            <button
              type="button"
              className="renstra-btn renstra-btn--danger"
              disabled={loading || saving || deleting || !!deleteDisabledReason}
              title={deleteDisabledReason ?? undefined}
              onClick={() => void hapusDokumen()}
            >
              {deleting ? 'Menghapus…' : 'Hapus'}
            </button>
          )}
          {editable && (
            <button
              type="button"
              className="renstra-new"
              disabled={loading || saving || deleting || !editor || !temuanId}
              onClick={() => void simpanKeDatabase()}
            >
              {saving ? 'Menyimpan…' : 'Simpan'}
            </button>
          )}
        </div>
      </div>

      <div className="pwe-form-bar">
        <label className="pwe-field">
          <span>{labelTemuan} yang ditindaklanjuti</span>
          <select
            value={temuanId}
            disabled={!editable || saving || temuanList.length === 0}
            onChange={(e) => ubahTemuan(e.target.value)}
          >
            {temuanList.map((t) => {
              const selesai = t.status === STATUS_TEMUAN_CLOSED
              return (
                <option key={t.id} value={t.id} disabled={selesai}>
                  {t.kode} · {t.judul} ({(t.tindakLanjut ?? []).length} catatan){selesai ? ' — Selesai' : ''}
                </option>
              )
            })}
          </select>
        </label>
        <label className="pwe-field">
          <span>Judul {labelDokumen.toLowerCase()} (opsional)</span>
          <input
            value={judulInput}
            disabled={!editable || saving}
            placeholder={`Mis. ${labelDokumen} tahap 1`}
            onChange={(e) => {
              setJudulInput(e.target.value)
              setDirty(true)
              setNotice(null)
            }}
          />
        </label>
      </div>

      {error && <div className="renstra-alert pwe-feedback" role="alert">{error}</div>}
      {notice && <div className="renstra-form pwe-feedback" role="status"><span>{notice}</span></div>}

      {editable && editor && (
        <div className="pwe-toolbar" role="toolbar" aria-label={`Toolbar dokumen ${labelDokumen}`}>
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
            <button type="button" onClick={() => geserUkuranFont(-1)} title="Perkecil ukuran teks">A-</button>
            <span className="pwe-size-wrap" title="Ukuran teks (pt), ketik bebas atau pilih preset">
              <input
                type="number"
                className="pwe-size-input"
                aria-label="Ukuran teks (pt)"
                min={6}
                max={96}
                step={1}
                list={datalistId}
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
              <datalist id={datalistId}>
                {FONT_SIZE_PRESETS.map((pt) => (
                  <option key={pt} value={pt} />
                ))}
              </datalist>
            </span>
            <button type="button" onClick={() => geserUkuranFont(1)} title="Perbesar ukuran teks">A+</button>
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
