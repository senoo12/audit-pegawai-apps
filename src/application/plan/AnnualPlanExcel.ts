import type { CellValue, Workbook, Worksheet } from 'exceljs'
import {
  validateAnnualPlan,
  type AnnualPlanErrors,
  type AnnualPlanInput,
  type AnnualPlanRecord,
  type ChoiceOption,
} from './AnnualPlanService'

/**
 * Export / template / import Annual Plan sebagai .xlsx (exceljs, di-import
 * dinamis agar tidak masuk bundel utama). Semua proses di browser.
 */

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024
export const MAX_IMPORT_ROWS = 500
const SHEET_NAME = 'Annual Plan'

/** Urutan & judul kolom file. Hours & Quartile hanya diisi saat export. */
const COLUMNS = [
  { key: 'namaProyek', header: 'Nama Proyek', width: 40 },
  { key: 'residual', header: 'Residual', width: 12 },
  { key: 'type', header: 'Type', width: 14 },
  { key: 'team', header: 'Team', width: 24 },
  { key: 'startDate', header: 'Start Date', width: 20 },
  { key: 'endDate', header: 'End Date', width: 20 },
  { key: 'hours', header: 'Hours', width: 10 },
  { key: 'quartile', header: 'Quartile', width: 18 },
] as const
type ColumnKey = (typeof COLUMNS)[number]['key']
const DATE_FORMAT = 'dd/mm/yyyy hh:mm'

async function newWorkbook(): Promise<Workbook> {
  const ExcelJS = (await import('exceljs')).default
  return new ExcelJS.Workbook()
}

/**
 * Excel tidak punya zona waktu: exceljs menulis/membaca Date sebagai UTC
 * "jam dinding". Konversi agar Excel menampilkan jam lokal pengguna.
 */
function localToExcelDate(iso: string): Date | null {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()))
}

function excelDateToIso(d: Date): string {
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()).toISOString()
}

function setupSheet(workbook: Workbook): Worksheet {
  const sheet = workbook.addWorksheet(SHEET_NAME, { views: [{ state: 'frozen', ySplit: 1 }] })
  sheet.columns = COLUMNS.map((c) => ({ key: c.key, header: c.header, width: c.width }))
  const header = sheet.getRow(1)
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF062B36' } }
  sheet.getColumn('startDate').numFmt = DATE_FORMAT
  sheet.getColumn('endDate').numFmt = DATE_FORMAT
  return sheet
}

/** Dropdown Residual/Type pada baris 2..n (membantu pengisian template). */
function addChoiceValidation(
  sheet: Worksheet,
  residual: ChoiceOption[],
  type: ChoiceOption[],
  teamNames: string[],
  rows: number,
) {
  const list = (labels: string[]) => [`"${labels.join(',')}"`]
  // Daftar dropdown Excel maksimal 255 karakter dan dipisah koma.
  const teamList = teamNames.filter((n) => !n.includes(',') && !n.includes('"'))
  const teamFits = teamList.length > 0 && teamList.join(',').length <= 250
  for (let r = 2; r <= rows + 1; r++) {
    sheet.getCell(r, 2).dataValidation = { type: 'list', allowBlank: false, formulae: list(residual.map((o) => o.label)) }
    sheet.getCell(r, 3).dataValidation = { type: 'list', allowBlank: false, formulae: list(type.map((o) => o.label)) }
    if (teamFits) sheet.getCell(r, 4).dataValidation = { type: 'list', allowBlank: false, formulae: list(teamList) }
  }
}

async function toBlob(workbook: Workbook): Promise<Blob> {
  const buffer = await workbook.xlsx.writeBuffer()
  return new Blob([buffer], { type: XLSX_MIME })
}

export async function exportAnnualPlan(
  records: AnnualPlanRecord[],
  residual: ChoiceOption[],
  type: ChoiceOption[],
): Promise<Blob> {
  const labelOf = (options: ChoiceOption[], value: number) => options.find((o) => o.value === value)?.label ?? ''
  const workbook = await newWorkbook()
  const sheet = setupSheet(workbook)
  for (const r of records) {
    sheet.addRow({
      namaProyek: r.namaProyek,
      residual: labelOf(residual, r.residual),
      type: labelOf(type, r.type),
      team: r.team,
      startDate: localToExcelDate(r.startDate),
      endDate: localToExcelDate(r.endDate),
      hours: Number.isFinite(r.hours) ? r.hours : null,
      quartile: r.quartile,
    })
  }
  return toBlob(workbook)
}

export async function buildAnnualPlanTemplate(
  residual: ChoiceOption[],
  type: ChoiceOption[],
  teamNames: string[] = [],
): Promise<Blob> {
  const workbook = await newWorkbook()
  const sheet = setupSheet(workbook)
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth() + 1, 1, 8, 0)
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 14, 17, 0)
  sheet.addRow({
    namaProyek: 'Contoh: Audit Sistem Ticketing',
    residual: residual[0]?.label ?? '',
    type: type[0]?.label ?? '',
    team: teamNames[0] ?? 'Tim IT Audit 1',
    startDate: localToExcelDate(start.toISOString()),
    endDate: localToExcelDate(end.toISOString()),
    hours: null,
    quartile: null,
  })
  addChoiceValidation(sheet, residual, type, teamNames, 200)
  sheet.getCell('D1').note = 'Harus sama dengan nama tim di menu Tim Audit.'
  sheet.getCell('G1').note = 'Dihitung otomatis saat impor; isian diabaikan.'
  sheet.getCell('H1').note = 'Dihitung otomatis saat impor; isian diabaikan.'
  return toBlob(workbook)
}

/* ---------------------------- Import ---------------------------- */

export interface ImportRow {
  /** Nomor baris di Excel (untuk pesan error). */
  rowNumber: number
  input: AnnualPlanInput
  /** Teks mentah untuk ditampilkan di pratinjau. */
  display: { namaProyek: string; residual: string; type: string; team: string; start: string; end: string }
  errors: string[]
}

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

function cellText(value: CellValue): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object') {
    if ('text' in value && typeof value.text === 'string') return value.text // hyperlink
    if ('richText' in value && Array.isArray(value.richText)) return value.richText.map((t) => t.text).join('')
    if ('result' in value) return cellText(value.result as CellValue) // formula
    return ''
  }
  return String(value).trim()
}

/**
 * Tanggal dari sel: Date Excel, atau teks "dd/mm/yyyy hh:mm", "dd-mm-yyyy",
 * "yyyy-mm-dd hh:mm" (tanpa jam = 00:00). Hasil ISO; null jika tidak dikenali.
 */
function parseDateCell(value: CellValue): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : excelDateToIso(value)
  if (value && typeof value === 'object' && 'result' in value) return parseDateCell(value.result as CellValue)
  const text = cellText(value)
  if (!text) return null
  let m = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[ T](\d{1,2})[:.](\d{2}))?$/)
  if (m) {
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4] ?? 0), Number(m[5] ?? 0))
    return d.getDate() === Number(m[1]) ? d.toISOString() : null
  }
  m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?$/)
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0))
    return d.getDate() === Number(m[3]) ? d.toISOString() : null
  }
  return null
}

function matchChoice(text: string, options: ChoiceOption[]): number {
  const key = normalize(text)
  return options.find((o) => normalize(o.label) === key)?.value ?? Number.NaN
}

export async function parseAnnualPlanFile(
  file: File,
  residual: ChoiceOption[],
  type: ChoiceOption[],
  /** Nama tim terdaftar; jika diisi, Team wajib cocok salah satunya. */
  teamNames: string[] = [],
): Promise<ImportRow[]> {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Format berkas harus .xlsx.')
  if (file.size > MAX_IMPORT_BYTES) throw new Error('Ukuran berkas melebihi 5 MB.')

  const workbook = await newWorkbook()
  try {
    await workbook.xlsx.load(await file.arrayBuffer())
  } catch {
    throw new Error('Berkas tidak bisa dibaca. Pastikan berkas .xlsx valid.')
  }
  const sheet = workbook.getWorksheet(SHEET_NAME) ?? workbook.worksheets[0]
  if (!sheet) throw new Error('Berkas tidak memiliki sheet.')

  // Petakan header → nomor kolom (tidak peka huruf besar/spasi).
  const colOf = new Map<ColumnKey, number>()
  sheet.getRow(1).eachCell((cell, col) => {
    const found = COLUMNS.find((c) => normalize(c.header) === normalize(cellText(cell.value)))
    if (found) colOf.set(found.key, col)
  })
  const required: ColumnKey[] = ['namaProyek', 'residual', 'type', 'team', 'startDate', 'endDate']
  const missing = required.filter((k) => !colOf.has(k)).map((k) => COLUMNS.find((c) => c.key === k)!.header)
  if (missing.length) throw new Error(`Kolom wajib tidak ditemukan: ${missing.join(', ')}. Gunakan template.`)

  const normalizeTeam = (n: string) => n.trim().replace(/\s+/g, ' ').toLowerCase()
  /** Samakan penulisan dengan nama di tabel Tim; teks asli bila tidak ditemukan. */
  const matchTeam = (value: string) =>
    teamNames.find((n) => normalizeTeam(n) === normalizeTeam(value)) ?? value

  const rows: ImportRow[] = []
  for (let r = 2; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r)
    const raw = (k: ColumnKey) => row.getCell(colOf.get(k)!).value
    const text = (k: ColumnKey) => cellText(raw(k))
    if (required.every((k) => !text(k))) continue // baris kosong
    if (rows.length >= MAX_IMPORT_ROWS) throw new Error(`Maksimal ${MAX_IMPORT_ROWS} baris per impor.`)

    const startIso = parseDateCell(raw('startDate'))
    const endIso = parseDateCell(raw('endDate'))
    const input: AnnualPlanInput = {
      namaProyek: text('namaProyek'),
      residual: matchChoice(text('residual'), residual),
      type: matchChoice(text('type'), type),
      team: matchTeam(text('team')),
      startDate: startIso ?? '',
      endDate: endIso ?? '',
    }
    const errors: AnnualPlanErrors = validateAnnualPlan(input)
    // Pesan umum diganti pesan spesifik di bawah bila sel terisi tapi tidak dikenali.
    if (text('residual')) delete errors.residual
    if (text('type')) delete errors.type
    if (text('startDate') && !startIso) delete errors.startDate
    if (text('endDate') && !endIso) delete errors.endDate
    const messages = Object.values(errors).filter(Boolean) as string[]
    if (text('residual') && !Number.isFinite(input.residual)) {
      messages.push(`Residual "${text('residual')}" tidak dikenal (${residual.map((o) => o.label).join('/')}).`)
    }
    if (text('type') && !Number.isFinite(input.type)) {
      messages.push(`Type "${text('type')}" tidak dikenal (${type.map((o) => o.label).join('/')}).`)
    }
    if (text('team') && teamNames.length > 0 && !teamNames.some((n) => normalizeTeam(n) === normalizeTeam(text('team')))) {
      messages.push(`Team "${text('team')}" tidak terdaftar di menu Tim Audit.`)
    }
    if (text('startDate') && !startIso) messages.push('Format Start Date tidak dikenali (pakai dd/mm/yyyy hh:mm).')
    if (text('endDate') && !endIso) messages.push('Format End Date tidak dikenali (pakai dd/mm/yyyy hh:mm).')

    rows.push({
      rowNumber: r,
      input,
      display: {
        namaProyek: text('namaProyek'),
        residual: text('residual'),
        type: text('type'),
        team: text('team'),
        start: startIso ?? text('startDate'),
        end: endIso ?? text('endDate'),
      },
      errors: Array.from(new Set(messages)),
    })
  }
  if (rows.length === 0) throw new Error('Tidak ada baris data di berkas.')
  return rows
}
