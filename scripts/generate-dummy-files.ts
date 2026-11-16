/**
 * Membuat berkas dummy untuk uji coba embed dokumen Office.
 *
 * Jalankan: npm run generate:dummy
 *
 * Alasan pemilihan library:
 * - `docx` dipakai untuk MENULIS template dari nol (kop, tabel, styling).
 *   Docxtemplater tidak bisa membuat DOCX dari nol; ia membutuhkan template.
 * - `docxtemplater` + `pizzip` dipakai untuk MENGISI template, sehingga
 *   placeholder `{...}` dan loop `{#riwayat}...{/riwayat}` benar-benar diuji
 *   dengan mesin yang sama seperti pemakaian nyata.
 * - `exceljs` dipakai untuk XLSX (paket `xlsx` lama tidak dipakai).
 *
 * Skrip ini juga membuka ulang hasil dan memverifikasinya secara terprogram.
 */

import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TabStopType,
  TextRun,
  UnderlineType,
  VerticalAlign,
  WidthType,
} from 'docx'
import Docxtemplater from 'docxtemplater'
import ExcelJS from 'exceljs'
import PizZip from 'pizzip'

const execFileAsync = promisify(execFile)

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(SCRIPT_DIR, '..')
const OUT_DIR = path.join(ROOT_DIR, 'dummy-files')

const TEMPLATE_PATH = path.join(OUT_DIR, 'surat_keterangan_template.docx')
const FILLED_PATH = path.join(OUT_DIR, 'surat_contoh_terisi.docx')
const WORKBOOK_PATH = path.join(OUT_DIR, 'data_pegawai_dummy.xlsx')

const FONT = 'Arial'
const EMAIL_SUFFIX = /@example\.com$/i

interface Pegawai {
  nama: string
  email: string
  unit: string
  jabatan: string
  status: 'Aktif' | 'Nonaktif'
}

// Data fiktif. Tidak ada data pribadi asli dan semua email memakai @example.com.
const PEGAWAI: Pegawai[] = [
  { nama: 'Andi Pratama', email: 'andi.pratama@example.com', unit: 'Teknologi Informasi', jabatan: 'Analis Sistem', status: 'Aktif' },
  { nama: 'Budi Santoso', email: 'budi.santoso@example.com', unit: 'Keuangan', jabatan: 'Staf Akuntansi', status: 'Aktif' },
  { nama: 'Citra Lestari', email: 'citra.lestari@example.com', unit: 'Sumber Daya Manusia', jabatan: 'Staf Rekrutmen', status: 'Aktif' },
  { nama: 'Dewi Anggraini', email: 'dewi.anggraini@example.com', unit: 'Teknologi Informasi', jabatan: 'Pengembang Aplikasi', status: 'Aktif' },
  { nama: 'Eko Nugroho', email: 'eko.nugroho@example.com', unit: 'Umum', jabatan: 'Staf Tata Usaha', status: 'Nonaktif' },
  { nama: 'Fajar Ramadhan', email: 'fajar.ramadhan@example.com', unit: 'Keuangan', jabatan: 'Bendahara', status: 'Aktif' },
  { nama: 'Gita Permata', email: 'gita.permata@example.com', unit: 'Teknologi Informasi', jabatan: 'Admin Jaringan', status: 'Aktif' },
  { nama: 'Hadi Susanto', email: 'hadi.susanto@example.com', unit: 'Umum', jabatan: 'Petugas Keamanan', status: 'Aktif' },
  { nama: 'Indah Puspita', email: 'indah.puspita@example.com', unit: 'Sumber Daya Manusia', jabatan: 'Staf Pelatihan', status: 'Aktif' },
  { nama: 'Joko Prasetyo', email: 'joko.prasetyo@example.com', unit: 'Keuangan', jabatan: 'Staf Anggaran', status: 'Nonaktif' },
]

const CONTOH = PEGAWAI[0]
const TANGGAL_CONTOH = '4 November 2026'

const RIWAYAT_CONTOH = [
  { tahun: '2022', keterangan: 'Staf Administrasi' },
  { tahun: '2024', keterangan: 'Analis Sistem' },
  { tahun: '2026', keterangan: 'Koordinator Tim Aplikasi' },
]

interface CheckResult {
  name: string
  status: 'PASS' | 'FAIL' | 'SKIP'
  detail: string
}

const checks: CheckResult[] = []
let failureCount = 0

function pass(name: string, detail = '') {
  checks.push({ name, status: 'PASS', detail })
}

function fail(name: string, detail = '') {
  checks.push({ name, status: 'FAIL', detail })
  failureCount += 1
}

function skip(name: string, detail = '') {
  checks.push({ name, status: 'SKIP', detail })
}

function check(name: string, ok: boolean, detail = '') {
  if (ok) pass(name, detail)
  else fail(name, detail)
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10)),
    )
}

function getDocxXml(buffer: Buffer): string {
  const zip = new PizZip(buffer)
  const file = zip.file('word/document.xml')
  if (!file) throw new Error('word/document.xml tidak ditemukan di file DOCX.')
  return file.asText()
}

function getDocxText(buffer: Buffer): string {
  const xml = getDocxXml(buffer)
  const withBreaks = xml
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<w:br\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<\/w:tr>/g, '\n')
    .replace(/<\/w:tc>/g, ' | ')
    .replace(/<[^>]+>/g, '')
  return decodeXmlEntities(withBreaks)
}

function bodyParagraph(text: string): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 320, after: 100 },
    children: [new TextRun({ text })],
  })
}

function identityLine(label: string, value: string): Paragraph {
  return new Paragraph({
    spacing: { after: 40 },
    tabStops: [{ type: TabStopType.LEFT, position: 1700 }],
    children: [
      new TextRun({ text: label, bold: true }),
      new TextRun({ text: `\t: ${value}` }),
    ],
  })
}

function headerCell(text: string, width: number): TableCell {
  return new TableCell({
    width: { size: width, type: WidthType.PERCENTAGE },
    verticalAlign: VerticalAlign.CENTER,
    shading: { type: ShadingType.CLEAR, fill: 'D9E2F3' },
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 0 },
        children: [new TextRun({ text, bold: true, size: 20 })],
      }),
    ],
  })
}

function dataCell(text: string, width: number): TableCell {
  return new TableCell({
    width: { size: width, type: WidthType.PERCENTAGE },
    verticalAlign: VerticalAlign.CENTER,
    children: [
      new Paragraph({
        spacing: { after: 0 },
        children: [new TextRun({ text, size: 20 })],
      }),
    ],
  })
}

function buildTemplateDocument(): Document {
  return new Document({
    creator: 'Skrip dummy Pegawai CRUD',
    title: 'Surat Keterangan Pegawai (template)',
    description: 'Template dummy dengan placeholder docxtemplater.',
    styles: {
      default: {
        document: {
          run: { font: FONT, size: 22 },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, // A4
            margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
          },
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 0 },
            children: [new TextRun({ text: 'PEMERINTAH KOTA CONTOH', bold: true, size: 32 })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 0 },
            children: [
              new TextRun({
                text: 'DINAS PENDIDIKAN DAN KEBUDAYAAN',
                bold: true,
                size: 26,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 240 },
            border: {
              bottom: { style: BorderStyle.SINGLE, size: 12, color: '000000', space: 6 },
            },
            children: [
              new TextRun({
                text: 'Jalan Pendidikan No. 10, Kota Contoh 12345 · (0123) 456789',
                size: 18,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 160, after: 40 },
            children: [
              new TextRun({
                text: 'SURAT KETERANGAN PEGAWAI',
                bold: true,
                size: 28,
                underline: { type: UnderlineType.SINGLE },
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 240 },
            children: [new TextRun({ text: 'Nomor: 800/SK-DUMMY/2026', size: 20 })],
          }),

          bodyParagraph('Yang bertanda tangan di bawah ini menerangkan bahwa:'),
          identityLine('Nama', '{nama}'),
          identityLine('Email', '{email}'),
          identityLine('Unit', '{unit}'),
          identityLine('Jabatan', '{jabatan}'),
          bodyParagraph(
            'Benar yang bersangkutan adalah pegawai pada instansi ini dan telah terdaftar dalam administrasi kepegawaian per tanggal {tanggal}.',
          ),

          new Paragraph({
            spacing: { before: 120, after: 80 },
            children: [new TextRun({ text: 'Riwayat Jabatan', bold: true, size: 22 })],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            margins: { top: 60, bottom: 60, left: 100, right: 100 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: '7F7F7F' },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: '7F7F7F' },
              left: { style: BorderStyle.SINGLE, size: 4, color: '7F7F7F' },
              right: { style: BorderStyle.SINGLE, size: 4, color: '7F7F7F' },
              insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: '7F7F7F' },
              insideVertical: { style: BorderStyle.SINGLE, size: 4, color: '7F7F7F' },
            },
            rows: [
              new TableRow({
                tableHeader: true,
                children: [headerCell('Tahun', 25), headerCell('Keterangan', 75)],
              }),
              new TableRow({
                children: [
                  dataCell('{#riwayat}{tahun}', 25),
                  dataCell('{keterangan}{/riwayat}', 75),
                ],
              }),
            ],
          }),

          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: { before: 200, line: 320, after: 100 },
            children: [
              new TextRun({
                text: 'Demikian surat keterangan ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana mestinya.',
              }),
            ],
          }),

          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 240, after: 0 },
            children: [new TextRun({ text: 'Kota Contoh, {tanggal}' })],
          }),
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { after: 0 },
            children: [
              new TextRun({ text: 'Kepala Dinas Pendidikan dan Kebudayaan', bold: true }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 480, after: 0 },
            children: [
              new TextRun({
                text: 'Dr. Contoh Wijaya, M.Pd.',
                bold: true,
                underline: { type: UnderlineType.SINGLE },
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { after: 0 },
            children: [new TextRun({ text: 'NIP 19800101 200501 1 001', size: 20 })],
          }),
        ],
      },
    ],
  })
}

function renderTemplate(templateBuffer: Buffer): Buffer {
  const zip = new PizZip(templateBuffer)
  const doc = new Docxtemplater(zip, { paragraphLoop: true, linebreaks: true })
  doc.render({
    nama: CONTOH.nama,
    email: CONTOH.email,
    unit: CONTOH.unit,
    jabatan: CONTOH.jabatan,
    tanggal: TANGGAL_CONTOH,
    riwayat: RIWAYAT_CONTOH,
  })
  return doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' })
}

function styleHeaderRow(row: ExcelJS.Row) {
  row.height = 24
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E79' } }
    cell.alignment = { horizontal: 'center', vertical: 'middle' }
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FFBFBFBF' } },
    }
  })
}

function styleDataCell(cell: ExcelJS.Cell) {
  cell.alignment = { vertical: 'middle', wrapText: true }
  cell.border = {
    bottom: { style: 'hair', color: { argb: 'FFD9D9D9' } },
  }
}

function buildWorkbook(): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Skrip dummy Pegawai CRUD'
  workbook.created = new Date('2026-11-04T00:00:00Z')
  // Paksa Excel menghitung ulang saat file dibuka.
  workbook.calcProperties.fullCalcOnLoad = true

  const pegawai = workbook.addWorksheet('Pegawai', {
    views: [{ state: 'frozen', ySplit: 1 }],
  })
  pegawai.columns = [
    { header: 'Nama', key: 'nama', width: 24 },
    { header: 'Email', key: 'email', width: 34 },
    { header: 'Unit', key: 'unit', width: 24 },
    { header: 'Jabatan', key: 'jabatan', width: 26 },
    { header: 'Status', key: 'status', width: 12 },
  ]

  for (const item of PEGAWAI) {
    const row = pegawai.addRow(item)
    row.eachCell(styleDataCell)
    row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' }
  }

  styleHeaderRow(pegawai.getRow(1))
  pegawai.autoFilter = { from: 'A1', to: 'E11' }
  pegawai.pageSetup = {
    paperSize: 9, // A4
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
  }

  // Ringkasan dihitung dari data, lalu COUNTIF ditulis sebagai rumus.
  const unitCounts = new Map<string, number>()
  for (const item of PEGAWAI) {
    unitCounts.set(item.unit, (unitCounts.get(item.unit) ?? 0) + 1)
  }
  const units = [...unitCounts.keys()].sort((a, b) => a.localeCompare(b, 'id'))

  const ringkasan = workbook.addWorksheet('Ringkasan', {
    views: [{ state: 'frozen', ySplit: 2 }],
  })
  ringkasan.getColumn(1).width = 30
  ringkasan.getColumn(2).width = 18
  ringkasan.pageSetup = {
    paperSize: 9, // A4
    orientation: 'portrait',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 1,
    horizontalCentered: true,
    margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.2, footer: 0.2 },
  }

  ringkasan.mergeCells('A1:B1')
  ringkasan.getCell('A1').value = 'Ringkasan Jumlah Pegawai per Unit'
  ringkasan.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FF1F4E79' } }
  ringkasan.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' }
  ringkasan.getCell('A1').fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFDDEBF7' },
  }
  ringkasan.getRow(1).height = 28

  ringkasan.getCell('A2').value = 'Unit'
  ringkasan.getCell('B2').value = 'Jumlah Pegawai'
  styleHeaderRow(ringkasan.getRow(2))

  units.forEach((unit, index) => {
    const rowNumber = 3 + index
    const count = unitCounts.get(unit) ?? 0
    const row = ringkasan.getRow(rowNumber)
    row.getCell(1).value = unit
    row.getCell(2).value = {
      formula: `COUNTIF(Pegawai!$C$2:$C$11,A${rowNumber})`,
      result: count,
    }
    row.getCell(2).numFmt = '0'
    row.eachCell(styleDataCell)
    row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' }
  })

  const totalRow = 3 + units.length
  ringkasan.getCell(`A${totalRow}`).value = 'Total'
  ringkasan.getCell(`B${totalRow}`).value = {
    formula: `SUM(B3:B${totalRow - 1})`,
    result: PEGAWAI.length,
  }
  ringkasan.getCell(`B${totalRow}`).numFmt = '0'
  ringkasan.getRow(totalRow).eachCell((cell) => {
    cell.font = { bold: true }
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF7F7F7F' } },
    }
    cell.alignment = { vertical: 'middle' }
  })
  ringkasan.getCell(`B${totalRow}`).alignment = {
    horizontal: 'center',
    vertical: 'middle',
  }

  return workbook
}

function formulaValue(
  value: ExcelJS.CellValue,
): { formula: string; result: unknown } | null {
  if (typeof value !== 'object' || value === null || value instanceof Date) return null
  if (!('formula' in value)) return null
  const formula = (value as { formula?: unknown }).formula
  if (typeof formula !== 'string') return null
  const result = (value as { result?: unknown }).result
  return { formula, result }
}

function autoFilterText(value: unknown): string {
  if (typeof value === 'string') return value
  if (value !== null && typeof value === 'object' && 'from' in value && 'to' in value) {
    return `${String(value.from)}:${String(value.to)}`
  }
  return ''
}

function frozenRowCount(sheet: ExcelJS.Worksheet): number {
  const view = sheet.views?.[0]
  if (!view || view.state !== 'frozen') return 0
  const ySplit = (view as { ySplit?: unknown }).ySplit
  return typeof ySplit === 'number' ? ySplit : 0
}

function columnText(sheet: ExcelJS.Worksheet, column: number, row: number): string {
  const value = sheet.getRow(row).getCell(column).value
  return typeof value === 'string' ? value : String(value ?? '')
}

async function verifyDocx(templateBuffer: Buffer, filledBuffer: Buffer) {
  const templateText = getDocxText(templateBuffer)
  const filledText = getDocxText(filledBuffer)
  const templateXml = getDocxXml(templateBuffer)
  const filledXml = getDocxXml(filledBuffer)

  for (const tag of ['{nama}', '{email}', '{unit}', '{jabatan}', '{tanggal}']) {
    check(`Template memuat placeholder ${tag}`, templateText.includes(tag))
  }
  check('Template memuat loop {#riwayat}', templateText.includes('{#riwayat}'))
  check('Template memuat penutup {/riwayat}', templateText.includes('{/riwayat}'))
  check('Template memiliki tabel', templateXml.includes('<w:tbl>'))

  check(
    'Hasil terisi tidak menyisakan tanda kurung kurawal',
    !/[{}]/.test(filledText),
    `Ditemukan: ${(filledText.match(/[{}]/g) ?? []).join('') || 'tidak ada'}`,
  )
  check('Nama contoh tergantikan', filledText.includes(CONTOH.nama))
  check('Email contoh tergantikan', filledText.includes(CONTOH.email))
  check('Unit contoh tergantikan', filledText.includes(CONTOH.unit))
  check('Jabatan contoh tergantikan', filledText.includes(CONTOH.jabatan))
  check('Tanggal contoh tergantikan', filledText.includes(TANGGAL_CONTOH))
  check('Tabel hasil tetap ada', filledXml.includes('<w:tbl>'))

  for (const item of RIWAYAT_CONTOH) {
    check(
      `Baris riwayat ${item.tahun} tergantikan`,
      filledText.includes(item.tahun) && filledText.includes(item.keterangan),
    )
  }

  await verifyPageCount(FILLED_PATH)
}

async function verifyWorkbook(buffer: Buffer) {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(buffer)

  const names = workbook.worksheets.map((sheet) => sheet.name)
  check(
    'Workbook memiliki sheet Pegawai dan Ringkasan',
    names.length === 2 && names[0] === 'Pegawai' && names[1] === 'Ringkasan',
    names.join(', '),
  )

  const pegawai = workbook.getWorksheet('Pegawai')
  const ringkasan = workbook.getWorksheet('Ringkasan')
  if (!pegawai || !ringkasan) {
    fail('Sheet Pegawai/Ringkasan dapat dibaca')
    return
  }

  check('Sheet Pegawai berisi 10 baris data', pegawai.actualRowCount === 11, `${pegawai.actualRowCount - 1} baris`)
  check(
    'Header Pegawai benar',
    ['Nama', 'Email', 'Unit', 'Jabatan', 'Status'].every(
      (label, index) => columnText(pegawai, index + 1, 1) === label,
    ),
  )

  const emails: string[] = []
  for (let rowNumber = 2; rowNumber <= 11; rowNumber += 1) {
    emails.push(columnText(pegawai, 2, rowNumber))
  }
  check(
    'Semua email berakhiran @example.com',
    emails.every((email) => EMAIL_SUFFIX.test(email)),
  )
  check(
    'Tidak ada email duplikat',
    new Set(emails).size === emails.length,
    `${emails.length} email`,
  )

  check(
    'Header Pegawai tebal',
    [1, 2, 3, 4, 5].every((column) => pegawai.getRow(1).getCell(column).font?.bold === true),
  )
  check(
    'Filter aktif di Pegawai A1:E11',
    autoFilterText(pegawai.autoFilter).includes('A1:E11'),
    autoFilterText(pegawai.autoFilter),
  )
  check('Baris pertama Pegawai dibekukan', frozenRowCount(pegawai) === 1)
  check(
    'Lebar kolom Pegawai diatur',
    [1, 2, 3, 4, 5].every((column) => {
      const width = pegawai.getColumn(column).width
      return typeof width === 'number' && width >= 10
    }),
  )

  const unitCounts = new Map<string, number>()
  for (const item of PEGAWAI) {
    unitCounts.set(item.unit, (unitCounts.get(item.unit) ?? 0) + 1)
  }
  const units = [...unitCounts.keys()].sort((a, b) => a.localeCompare(b, 'id'))

  check('Judul Ringkasan tebal', ringkasan.getCell('A1').font?.bold === true)
  check(
    'Header Ringkasan tebal',
    ringkasan.getCell('A2').font?.bold === true &&
      ringkasan.getCell('B2').font?.bold === true,
  )

  let allFormulasValid = true
  let cachedResultsValid = true
  units.forEach((unit, index) => {
    const rowNumber = 3 + index
    const cell = ringkasan.getCell(`B${rowNumber}`)
    const value = formulaValue(cell.value)
    const expected = unitCounts.get(unit) ?? 0
    const formulaOk =
      value?.formula === `COUNTIF(Pegawai!$C$2:$C$11,A${rowNumber})` &&
      columnText(ringkasan, 1, rowNumber) === unit
    if (!formulaOk) {
      allFormulasValid = false
      fail(
        `Rumus COUNTIF baris ${rowNumber}`,
        value?.formula ?? 'tidak ada rumus',
      )
    }
    if (value?.result !== expected) {
      cachedResultsValid = false
      fail(
        `Nilai COUNTIF ${unit}`,
        `hasil tersimpan ${String(value?.result)}, seharusnya ${expected}`,
      )
    }
  })
  if (allFormulasValid) pass('Rumus COUNTIF tiap unit sesuai')
  if (cachedResultsValid) pass('Nilai COUNTIF tiap unit sesuai data')

  const totalRow = 3 + units.length
  const totalValue = formulaValue(ringkasan.getCell(`B${totalRow}`).value)
  check(
    'Rumus total memakai SUM seluruh unit',
    totalValue?.formula === `SUM(B3:B${totalRow - 1})`,
    totalValue?.formula ?? 'tidak ada rumus',
  )
  check(
    'Nilai total pegawai terhitung 10',
    totalValue?.result === PEGAWAI.length,
    `hasil tersimpan ${String(totalValue?.result)}`,
  )
}

async function commandExists(command: string): Promise<boolean> {
  try {
    await execFileAsync('which', [command])
    return true
  } catch {
    return false
  }
}

async function verifyPageCount(docxPath: string) {
  if (!(await commandExists('soffice')) || !(await commandExists('pdfinfo'))) {
    skip(
      'Surat contoh terisi 1 halaman',
      'LibreOffice/pdfinfo tidak tersedia; halaman tidak diperiksa',
    )
    return
  }

  const tempDir = await mkdtemp(path.join(tmpdir(), 'dummy-docx-'))
  try {
    await execFileAsync('soffice', [
      '--headless',
      '--norestore',
      `-env:UserInstallation=file://${path.join(tempDir, 'profile')}`,
      '--convert-to',
      'pdf',
      '--outdir',
      tempDir,
      docxPath,
    ])
    const pdfPath = path.join(tempDir, `${path.basename(docxPath, '.docx')}.pdf`)
    const { stdout } = await execFileAsync('pdfinfo', [pdfPath])
    const match = /^Pages:\s+(\d+)$/m.exec(stdout)
    if (!match) {
      skip('Surat contoh terisi 1 halaman', 'Jumlah halaman tidak terbaca dari PDF')
      return
    }
    check('Surat contoh terisi 1 halaman', Number(match[1]) === 1, `${match[1]} halaman`)
  } catch (error) {
    const message = error instanceof Error ? error.message.split('\n')[0] : 'tidak diketahui'
    skip('Surat contoh terisi 1 halaman', `Konversi LibreOffice gagal: ${message}`)
  } finally {
    await rm(tempDir, { recursive: true, force: true })
  }
}

async function fileSize(filePath: string): Promise<string> {
  const info = await stat(filePath)
  return `${(info.size / 1024).toFixed(1)} KB`
}

function printReport() {
  const labelWidth = Math.max(...checks.map((item) => item.name.length))
  console.log('\nHasil verifikasi:')
  for (const item of checks) {
    const label = item.name.padEnd(labelWidth)
    const detail = item.detail ? ` — ${item.detail}` : ''
    console.log(`  [${item.status}] ${label}${detail}`)
  }
  console.log(
    `\n${checks.filter((item) => item.status === 'PASS').length} lolos, ` +
      `${failureCount} gagal, ` +
      `${checks.filter((item) => item.status === 'SKIP').length} dilewati.`,
  )
  if (failureCount > 0) {
    console.error('Verifikasi GAGAL.')
    process.exitCode = 1
  }
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true })

  const templateBuffer = await Packer.toBuffer(buildTemplateDocument())
  await writeFile(TEMPLATE_PATH, templateBuffer)

  const filledBuffer = renderTemplate(await readFile(TEMPLATE_PATH))
  await writeFile(FILLED_PATH, filledBuffer)

  const workbook = buildWorkbook()
  await workbook.xlsx.writeFile(WORKBOOK_PATH)

  console.log('Berkas dummy dibuat:')
  for (const filePath of [TEMPLATE_PATH, FILLED_PATH, WORKBOOK_PATH]) {
    console.log(`  - ${path.relative(ROOT_DIR, filePath)} (${await fileSize(filePath)})`)
  }

  await verifyDocx(templateBuffer, await readFile(FILLED_PATH))
  await verifyWorkbook(await readFile(WORKBOOK_PATH))
  printReport()
}

main().catch((error: unknown) => {
  console.error('Gagal membuat berkas dummy:', error)
  process.exitCode = 1
})
