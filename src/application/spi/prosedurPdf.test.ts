import { describe, expect, it } from 'vitest'
import { editorJsonKePdfBlob, namaBerkasPdf } from './prosedurPdf'

describe('prosedurPdf', () => {
  it('mengubah ekstensi .docx menjadi .pdf dengan benar', () => {
    expect(namaBerkasPdf('Prosedur Audit - TI.docx')).toBe('Prosedur Audit - TI.pdf')
    expect(namaBerkasPdf('Langkah Kerja')).toBe('Langkah Kerja.pdf')
  })

  it('menghasilkan berkas PDF 1.4 valid lengkap dengan teks, warna, ukuran font, daftar, dan tabel', async () => {
    const docJson = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1, textAlign: 'center' }, content: [{ type: 'text', text: 'Dokumen Prosedur Audit' }] },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Temuan Utama',
              marks: [
                { type: 'bold' },
                { type: 'underline' },
                { type: 'textStyle', attrs: { color: '#dc2626', fontSize: '16pt' } },
              ],
            },
          ],
        },
        {
          type: 'orderedList',
          content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Reviu kebijakan SOP' }] }] },
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Uji transaksi operasional' }] }] },
          ],
        },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Area' }] }] },
                { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Status' }] }] },
              ],
            },
            {
              type: 'tableRow',
              content: [
                { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Akses Sistem' }] }] },
                { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Memadai' }] }] },
              ],
            },
          ],
        },
      ],
    }

    const blob = editorJsonKePdfBlob(docJson)
    expect(blob.type).toBe('application/pdf')

    const text = Buffer.from(await blob.arrayBuffer()).toString('latin1')
    expect(text.startsWith('%PDF-1.4\n')).toBe(true)
    expect(text).toContain('%%EOF')
    expect(text).toContain('Dokumen')
    expect(text).toContain('Temuan')
    expect(text).toContain('/F2 16 Tf') // Bold 16pt
    expect(text).toContain('0.86 0.15 0.15 rg') // #dc2626
    expect(text).toContain('Akses')
    expect(text).toContain('Halaman 1 dari 1')
  })

  it('otomatis membuat multi-halaman ketika konten melebihi tinggi A4', async () => {
    const docJson = {
      type: 'doc',
      content: Array.from({ length: 50 }, (_, i) => ({
        type: 'paragraph',
        content: [{ type: 'text', text: `Paragraf prosedur nomor ${i + 1} untuk menguji perpindahan halaman otomatis.` }],
      })),
    }

    const blob = editorJsonKePdfBlob(docJson)
    const text = Buffer.from(await blob.arrayBuffer()).toString('latin1')
    expect(text).toContain('/Count 2')
    expect(text).toContain('Halaman 2 dari 2')
  })
})
