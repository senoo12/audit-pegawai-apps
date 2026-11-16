import type { CellValue, Workbook, Worksheet } from 'exceljs'
import { restoreExcelFormulaPrefixes } from './formulaPrefix'
import { excelSerialToDate } from './excelImport'
import type {
  UniverCellData,
  UniverCellStyle,
  UniverColumnData,
  UniverRange,
  UniverRowData,
  UniverWorkbookSnapshot,
  UniverWorksheetSnapshot,
} from './snapshotTypes'
import { univerStyleToExcel } from './styleMapping'

export interface SnapshotPatchStats {
  changedCells: number
  changedSheets: number
  addedSheets: number
  removedSheets: number
}

/**
 * Menuliskan perubahan snapshot Univer kembali ke workbook ExcelJS hasil
 * `xlsx.load(berkas asli)`. Hanya sel/gaya yang berbeda dari baseline yang
 * disentuh, sehingga hyperlink, komentar, validasi data, conditional
 * formatting, dan gambar milik sel lain tetap dipertahankan.
 */
export function applySnapshotToWorkbook(
  workbook: Workbook,
  snapshot: UniverWorkbookSnapshot,
  baseline: UniverWorkbookSnapshot,
): SnapshotPatchStats {
  const stats: SnapshotPatchStats = {
    changedCells: 0,
    changedSheets: 0,
    addedSheets: 0,
    removedSheets: 0,
  }

  const date1904 = workbook.properties.date1904 === true
  const desiredSheets = snapshot.sheetOrder
    .map((sheetId) => snapshot.sheets[sheetId])
    .filter((sheet): sheet is UniverWorksheetSnapshot => Boolean(sheet))

  const usedNames = new Set<string>()
  const resolved = new Map<string, Worksheet>()

  for (const sheet of desiredSheets) {
    const baselineName = baseline.sheets[sheet.id]?.name
    let worksheet = baselineName ? workbook.getWorksheet(baselineName) : undefined
    if (!worksheet) worksheet = workbook.getWorksheet(sheet.name)

    if (!worksheet) {
      worksheet = workbook.addWorksheet(uniqueSheetName(sheet.name, usedNames))
      stats.addedSheets += 1
    } else if (worksheet.name !== sheet.name && sheet.name.trim()) {
      const target = uniqueSheetName(sheet.name, usedNames)
      if (target !== worksheet.name) {
        try {
          worksheet.name = target
        } catch (error) {
          console.warn('Gagal mengganti nama sheet:', error)
        }
      }
    }

    usedNames.add(worksheet.name)
    resolved.set(sheet.id, worksheet)
  }

  for (const worksheet of [...workbook.worksheets]) {
    const stillUsed = [...resolved.values()].includes(worksheet)
    if (!stillUsed) {
      workbook.removeWorksheet(worksheet.id)
      stats.removedSheets += 1
    }
  }

  for (const sheet of desiredSheets) {
    const worksheet = resolved.get(sheet.id)
    if (!worksheet) continue
    const before = baseline.sheets[sheet.id]
    const changed = applyWorksheet(worksheet, sheet, before, snapshot, date1904)
    stats.changedCells += changed.cells
    if (changed.changed) stats.changedSheets += 1
  }

  return stats
}

function applyWorksheet(
  worksheet: Worksheet,
  sheet: UniverWorksheetSnapshot,
  baseline: UniverWorksheetSnapshot | undefined,
  snapshot: UniverWorkbookSnapshot,
  date1904: boolean,
): { changed: boolean; cells: number } {
  let changed = false
  let cells = 0

  const before = baseline?.cellData ?? {}
  const after = sheet.cellData ?? {}
  const rowIndexes = new Set<number>([
    ...Object.keys(before).map(Number),
    ...Object.keys(after).map(Number),
  ])

  for (const rowIndex of rowIndexes) {
    const beforeRow = before[rowIndex] ?? {}
    const afterRow = after[rowIndex] ?? {}
    const columnIndexes = new Set<number>([
      ...Object.keys(beforeRow).map(Number),
      ...Object.keys(afterRow).map(Number),
    ])

    for (const columnIndex of columnIndexes) {
      const oldCell = beforeRow[columnIndex]
      const newCell = afterRow[columnIndex]
      if (cellsEqual(oldCell, newCell)) continue

      const cell = worksheet.getCell(rowIndex + 1, columnIndex + 1)
      applyCellValue(cell, newCell, sheet, snapshot, date1904)
      applyCellStyle(cell, newCell, snapshot)
      cells += 1
    }
  }
  if (cells > 0) changed = true

  if (!sameRanges(baseline?.mergeData ?? [], sheet.mergeData)) {
    for (const range of baseline?.mergeData ?? []) {
      try {
        worksheet.unMergeCells(rangeToAddress(range))
      } catch (error) {
        console.warn('Gagal melepas merge:', error)
      }
    }
    for (const range of sheet.mergeData) {
      try {
        worksheet.mergeCells(rangeToAddress(range))
      } catch (error) {
        console.warn('Gagal menerapkan merge:', error)
      }
    }
    changed = true
  }

  if (!sameRecord(baseline?.rowData, sheet.rowData)) {
    const indexes = new Set<number>([
      ...Object.keys(baseline?.rowData ?? {}).map(Number),
      ...Object.keys(sheet.rowData ?? {}).map(Number),
    ])
    for (const index of indexes) {
      const oldRow = baseline?.rowData?.[index]
      const newRow = sheet.rowData?.[index]
      if (sameRowData(oldRow, newRow)) continue
      const row = worksheet.getRow(index + 1)
      row.height = (newRow?.h ? round(newRow.h * 0.75, 2) : undefined) as number
      row.hidden = newRow?.hd === 1
    }
    changed = true
  }

  if (!sameRecord(baseline?.columnData, sheet.columnData)) {
    const indexes = new Set<number>([
      ...Object.keys(baseline?.columnData ?? {}).map(Number),
      ...Object.keys(sheet.columnData ?? {}).map(Number),
    ])
    for (const index of indexes) {
      const oldColumn = baseline?.columnData?.[index]
      const newColumn = sheet.columnData?.[index]
      if (sameColumnData(oldColumn, newColumn)) continue
      const column = worksheet.getColumn(index + 1)
      column.width = newColumn?.w ? round(Math.max(0.5, (newColumn.w - 5) / 7), 2) : undefined
      column.hidden = newColumn?.hd === 1
    }
    changed = true
  }

  const oldFreeze = baseline?.freeze ?? { xSplit: 0, ySplit: 0, startRow: 0, startColumn: 0 }
  if (
    oldFreeze.xSplit !== sheet.freeze.xSplit ||
    oldFreeze.ySplit !== sheet.freeze.ySplit
  ) {
    const existing = worksheet.views?.[0] ?? {}
    const frozen = sheet.freeze.xSplit > 0 || sheet.freeze.ySplit > 0
    worksheet.views = [
      {
        ...existing,
        state: frozen ? 'frozen' : 'normal',
        xSplit: sheet.freeze.xSplit,
        ySplit: sheet.freeze.ySplit,
      } as NonNullable<typeof worksheet.views>[number],
    ]
    changed = true
  }

  if (baseline?.name !== sheet.name) {
    const target = sheet.name.trim()
    if (target && worksheet.name !== target) {
      try {
        worksheet.name = target
      } catch (error) {
        console.warn('Nama sheet tidak valid, dipertahankan:', error)
      }
    }
    changed = true
  }

  const desiredState =
    sheet.hidden === 2 ? 'veryHidden' : sheet.hidden === 1 ? 'hidden' : 'visible'
  if (baseline?.hidden !== sheet.hidden && worksheet.state !== desiredState) {
    worksheet.state = desiredState
    changed = true
  }

  const tabColor = sheet.tabColor ? { argb: `FF${sheet.tabColor.replace('#', '').toUpperCase()}` } : undefined
  if (tabColor) worksheet.properties.tabColor = tabColor

  if (
    typeof sheet.showGridlines === 'number' ||
    typeof sheet.rightToLeft === 'number'
  ) {
    const existing = worksheet.views?.[0] ?? {}
    worksheet.views = [
      {
        ...existing,
        showGridLines: sheet.showGridlines !== 0,
        rightToLeft: sheet.rightToLeft === 1,
      },
    ]
  }

  return { changed, cells }
}

function applyCellValue(
  cell: import('exceljs').Cell,
  data: UniverCellData | undefined,
  sheet: UniverWorksheetSnapshot,
  snapshot: UniverWorkbookSnapshot,
  date1904: boolean,
): void {
  if (!data) {
    cell.value = null
    return
  }

  if (data.f) {
    const formula = restoreExcelFormulaPrefixes(data.f.replace(/^=/, ''))
    const result = data.v ?? undefined
    cell.value = {
      formula,
      result: result as Extract<CellValue, string | number | boolean | Date> | undefined,
    }
    return
  }

  if (data.v === undefined || data.v === null) {
    cell.value = null
    return
  }

  if (typeof data.v === 'number') {
    const style = resolveStyle(data.s, sheet, snapshot)
    const pattern = style?.n?.pattern ?? ''
    cell.value = isDateFormat(pattern) ? excelSerialToDate(data.v, date1904) : data.v
    return
  }

  cell.value = data.v
}

function applyCellStyle(
  cell: import('exceljs').Cell,
  data: UniverCellData | undefined,
  snapshot: UniverWorkbookSnapshot,
): void {
  if (!data?.s) {
    cell.style = {}
    return
  }
  const style = snapshot.styles[data.s]
  if (!style) return
  cell.style = univerStyleToExcel(style) as import('exceljs').Style
}

function resolveStyle(
  styleId: string | undefined,
  sheet: UniverWorksheetSnapshot,
  snapshot: UniverWorkbookSnapshot,
): UniverCellStyle | undefined {
  if (!styleId) return undefined
  void sheet
  return snapshot.styles[styleId]
}

function cellsEqual(a: UniverCellData | undefined, b: UniverCellData | undefined): boolean {
  if (!a && !b) return true
  if (!a || !b) return false
  return a.v === b.v && a.f === b.f && a.t === b.t && (a.s ?? '') === (b.s ?? '')
}

function sameRanges(a: UniverRange[], b: UniverRange[]): boolean {
  if (a.length !== b.length) return false
  return a.every((range, index) => {
    const other = b[index]
    return (
      range.startRow === other.startRow &&
      range.startColumn === other.startColumn &&
      range.endRow === other.endRow &&
      range.endColumn === other.endColumn
    )
  })
}

function sameRowData(a: UniverRowData | undefined, b: UniverRowData | undefined): boolean {
  return (a?.h ?? 0) === (b?.h ?? 0) && (a?.hd ?? 0) === (b?.hd ?? 0)
}

function sameColumnData(
  a: UniverColumnData | undefined,
  b: UniverColumnData | undefined,
): boolean {
  return (a?.w ?? 0) === (b?.w ?? 0) && (a?.hd ?? 0) === (b?.hd ?? 0)
}

function sameRecord<T>(a: Record<string, T> | undefined, b: Record<string, T> | undefined): boolean {
  return JSON.stringify(a ?? {}) === JSON.stringify(b ?? {})
}

function rangeToAddress(range: UniverRange): string {
  const start = `${columnIndexToLetter(range.startColumn + 1)}${range.startRow + 1}`
  const end = `${columnIndexToLetter(range.endColumn + 1)}${range.endRow + 1}`
  return start === end ? start : `${start}:${end}`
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

function uniqueSheetName(name: string, used: Set<string>): string {
  const cleaned = (name || 'Sheet').replace(/[\\/?*[\]:]/g, '_').slice(0, 31) || 'Sheet'
  if (!used.has(cleaned)) return cleaned
  for (let suffix = 2; suffix < 1000; suffix += 1) {
    const candidate = `${cleaned.slice(0, 28)} (${suffix})`
    if (!used.has(candidate)) return candidate
  }
  return `${cleaned.slice(0, 26)}-${Date.now() % 1000}`
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** Deteksi kasar format tanggal/waktu dari pola number format Excel. */
export function isDateFormat(pattern: string): boolean {
  if (!pattern || pattern === 'General') return false
  const cleaned = pattern
    .replace(/"[^"]*"/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\\./g, '')
  return /[ymdhs]/i.test(cleaned)
}
