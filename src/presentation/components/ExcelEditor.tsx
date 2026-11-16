/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState, useCallback, useMemo, useEffect } from 'react'
import { DataGrid } from 'react-data-grid'
import type { Column } from 'react-data-grid'
import 'react-data-grid/lib/styles.css'
import type { DocumentSource } from '../../application/documents/DocumentService'
import {
  parseEditableWorkbook,
  saveEditedWorkbook,
  addRowToSheet,
  deleteLastRowFromSheet,
  type EditableWorkbook,
  type EditableSheet,
} from '../../application/documents/ExcelEditService'
import { downloadBlob } from '../../application/documents/WordExportService'
import './ExcelEditor.css'

interface ExcelEditorProps {
  source: DocumentSource
  onDirtyChange: (dirty: boolean) => void
}

export function ExcelEditor({ source, onDirtyChange }: ExcelEditorProps) {
  const [workbook, setWorkbook] = useState<EditableWorkbook | null>(null)
  const [activeSheet, setActiveSheet] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [history, setHistory] = useState<EditableWorkbook[]>([])
  const [historyIndex, setHistoryIndex] = useState(-1)

  useEffect(() => {
    let cancelled = false
    parseEditableWorkbook(source)
      .then((wb) => {
        if (cancelled) return
        setWorkbook(wb)
        setHistory([wb])
        setHistoryIndex(0)
        setLoading(false)
      })
      .catch((e) => {
        if (cancelled) return
        setError(e instanceof Error ? e.message : 'Gagal memuat workbook')
        setLoading(false)
      })
    return () => { cancelled = true }
  }, [source])

  const pushHistory = useCallback((newWb: EditableWorkbook) => {
    setWorkbook(newWb)
    setHistory((prev) => {
      const trimmed = prev.slice(0, historyIndex + 1)
      return [...trimmed, newWb].slice(-50) // keep last 50 states
    })
    setHistoryIndex((prev) => Math.min(prev + 1, 49))
    onDirtyChange(true)
  }, [historyIndex, onDirtyChange])

  const undo = useCallback(() => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1
      setHistoryIndex(newIndex)
      setWorkbook(history[newIndex])
      onDirtyChange(newIndex > 0)
    }
  }, [history, historyIndex, onDirtyChange])

  const redo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      const newIndex = historyIndex + 1
      setHistoryIndex(newIndex)
      setWorkbook(history[newIndex])
      onDirtyChange(true)
    }
  }, [history, historyIndex, onDirtyChange])

  const sheet = workbook?.sheets[activeSheet]

  const columns: Column<any>[] = useMemo(() => {
    if (!sheet) return []
    const cols: Column<any>[] = []
    for (let c = 0; c < sheet.colCount; c++) {
      cols.push({
        key: `c${c}`,
        name: String.fromCharCode(65 + (c % 26)) + (c >= 26 ? Math.floor(c / 26) : ''),
        editable: true,
        resizable: true,
        width: sheet.columnWidths[c] || 100,
        renderEditCell: ({ row, column, onRowChange }) => {
          const cellData = row._cells[column.key.replace('c', '')]
          return (
            <input
              autoFocus
              className="rdg-text-editor"
              defaultValue={cellData?.displayValue ?? ''}
              onChange={(e) => {
                const idx = parseInt(column.key.replace('c', ''))
                const newCells = [...row._cells]
                newCells[idx] = { ...newCells[idx], displayValue: e.target.value, edited: true }
                onRowChange({ ...row, _cells: newCells, [column.key]: e.target.value })
              }}
              onBlur={(e) => {
                const idx = parseInt(column.key.replace('c', ''))
                const newCells = [...row._cells]
                newCells[idx] = { ...newCells[idx], displayValue: e.target.value, edited: true }
                onRowChange({ ...row, _cells: newCells, [column.key]: e.target.value }, true)
              }}
            />
          )
        },
      })
    }
    return cols
  }, [sheet])

  const rows = useMemo(() => {
    if (!sheet) return []
    return sheet.rows.map((rowCells, ri) => {
      const row: any = { id: ri, _cells: rowCells }
      rowCells.forEach((cell, ci) => {
        row[`c${ci}`] = cell.displayValue
      })
      return row
    })
  }, [sheet])

  const handleRowsChange = useCallback((newRows: any[], { indexes }: any) => {
    if (!workbook || !sheet) return
    const newSheet: EditableSheet = { ...sheet, rows: [...sheet.rows] }
    for (const idx of indexes) {
      const row = newRows[idx]
      if (row && row._cells) {
        newSheet.rows[idx] = row._cells
      }
    }
    const newWb = { ...workbook, sheets: workbook.sheets.map((s, i) => i === activeSheet ? newSheet : s) }
    pushHistory(newWb)
  }, [workbook, sheet, activeSheet, pushHistory])

  const addRow = () => {
    if (!workbook || !sheet) return
    const newSheet = addRowToSheet(sheet)
    const newWb = { ...workbook, sheets: workbook.sheets.map((s, i) => i === activeSheet ? newSheet : s) }
    pushHistory(newWb)
  }

  const deleteRow = () => {
    if (!workbook || !sheet) return
    const newSheet = deleteLastRowFromSheet(sheet)
    const newWb = { ...workbook, sheets: workbook.sheets.map((s, i) => i === activeSheet ? newSheet : s) }
    pushHistory(newWb)
  }

  const saveFile = async () => {
    if (!workbook) return
    try {
      const blob = await saveEditedWorkbook(workbook)
      const name = workbook.fileName.replace(/\.xlsx$/i, '_edit.xlsx')
      downloadBlob(blob, name)
      onDirtyChange(false)
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Gagal menyimpan')
    }
  }

  const downloadOriginal = () => {
    const blob = new Blob([source.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    downloadBlob(blob, source.fileName)
  }

  if (loading) return <div className="editor-loading">Memuat workbook...</div>
  if (error) return <div className="alert alert-error">{error}</div>
  if (!workbook || !sheet) return <div className="alert alert-error">Workbook kosong</div>

  return (
    <div className="excel-editor">
      <div className="excel-toolbar">
        <div className="toolbar-group">
          <button type="button" className="btn btn-ghost" onClick={undo} disabled={historyIndex <= 0}>Undo</button>
          <button type="button" className="btn btn-ghost" onClick={redo} disabled={historyIndex >= history.length - 1}>Redo</button>
        </div>
        <div className="toolbar-group">
          <button type="button" className="btn btn-ghost" onClick={addRow}>+ Baris</button>
          <button type="button" className="btn btn-ghost" onClick={deleteRow}>- Baris</button>
        </div>
        <div className="toolbar-group">
          <button type="button" className="btn btn-ghost" onClick={downloadOriginal}>Unduh file asli</button>
          <button type="button" className="btn btn-primary" onClick={saveFile}>Simpan perubahan</button>
        </div>
      </div>

      {workbook.sheets.length > 1 && (
        <div className="sheet-tabs">
          {workbook.sheets.map((s, i) => (
            <button
              key={i}
              type="button"
              className={`sheet-tab ${i === activeSheet ? 'active' : ''}`}
              onClick={() => setActiveSheet(i)}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}

      <div className="excel-grid-container">
        <DataGrid
          columns={columns}
          rows={rows}
          onRowsChange={handleRowsChange}
          className="rdg-light"
          style={{ height: 500 }}
        />
      </div>
      <p className="editor-note">
        Rumus tetap tersimpan sebagai rumus. Saat sel diedit, tampilkan teks rumusnya (awalan =).
        Nilai hasil rumus dihitung ulang saat file dibuka di Excel.
      </p>
    </div>
  )
}
