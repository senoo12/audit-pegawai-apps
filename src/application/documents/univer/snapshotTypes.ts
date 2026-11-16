/**
 * Tipe snapshot Univer yang dipakai lapisan application.
 *
 * Sengaja didefinisikan lokal (bukan import dari `@univerjs/core`) supaya
 * konversi ExcelJS <-> Univer bisa diuji di Node tanpa memuat bundel UI
 * Univer. Bentuknya struktural dan kompatibel dengan `IWorkbookData` versi
 * 1.4.0; komponen presentasi yang melakukan cast saat memanggil Facade API.
 */

export type UniverCellValue = string | number | boolean | null

export interface UniverColorStyle {
  rgb?: string | null
  th?: number
}

export interface UniverBorderSide {
  s: number
  cl: UniverColorStyle
}

export interface UniverBorderData {
  t?: UniverBorderSide | null
  r?: UniverBorderSide | null
  b?: UniverBorderSide | null
  l?: UniverBorderSide | null
  tl_br?: UniverBorderSide | null
  bl_tr?: UniverBorderSide | null
}

export interface UniverTextDecoration {
  s: 0 | 1
  t?: number
  c?: 0 | 1
  cl?: UniverColorStyle
}

export interface UniverCellStyle {
  ff?: string
  fs?: number
  it?: 0 | 1
  bl?: 0 | 1
  ul?: UniverTextDecoration
  st?: UniverTextDecoration
  bbl?: UniverTextDecoration
  ol?: UniverTextDecoration
  bg?: UniverColorStyle
  cl?: UniverColorStyle
  bd?: UniverBorderData
  va?: number
  n?: { pattern: string }
  stf?: 0 | 1
  ht?: number
  vt?: number
  tb?: number
  tr?: { a: number; v?: 0 | 1 }
  pd?: { t?: number; r?: number; b?: number; l?: number }
}

export interface UniverCellData {
  v?: UniverCellValue
  t?: number
  f?: string
  s?: string
  p?: unknown
  custom?: unknown
}

export interface UniverRange {
  startRow: number
  startColumn: number
  endRow: number
  endColumn: number
}

export interface UniverRowData {
  h?: number
  hd?: 0 | 1
}

export interface UniverColumnData {
  w?: number
  hd?: 0 | 1
}

export interface UniverFreeze {
  xSplit: number
  ySplit: number
  startRow: number
  startColumn: number
}

export interface UniverWorksheetSnapshot {
  id: string
  name: string
  tabColor?: string
  hidden?: number
  freeze: UniverFreeze
  rowCount: number
  columnCount: number
  defaultColumnWidth?: number
  defaultRowHeight?: number
  mergeData: UniverRange[]
  cellData: Record<number, Record<number, UniverCellData>>
  rowData?: Record<number, UniverRowData>
  columnData?: Record<number, UniverColumnData>
  showGridlines?: 0 | 1
  rightToLeft?: 0 | 1
}

export interface UniverWorkbookSnapshot {
  id: string
  name: string
  appVersion: string
  locale: string
  dateSystem?: 'date1900' | 'date1904'
  styles: Record<string, UniverCellStyle>
  sheetOrder: string[]
  sheets: Record<string, UniverWorksheetSnapshot>
}

/** Batas baris/kolom minimum yang ditampilkan Univer untuk sheet baru. */
export const MIN_UNIVER_ROWS = 1000
export const MIN_UNIVER_COLUMNS = 26
