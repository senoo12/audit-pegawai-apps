/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import fs from 'fs'
import os from 'os'
import path from 'path'
import type { DocumentSource } from './DocumentService'
import { parseEditableWorkbook, saveEditedWorkbook, addRowToSheet } from './ExcelEditService'

async function createTestWorkbook(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Sheet1', { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.columns = [
    { header: 'Nama', key: 'nama', width: 20 },
    { header: 'Nilai', key: 'nilai', width: 15 },
  ]
  ws.addRow({ nama: 'A', nilai: 10 })
  ws.addRow({ nama: 'B', nilai: 20 })
  // Rumus
  const cell = ws.getCell('C2')
  cell.value = { formula: 'B2*2', result: 20 } as any
  ws.getRow(1).font = { bold: true }
  const buffer = await wb.xlsx.writeBuffer()
  return Buffer.from(buffer as ArrayBuffer)
}

function toSource(buffer: Buffer, name = 'test.xlsx'): DocumentSource {
  const ab = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer
  return { fileName: name, kind: 'xlsx', data: ab, size: buffer.byteLength }
}

describe('ExcelEditService save logic', () => {
  it('edit sel', async () => {
    const buf = await createTestWorkbook()
    const model = await parseEditableWorkbook(toSource(buf))
    // Edit sel A2 (row 2, index 1 in rows array, col 0)
    model.sheets[0].rows[1][0].displayValue = 'C'
    model.sheets[0].rows[1][0].edited = true

    const blob = await saveEditedWorkbook(model)
    const outBuf = Buffer.from(await blob.arrayBuffer())
    const tmp = path.join(os.tmpdir(), `excel-test-${Date.now()}.xlsx`)
    fs.writeFileSync(tmp, outBuf)

    const wb2 = new ExcelJS.Workbook()
    await wb2.xlsx.readFile(tmp)
    const ws = wb2.getWorksheet('Sheet1')!
    expect(ws.getCell('A2').value).toBe('C')
    fs.unlinkSync(tmp)
  })

  it('tambah baris', async () => {
    const buf = await createTestWorkbook()
    const model = await parseEditableWorkbook(toSource(buf))
    const newSheet = addRowToSheet(model.sheets[0])
    newSheet.rows[newSheet.rows.length - 1][0].displayValue = 'Baru'
    newSheet.rows[newSheet.rows.length - 1][0].edited = true
    model.sheets[0] = newSheet

    const blob = await saveEditedWorkbook(model)
    const outBuf = Buffer.from(await blob.arrayBuffer())
    const tmp = path.join(os.tmpdir(), `excel-test2-${Date.now()}.xlsx`)
    fs.writeFileSync(tmp, outBuf)

    const wb2 = new ExcelJS.Workbook()
    await wb2.xlsx.readFile(tmp)
    const ws = wb2.getWorksheet('Sheet1')!
    expect(ws.rowCount).toBeGreaterThanOrEqual(4)
    fs.unlinkSync(tmp)
  })

  it('rumus tetap utuh', async () => {
    const buf = await createTestWorkbook()
    const model = await parseEditableWorkbook(toSource(buf))
    // Edit sel lain, jangan sentuh rumus
    model.sheets[0].rows[1][0].displayValue = 'X'
    model.sheets[0].rows[1][0].edited = true

    const blob = await saveEditedWorkbook(model)
    const outBuf = Buffer.from(await blob.arrayBuffer())
    const tmp = path.join(os.tmpdir(), `excel-test3-${Date.now()}.xlsx`)
    fs.writeFileSync(tmp, outBuf)

    const wb2 = new ExcelJS.Workbook()
    await wb2.xlsx.readFile(tmp)
    const ws = wb2.getWorksheet('Sheet1')!
    const c2 = ws.getCell('C2')
    // Rumus harus tetap ada
    expect(c2.formula).toBe('B2*2')
    fs.unlinkSync(tmp)
  })
})
