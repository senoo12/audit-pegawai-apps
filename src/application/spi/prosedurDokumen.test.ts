import { describe, expect, it } from 'vitest'
import mammoth from 'mammoth'
import PizZip from 'pizzip'
import {
  cssColorKeHexDocx,
  cssFontSizeKeHalfPt,
  editorJsonKeDocxBlob,
  kunciDokumenProsedur,
  kunciDokumenTindakLanjut,
  namaBerkasProsedur,
  namaBerkasTindakLanjut,
  penugasanIdDariNamaDokumen,
  ringkasanTeksDariEditorJson,
  teksBiasaKeHtml,
  templateHtmlProsedur,
  templateHtmlTindakLanjut,
} from './prosedurDokumen'
import { JENIS_ADVISORY, JENIS_ASSURANCE, JENIS_INVESTIGATIF } from './penugasanDetailTabs'

describe('prosedurDokumen helpers', () => {
  it('membentuk kunci dokumen dan mem-parsing penugasanId secara konsisten', () => {
    const kunci = kunciDokumenProsedur('pen-123')
    expect(kunci).toBe('PROSEDUR:pen-123')
    expect(penugasanIdDariNamaDokumen(kunci)).toBe('pen-123')
    expect(penugasanIdDariNamaDokumen('LAIN:pen-123')).toBeNull()
    expect(penugasanIdDariNamaDokumen(null)).toBeNull()
  })

  it('membentuk nama berkas .docx yang aman dan tidak melebihi 100 karakter', () => {
    expect(namaBerkasProsedur(JENIS_ASSURANCE, 'Audit TI: 2026 / Q1')).toBe('Prosedur Audit - Audit TI 2026 Q1.docx')
    expect(namaBerkasProsedur(JENIS_ADVISORY, 'Pendampingan Bisnis')).toBe('Langkah Kerja - Pendampingan Bisnis.docx')
    const panjang = namaBerkasProsedur(JENIS_INVESTIGATIF, 'A'.repeat(150))
    expect(panjang.endsWith('.docx')).toBe(true)
    expect(panjang.length).toBeLessThanOrEqual(100)
  })

  it('mengonversi warna CSS dan ukuran font ke format OOXML dengan benar', () => {
    expect(cssColorKeHexDocx('#dc2626')).toBe('DC2626')
    expect(cssColorKeHexDocx('#f0a')).toBe('FF00AA')
    expect(cssColorKeHexDocx('rgb(3, 105, 161)')).toBe('0369A1')
    expect(cssColorKeHexDocx('tidak-valid')).toBeUndefined()

    expect(cssFontSizeKeHalfPt('14pt')).toBe(28)
    expect(cssFontSizeKeHalfPt('16px')).toBe(24)
    expect(cssFontSizeKeHalfPt('18')).toBe(36)
    expect(cssFontSizeKeHalfPt('2pt')).toBeUndefined()
  })

  it('menyediakan templat HTML awal berbeda per jenis penugasan', () => {
    expect(templateHtmlProsedur(JENIS_ASSURANCE, { namaPenugasan: 'Audit TI', auditee: 'Divisi TI' })).toContain('Prosedur Audit Assurance')
    expect(templateHtmlProsedur(JENIS_INVESTIGATIF, { namaPenugasan: 'Investigasi', auditee: 'Cabang' })).toContain('Prosedur Audit Investigatif')
    expect(templateHtmlProsedur(JENIS_ADVISORY, { namaPenugasan: 'Advisory', auditee: 'Bisnis' })).toContain('Langkah Kerja Advisory')
  })

  it('mengekspor .docx dengan ukuran font, warna teks, daftar, dan tabel berlebar DXA proporsional', async () => {
    const docJson = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1, textAlign: 'center' }, content: [{ type: 'text', text: 'Prosedur Audit TI' }] },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Catatan Penting',
              marks: [
                { type: 'bold' },
                { type: 'textStyle', attrs: { color: '#dc2626', fontSize: '16pt' } },
              ],
            },
          ],
        },
        {
          type: 'orderedList',
          content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Reviu SOP akses' }] }] },
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Uji sampling transaksi' }] }] },
          ],
        },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Area' }] }] },
                { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hasil' }] }] },
              ],
            },
            {
              type: 'tableRow',
              content: [
                { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Keamanan' }] }] },
                { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Memadai' }] }] },
              ],
            },
          ],
        },
      ],
    }

    const blob = await editorJsonKeDocxBlob(docJson)
    const buffer = Buffer.from(await blob.arrayBuffer())

    // Verifikasi XML OOXML memuat warna, ukuran font, lebar kolom DXA (bukan 100% per sel), dan header shading
    const zip = new PizZip(buffer)
    const docXml = zip.file('word/document.xml')?.asText() ?? ''
    expect(docXml).toContain('DC2626')
    expect(docXml).toContain('w:val="32"') // 16pt = 32 half-points
    expect(docXml).toContain('w:type="dxa"')
    expect(docXml).toContain('w:fill="F1F5F9"')
    expect(docXml).not.toContain('w:type="pct"')

    // Verifikasi terbaca kembali lewat mammoth
    const parsed = await mammoth.convertToHtml({ buffer })
    expect(parsed.value).toContain('Prosedur Audit TI')
    expect(parsed.value).toContain('Catatan Penting')
    expect(parsed.value).toContain('Reviu SOP akses')
    expect(parsed.value).toContain('<table')
    expect(parsed.value).toContain('Memadai')
  })

  it('helper dokumen tindak lanjut membentuk kunci, nama berkas, templat, dan ringkasan teks', () => {
    expect(kunciDokumenTindakLanjut('tl-99')).toBe('TINDAK_LANJUT:tl-99')
    expect(namaBerkasTindakLanjut('T-01', 'Perbaikan: SOP/Akses')).toBe('Tindak Lanjut - T-01 - Perbaikan SOP Akses.docx')
    expect(namaBerkasTindakLanjut('T-01', 'X'.repeat(150)).length).toBeLessThanOrEqual(100)

    const html = templateHtmlTindakLanjut({
      kodeTemuan: 'T-01',
      judulTemuan: 'Akses tanpa otorisasi',
      picAuditee: 'Divisi TI',
      rekomendasi: 'Terapkan persetujuan tertulis',
      labelDokumen: 'Tindak lanjut',
    })
    expect(html).toContain('T-01 — Akses tanpa otorisasi')
    expect(html).toContain('Divisi TI')

    expect(teksBiasaKeHtml('Baris 1\n\nBaris <2>')).toBe('<p>Baris 1</p><p>Baris &lt;2&gt;</p>')

    const ringkas = ringkasanTeksDariEditorJson({
      type: 'doc',
      content: [
        { type: 'heading', content: [{ type: 'text', text: 'Tindak Lanjut Tahap 1' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'SOP akses sudah diperbarui.' }] },
      ],
    })
    expect(ringkas).toBe('Tindak Lanjut Tahap 1\nSOP akses sudah diperbarui.')
  })
})
