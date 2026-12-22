/* eslint-disable @typescript-eslint/no-explicit-any */
import { cssColorKeHexDocx, cssFontSizeKeHalfPt } from './prosedurDokumen'

const PAGE_W = 595.28 // A4 width (pt)
const PAGE_H = 841.89 // A4 height (pt)
const MARGIN_X = 72 // 1 inch
const MARGIN_TOP = 72
const MARGIN_BOTTOM = 68
const CONTENT_W = PAGE_W - MARGIN_X * 2 // 451.28 pt
const DEFAULT_FONT_PT = 11
const DEFAULT_COLOR: [number, number, number] = [0x11 / 255, 0x18 / 255, 0x27 / 255]

type FontKey = 'F1' | 'F2' | 'F3' | 'F4' // Regular, Bold, Italic, BoldItalic
type Align = 'left' | 'center' | 'right' | 'justify'

interface StyledRun {
  text: string
  font: FontKey
  size: number
  color: [number, number, number]
  underline: boolean
}

interface PositionedPiece {
  text: string
  font: FontKey
  size: number
  color: [number, number, number]
  underline: boolean
  width: number
}

interface WrappedLine {
  pieces: PositionedPiece[]
  width: number
  maxSize: number
  lineHeight: number
  isLast: boolean
}

/** Bentuk nama berkas `.pdf` dari nama berkas `.docx`. */
export function namaBerkasPdf(namaBerkas: string): string {
  const trimmed = namaBerkas.trim() || 'Prosedur Audit'
  return /\.docx$/i.test(trimmed) ? trimmed.replace(/\.docx$/i, '.pdf') : `${trimmed}.pdf`
}

// Lebar standar Helvetica (per 1000 unit em) untuk ASCII 32..126 agar word-wrap & alignment presisi.
const HELVETICA_WIDTHS: Record<number, number> = {
  32: 278, 33: 278, 34: 355, 35: 556, 36: 556, 37: 889, 38: 667, 39: 191,
  40: 333, 41: 333, 42: 389, 43: 584, 44: 278, 45: 333, 46: 278, 47: 278,
  48: 556, 49: 556, 50: 556, 51: 556, 52: 556, 53: 556, 54: 556, 55: 556,
  56: 556, 57: 556, 58: 278, 59: 278, 60: 584, 61: 584, 62: 584, 63: 556,
  64: 1015, 65: 667, 66: 667, 67: 722, 68: 722, 69: 667, 70: 611, 71: 778,
  72: 722, 73: 278, 74: 500, 75: 667, 76: 556, 77: 833, 78: 722, 79: 778,
  80: 667, 81: 778, 82: 722, 83: 667, 84: 611, 85: 722, 86: 667, 87: 944,
  88: 667, 89: 667, 90: 611, 91: 278, 92: 278, 93: 278, 94: 469, 95: 556,
  96: 333, 97: 556, 98: 556, 99: 500, 100: 556, 101: 556, 102: 278, 103: 556,
  104: 556, 105: 222, 106: 222, 107: 500, 108: 222, 109: 833, 110: 556, 111: 556,
  112: 556, 113: 556, 114: 333, 115: 500, 116: 278, 117: 556, 118: 500, 119: 722,
  120: 500, 121: 500, 122: 500, 123: 334, 124: 260, 125: 334, 126: 584,
}

const UNICODE_TO_WINANSI: Record<number, number> = {
  0x20ac: 0x80, // €
  0x201a: 0x82, // ‚
  0x201e: 0x84, // „
  0x2026: 0x85, // …
  0x2020: 0x86, // †
  0x2021: 0x87, // ‡
  0x2030: 0x89, // ‰
  0x2018: 0x91, // ‘
  0x2019: 0x92, // ’
  0x201c: 0x93, // “
  0x201d: 0x94, // ”
  0x2022: 0x95, // •
  0x2013: 0x96, // –
  0x2014: 0x97, // —
  0x2122: 0x99, // ™
  0x25e6: 0x95, // ◦ -> bullet fallback
}

function charToWinAnsiByte(code: number): number {
  if (code >= 32 && code <= 126) return code
  if (code >= 160 && code <= 255) return code
  if (UNICODE_TO_WINANSI[code] !== undefined) return UNICODE_TO_WINANSI[code]
  return 0x3f // '?'
}

function measureText(text: string, font: FontKey, size: number): number {
  const boldFactor = font === 'F2' || font === 'F4' ? 1.05 : 1
  let total = 0
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    const w = code === 0x2022 || code === 0x25e6
      ? 350
      : code === 0x2013 || code === 0x2014
        ? 556
        : (HELVETICA_WIDTHS[code] ?? 556)
    total += w
  }
  return (total / 1000) * size * boldFactor
}

function encodePdfString(text: string): string {
  let out = '('
  for (let i = 0; i < text.length; i++) {
    const byte = charToWinAnsiByte(text.charCodeAt(i))
    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) {
      out += `\\${String.fromCharCode(byte)}`
    } else if (byte >= 32 && byte <= 126) {
      out += String.fromCharCode(byte)
    } else {
      out += `\\${byte.toString(8).padStart(3, '0')}`
    }
  }
  return `${out})`
}

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2)
}

function hexToRgb(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
  if (!hex || hex.length !== 6) return fallback
  const r = parseInt(hex.slice(0, 2), 16)
  const g = parseInt(hex.slice(2, 4), 16)
  const b = parseInt(hex.slice(4, 6), 16)
  if (![r, g, b].every(Number.isFinite)) return fallback
  return [r / 255, g / 255, b / 255]
}

function fontFor(bold: boolean, italic: boolean): FontKey {
  if (bold && italic) return 'F4'
  if (bold) return 'F2'
  if (italic) return 'F3'
  return 'F1'
}

function extractRuns(
  content: any[] | undefined,
  defaults: { size: number; bold: boolean; color: [number, number, number] },
): StyledRun[] {
  const runs: StyledRun[] = []
  if (!Array.isArray(content)) return runs
  for (const node of content) {
    if (node.type === 'text') {
      const marks = node.marks || []
      const textStyle = marks.find((m: any) => m.type === 'textStyle')
      const bold = defaults.bold || marks.some((m: any) => m.type === 'bold')
      const italic = marks.some((m: any) => m.type === 'italic')
      const underline = marks.some((m: any) => m.type === 'underline')
      const halfPt = cssFontSizeKeHalfPt(textStyle?.attrs?.fontSize)
      const size = halfPt ? halfPt / 2 : defaults.size
      const color = hexToRgb(cssColorKeHexDocx(textStyle?.attrs?.color), defaults.color)
      runs.push({
        text: node.text || '',
        font: fontFor(bold, italic),
        size,
        color,
        underline,
      })
    } else if (node.type === 'hardBreak') {
      runs.push({ text: '\n', font: fontFor(defaults.bold, false), size: defaults.size, color: defaults.color, underline: false })
    } else if (Array.isArray(node.content)) {
      runs.push(...extractRuns(node.content, defaults))
    }
  }
  return runs
}

function wrapRuns(runs: StyledRun[], maxWidth: number, defaultSize: number, lineFactor = 1.42): WrappedLine[] {
  const lines: WrappedLine[] = []
  let current: PositionedPiece[] = []
  let currentW = 0

  const flushLine = (isLast: boolean) => {
    while (current.length > 0 && current[current.length - 1].text === ' ') {
      const popped = current.pop()!
      currentW -= popped.width
    }
    const maxSize = current.reduce((m, p) => Math.max(m, p.size), defaultSize)
    lines.push({
      pieces: current,
      width: Math.max(0, currentW),
      maxSize,
      lineHeight: maxSize * lineFactor,
      isLast,
    })
    current = []
    currentW = 0
  }

  for (const run of runs) {
    if (run.text === '\n') {
      flushLine(true)
      continue
    }
    const tokens = run.text.match(/\S+|\s+/g) ?? []
    for (const rawToken of tokens) {
      const token = /^\s+$/.test(rawToken) ? ' ' : rawToken
      if (token === ' ' && current.length === 0) continue

      const tokenW = measureText(token, run.font, run.size)
      if (current.length > 0 && currentW + tokenW > maxWidth) {
        flushLine(false)
        if (token === ' ') continue
      }

      // Pecah kata yang lebih lebar dari kolom
      if (tokenW > maxWidth && token !== ' ') {
        let chunk = ''
        for (const ch of token) {
          const nextW = measureText(chunk + ch, run.font, run.size)
          if (chunk && currentW + nextW > maxWidth) {
            const cw = measureText(chunk, run.font, run.size)
            current.push({ text: chunk, font: run.font, size: run.size, color: run.color, underline: run.underline, width: cw })
            currentW += cw
            flushLine(false)
            chunk = ch
          } else {
            chunk += ch
          }
        }
        if (chunk) {
          const cw = measureText(chunk, run.font, run.size)
          current.push({ text: chunk, font: run.font, size: run.size, color: run.color, underline: run.underline, width: cw })
          currentW += cw
        }
      } else {
        current.push({ text: token, font: run.font, size: run.size, color: run.color, underline: run.underline, width: tokenW })
        currentW += tokenW
      }
    }
  }

  flushLine(true)
  return lines
}

function mapAlign(raw: unknown): Align {
  if (raw === 'center' || raw === 'right' || raw === 'justify') return raw
  return 'left'
}

class PdfBuilder {
  private pages: string[][] = [[]]
  private cursorY = PAGE_H - MARGIN_TOP

  private ops(): string[] {
    return this.pages[this.pages.length - 1]
  }

  ensureSpace(neededHeight: number): void {
    if (this.cursorY - neededHeight < MARGIN_BOTTOM && this.cursorY < PAGE_H - MARGIN_TOP - 1) {
      this.pages.push([])
      this.cursorY = PAGE_H - MARGIN_TOP
    }
  }

  drawRect(
    x: number,
    topY: number,
    width: number,
    height: number,
    fill?: [number, number, number],
    stroke?: [number, number, number],
    lineWidth = 0.6,
  ): void {
    const bottomY = topY - height
    const ops = this.ops()
    ops.push('q')
    if (fill) ops.push(`${fmt(fill[0])} ${fmt(fill[1])} ${fmt(fill[2])} rg`)
    if (stroke) {
      ops.push(`${fmt(stroke[0])} ${fmt(stroke[1])} ${fmt(stroke[2])} RG`)
      ops.push(`${fmt(lineWidth)} w`)
    }
    ops.push(`${fmt(x)} ${fmt(bottomY)} ${fmt(width)} ${fmt(height)} re`)
    if (fill && stroke) ops.push('B')
    else if (fill) ops.push('f')
    else if (stroke) ops.push('S')
    ops.push('Q')
  }

  drawLineText(line: WrappedLine, x: number, baselineY: number, boxWidth: number, align: Align): void {
    if (line.pieces.length === 0) return
    let startX = x
    if (align === 'center') startX = x + Math.max(0, (boxWidth - line.width) / 2)
    else if (align === 'right') startX = x + Math.max(0, boxWidth - line.width)

    const spaceIndices: number[] = []
    if (align === 'justify' && !line.isLast) {
      line.pieces.forEach((p, idx) => {
        if (p.text === ' ') spaceIndices.push(idx)
      })
    }
    const extraPerSpace =
      spaceIndices.length > 0 && line.width < boxWidth
        ? Math.min(12, (boxWidth - line.width) / spaceIndices.length)
        : 0

    const ops = this.ops()
    let penX = startX
    for (const piece of line.pieces) {
      const pieceAdvance = piece.width + (piece.text === ' ' ? extraPerSpace : 0)
      if (piece.text !== ' ') {
        ops.push(
          `BT /${piece.font} ${fmt(piece.size)} Tf `
          + `${fmt(piece.color[0])} ${fmt(piece.color[1])} ${fmt(piece.color[2])} rg `
          + `1 0 0 1 ${fmt(penX)} ${fmt(baselineY)} Tm `
          + `${encodePdfString(piece.text)} Tj ET`,
        )
        if (piece.underline) {
          const ulY = baselineY - Math.max(1.2, piece.size * 0.12)
          const ulW = Math.max(0.5, piece.size * 0.06)
          ops.push(
            `q ${fmt(piece.color[0])} ${fmt(piece.color[1])} ${fmt(piece.color[2])} RG `
            + `${fmt(ulW)} w ${fmt(penX)} ${fmt(ulY)} m ${fmt(penX + piece.width)} ${fmt(ulY)} l S Q`,
          )
        }
      }
      penX += pieceAdvance
    }
  }

  renderParagraphBlock(
    runs: StyledRun[],
    options: {
      x: number
      width: number
      align: Align
      defaultSize: number
      spaceBefore?: number
      spaceAfter?: number
      marker?: { text: string; font: FontKey; size: number; color: [number, number, number]; markerX: number }
      blockquote?: boolean
    },
  ): void {
    const lines = wrapRuns(runs, options.width, options.defaultSize)
    const spaceBefore = options.spaceBefore ?? 0
    const spaceAfter = options.spaceAfter ?? 6
    const totalTextH = lines.reduce((sum, l) => sum + l.lineHeight, 0)

    if (this.cursorY < PAGE_H - MARGIN_TOP - 1 && spaceBefore > 0) {
      this.cursorY -= spaceBefore
    }

    if (options.blockquote) {
      const boxH = totalTextH + 12
      this.ensureSpace(boxH)
      this.drawRect(options.x - 12, this.cursorY, options.width + 20, boxH, [0xF0 / 255, 0xF9 / 255, 0xFF / 255])
      this.drawRect(options.x - 12, this.cursorY, 3, boxH, [0x02 / 255, 0x84 / 255, 0xC7 / 255])
      this.cursorY -= 6
    }

    lines.forEach((line, index) => {
      this.ensureSpace(line.lineHeight)
      const baselineY = this.cursorY - line.maxSize * 0.88
      if (index === 0 && options.marker) {
        const m = options.marker
        this.ops().push(
          `BT /${m.font} ${fmt(m.size)} Tf `
          + `${fmt(m.color[0])} ${fmt(m.color[1])} ${fmt(m.color[2])} rg `
          + `1 0 0 1 ${fmt(m.markerX)} ${fmt(baselineY)} Tm `
          + `${encodePdfString(m.text)} Tj ET`,
        )
      }
      this.drawLineText(line, options.x, baselineY, options.width, options.align)
      this.cursorY -= line.lineHeight
    })

    if (options.blockquote) this.cursorY -= 6
    this.cursorY -= spaceAfter
  }

  renderTable(node: any): void {
    const rawRows = (node.content ?? []).filter((r: any) => r.type === 'tableRow' && Array.isArray(r.content))
    if (rawRows.length === 0) return

    const colCount = Math.max(
      1,
      ...rawRows.map((r: any) =>
        r.content.filter((c: any) => c.type === 'tableCell' || c.type === 'tableHeader').length,
      ),
    )
    const colW = CONTENT_W / colCount
    const padX = 6
    const padY = 5
    const borderRgb: [number, number, number] = [0xCB / 255, 0xD5 / 255, 0xE1 / 255]
    const headerFill: [number, number, number] = [0xF1 / 255, 0xF5 / 255, 0xF9 / 255]

    this.cursorY -= 4

    for (const row of rawRows) {
      const rawCells = row.content.filter((c: any) => c.type === 'tableCell' || c.type === 'tableHeader')
      const preparedCells = Array.from({ length: colCount }, (_, colIdx) => {
        const cell = rawCells[colIdx]
        const isHeader = cell?.type === 'tableHeader'
        const paragraphs: { lines: WrappedLine[]; align: Align }[] = []
        const cellNodes = Array.isArray(cell?.content) ? cell.content : []
        for (const cn of cellNodes) {
          if (cn.type === 'paragraph' || cn.type === 'heading') {
            const runs = extractRuns(cn.content, {
              size: 10,
              bold: isHeader || cn.type === 'heading',
              color: DEFAULT_COLOR,
            })
            paragraphs.push({
              lines: wrapRuns(runs, Math.max(24, colW - padX * 2), 10, 1.35),
              align: mapAlign(cn.attrs?.textAlign),
            })
          } else if (cn.type === 'bulletList' || cn.type === 'orderedList') {
            const items = Array.isArray(cn.content) ? cn.content : []
            items.forEach((li: any, idx: number) => {
              const pNode = (li.content ?? []).find((x: any) => x.type === 'paragraph')
              const prefix = cn.type === 'bulletList' ? '• ' : `${idx + 1}. `
              const runs = [
                { text: prefix, font: fontFor(isHeader, false), size: 10, color: DEFAULT_COLOR, underline: false },
                ...extractRuns(pNode?.content, { size: 10, bold: isHeader, color: DEFAULT_COLOR }),
              ]
              paragraphs.push({
                lines: wrapRuns(runs, Math.max(24, colW - padX * 2), 10, 1.35),
                align: 'left',
              })
            })
          }
        }
        if (paragraphs.length === 0) {
          paragraphs.push({ lines: wrapRuns([], Math.max(24, colW - padX * 2), 10, 1.35), align: 'left' })
        }
        const contentH = paragraphs.reduce(
          (sum, p, i) => sum + p.lines.reduce((ls, l) => ls + l.lineHeight, 0) + (i > 0 ? 3 : 0),
          0,
        )
        return { isHeader, paragraphs, contentH }
      })

      const rowH = Math.max(22, ...preparedCells.map((c) => c.contentH + padY * 2))
      this.ensureSpace(rowH)

      const rowTopY = this.cursorY
      preparedCells.forEach((cell, colIdx) => {
        const cellX = MARGIN_X + colIdx * colW
        this.drawRect(cellX, rowTopY, colW, rowH, cell.isHeader ? headerFill : undefined, borderRgb, 0.6)
        let cy = rowTopY - padY
        cell.paragraphs.forEach((p, pIdx) => {
          if (pIdx > 0) cy -= 3
          for (const line of p.lines) {
            const baselineY = cy - line.maxSize * 0.85
            this.drawLineText(line, cellX + padX, baselineY, colW - padX * 2, p.align)
            cy -= line.lineHeight
          }
        })
      })

      this.cursorY -= rowH
    }

    this.cursorY -= 8
  }

  renderNode(node: any): void {
    if (!node || !node.type) return
    switch (node.type) {
      case 'heading': {
        const level = Number(node.attrs?.level ?? 1)
        const size = level === 1 ? 18 : level === 2 ? 14 : 12
        const color: [number, number, number] =
          level === 1 ? [0x0F / 255, 0x17 / 255, 0x2A / 255]
            : level === 2 ? [0x1E / 255, 0x29 / 255, 0x3B / 255]
              : [0x33 / 255, 0x41 / 255, 0x55 / 255]
        const runs = extractRuns(node.content, { size, bold: true, color })
        this.renderParagraphBlock(runs, {
          x: MARGIN_X,
          width: CONTENT_W,
          align: mapAlign(node.attrs?.textAlign),
          defaultSize: size,
          spaceBefore: level === 1 ? 8 : 10,
          spaceAfter: level === 1 ? 8 : 5,
        })
        break
      }
      case 'paragraph': {
        const runs = extractRuns(node.content, { size: DEFAULT_FONT_PT, bold: false, color: DEFAULT_COLOR })
        this.renderParagraphBlock(runs, {
          x: MARGIN_X,
          width: CONTENT_W,
          align: mapAlign(node.attrs?.textAlign),
          defaultSize: DEFAULT_FONT_PT,
          spaceAfter: 6,
        })
        break
      }
      case 'blockquote': {
        for (const child of node.content ?? []) {
          if (child.type === 'paragraph') {
            const runs = extractRuns(child.content, { size: DEFAULT_FONT_PT, bold: false, color: [0x1E / 255, 0x29 / 255, 0x3B / 255] })
            this.renderParagraphBlock(runs, {
              x: MARGIN_X + 18,
              width: CONTENT_W - 26,
              align: mapAlign(child.attrs?.textAlign),
              defaultSize: DEFAULT_FONT_PT,
              spaceBefore: 4,
              spaceAfter: 8,
              blockquote: true,
            })
          }
        }
        break
      }
      case 'bulletList':
        this.renderList(node, 'bullet', 0)
        this.cursorY -= 4
        break
      case 'orderedList':
        this.renderList(node, 'ordered', 0)
        this.cursorY -= 4
        break
      case 'table':
        this.renderTable(node)
        break
      default:
        if (Array.isArray(node.content)) {
          for (const child of node.content) this.renderNode(child)
        }
    }
  }

  private renderList(node: any, kind: 'bullet' | 'ordered', level: number): void {
    const items = Array.isArray(node.content) ? node.content : []
    const indent = 22 + Math.min(level, 2) * 18
    const markerX = MARGIN_X + indent - 14
    const textX = MARGIN_X + indent
    const textW = CONTENT_W - indent

    items.forEach((item: any, idx: number) => {
      if (item.type !== 'listItem' || !Array.isArray(item.content)) return
      const markerText =
        kind === 'bullet'
          ? '•'
          : level === 0
            ? `${idx + 1}.`
            : `${String.fromCharCode(97 + (idx % 26))}.`

      let usedMarker = false
      for (const child of item.content) {
        if (child.type === 'paragraph') {
          const runs = extractRuns(child.content, { size: DEFAULT_FONT_PT, bold: false, color: DEFAULT_COLOR })
          this.renderParagraphBlock(runs, {
            x: textX,
            width: textW,
            align: mapAlign(child.attrs?.textAlign),
            defaultSize: DEFAULT_FONT_PT,
            spaceAfter: 3,
            marker: !usedMarker
              ? { text: markerText, font: 'F1', size: DEFAULT_FONT_PT, color: DEFAULT_COLOR, markerX }
              : undefined,
          })
          usedMarker = true
        } else if (child.type === 'bulletList') {
          this.renderList(child, 'bullet', level + 1)
        } else if (child.type === 'orderedList') {
          this.renderList(child, 'ordered', level + 1)
        }
      }
    })
  }

  toPdfBytes(): Uint8Array {
    // Tambahkan nomor halaman rapi di footer setiap halaman
    const totalPages = this.pages.length
    this.pages.forEach((ops, idx) => {
      const label = `Halaman ${idx + 1} dari ${totalPages}`
      const w = measureText(label, 'F1', 9)
      const x = PAGE_W - MARGIN_X - w
      ops.push(
        `BT /F1 9 Tf 0.45 0.50 0.58 rg 1 0 0 1 ${fmt(x)} 34 Tm ${encodePdfString(label)} Tj ET`,
      )
    })

    const encoder = new TextEncoder()
    const objects: string[] = []
    const pageObjNumbers: number[] = []

    // Obj 1: Catalog, Obj 2: Pages (diisi setelah semua page number diketahui)
    objects.push('') // placeholder 1
    objects.push('') // placeholder 2
    // Obj 3..6: Standard Base-14 Fonts dengan WinAnsiEncoding
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>')
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-BoldOblique /Encoding /WinAnsiEncoding >>')

    for (const ops of this.pages) {
      const streamBody = ops.join('\n')
      const streamBytesLen = encoder.encode(streamBody).byteLength
      const contentObjNum = objects.length + 1
      objects.push(`<< /Length ${streamBytesLen} >>\nstream\n${streamBody}\nendstream`)

      const pageObjNum = objects.length + 1
      pageObjNumbers.push(pageObjNum)
      objects.push(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(PAGE_W)} ${fmt(PAGE_H)}] `
        + `/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> >> `
        + `/Contents ${contentObjNum} 0 R >>`,
      )
    }

    objects[0] = '<< /Type /Catalog /Pages 2 0 R >>'
    objects[1] = `<< /Type /Pages /Kids [${pageObjNumbers.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNumbers.length} >>`

    // Rakit byte array dengan offset xref yang akurat
    const chunks: Uint8Array[] = []
    const offsets: number[] = [0]
    let currentOffset = 0

    const pushBytes = (bytes: Uint8Array) => {
      chunks.push(bytes)
      currentOffset += bytes.byteLength
    }
    const pushAscii = (text: string) => pushBytes(encoder.encode(text))

    pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))

    objects.forEach((body, idx) => {
      offsets.push(currentOffset)
      pushAscii(`${idx + 1} 0 obj\n${body}\nendobj\n`)
    })

    const xrefOffset = currentOffset
    pushAscii(`xref\n0 ${objects.length + 1}\n`)
    pushAscii('0000000000 65535 f \n')
    for (let i = 1; i <= objects.length; i++) {
      pushAscii(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`)
    }
    pushAscii(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`)

    const out = new Uint8Array(currentOffset)
    let pos = 0
    for (const chunk of chunks) {
      out.set(chunk, pos)
      pos += chunk.byteLength
    }
    return out
  }
}

/**
 * Konversi konten TipTap JSON menjadi berkas `.pdf` vektor A4 rapi tanpa dependensi eksternal.
 */
export function editorJsonKePdfBlob(content: any): Blob {
  const builder = new PdfBuilder()
  if (content?.type === 'doc' && Array.isArray(content.content)) {
    for (const node of content.content) builder.renderNode(node)
  } else if (content) {
    builder.renderNode(content)
  }
  const bytes = builder.toPdfBytes()
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return new Blob([copy.buffer], { type: 'application/pdf' })
}
