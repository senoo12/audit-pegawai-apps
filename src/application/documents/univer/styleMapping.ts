import type { BorderStyle, Color, Fill, Font, Style } from 'exceljs'
import type {
  UniverBorderData,
  UniverBorderSide,
  UniverCellStyle,
  UniverColorStyle,
  UniverTextDecoration,
} from './snapshotTypes'

/** `FFRRGGBB`/`RRGGBB` (Excel) -> `#RRGGBB` (Univer). Alpha diabaikan. */
export function excelArgbToHex(argb: string | undefined | null): string | null {
  if (!argb) return null
  const value = argb.trim().replace(/^#/, '')
  if (/^[0-9a-f]{8}$/i.test(value)) return `#${value.slice(2).toUpperCase()}`
  if (/^[0-9a-f]{6}$/i.test(value)) return `#${value.toUpperCase()}`
  return null
}

/** `#RRGGBB`/`#RGB` (Univer) -> `FFRRGGBB` (Excel). */
export function hexToExcelArgb(hex: string | undefined | null): string | null {
  if (!hex) return null
  const value = hex.trim().replace(/^#/, '')
  if (/^[0-9a-f]{3}$/i.test(value)) {
    return `FF${value
      .split('')
      .map((part) => part + part)
      .join('')
      .toUpperCase()}`
  }
  if (/^[0-9a-f]{6}$/i.test(value)) return `FF${value.toUpperCase()}`
  if (/^[0-9a-f]{8}$/i.test(value)) {
    // Sebagian berkas menyimpan `AARRGGBB`; ambil RGB-nya.
    return `FF${value.slice(2).toUpperCase()}`
  }
  return null
}

export function excelColorToUniver(color: Partial<Color> | undefined): UniverColorStyle | undefined {
  const rgb = excelArgbToHex(color?.argb)
  if (rgb) return { rgb }
  if (typeof color?.theme === 'number') return { th: color.theme }
  return undefined
}

export function univerColorToExcel(color: UniverColorStyle | undefined): Partial<Color> | undefined {
  const argb = hexToExcelArgb(color?.rgb)
  if (argb) return { argb }
  if (typeof color?.th === 'number') return { theme: color.th }
  return undefined
}

const BORDER_FROM_EXCEL: Partial<Record<BorderStyle, number>> = {
  thin: 1,
  hair: 2,
  dotted: 3,
  dashed: 4,
  dashDot: 5,
  dashDotDot: 6,
  double: 7,
  medium: 8,
  mediumDashed: 9,
  mediumDashDot: 10,
  mediumDashDotDot: 11,
  slantDashDot: 12,
  thick: 13,
}

const BORDER_TO_EXCEL: Record<number, BorderStyle> = {
  1: 'thin',
  2: 'hair',
  3: 'dotted',
  4: 'dashed',
  5: 'dashDot',
  6: 'dashDotDot',
  7: 'double',
  8: 'medium',
  9: 'mediumDashed',
  10: 'mediumDashDot',
  11: 'mediumDashDotDot',
  12: 'slantDashDot',
  13: 'thick',
}

// Nilai enum Univer (HorizontalAlign, VerticalAlign, WrapStrategy).
const H_ALIGN_FROM_EXCEL: Partial<Record<string, number>> = {
  left: 1,
  center: 2,
  right: 3,
  justify: 4,
  centerContinuous: 5,
  distributed: 6,
  fill: 1,
}

const H_ALIGN_TO_EXCEL: Record<number, NonNullable<Style['alignment']['horizontal']>> = {
  1: 'left',
  2: 'center',
  3: 'right',
  4: 'justify',
  5: 'centerContinuous',
  6: 'distributed',
}

const V_ALIGN_FROM_EXCEL: Partial<Record<string, number>> = {
  top: 1,
  middle: 2,
  bottom: 3,
  justify: 2,
  distributed: 2,
}

const V_ALIGN_TO_EXCEL: Record<number, NonNullable<Style['alignment']['vertical']>> = {
  1: 'top',
  2: 'middle',
  3: 'bottom',
}

function underlineFromExcel(value: Font['underline'] | undefined): UniverTextDecoration | undefined {
  if (!value || value === 'none') return undefined
  return { s: 1 }
}

function textDecoration(s: UniverTextDecoration | undefined): Font['underline'] {
  return s?.s === 1 ? 'single' : 'none'
}

function borderSideFromExcel(
  side: { style?: BorderStyle; color?: Partial<Color> } | undefined,
): UniverBorderSide | undefined {
  if (!side?.style) return undefined
  const style = BORDER_FROM_EXCEL[side.style]
  if (!style) return undefined
  const color = excelColorToUniver(side.color)
  return { s: style, cl: color ?? { rgb: '#000000' } }
}

/** Mengubah style ExcelJS menjadi style Univer; `null` bila tidak ada style. */
export function excelStyleToUniver(cell: {
  font?: Partial<Font>
  fill?: Fill
  border?: Partial<Style['border']>
  alignment?: Partial<Style['alignment']>
  numFmt?: string
}): UniverCellStyle | null {
  const style: UniverCellStyle = {}
  const font = cell.font

  if (font) {
    if (font.name) style.ff = font.name
    if (typeof font.size === 'number') style.fs = font.size
    if (font.bold) style.bl = 1
    if (font.italic) style.it = 1
    const underline = underlineFromExcel(font.underline)
    if (underline) style.ul = underline
    if (font.strike) style.st = { s: 1 }
    if (font.vertAlign === 'superscript') style.va = 3
    else if (font.vertAlign === 'subscript') style.va = 2
    const color = excelColorToUniver(font.color)
    if (color) style.cl = color
  }

  const fill = cell.fill
  if (fill && fill.type === 'pattern' && fill.pattern === 'solid') {
    const background = excelColorToUniver(fill.fgColor)
    if (background) style.bg = background
  }

  const border = cell.border
  if (border) {
    const bd: UniverBorderData = {}
    const top = borderSideFromExcel(border.top)
    const right = borderSideFromExcel(border.right)
    const bottom = borderSideFromExcel(border.bottom)
    const left = borderSideFromExcel(border.left)
    if (top) bd.t = top
    if (right) bd.r = right
    if (bottom) bd.b = bottom
    if (left) bd.l = left
    if (Object.keys(bd).length > 0) style.bd = bd
  }

  const alignment = cell.alignment
  if (alignment) {
    if (alignment.horizontal) {
      const ht = H_ALIGN_FROM_EXCEL[alignment.horizontal]
      if (ht) style.ht = ht
    }
    if (alignment.vertical) {
      const vt = V_ALIGN_FROM_EXCEL[alignment.vertical]
      if (vt) style.vt = vt
    }
    if (alignment.wrapText) style.tb = 3
    if (alignment.shrinkToFit) style.stf = 1
    if (typeof alignment.textRotation === 'number' && alignment.textRotation !== 0) {
      if (alignment.textRotation === 255) style.tr = { a: 90, v: 1 }
      else if (alignment.textRotation > 90) style.tr = { a: alignment.textRotation - 180 }
      else style.tr = { a: alignment.textRotation }
    }
  }

  if (cell.numFmt && cell.numFmt !== 'General') {
    style.n = { pattern: cell.numFmt }
  }

  return Object.keys(style).length > 0 ? style : null
}

function borderSideToExcel(
  side: UniverBorderSide | null | undefined,
): { style: BorderStyle; color: Partial<Color> } | undefined {
  if (!side || !side.s) return undefined
  const style = BORDER_TO_EXCEL[side.s]
  if (!style) return undefined
  return { style, color: univerColorToExcel(side.cl) ?? { argb: 'FF000000' } }
}

/** Mengubah style Univer menjadi objek style ExcelJS (pengganti utuh). */
export function univerStyleToExcel(style: UniverCellStyle): Partial<Style> {
  const font: Partial<Font> = {}
  const alignment: Partial<Style['alignment']> = {}
  const border: Partial<Style['border']> = {}
  const result: Partial<Style> = {}

  if (style.ff) font.name = style.ff
  if (typeof style.fs === 'number') font.size = style.fs
  if (style.bl === 1) font.bold = true
  if (style.it === 1) font.italic = true
  if (style.ul) font.underline = textDecoration(style.ul)
  if (style.st) font.strike = true
  if (style.va === 3) font.vertAlign = 'superscript'
  else if (style.va === 2) font.vertAlign = 'subscript'
  const fontColor = univerColorToExcel(style.cl)
  if (fontColor) font.color = fontColor

  if (Object.keys(font).length > 0) result.font = font

  if (style.bg?.rgb || typeof style.bg?.th === 'number') {
    result.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: univerColorToExcel(style.bg) ?? {},
    }
  }

  if (style.bd) {
    const top = borderSideToExcel(style.bd.t)
    const right = borderSideToExcel(style.bd.r)
    const bottom = borderSideToExcel(style.bd.b)
    const left = borderSideToExcel(style.bd.l)
    if (top) border.top = top
    if (right) border.right = right
    if (bottom) border.bottom = bottom
    if (left) border.left = left
    if (Object.keys(border).length > 0) result.border = border
  }

  if (style.ht) {
    const horizontal = H_ALIGN_TO_EXCEL[style.ht]
    if (horizontal) alignment.horizontal = horizontal
  }
  if (style.vt) {
    const vertical = V_ALIGN_TO_EXCEL[style.vt]
    if (vertical) alignment.vertical = vertical
  }
  if (style.tb === 3) alignment.wrapText = true
  if (style.stf === 1) alignment.shrinkToFit = true
  if (style.tr) {
    alignment.textRotation = style.tr.v === 1 ? 'vertical' : style.tr.a
  }
  if (Object.keys(alignment).length > 0) result.alignment = alignment

  if (style.n?.pattern) result.numFmt = style.n.pattern

  return result
}

/** Sidik jari stabil untuk deduplikasi style di snapshot Univer. */
export function styleFingerprint(style: UniverCellStyle): string {
  return JSON.stringify(style)
}
