import type { DocumentSource } from './DocumentService'

/**
 * Sanitasi HTML hasil konversi mammoth sebelum dimuat ke editor.
 * Hanya mengizinkan elemen dan atribut yang aman & relevan untuk fitur editor.
 * Tetap mempertahankan placeholder {nama} apa adanya.
 */
export function sanitizeHtmlForEditor(html: string): string {
  if (!html) return ''

  // Gunakan DOMParser di browser, fallback sederhana jika tidak tersedia
  if (typeof DOMParser === 'undefined') {
    // Sanitasi minimal: hapus script/style/iframe/object/embed/form
    return html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<(iframe|object|embed|form|meta|link)[^>]*>/gi, '')
      .replace(/<\/(iframe|object|embed|form)>/gi, '')
      .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/(href|src)\s*=\s*["']javascript:[^"']*["']/gi, '')
  }

  const parser = new DOMParser()
  const doc = parser.parseFromString(html, 'text/html')

  // Hapus elemen berbahaya
  const dangerous = doc.querySelectorAll('script, style, iframe, object, embed, form, meta, link')
  dangerous.forEach((el) => el.remove())

  // Hapus atribut berbahaya
  doc.querySelectorAll('*').forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase()
      const value = attr.value.trim().toLowerCase()
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name)
        return
      }
      if ((name === 'href' || name === 'src') && value.startsWith('javascript:')) {
        el.removeAttribute(attr.name)
        return
      }
      if (name === 'srcdoc') {
        el.removeAttribute(attr.name)
        return
      }
    })
  })

  // Normalisasi tabel - pastikan ada thead/tbody jika memungkinkan (tidak wajib)
  const body = doc.body
  return body.innerHTML
}

/**
 * Konversi .docx ke HTML menggunakan mammoth. Proses dilakukan lokal
 * di browser, tidak mengirim isi dokumen ke layanan luar.
 */
export async function convertDocxToHtml(source: DocumentSource): Promise<string> {
  if (source.kind !== 'docx') {
    throw new Error('Konversi hanya untuk berkas .docx')
  }

  const mammoth = await import('mammoth')
  try {
    const result = await mammoth.convertToHtml({ arrayBuffer: source.data })
    const html = result.value || ''
    return sanitizeHtmlForEditor(html)
  } catch {
    throw new Error('Gagal mengkonversi .docx ke HTML. Pastikan berkas valid.')
  }
}

/**
 * Mengunduh file asli persis seperti diupload (tanpa modifikasi).
 */
export function downloadOriginalFile(source: DocumentSource) {
  const blob = new Blob([source.data], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = source.fileName
  link.click()
  URL.revokeObjectURL(url)
}
