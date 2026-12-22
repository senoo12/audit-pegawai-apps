/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx'
import { sanitizeHtmlForEditor } from '../documents/WordEditorService'
import { JENIS_ADVISORY, JENIS_INVESTIGATIF } from './penugasanDetailTabs'

/** Prefiks pada kolom `asdp_spi_nama_dokumen` di tabel `asdp_spi_berkas`. */
export const PREFIKS_DOKUMEN_PROSEDUR = 'PROSEDUR:'
export const PREFIKS_DOKUMEN_TINDAK_LANJUT = 'TINDAK_LANJUT:'

/** Ukuran halaman A4 (210 × 297 mm) dan margin normal 1 inci (1440 twips). */
const PAGE_WIDTH_TWIPS = 11906
const PAGE_HEIGHT_TWIPS = 16838
const PAGE_MARGIN_TWIPS = 1440
const CONTENT_WIDTH_TWIPS = PAGE_WIDTH_TWIPS - PAGE_MARGIN_TWIPS * 2 // 9026 twips

const FONT_DEFAULT = 'Calibri'
const SIZE_DEFAULT_HALF_PT = 22 // 11pt
const COLOR_DEFAULT_HEX = '111827'

const TABLE_BORDER = {
  style: BorderStyle.SINGLE,
  size: 6,
  color: 'CBD5E1',
}

export function kunciDokumenProsedur(penugasanId: string): string {
  return `${PREFIKS_DOKUMEN_PROSEDUR}${penugasanId}`
}

export function kunciDokumenTindakLanjut(tindakLanjutId: string): string {
  return `${PREFIKS_DOKUMEN_TINDAK_LANJUT}${tindakLanjutId}`
}

export function penugasanIdDariNamaDokumen(namaDokumen: string | null | undefined): string | null {
  if (!namaDokumen || !namaDokumen.startsWith(PREFIKS_DOKUMEN_PROSEDUR)) return null
  const id = namaDokumen.slice(PREFIKS_DOKUMEN_PROSEDUR.length).trim()
  return id || null
}

/** Bentuk nama berkas `.docx` aman untuk Tindak Lanjut / Saran, sesuai batas 100 karakter Dataverse. */
export function namaBerkasTindakLanjut(kodeTemuan: string, judul?: string, prefiks = 'Tindak Lanjut'): string {
  const bersih = (teks: string) =>
    teks
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  const bagian = [bersih(prefiks) || 'Tindak Lanjut', bersih(kodeTemuan), bersih(judul ?? '')].filter(Boolean)
  const dasar = bagian.join(' - ')
  const maksDasar = 100 - '.docx'.length
  return `${dasar.slice(0, maksDasar).trim()}.docx`
}

/** Templat awal dokumen Word saat membuat catatan tindak lanjut / saran baru. */
export function templateHtmlTindakLanjut(info: {
  kodeTemuan: string
  judulTemuan: string
  rekomendasi?: string
  picAuditee?: string
  labelDokumen?: string
}): string {
  const label = info.labelDokumen?.trim() || 'Tindak Lanjut Temuan'
  const judul = [info.kodeTemuan, info.judulTemuan].filter(Boolean).join(' — ')
  return [
    `<h1>${escapeHtml(label)}</h1>`,
    `<p><strong>Temuan:</strong> ${escapeHtml(judul || '-')}</p>`,
    ...(info.picAuditee?.trim() ? [`<p><strong>PIC Auditee:</strong> ${escapeHtml(info.picAuditee.trim())}</p>`] : []),
    ...(info.rekomendasi?.trim() ? [`<p><strong>Rekomendasi:</strong> ${escapeHtml(info.rekomendasi.trim())}</p>`] : []),
    '<h2>Uraian Tindak Lanjut</h2>',
    '<p></p>',
  ].join('')
}

/** Konversi catatan teks biasa (data lama sebelum editor Word) ke HTML paragraf aman. */
export function teksBiasaKeHtml(teks: string): string {
  const baris = teks
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  if (baris.length === 0) return '<p></p>'
  return baris.map((line) => `<p>${escapeHtml(line)}</p>`).join('')
}

/** Ekstrak ringkasan teks polos dari TipTap JSON untuk disimpan di kolom catatan/judul Dataverse. */
export function ringkasanTeksDariEditorJson(doc: unknown, maksKarakter = 1000): string {
  const potongan: string[] = []
  const telusuri = (node: any) => {
    if (!node || typeof node !== 'object') return
    if (node.type === 'text' && typeof node.text === 'string') {
      potongan.push(node.text)
      return
    }
    if (node.type === 'hardBreak') {
      potongan.push(' ')
      return
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) telusuri(child)
      if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'listItem' || node.type === 'tableRow') {
        potongan.push('\n')
      }
    }
  }
  telusuri(doc)
  const bersih = potongan
    .join('')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim()
  return bersih.length > maksKarakter ? `${bersih.slice(0, maksKarakter - 1).trimEnd()}…` : bersih
}

/** Bentuk nama berkas `.docx` aman dan sesuai batas 100 karakter Dataverse. */
export function namaBerkasProsedur(jenis: number, namaPenugasan: string): string {
  const prefiks = jenis === JENIS_ADVISORY ? 'Langkah Kerja' : 'Prosedur Audit'
  const bersih = namaPenugasan
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const dasar = bersih ? `${prefiks} - ${bersih}` : prefiks
  const maksDasar = 100 - '.docx'.length
  return `${dasar.slice(0, maksDasar).trim()}.docx`
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Normalisasi warna CSS (`#rgb`, `#rrggbb`, `rgb(r,g,b)`) menjadi 6 digit hex tanpa `#` untuk OOXML. */
export function cssColorKeHexDocx(color: string | null | undefined): string | undefined {
  if (!color) return undefined
  const raw = color.trim()
  const hex6 = /^#([0-9a-f]{6})$/i.exec(raw)
  if (hex6) return hex6[1].toUpperCase()
  const hex3 = /^#([0-9a-f]{3})$/i.exec(raw)
  if (hex3) {
    const [r, g, b] = hex3[1].split('')
    return `${r}${r}${g}${g}${b}${b}`.toUpperCase()
  }
  const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i.exec(raw)
  if (rgb) {
    const toHex = (n: string) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0')
    return `${toHex(rgb[1])}${toHex(rgb[2])}${toHex(rgb[3])}`.toUpperCase()
  }
  return undefined
}

/** Konversi ukuran CSS (`14pt`, `16px`, atau angka `14`) menjadi half-points OOXML (`14pt` → `28`). */
export function cssFontSizeKeHalfPt(fontSize: string | null | undefined): number | undefined {
  if (!fontSize) return undefined
  const raw = fontSize.trim().toLowerCase()
  const ptMatch = /^(\d+(?:\.\d+)?)\s*pt$/.exec(raw)
  if (ptMatch) {
    const pt = Number(ptMatch[1])
    if (Number.isFinite(pt) && pt >= 6 && pt <= 144) return Math.round(pt * 2)
  }
  const pxMatch = /^(\d+(?:\.\d+)?)\s*px$/.exec(raw)
  if (pxMatch) {
    const px = Number(pxMatch[1])
    if (Number.isFinite(px) && px >= 8 && px <= 192) return Math.round(px * 0.75 * 2)
  }
  const numMatch = /^(\d+(?:\.\d+)?)$/.exec(raw)
  if (numMatch) {
    const pt = Number(numMatch[1])
    if (Number.isFinite(pt) && pt >= 6 && pt <= 144) return Math.round(pt * 2)
  }
  return undefined
}

/** Templat awal dokumen bergaya Word saat penugasan belum memiliki berkas tersimpan. */
export function templateHtmlProsedur(
  jenis: number,
  info: { namaPenugasan: string; auditee: string },
): string {
  const judulDok = jenis === JENIS_ADVISORY
    ? 'Dokumen Langkah Kerja Advisory'
    : jenis === JENIS_INVESTIGATIF
      ? 'Dokumen Prosedur Audit Investigatif'
      : 'Dokumen Prosedur Audit Assurance'
  const nama = escapeHtml(info.namaPenugasan || 'Penugasan SPI')
  const auditee = escapeHtml(info.auditee || '-')

  if (jenis === JENIS_ADVISORY) {
    return [
      `<h1>${judulDok}</h1>`,
      `<p><strong>Penugasan:</strong> ${nama}<br/><strong>Auditee:</strong> ${auditee}</p>`,
      '<h2>1. Tujuan &amp; Ruang Lingkup</h2>',
      '<p>Tuliskan tujuan kegiatan advisory dan ruang lingkup proses bisnis yang dikaji.</p>',
      '<h2>2. Rincian Langkah Kerja</h2>',
      '<ol>',
      '<li>Pemetaan kondisi awal dan wawancara pemangku kepentingan unit.</li>',
      '<li>Analisis kesenjangan terhadap regulasi, kebijakan internal, dan praktik terbaik.</li>',
      '<li>Diskusi validasi ruang perbaikan serta penyusunan saran implementatif.</li>',
      '</ol>',
      '<h2>3. Catatan Pelaksanaan</h2>',
      '<p></p>',
    ].join('')
  }

  if (jenis === JENIS_INVESTIGATIF) {
    return [
      `<h1>${judulDok}</h1>`,
      `<p><strong>Penugasan:</strong> ${nama}<br/><strong>Auditee:</strong> ${auditee}</p>`,
      '<h2>1. Tujuan &amp; Hipotesis Awal</h2>',
      '<p>Tuliskan tujuan audit investigatif, indikasi awal, dan ruang lingkup pemeriksaan.</p>',
      '<h2>2. Langkah Prosedur Audit Investigatif</h2>',
      '<ol>',
      '<li>Pengumpulan dan pengamanan bukti awal (dokumen, log sistem, dan data transaksi).</li>',
      '<li>Analisis forensik dokumen, alur transaksi, serta kronologi kejadian.</li>',
      '<li>Klarifikasi dan wawancara terstruktur dengan pihak terkait.</li>',
      '<li>Verifikasi dampak kerugian dan penyusunan simpulan pembuktian.</li>',
      '</ol>',
      '<h2>3. Catatan &amp; Bukti Pendukung</h2>',
      '<p></p>',
    ].join('')
  }

  return [
    `<h1>${judulDok}</h1>`,
    `<p><strong>Penugasan:</strong> ${nama}<br/><strong>Auditee:</strong> ${auditee}</p>`,
    '<h2>1. Tujuan &amp; Ruang Lingkup Audit</h2>',
    '<p>Tuliskan tujuan pengujian, area proses bisnis, serta periode yang diaudit.</p>',
    '<h2>2. Prosedur Audit</h2>',
    '<ol>',
    '<li>Reviu kelengkapan kebijakan, SOP, dan pembagian kewenangan unit auditee.</li>',
    '<li>Pengujian efektivitas pengendalian internal serta kepatuhan otorisasi transaksi.</li>',
    '<li>Pengujian substantif dan rekonsiliasi data operasional dengan bukti pendukung.</li>',
    '</ol>',
    '<h2>3. Catatan Kertas Kerja</h2>',
    '<p></p>',
  ].join('')
}

/**
 * Konversi biner `.docx` dari Dataverse menjadi HTML ter-sanitasi untuk dimuat di editor.
 * Membaca langsung OOXML (`word/document.xml`) agar warna teks, ukuran font (`pt`),
 * perataan, daftar, dan tabel tetap terjaga saat dibuka ulang; fallback ke `mammoth`.
 */
export async function docxBytesKeHtml(bytes: Uint8Array): Promise<string> {
  if (typeof DOMParser !== 'undefined') {
    try {
      const ooxmlHtml = await parseOoxmlDocxKeHtml(bytes)
      if (ooxmlHtml !== null) return sanitizeHtmlForEditor(ooxmlHtml)
    } catch {
      // Fallback ke mammoth bila struktur ZIP/XML di luar ekspektasi.
    }
  }
  const mammoth = await import('mammoth')
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const result = await mammoth.convertToHtml({ arrayBuffer: copy.buffer })
  return sanitizeHtmlForEditor(result.value || '')
}

function firstChildByLocalName(parent: Element | null, localName: string): Element | null {
  if (!parent) return null
  for (const child of Array.from(parent.children)) {
    if (child.localName === localName) return child
  }
  return null
}

function attrByLocalName(el: Element | null, localName: string): string | null {
  if (!el) return null
  for (const attr of Array.from(el.attributes)) {
    if (attr.localName === localName) return attr.value
  }
  return null
}

function mapOoxmlAlign(jc: string | null): string | null {
  if (!jc) return null
  const val = jc.toLowerCase()
  if (val === 'center') return 'center'
  if (val === 'right' || val === 'end') return 'right'
  if (val === 'both' || val === 'distribute') return 'justify'
  if (val === 'left' || val === 'start') return 'left'
  return null
}

function renderRunElement(runEl: Element): string {
  const rPr = firstChildByLocalName(runEl, 'rPr')
  let content = ''
  for (const child of Array.from(runEl.children)) {
    if (child.localName === 't') {
      content += escapeHtml(child.textContent ?? '')
    } else if (child.localName === 'br') {
      content += '<br/>'
    } else if (child.localName === 'tab') {
      content += '&emsp;'
    }
  }
  if (!content) return ''

  const boldEl = firstChildByLocalName(rPr, 'b')
  const italicEl = firstChildByLocalName(rPr, 'i')
  const underlineEl = firstChildByLocalName(rPr, 'u')
  const colorEl = firstChildByLocalName(rPr, 'color')
  const szEl = firstChildByLocalName(rPr, 'sz')

  const isBold = Boolean(boldEl) && attrByLocalName(boldEl, 'val') !== '0' && attrByLocalName(boldEl, 'val') !== 'false'
  const isItalic = Boolean(italicEl) && attrByLocalName(italicEl, 'val') !== '0' && attrByLocalName(italicEl, 'val') !== 'false'
  const uVal = attrByLocalName(underlineEl, 'val')
  const isUnderline = Boolean(underlineEl) && uVal !== 'none' && uVal !== '0'

  const styles: string[] = []
  const colorVal = attrByLocalName(colorEl, 'val')
  if (colorVal && /^[0-9a-f]{6}$/i.test(colorVal) && colorVal.toUpperCase() !== COLOR_DEFAULT_HEX) {
    styles.push(`color: #${colorVal.toUpperCase()}`)
  }
  const szVal = attrByLocalName(szEl, 'val')
  if (szVal) {
    const halfPt = Number(szVal)
    if (Number.isFinite(halfPt) && halfPt > 0 && halfPt !== SIZE_DEFAULT_HALF_PT) {
      const pt = halfPt / 2
      styles.push(`font-size: ${Number.isInteger(pt) ? pt : pt.toFixed(1)}pt`)
    }
  }

  let html = content
  if (styles.length > 0) html = `<span style="${styles.join('; ')}">${html}</span>`
  if (isUnderline) html = `<u>${html}</u>`
  if (isItalic) html = `<em>${html}</em>`
  if (isBold) html = `<strong>${html}</strong>`
  return html
}

function renderParagraphInner(pEl: Element): string {
  let out = ''
  for (const child of Array.from(pEl.children)) {
    if (child.localName === 'r') out += renderRunElement(child)
    else if (child.localName === 'hyperlink') {
      for (const hChild of Array.from(child.children)) {
        if (hChild.localName === 'r') out += renderRunElement(hChild)
      }
    }
  }
  return out
}

function readNumberingMap(numberingXmlText: string | undefined): Map<string, 'ul' | 'ol'> {
  const map = new Map<string, 'ul' | 'ol'>()
  if (!numberingXmlText) return map
  const xml = new DOMParser().parseFromString(numberingXmlText, 'application/xml')
  const abstractKind = new Map<string, 'ul' | 'ol'>()
  for (const abs of Array.from(xml.getElementsByTagName('*'))) {
    if (abs.localName !== 'abstractNum') continue
    const absId = attrByLocalName(abs, 'abstractNumId')
    if (!absId) continue
    const lvl0 = firstChildByLocalName(abs, 'lvl')
    const numFmt = firstChildByLocalName(lvl0, 'numFmt')
    const fmtVal = attrByLocalName(numFmt, 'val')?.toLowerCase() ?? ''
    abstractKind.set(absId, fmtVal === 'bullet' ? 'ul' : 'ol')
  }
  for (const num of Array.from(xml.getElementsByTagName('*'))) {
    if (num.localName !== 'num') continue
    const numId = attrByLocalName(num, 'numId')
    const absRef = firstChildByLocalName(num, 'abstractNumId')
    const absId = attrByLocalName(absRef, 'val')
    if (numId && absId && abstractKind.has(absId)) {
      map.set(numId, abstractKind.get(absId) as 'ul' | 'ol')
    }
  }
  return map
}

function renderBlocks(elements: Element[], numMap: Map<string, 'ul' | 'ol'>): string {
  const parts: string[] = []
  let activeList: 'ul' | 'ol' | null = null
  const closeList = () => {
    if (activeList) {
      parts.push(`</${activeList}>`)
      activeList = null
    }
  }

  for (const el of elements) {
    if (el.localName === 'p') {
      const pPr = firstChildByLocalName(el, 'pPr')
      const numPr = firstChildByLocalName(pPr, 'numPr')
      const pStyle = firstChildByLocalName(pPr, 'pStyle')
      const styleVal = attrByLocalName(pStyle, 'val') ?? ''
      const jc = firstChildByLocalName(pPr, 'jc')
      const align = mapOoxmlAlign(attrByLocalName(jc, 'val'))
      const pBdr = firstChildByLocalName(pPr, 'pBdr')
      const hasLeftBorder = Boolean(firstChildByLocalName(pBdr, 'left'))
      const inner = renderParagraphInner(el)
      const alignAttr = align && align !== 'left' ? ` style="text-align: ${align}"` : ''

      if (numPr) {
        const numIdEl = firstChildByLocalName(numPr, 'numId')
        const numId = attrByLocalName(numIdEl, 'val') ?? ''
        const listKind: 'ul' | 'ol' = numMap.get(numId) ?? 'ul'
        if (activeList !== listKind) {
          closeList()
          parts.push(`<${listKind}>`)
          activeList = listKind
        }
        parts.push(`<li><p${alignAttr}>${inner}</p></li>`)
        continue
      }

      closeList()
      const headingMatch = /^Heading([1-6])$/i.exec(styleVal)
      if (headingMatch) {
        const lvl = headingMatch[1]
        parts.push(`<h${lvl}${alignAttr}>${inner}</h${lvl}>`)
      } else if (hasLeftBorder) {
        parts.push(`<blockquote><p${alignAttr}>${inner}</p></blockquote>`)
      } else {
        parts.push(`<p${alignAttr}>${inner}</p>`)
      }
    } else if (el.localName === 'tbl') {
      closeList()
      const rowsHtml: string[] = []
      const trs = Array.from(el.children).filter((c) => c.localName === 'tr')
      trs.forEach((tr, rowIndex) => {
        const trPr = firstChildByLocalName(tr, 'trPr')
        const isHeaderRow = Boolean(firstChildByLocalName(trPr, 'tblHeader'))
        const cellsHtml: string[] = []
        for (const tc of Array.from(tr.children)) {
          if (tc.localName !== 'tc') continue
          const tcPr = firstChildByLocalName(tc, 'tcPr')
          const shd = firstChildByLocalName(tcPr, 'shd')
          const fill = attrByLocalName(shd, 'fill')?.toUpperCase()
          const isTh = isHeaderRow || (rowIndex === 0 && fill === 'F1F5F9')
          const tag = isTh ? 'th' : 'td'
          const cellBlocks = Array.from(tc.children).filter((c) => c.localName === 'p' || c.localName === 'tbl')
          const cellInner = renderBlocks(cellBlocks, numMap) || '<p></p>'
          cellsHtml.push(`<${tag}>${cellInner}</${tag}>`)
        }
        if (cellsHtml.length > 0) rowsHtml.push(`<tr>${cellsHtml.join('')}</tr>`)
      })
      if (rowsHtml.length > 0) parts.push(`<table><tbody>${rowsHtml.join('')}</tbody></table>`)
    }
  }

  closeList()
  return parts.join('')
}

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  const copy = new Uint8Array(compressed.byteLength)
  copy.set(compressed)
  const stream = new Blob([copy.buffer]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** Baca entri teks tertentu dari arsip ZIP (.docx) tanpa library tambahan. */
async function bacaEntriZipTeks(bytes: Uint8Array, targets: ReadonlySet<string>): Promise<Map<string, string>> {
  const result = new Map<string, string>()
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const decoder = new TextDecoder('utf-8')

  // Cari End of Central Directory signature (0x06054b50) dari akhir berkas.
  let eocd = -1
  const minPos = Math.max(0, bytes.byteLength - 65557)
  for (let i = bytes.byteLength - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) return result

  const cdCount = view.getUint16(eocd + 10, true)
  let offset = view.getUint32(eocd + 16, true)

  for (let i = 0; i < cdCount && offset + 46 <= bytes.byteLength; i++) {
    if (view.getUint32(offset, true) !== 0x02014b50) break
    const method = view.getUint16(offset + 10, true)
    const compSize = view.getUint32(offset + 20, true)
    const nameLen = view.getUint16(offset + 28, true)
    const extraLen = view.getUint16(offset + 30, true)
    const commentLen = view.getUint16(offset + 32, true)
    const localHeaderOffset = view.getUint32(offset + 42, true)
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLen))
    offset += 46 + nameLen + extraLen + commentLen

    if (!targets.has(name)) continue
    if (localHeaderOffset + 30 > bytes.byteLength) continue
    if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) continue
    const localNameLen = view.getUint16(localHeaderOffset + 26, true)
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true)
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen
    const raw = bytes.subarray(dataStart, dataStart + compSize)

    if (method === 0) {
      result.set(name, decoder.decode(raw))
    } else if (method === 8 && typeof DecompressionStream !== 'undefined') {
      const inflated = await inflateRaw(raw)
      result.set(name, decoder.decode(inflated))
    }
  }
  return result
}

async function parseOoxmlDocxKeHtml(bytes: Uint8Array): Promise<string | null> {
  const entries = await bacaEntriZipTeks(bytes, new Set(['word/document.xml', 'word/numbering.xml']))
  const docXml = entries.get('word/document.xml')
  if (!docXml) return null
  const xml = new DOMParser().parseFromString(docXml, 'application/xml')
  const body = Array.from(xml.getElementsByTagName('*')).find((n) => n.localName === 'body') ?? null
  if (!body) return null
  const numMap = readNumberingMap(entries.get('word/numbering.xml'))
  const blocks = Array.from(body.children).filter((c) => c.localName === 'p' || c.localName === 'tbl')
  return renderBlocks(blocks, numMap)
}

/**
 * Konversi konten TipTap JSON menjadi berkas `.docx` berformat rapi (A4, margin 1 inci,
 * tipografi Calibri, daftar bernomor/poin sejajar, tabel ber-border & lebar proporsional,
 * serta dukungan ukuran font kustom dan warna teks).
 */
export async function editorJsonKeDocxBlob(content: any): Promise<Blob> {
  const children: any[] = []
  if (content?.type === 'doc' && Array.isArray(content.content)) {
    for (const node of content.content) {
      const converted = convertNode(node, false)
      if (Array.isArray(converted)) children.push(...converted)
      else if (converted) children.push(converted)
    }
  } else if (content) {
    const converted = convertNode(content, false)
    if (Array.isArray(converted)) children.push(...converted)
    else if (converted) children.push(converted)
  }

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: FONT_DEFAULT,
            size: SIZE_DEFAULT_HALF_PT,
            color: COLOR_DEFAULT_HEX,
          },
          paragraph: {
            spacing: { after: 140, line: 276 },
          },
        },
        heading1: {
          run: {
            font: FONT_DEFAULT,
            size: 36,
            bold: true,
            color: '0F172A',
          },
          paragraph: {
            spacing: { before: 240, after: 140, line: 276 },
          },
        },
        heading2: {
          run: {
            font: FONT_DEFAULT,
            size: 28,
            bold: true,
            color: '1E293B',
          },
          paragraph: {
            spacing: { before: 200, after: 100, line: 276 },
          },
        },
        heading3: {
          run: {
            font: FONT_DEFAULT,
            size: 24,
            bold: true,
            color: '334155',
          },
          paragraph: {
            spacing: { before: 160, after: 80, line: 276 },
          },
        },
      },
    },
    numbering: {
      config: [
        {
          reference: 'prosedur-numbering',
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: '%1.',
              alignment: AlignmentType.START,
              style: { paragraph: { indent: { left: 720, hanging: 360 } } },
            },
            {
              level: 1,
              format: LevelFormat.LOWER_LETTER,
              text: '%2.',
              alignment: AlignmentType.START,
              style: { paragraph: { indent: { left: 1440, hanging: 360 } } },
            },
          ],
        },
        {
          reference: 'prosedur-bullets',
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: '•',
              alignment: AlignmentType.START,
              style: { paragraph: { indent: { left: 720, hanging: 360 } } },
            },
            {
              level: 1,
              format: LevelFormat.BULLET,
              text: '◦',
              alignment: AlignmentType.START,
              style: { paragraph: { indent: { left: 1440, hanging: 360 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: PAGE_WIDTH_TWIPS,
              height: PAGE_HEIGHT_TWIPS,
            },
            margin: {
              top: PAGE_MARGIN_TWIPS,
              right: PAGE_MARGIN_TWIPS,
              bottom: PAGE_MARGIN_TWIPS,
              left: PAGE_MARGIN_TWIPS,
            },
          },
        },
        children: children.length > 0 ? children : [new Paragraph('')],
      },
    ],
  })

  return Packer.toBlob(doc)
}

function convertNode(node: any, inTableCell: boolean, forceBold = false): any {
  if (!node || !node.type) return null
  switch (node.type) {
    case 'paragraph':
      return convertParagraph(node, inTableCell, forceBold)
    case 'heading':
      return convertHeading(node, inTableCell)
    case 'bulletList':
      return convertList(node, 'bullet', 0, inTableCell)
    case 'orderedList':
      return convertList(node, 'ordered', 0, inTableCell)
    case 'blockquote':
      return convertBlockquote(node)
    case 'table':
      return convertTable(node)
    case 'hardBreak':
      return new Paragraph({ children: [new TextRun({ break: 1 })] })
    default:
      if (Array.isArray(node.content)) {
        const parts: any[] = []
        for (const child of node.content) {
          const conv = convertNode(child, inTableCell, forceBold)
          if (Array.isArray(conv)) parts.push(...conv)
          else if (conv) parts.push(conv)
        }
        return parts
      }
      return null
  }
}

function convertParagraph(node: any, inTableCell: boolean, forceBold = false): Paragraph {
  const runs = extractTextRuns(node.content || [], forceBold)
  return new Paragraph({
    alignment: mapAlignment(node.attrs?.textAlign),
    spacing: inTableCell ? { before: 0, after: 40, line: 260 } : { after: 140, line: 276 },
    children: runs.length > 0 ? runs : [new TextRun({ text: '', font: FONT_DEFAULT })],
  })
}

function convertHeading(node: any, inTableCell: boolean): Paragraph {
  const level = node.attrs?.level || 1
  const runs = extractTextRuns(node.content || [], false)
  return new Paragraph({
    heading: mapHeadingLevel(level),
    alignment: mapAlignment(node.attrs?.textAlign),
    ...(inTableCell ? { spacing: { before: 40, after: 40, line: 260 } } : {}),
    children: runs.length > 0 ? runs : [new TextRun({ text: '', font: FONT_DEFAULT })],
  })
}

function convertBlockquote(node: any): Paragraph[] {
  const paragraphs: Paragraph[] = []
  for (const child of node.content || []) {
    if (child.type === 'paragraph') {
      const runs = extractTextRuns(child.content || [], false)
      paragraphs.push(
        new Paragraph({
          alignment: mapAlignment(child.attrs?.textAlign),
          indent: { left: 360, right: 240 },
          spacing: { before: 100, after: 140, line: 276 },
          border: {
            left: { style: BorderStyle.SINGLE, size: 18, space: 10, color: '0284C7' },
          },
          shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F0F9FF' },
          children: runs.length > 0 ? runs : [new TextRun({ text: '', font: FONT_DEFAULT })],
        }),
      )
    }
  }
  return paragraphs
}

function convertList(node: any, kind: 'bullet' | 'ordered', level: number, inTableCell: boolean): Paragraph[] {
  const paragraphs: Paragraph[] = []
  const clamped = Math.min(level, 1)
  if (!Array.isArray(node.content)) return paragraphs
  for (const item of node.content) {
    if (item.type !== 'listItem' || !Array.isArray(item.content)) continue
    for (const child of item.content) {
      if (child.type === 'paragraph') {
        const runs = extractTextRuns(child.content || [], false)
        paragraphs.push(
          new Paragraph({
            alignment: mapAlignment(child.attrs?.textAlign),
            spacing: inTableCell ? { before: 0, after: 40, line: 260 } : { after: 80, line: 276 },
            numbering: {
              reference: kind === 'bullet' ? 'prosedur-bullets' : 'prosedur-numbering',
              level: clamped,
            },
            children: runs.length > 0 ? runs : [new TextRun({ text: '', font: FONT_DEFAULT })],
          }),
        )
      } else if (child.type === 'bulletList') {
        paragraphs.push(...convertList(child, 'bullet', clamped + 1, inTableCell))
      } else if (child.type === 'orderedList') {
        paragraphs.push(...convertList(child, 'ordered', clamped + 1, inTableCell))
      }
    }
  }
  return paragraphs
}

function convertTable(node: any): Table | null {
  if (!Array.isArray(node.content)) return null
  const rawRows = node.content.filter((r: any) => r.type === 'tableRow' && Array.isArray(r.content))
  if (rawRows.length === 0) return null

  const colCount = Math.max(
    1,
    ...rawRows.map((r: any) =>
      r.content.filter((c: any) => c.type === 'tableCell' || c.type === 'tableHeader').length,
    ),
  )
  const colWidth = Math.floor(CONTENT_WIDTH_TWIPS / colCount)
  const columnWidths = Array.from({ length: colCount }, () => colWidth)

  const rows: TableRow[] = []
  for (const row of rawRows) {
    const rawCells = row.content.filter((c: any) => c.type === 'tableCell' || c.type === 'tableHeader')
    const isHeaderRow = rawCells.length > 0 && rawCells.every((c: any) => c.type === 'tableHeader')
    const cells: TableCell[] = []

    for (const cell of rawCells) {
      const isHeader = cell.type === 'tableHeader'
      const cellChildren: any[] = []
      if (Array.isArray(cell.content)) {
        for (const c of cell.content) {
          const conv = convertNode(c, true, isHeader)
          if (Array.isArray(conv)) cellChildren.push(...conv)
          else if (conv) cellChildren.push(conv)
        }
      }
      if (cellChildren.length === 0) {
        cellChildren.push(new Paragraph({ spacing: { before: 0, after: 0 }, children: [new TextRun('')] }))
      }
      cells.push(
        new TableCell({
          children: cellChildren,
          width: { size: colWidth, type: WidthType.DXA },
          verticalAlign: VerticalAlign.TOP,
          margins: { top: 100, bottom: 100, left: 140, right: 140 },
          borders: {
            top: TABLE_BORDER,
            bottom: TABLE_BORDER,
            left: TABLE_BORDER,
            right: TABLE_BORDER,
          },
          ...(isHeader
            ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' } }
            : {}),
        }),
      )
    }
    if (cells.length > 0) {
      rows.push(new TableRow({ tableHeader: isHeaderRow, children: cells }))
    }
  }

  if (rows.length === 0) return null
  return new Table({
    rows,
    columnWidths,
    layout: TableLayoutType.FIXED,
    width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
    borders: {
      top: TABLE_BORDER,
      bottom: TABLE_BORDER,
      left: TABLE_BORDER,
      right: TABLE_BORDER,
      insideHorizontal: TABLE_BORDER,
      insideVertical: TABLE_BORDER,
    },
  })
}

function extractTextRuns(content: any[], forceBold: boolean): TextRun[] {
  const runs: TextRun[] = []
  if (!Array.isArray(content)) return runs
  for (const node of content) {
    if (node.type === 'text') {
      const marks = node.marks || []
      const textStyleMark = marks.find((m: any) => m.type === 'textStyle')
      const colorHex = cssColorKeHexDocx(textStyleMark?.attrs?.color)
      const sizeHalfPt = cssFontSizeKeHalfPt(textStyleMark?.attrs?.fontSize)
      const isBold = forceBold || marks.some((m: any) => m.type === 'bold')
      const isItalic = marks.some((m: any) => m.type === 'italic')
      const isUnderline = marks.some((m: any) => m.type === 'underline')

      runs.push(
        new TextRun({
          text: node.text || '',
          font: FONT_DEFAULT,
          ...(isBold ? { bold: true } : {}),
          ...(isItalic ? { italics: true } : {}),
          ...(isUnderline ? { underline: {} } : {}),
          ...(colorHex ? { color: colorHex } : {}),
          ...(sizeHalfPt ? { size: sizeHalfPt } : {}),
        }),
      )
    } else if (node.type === 'hardBreak') {
      runs.push(new TextRun({ break: 1 }))
    } else if (Array.isArray(node.content)) {
      runs.push(...extractTextRuns(node.content, forceBold))
    }
  }
  return runs
}

function mapAlignment(align?: string): (typeof AlignmentType)[keyof typeof AlignmentType] | undefined {
  if (align === 'center') return AlignmentType.CENTER
  if (align === 'right') return AlignmentType.RIGHT
  if (align === 'justify') return AlignmentType.JUSTIFIED
  if (align === 'left') return AlignmentType.LEFT
  return undefined
}

function mapHeadingLevel(level: number) {
  if (level === 1) return HeadingLevel.HEADING_1
  if (level === 2) return HeadingLevel.HEADING_2
  if (level === 3) return HeadingLevel.HEADING_3
  if (level === 4) return HeadingLevel.HEADING_4
  if (level === 5) return HeadingLevel.HEADING_5
  return HeadingLevel.HEADING_6
}
