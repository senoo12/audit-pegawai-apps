import type { Cell, CellValue, Workbook, Worksheet } from 'exceljs'
import { stripExcelFormulaPrefixes } from './formulaPrefix'
import {
  MIN_UNIVER_COLUMNS,
  MIN_UNIVER_ROWS,
  type UniverCellData,
  type UniverCellStyle,
  type UniverColumnData,
  type UniverRange,
  type UniverRowData,
  type UniverWorkbookSnapshot,
  type UniverWorksheetSnapshot,
} from './snapshotTypes'
import { excelStyleToUniver, styleFingerprint } from './styleMapping'

/** Enum Univer CellValueType. */
const CELL_TYPE = { STRING: 1, NUMBER: 2, BOOLEAN: 3 } as const

const CHARACTER_WIDTH_PX = 7
const COLUMN_PADDING_PX = 5
const POINT_TO_PX = 4 / 3

interface SnapshotBuildContext {
  styles: Record<string, UniverCellStyle>
  styleIds: Map<string, string>
  date1904: boolean
}

/**
 * Membaca workbook ExcelJS (hasil `xlsx.load`) menjadi snapshot Univer.
 * Foto ini dipakai sebagai baseline untuk menghitung perubahan saat ekspor.
 */
export function buildWorkbookSnapshot(
  workbook: Workbook,
  meta: { id: string; name: string; locale: string; appVersion: string },
): UniverWorkbookSnapshot {
  const context: SnapshotBuildContext = {
    styles: {},
    styleIds: new Map<string, string>(),
    date1904: workbook.properties.date1904 === true,
  }

  const sheets: Record<string, UniverWorksheetSnapshot> = {}
  const sheetOrder: string[] = []

  workbook.worksheets.forEach((worksheet, index) => {
    const id = `sheet-${index + 1}`
    sheets[id] = buildWorksheetSnapshot(worksheet, id, context)
    sheetOrder.push(id)
  })

  return {
    id: meta.id,
    name: meta.name,
    appVersion: meta.appVersion,
    locale: meta.locale,
    dateSystem: context.date1904 ? 'date1904' : 'date1900',
    styles: context.styles,
    sheetOrder,
    sheets,
  }
}

function buildWorksheetSnapshot(
  worksheet: Worksheet,
  id: string,
  context: SnapshotBuildContext,
): UniverWorksheetSnapshot {
  const cellData: Record<number, Record<number, UniverCellData>> = {}

  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    row.eachCell({ includeEmpty: false }, (cell, columnNumber) => {
      const data = readCell(cell, context)
      if (!data) return
      const rowIndex = rowNumber - 1
      const columnIndex = columnNumber - 1
      cellData[rowIndex] ??= {}
      cellData[rowIndex][columnIndex] = data
    })
  })

  const rowData: Record<number, UniverRowData> = {}
  worksheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    const entry: UniverRowData = {}
    if (typeof row.height === 'number' && row.height > 0) {
      entry.h = Math.max(1, Math.round(row.height * POINT_TO_PX))
    }
    if (row.hidden) entry.hd = 1
    if (Object.keys(entry).length > 0) rowData[rowNumber - 1] = entry
  })

  const columnData: Record<number, UniverColumnData> = {}
  worksheet.columns.forEach((column, index) => {
    if (!column) return
    const entry: UniverColumnData = {}
    if (typeof column.width === 'number' && column.width > 0) {
      entry.w = Math.max(24, Math.round(column.width * CHARACTER_WIDTH_PX + COLUMN_PADDING_PX))
    }
    if (column.hidden) entry.hd = 1
    if (Object.keys(entry).length > 0) columnData[index] = entry
  })

  const view = worksheet.views?.[0] as (Partial<NonNullable<typeof worksheet.views>[number]> & { xSplit?: number; ySplit?: number }) | undefined
  const freeze = {
    xSplit: typeof view?.xSplit === 'number' ? view.xSplit : 0,
    ySplit: typeof view?.ySplit === 'number' ? view.ySplit : 0,
    startRow: 0,
    startColumn: 0,
  }

  const defaultColumnWidth =
    typeof worksheet.properties.defaultColWidth === 'number'
      ? Math.max(
          24,
          Math.round(worksheet.properties.defaultColWidth * CHARACTER_WIDTH_PX + COLUMN_PADDING_PX),
        )
      : undefined
  const defaultRowHeight =
    typeof worksheet.properties.defaultRowHeight === 'number'
      ? Math.max(1, Math.round(worksheet.properties.defaultRowHeight * POINT_TO_PX))
      : undefined

  return {
    id,
    name: worksheet.name,
    tabColor: worksheet.properties.tabColor?.argb
      ? `#${worksheet.properties.tabColor.argb.slice(-6)}`
      : undefined,
    hidden: worksheet.state === 'veryHidden' ? 2 : worksheet.state === 'hidden' ? 1 : 0,
    freeze,
    rowCount: Math.max(worksheet.rowCount || 0, MIN_UNIVER_ROWS),
    columnCount: Math.max(worksheet.columnCount || 0, MIN_UNIVER_COLUMNS),
    defaultColumnWidth,
    defaultRowHeight,
    mergeData: parseMerges(worksheet.model.merges),
    cellData,
    rowData,
    columnData,
    showGridlines: view?.showGridLines === false ? 0 : 1,
    rightToLeft: view?.rightToLeft ? 1 : 0,
  }
}

function readCell(cell: Cell, context: SnapshotBuildContext): UniverCellData | null {
  const data: UniverCellData = {}
  const formula = cell.formula
  const hasFormula = typeof formula === 'string' && formula.length > 0

  if (hasFormula) {
    data.f = `=${stripExcelFormulaPrefixes(formula)}`
    const result = normalizeValue(cell.result, context.date1904)
    if (result !== null) {
      data.v = result.value
      data.t = result.type
    }
  } else {
    const value = normalizeValue(cell.value, context.date1904)
    if (value !== null) {
      data.v = value.value
      data.t = value.type
    }
  }

  const style = excelStyleToUniver({
    font: cell.font,
    fill: cell.fill,
    border: cell.border,
    alignment: cell.alignment,
    numFmt: cell.numFmt,
  })
  if (style) data.s = internStyle(style, context)

  if (data.v === undefined && !data.f && !data.s) return null
  return data
}

function internStyle(style: UniverCellStyle, context: SnapshotBuildContext): string {
  const fingerprint = styleFingerprint(style)
  const existing = context.styleIds.get(fingerprint)
  if (existing) return existing
  const id = `style-${context.styleIds.size + 1}`
  context.styleIds.set(fingerprint, id)
  context.styles[id] = style
  return id
}

type NormalizedValue = { value: string | number | boolean; type: number } | null

function normalizeValue(value: CellValue | undefined, date1904: boolean): NormalizedValue {
  if (value === null || value === undefined) return null

  if (typeof value === 'string') {
    return value.length > 0 ? { value, type: CELL_TYPE.STRING } : null
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? { value, type: CELL_TYPE.NUMBER } : null
  }
  if (typeof value === 'boolean') {
    return { value, type: CELL_TYPE.BOOLEAN }
  }
  if (value instanceof Date) {
    return { value: dateToExcelSerial(value, date1904), type: CELL_TYPE.NUMBER }
  }
  if (typeof value === 'object') {
    const record = value as unknown as Record<string, unknown>

    if (Array.isArray(record.richText)) {
      const text = record.richText
        .map((part) =>
          typeof part === 'object' && part !== null && typeof (part as { text?: unknown }).text === 'string'
            ? (part as { text: string }).text
            : '',
        )
        .join('')
      return text ? { value: text, type: CELL_TYPE.STRING } : null
    }
    if (typeof record.text === 'string') {
      return record.text ? { value: record.text, type: CELL_TYPE.STRING } : null
    }
    if (typeof record.error === 'string') {
      return { value: record.error, type: CELL_TYPE.STRING }
    }
    if ('result' in record) {
      return normalizeValue(record.result as CellValue | undefined, date1904)
    }
    if (typeof record.formula === 'string' || typeof record.sharedFormula === 'string') {
      return null
    }
  }
  return null
}

/** Serial tanggal Excel (1900/1904) dari objek Date. */
export function dateToExcelSerial(date: Date, date1904: boolean): number {
  const utc = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds())
  const epoch = Date.UTC(1899, 11, 30)
  const serial = (utc - epoch) / 86_400_000
  return Math.round((date1904 ? serial - 1462 : serial) * 1_000_000) / 1_000_000
}

/** Serial tanggal Excel -> Date lokal. */
export function excelSerialToDate(serial: number, date1904: boolean): Date {
  const epoch = Date.UTC(1899, 11, 30) + (date1904 ? 1462 : 0) * 86_400_000
  return new Date(epoch + Math.round(serial * 86_400_000))
}

function parseMerges(merges: string[] | undefined): UniverRange[] {
  if (!merges) return []
  const ranges: UniverRange[] = []
  for (const merge of merges) {
    const parts = merge.split(':')
    const start = parseAddress(parts[0])
    const end = parseAddress(parts[1] ?? parts[0])
    if (!start || !end) continue
    ranges.push({
      startRow: start.row,
      startColumn: start.column,
      endRow: end.row,
      endColumn: end.column,
    })
  }
  return ranges
}

function parseAddress(address: string): { row: number; column: number } | null {
  const match = /^\$?([A-Z]+)\$?(\d+)$/i.exec(address.trim())
  if (!match) return null
  return { column: lettersToIndex(match[1]) - 1, row: Number(match[2]) - 1 }
}

function lettersToIndex(letters: string): number {
  let index = 0
  for (const char of letters.toUpperCase()) {
    index = index * 26 + (char.charCodeAt(0) - 64)
  }
  return index
}
