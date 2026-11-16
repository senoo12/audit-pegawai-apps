import { useEffect, useState } from 'react'
import type {
  DocumentSource,
  ExcelCellModel,
  ExcelSheetModel,
  ExcelWorkbookModel,
} from '../../application/documents/DocumentService'
import { parseSpreadsheet } from '../../application/documents/DocumentService'
import './ExcelViewer.css'

interface ExcelViewerProps {
  source: DocumentSource
}

type ViewerStatus = 'loading' | 'ready' | 'error'

/**
 * Pratinjau .xlsx hanya-baca.
 *
 * Parsing dilakukan di application layer (parseSpreadsheet). Komponen ini
 * hanya merender model yang sudah siap, sehingga sumber ArrayBuffer bisa
 * diganti backend/Dataverse tanpa mengubah logika tampilan.
 */
export function ExcelViewer({ source }: ExcelViewerProps) {
  const [status, setStatus] = useState<ViewerStatus>('loading')
  const [error, setError] = useState<string | null>(null)
  const [workbook, setWorkbook] = useState<ExcelWorkbookModel | null>(null)
  const [activeSheetIndex, setActiveSheetIndex] = useState(0)

  useEffect(() => {
    let cancelled = false

    void (async () => {
      try {
        const parsed = await parseSpreadsheet(source)
        if (cancelled) return
        setWorkbook(parsed)
        setStatus('ready')
      } catch (err) {
        if (cancelled) return
        setError(
          err instanceof Error
            ? err.message
            : 'Spreadsheet tidak dapat dibaca. Pastikan berkas .xlsx valid.',
        )
        setStatus('error')
      }
    })()

    return () => {
      cancelled = true
    }
  }, [source])

  const activeSheet = workbook?.sheets[activeSheetIndex] ?? null
  const hasMultipleSheets = (workbook?.sheets.length ?? 0) > 1

  return (
    <section className="viewer-card" aria-label={`Pratinjau Excel ${source.fileName}`}>
      <header className="viewer-header">
        <div className="viewer-title">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
            width="20"
            height="20"
          >
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <line x1="9" y1="9" x2="15" y2="15" />
            <line x1="15" y1="9" x2="9" y2="15" />
          </svg>
          <span>{source.fileName}</span>
        </div>
        <div className="viewer-meta">
          <span className="viewer-kind">Excel · hanya baca</span>
          <span className="viewer-size">{formatSize(source.size)}</span>
        </div>
      </header>

      {error && (
        <div className="viewer-error" role="alert">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            width="18"
            height="18"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          {error}
        </div>
      )}

      {status === 'loading' && (
        <div className="viewer-loading" role="status">
          Memuat spreadsheet…
        </div>
      )}

      {workbook && (
        <>
          <div className="sheet-tabs" role="tablist" aria-label="Sheet dalam workbook">
            {workbook.sheets.map((sheet, index) => (
              <button
                key={`${sheet.name}-${index}`}
                type="button"
                role="tab"
                id={`sheet-tab-${index}`}
                aria-selected={index === activeSheetIndex}
                aria-controls="excel-sheet-panel"
                tabIndex={index === activeSheetIndex ? 0 : -1}
                className={`sheet-tab ${index === activeSheetIndex ? 'active' : ''}`}
                onClick={() => setActiveSheetIndex(index)}
              >
                {sheet.name}
              </button>
            ))}
          </div>

          <div
            id="excel-sheet-panel"
            role="tabpanel"
            aria-labelledby={`sheet-tab-${activeSheetIndex}`}
            className="excel-grid-wrapper"
          >
            {activeSheet ? (
              <SheetTable sheet={activeSheet} />
            ) : (
              <p className="viewer-empty">Sheet tidak ditemukan.</p>
            )}
          </div>

          {activeSheet?.truncated && (
            <p className="viewer-warning" role="note">
              Sheet berisi {activeSheet.totalRows} baris × {activeSheet.totalColumns} kolom.
              Hanya {Math.min(activeSheet.totalRows, 1000)} baris ×{' '}
              {Math.min(activeSheet.totalColumns, 100)} kolom pertama yang ditampilkan.
            </p>
          )}

          {!hasMultipleSheets && (
            <p className="viewer-note">
              Workbook ini hanya memiliki satu sheet.
            </p>
          )}
        </>
      )}

      <p className="viewer-note">
        Sel rumus menampilkan nilai hasil bila tersedia. Bila nilai belum tersimpan di
        berkas, teks rumus ditampilkan dengan label <strong>belum dihitung</strong> — viewer
        tidak mengevaluasi rumus.
      </p>
    </section>
  )
}

function SheetTable({ sheet }: { sheet: ExcelSheetModel }) {
  if (sheet.rows.length === 0) {
    return <p className="viewer-empty">Sheet ini kosong.</p>
  }

  const [headerRow, ...bodyRows] = sheet.rows

  return (
    <div
      className="excel-scroll-area"
      role="region"
      aria-label={`Sheet ${sheet.name}`}
      tabIndex={0}
    >
      <table className="excel-table" role="grid" aria-label={`Isi sheet ${sheet.name}`}>
        <colgroup>
          <col style={{ width: '48px' }} />
          {sheet.columnWidths.map((width, index) => (
            <col key={index} style={{ width: `${width}px` }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th className="row-header" scope="row">
              1
            </th>
            {headerRow.map((cell) => (
              <th
                key={cell.address}
                scope="col"
                className={cellClassName(cell, true)}
                style={{ textAlign: cell.align }}
                title={cell.formula ? `Rumus: =${cell.formula}` : undefined}
              >
                {renderCell(cell)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {bodyRows.map((row, rowIndex) => (
            <tr key={rowIndex + 2}>
              <th className="row-header" scope="row">
                {rowIndex + 2}
              </th>
              {row.map((cell) => (
                <td
                  key={cell.address}
                  className={cellClassName(cell, false)}
                  style={{ textAlign: cell.align }}
                  title={cell.formula ? `Rumus: =${cell.formula}` : undefined}
                >
                  {renderCell(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function renderCell(cell: ExcelCellModel) {
  if (cell.state === 'formula-pending') {
    return (
      <>
        <span className="cell-formula">{cell.text}</span>
        <span
          className="formula-badge"
          title="Nilai rumus tidak tersimpan di berkas; viewer tidak menghitung ulang."
        >
          belum dihitung
        </span>
      </>
    )
  }

  if (cell.state === 'empty') {
    return <span className="cell-empty">—</span>
  }

  return <span className="cell-value">{cell.text}</span>
}

function cellClassName(cell: ExcelCellModel, isHeader: boolean): string {
  const classes = ['excel-cell']
  if (isHeader) classes.push('header-cell')
  if (cell.bold) classes.push('cell-bold')
  if (cell.state === 'formula-pending') classes.push('formula-not-calculated')
  if (cell.state === 'empty') classes.push('empty')
  return classes.join(' ')
}

function formatSize(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`
}
