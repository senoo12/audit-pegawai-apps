import type { UserRole } from '../../domain/auth/authTypes'

/** Batas ukuran berkas yang diterima viewer/editor dokumen. */
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024

/** Batas tampilan spreadsheet agar UI tetap ringan. */
export const MAX_SHEET_ROWS = 1000
export const MAX_SHEET_COLUMNS = 100

export type DocumentKind = 'docx' | 'xlsx'

/**
 * Sumber dokumen yang dipakai komponen viewer/editor.
 *
 * Sengaja hanya berisi nama, jenis, ukuran, dan byte mentah. Dengan begitu
 * sumbernya bisa diganti (file lokal, Dataverse, atau backend lain) tanpa
 * mengubah WordViewer/WordEditor/ExcelViewer.
 */
export interface DocumentSource {
  fileName: string
  kind: DocumentKind
  data: ArrayBuffer
  size: number
  lastModified?: number
}

export type DocumentValidationResult =
  | { ok: true }
  | { ok: false; error: string }

export type ExcelCellState = 'value' | 'formula' | 'formula-pending' | 'empty'
export type ExcelCellAlignment = 'left' | 'center' | 'right'

export interface ExcelCellModel {
  address: string
  /** Teks yang ditampilkan. Untuk rumus tanpa hasil, berisi teks rumus. */
  text: string
  formula?: string
  state: ExcelCellState
  bold: boolean
  align: ExcelCellAlignment
}

export interface ExcelSheetModel {
  name: string
  /** Baris x kolom yang akan dirender (sudah dipotong sesuai batas). */
  rows: ExcelCellModel[][]
  /** Lebar kolom dalam piksel, hasil perkiraan dari lebar Excel. */
  columnWidths: number[]
  totalRows: number
  totalColumns: number
  truncated: boolean
}

export interface ExcelWorkbookModel {
  fileName: string
  sheets: ExcelSheetModel[]
}

/** Menentukan jenis dokumen dari ekstensi nama berkas. */
export function detectDocumentKind(fileName: string): DocumentKind | null {
  const lower = fileName.toLowerCase()
  if (lower.endsWith('.docx')) return 'docx'
  if (lower.endsWith('.xlsx')) return 'xlsx'
  return null
}

/**
 * Validasi dilakukan sebelum membaca isi berkas agar berkas besar/berformat
 * salah tidak pernah masuk ke parser.
 */
export function validateDocumentFile(
  file: File,
  expectedKind: DocumentKind,
): DocumentValidationResult {
  const kind = detectDocumentKind(file.name)

  if (!kind) {
    return {
      ok: false,
      error: 'Format berkas tidak didukung. Gunakan berkas .docx atau .xlsx.',
    }
  }
  if (kind !== expectedKind) {
    return {
      ok: false,
      error: `Bagian ini hanya menerima berkas .${expectedKind}.`,
    }
  }
  if (file.size === 0) {
    return { ok: false, error: 'Berkas kosong (0 byte).' }
  }
  if (file.size > MAX_DOCUMENT_BYTES) {
    const sizeMb = (file.size / 1024 / 1024).toFixed(1)
    return {
      ok: false,
      error: `Ukuran berkas ${sizeMb} MB melebihi batas 10 MB.`,
    }
  }
  return { ok: true }
}

/** Membaca berkas lokal menjadi DocumentSource setelah lolos validasi. */
export async function readDocumentFile(
  file: File,
  expectedKind: DocumentKind,
): Promise<DocumentSource> {
  const validation = validateDocumentFile(file, expectedKind)
  if (!validation.ok) throw new Error(validation.error)

  const data = await file.arrayBuffer()
  if (data.byteLength > MAX_DOCUMENT_BYTES) {
    throw new Error('Ukuran berkas melebihi batas 10 MB.')
  }

  return {
    fileName: file.name,
    kind: expectedKind,
    data,
    size: data.byteLength,
    lastModified: file.lastModified,
  }
}

import type { Cell, CellValue, Worksheet } from 'exceljs'

/**
 * Parsing spreadsheet murni di application layer (tanpa React/DOM).
 *
 * Sel rumus: nilai `result` ditampilkan bila tersedia. Bila ExcelJS tidak
 * menemukan hasil tersimpan, teks rumus dipakai dan state menjadi
 * "formula-pending" agar viewer bisa memberi label "belum dihitung".
 */
export async function parseSpreadsheet(
  source: DocumentSource,
): Promise<ExcelWorkbookModel> {
  if (source.kind !== 'xlsx') {
    throw new Error('Parser spreadsheet hanya menerima berkas .xlsx.')
  }

  const ExcelJS = (await import('exceljs')).default
  const workbook = new ExcelJS.Workbook()

  try {
    await workbook.xlsx.load(
      source.data as Parameters<typeof workbook.xlsx.load>[0],
    )
  } catch {
    throw new Error(
      'Berkas Excel tidak dapat dibaca. Pastikan berkas .xlsx valid dan tidak rusak.',
    )
  }

  const sheets = workbook.worksheets.map((worksheet) => toSheetModel(worksheet))
  if (sheets.length === 0) {
    throw new Error('Workbook tidak memiliki sheet yang bisa ditampilkan.')
  }

  return { fileName: source.fileName, sheets }
}

function toSheetModel(worksheet: Worksheet): ExcelSheetModel {
  const totalRows = worksheet.rowCount
  const totalColumns = worksheet.columnCount
  const displayRows = Math.min(totalRows, MAX_SHEET_ROWS)
  const displayColumns = Math.min(totalColumns, MAX_SHEET_COLUMNS)

  const columnWidths: number[] = []
  for (let column = 1; column <= displayColumns; column += 1) {
    const width = worksheet.getColumn(column).width
    columnWidths.push(
      typeof width === 'number' ? clamp(Math.round(width * 7 + 5), 64, 320) : 104,
    )
  }

  const rows: ExcelCellModel[][] = []
  for (let rowNumber = 1; rowNumber <= displayRows; rowNumber += 1) {
    const cells: ExcelCellModel[] = []
    for (let column = 1; column <= displayColumns; column += 1) {
      cells.push(toCellModel(worksheet.getRow(rowNumber).getCell(column), rowNumber, column))
    }
    rows.push(cells)
  }

  return {
    name: worksheet.name,
    rows,
    columnWidths,
    totalRows,
    totalColumns,
    truncated: totalRows > displayRows || totalColumns > displayColumns,
  }
}

function toCellModel(cell: Cell, rowNumber: number, columnNumber: number): ExcelCellModel {
  const formula = cell.formula
  const result = cell.result
  const hasFormula = typeof formula === 'string' && formula.length > 0
  const pending = hasFormula && (result === undefined || result === null)
  const rawValue = cell.value

  let text = ''
  let state: ExcelCellState = 'empty'

  if (pending) {
    text = `=${formula}`
    state = 'formula-pending'
  } else if (hasFormula) {
    text = formatCellValue(result)
    state = text ? 'formula' : 'empty'
  } else {
    text = formatCellValue(rawValue)
    state = text ? 'value' : 'empty'
  }

  return {
    address: cell.address || `${columnIndexToLetter(columnNumber)}${rowNumber}`,
    text,
    formula: hasFormula ? formula : undefined,
    state,
    bold: cell.font?.bold === true,
    align: resolveAlignment(cell),
  }
}

function resolveAlignment(cell: Cell): ExcelCellAlignment {
  const horizontal = cell.alignment?.horizontal
  if (horizontal === 'center' || horizontal === 'right' || horizontal === 'left') {
    return horizontal
  }
  return typeof cell.value === 'number' || typeof cell.result === 'number'
    ? 'right'
    : 'left'
}

function formatCellValue(value: CellValue | unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'
  if (value instanceof Date) {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(value)
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>

    if (Array.isArray(record.richText)) {
      return record.richText
        .map((part) =>
          typeof part === 'object' && part !== null && typeof (part as { text?: unknown }).text === 'string'
            ? (part as { text: string }).text
            : '',
        )
        .join('')
    }
    if (typeof record.text === 'string') return record.text
    if (typeof record.error === 'string') return record.error
    if ('result' in record) return formatCellValue(record.result)
  }
  return ''
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function columnIndexToLetter(index: number): string {
  let result = ''
  let current = index
  while (current > 0) {
    const remainder = (current - 1) % 26
    result = String.fromCharCode(65 + remainder) + result
    current = Math.floor((current - 1) / 26)
  }
  return result
}

/** Menu Dokumen hanya untuk Superuser dan Auditor Tata Kelola. */
export function canAccessDocuments(role: UserRole): boolean {
  return role === 'Superuser' || role === 'Auditor Tata Kelola'
}
