import type { Workbook } from 'exceljs'
import type { DocumentSource } from '../DocumentService'
import { buildWorkbookSnapshot } from './excelImport'
import { applySnapshotToWorkbook, type SnapshotPatchStats } from './snapshotToPatch'
import type { UniverWorkbookSnapshot } from './snapshotTypes'
import { scanXlsxPackage, type XlsxPackageFeatures } from './xlsxPackageScan'

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export interface UniverXlsxSession {
  source: DocumentSource
  /** Workbook ExcelJS hasil load berkas asli; dipakai lagi saat ekspor. */
  workbook: Workbook
  /** Snapshot hasil impor (acuan diff; tidak berubah selama sesi). */
  baseline: UniverWorkbookSnapshot
  /** Snapshot awal untuk dirender Univer. */
  snapshot: UniverWorkbookSnapshot
  features: XlsxPackageFeatures
}

export interface UniverXlsxExport {
  blob: Blob
  stats: SnapshotPatchStats
}

let workbookCounter = 0

/**
 * Memuat berkas XLSX memakai ExcelJS lalu membangun snapshot Univer.
 * Semua proses lokal; tidak ada unggahan ke layanan mana pun.
 */
export async function openUniverXlsx(source: DocumentSource): Promise<UniverXlsxSession> {
  if (source.kind !== 'xlsx') {
    throw new Error('Bridge Univer hanya menerima berkas .xlsx.')
  }

  const ExcelJS = (await import('exceljs')).default
  const workbook = new ExcelJS.Workbook()

  try {
    await workbook.xlsx.load(source.data as Parameters<typeof workbook.xlsx.load>[0])
  } catch {
    throw new Error(
      'Berkas Excel tidak dapat dibaca. Pastikan berkas .xlsx valid dan tidak rusak.',
    )
  }

  if (workbook.worksheets.length === 0) {
    throw new Error('Workbook tidak memiliki sheet yang bisa dibuka.')
  }

  workbookCounter += 1
  const snapshot = buildWorkbookSnapshot(workbook, {
    id: `univer-trial-${workbookCounter}`,
    name: source.fileName.replace(/\.xlsx$/i, ''),
    locale: 'idID',
    appVersion: '1.4.0',
  })

  return {
    source,
    workbook,
    baseline: snapshot,
    snapshot: cloneSnapshot(snapshot),
    features: scanXlsxPackage(source.data),
  }
}

/**
 * Menerapkan snapshot hasil edit ke workbook asli lalu menulis blob XLSX.
 * Chart/shape/pivot/slicer tidak didukung ExcelJS dan akan hilang; fitur itu
 * sudah dilaporkan di `session.features` sebelum pengguna mengekspor.
 */
export async function exportUniverXlsx(
  session: UniverXlsxSession,
  snapshot: UniverWorkbookSnapshot,
): Promise<UniverXlsxExport> {
  const stats = applySnapshotToWorkbook(session.workbook, snapshot, session.baseline)
  const buffer = await session.workbook.xlsx.writeBuffer()
  const blob = new Blob([buffer as unknown as BlobPart], { type: XLSX_MIME })
  return { blob, stats }
}

export function cloneSnapshot(snapshot: UniverWorkbookSnapshot): UniverWorkbookSnapshot {
  return JSON.parse(JSON.stringify(snapshot)) as UniverWorkbookSnapshot
}

export function getUniverEditedFileName(originalName: string): string {
  return /\.xlsx$/i.test(originalName)
    ? originalName.replace(/\.xlsx$/i, '_edit.xlsx')
    : `${originalName}_edit.xlsx`
}
