import { describe, it, expect } from 'vitest'
import { exportEditorToDocx } from './WordExportService'
import mammoth from 'mammoth'
import fs from 'fs'
import os from 'os'
import path from 'path'

describe('WordEditor roundtrip', () => {
  it('edit lalu ekspor lalu impor ulang menghasilkan teks yang sama, tabel tetap terbaca, placeholder {nama} tidak rusak', async () => {
    const editorJson = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Nama: {nama}' }]
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Email: {email}' }]
        },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Tahun' }] }] },
                { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Keterangan' }] }] }
              ]
            },
            {
              type: 'tableRow',
              content: [
                { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '2024' }] }] },
                { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Test' }] }] }
              ]
            }
          ]
        }
      ]
    }
    
    const blob = await exportEditorToDocx(editorJson)
    const buffer = Buffer.from(await blob.arrayBuffer())
    const tmpFile = path.join(os.tmpdir(), `test-${Date.now()}.docx`)
    fs.writeFileSync(tmpFile, buffer)
    
    const reimported = await mammoth.convertToHtml({ path: tmpFile })
    const html = reimported.value
    
    expect(html).toContain('{nama}')
    expect(html).toContain('{email}')
    expect(html).toContain('<table')
    expect(html).toContain('Tahun')
    expect(html).toContain('2024')
    
    fs.unlinkSync(tmpFile)
  })
})
