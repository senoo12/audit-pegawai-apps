/* eslint-disable @typescript-eslint/no-explicit-any */
import type { CellValue } from 'exceljs'
import type { DocumentSource } from './DocumentService'

export const MAX_EXCEL_CELLS = 50000

export interface EditableCell {
  address: string
  row: number
  col: number
  /** Nilai untuk display/edit. Jika formula, ini teks formula (dengan =) saat editing */
  displayValue: string
  /** Nilai mentah: bisa string/number/boolean/date/null */
  rawValue: string | number | boolean | null
  /** Formula asli jika ada (tanpa =) */
  formula?: string
  /** Apakah sel ini mengandung formula */
  isFormula: boolean
  /** Apakah sel sudah diedit oleh user */
  edited: boolean
}

export interface EditableSheet {
  name: string
  rowCount: number
  colCount: number
  columnWidths: number[]
  /** Data grid: array of rows, each row array of cells */
  rows: EditableCell[][]
  frozenRow: number
}

export interface EditableWorkbook {
  fileName: string
  sheets: EditableSheet[]
  originalBuffer: ArrayBuffer
}

function formatValue(value: CellValue | unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'
  if (value instanceof Date) {
    return value.toLocaleDateString('id-ID')
  }
  if (typeof value === 'object') {
    const r = value as Record<string, unknown>
    if (Array.isArray(r.richText)) {
      return r.richText.map((p: any) => p?.text ?? '').join('')
    }
    if (typeof r.text === 'string') return r.text
    if ('result' in r) return formatValue(r.result)
    if (typeof r.error === 'string') return r.error
  }
  return ''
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

export async function parseEditableWorkbook(source: DocumentSource): Promise<EditableWorkbook> {
  if (source.kind !== 'xlsx') {
    throw new Error('Hanya berkas .xlsx yang didukung')
  }

  const ExcelJS = (await import('exceljs')).default
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(source.data as Parameters<typeof workbook.xlsx.load>[0])

  let totalCells = 0
  for (const ws of workbook.worksheets) {
    totalCells += (ws.rowCount || 0) * (ws.columnCount || 0)
  }
  if (totalCells > MAX_EXCEL_CELLS) {
    throw new Error(`Workbook terlalu besar (${totalCells} sel). Batas maksimum ${MAX_EXCEL_CELLS} sel.`)
  }

  const sheets: EditableSheet[] = workbook.worksheets.map((worksheet) => {
    const rowCount = Math.max(worksheet.rowCount || 1, 1)
    const colCount = Math.max(worksheet.columnCount || 1, 1)
    const columnWidths: number[] = []
    for (let c = 1; c <= colCount; c++) {
      const w = worksheet.getColumn(c).width
      columnWidths.push(typeof w === 'number' ? Math.round(w * 7) : 100)
    }

    const rows: EditableCell[][] = []
    for (let r = 1; r <= rowCount; r++) {
      const rowCells: EditableCell[] = []
      const row = worksheet.getRow(r)
      for (let c = 1; c <= colCount; c++) {
        const cell = row.getCell(c)
        const formula = cell.formula
        const isFormula = typeof formula === 'string' && formula.length > 0
        const displayValue = isFormula ? `=${formula}` : formatValue(cell.value)
        const rawValue = isFormula ? (cell.result ?? null) : (cell.value as any)
        rowCells.push({
          address: `${columnIndexToLetter(c)}${r}`,
          row: r,
          col: c,
          displayValue,
          rawValue: typeof rawValue === 'object' && rawValue !== null ? formatValue(rawValue) : (rawValue as any),
          formula: isFormula ? formula : undefined,
          isFormula,
          edited: false,
        })
      }
      rows.push(rowCells)
    }

    // Cek frozen row
    let frozenRow = 0
    const view = worksheet.views?.[0] as any
    if (view?.state === 'frozen' && view.ySplit) {
      frozenRow = view.ySplit
    }

    return { name: worksheet.name, rowCount, colCount, columnWidths, rows, frozenRow }
  })

  return { fileName: source.fileName, sheets, originalBuffer: source.data }
}

export async function saveEditedWorkbook(model: EditableWorkbook): Promise<Blob> {
  const ExcelJS = (await import('exceljs')).default
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(model.originalBuffer as Parameters<typeof workbook.xlsx.load>[0])

  for (let si = 0; si < model.sheets.length; si++) {
    const sheetModel = model.sheets[si]
    let worksheet = workbook.worksheets[si]
    if (!worksheet) {
      worksheet = workbook.addWorksheet(sheetModel.name)
    }

    // Pastikan ukuran cukup
    const targetRows = sheetModel.rows.length
    const targetCols = sheetModel.colCount

    // Apply column widths
    for (let c = 1; c <= targetCols; c++) {
      const w = sheetModel.columnWidths[c - 1]
      if (w) worksheet.getColumn(c).width = w / 7
    }

    // Apply frozen row
    if (sheetModel.frozenRow > 0) {
      worksheet.views = [{ state: 'frozen', ySplit: sheetModel.frozenRow, xSplit: 0 }]
    }

    // Update cells
    for (let r = 1; r <= targetRows; r++) {
      const row = worksheet.getRow(r)
      const modelRow = sheetModel.rows[r - 1]
      for (let c = 1; c <= targetCols; c++) {
        const cell = row.getCell(c)
        const modelCell = modelRow?.[c - 1]
        if (!modelCell) continue

        if (modelCell.edited) {
          // User edited: jika dimulai dengan =, simpan sebagai formula; jika tidak, simpan nilai
          const val = modelCell.displayValue
          if (val.startsWith('=')) {
            cell.value = { formula: val.slice(1) } as any
          } else {
            // Coba parse number
            const num = Number(val)
            if (val !== '' && !isNaN(num) && String(num) === val.trim()) {
              cell.value = num
            } else if (val === '') {
              cell.value = null
            } else {
              cell.value = val
            }
          }
        } else if (modelCell.isFormula && modelCell.formula) {
          // Pertahankan formula asli
          // Jangan ubah - biarkan apa adanya dari workbook asli
        }
        // Jika tidak diedit dan bukan formula, biarkan nilai asli
      }
      row.commit()
    }

    // Bold header row (baris pertama)
    if (targetRows >= 1) {
      const headerRow = worksheet.getRow(1)
      headerRow.font = { bold: true }
    }
  }

  const buffer = await workbook.xlsx.writeBuffer()
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

export function addRowToSheet(sheet: EditableSheet): EditableSheet {
  const newRowNum = sheet.rowCount + 1
  const newRow: EditableCell[] = []
  for (let c = 1; c <= sheet.colCount; c++) {
    newRow.push({
      address: `${columnIndexToLetter(c)}${newRowNum}`,
      row: newRowNum,
      col: c,
      displayValue: '',
      rawValue: null,
      isFormula: false,
      edited: true,
    })
  }
  return {
    ...sheet,
    rowCount: newRowNum,
    rows: [...sheet.rows, newRow],
  }
}

export function deleteLastRowFromSheet(sheet: EditableSheet): EditableSheet {
  if (sheet.rowCount <= 1) return sheet
  return {
    ...sheet,
    rowCount: sheet.rowCount - 1,
    rows: sheet.rows.slice(0, -1),
  }
}
