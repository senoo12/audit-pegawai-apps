/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx'

/**
 * Konversi konten editor (TipTap JSON) ke berkas .docx menggunakan library 'docx'.
 * Hanya memetakan fitur yang didukung editor (judul, tebal/miring/garis bawah,
 * rata teks, daftar, tabel dengan tambah/hapus baris/kolom).
 * Tidak menimpa file asli - pemanggil yang menambahkan akhiran "_edit".
 */
export async function exportEditorToDocx(
  content: any,
): Promise<Blob> {
  const children: any[] = []

  if (!content) {
    // Dokumen kosong
  } else if (content.type === 'doc' && Array.isArray(content.content)) {
    for (const node of content.content) {
      const converted = convertNode(node)
      if (Array.isArray(converted)) {
        children.push(...converted)
      } else if (converted) {
        children.push(converted)
      }
    }
  } else {
    const converted = convertNode(content)
    if (Array.isArray(converted)) {
      children.push(...converted)
    } else if (converted) {
      children.push(converted)
    }
  }

  const doc = new Document({
    sections: [
      {
        children: children.length > 0 ? children : [new Paragraph('')],
      },
    ],
  })

  const blob = await Packer.toBlob(doc)
  return blob
}

function convertNode(node: any): any {
  if (!node || !node.type) return null

  switch (node.type) {
    case 'paragraph':
      return convertParagraph(node)
    case 'heading':
      return convertHeading(node)
    case 'bulletList':
      return convertBulletList(node)
    case 'orderedList':
      return convertOrderedList(node)
    case 'table':
      return convertTable(node)
    case 'hardBreak':
      return new Paragraph({ children: [new TextRun({ break: 1 })] })
    default:
      // Coba proses children jika ada
      if (Array.isArray(node.content)) {
        const parts: any[] = []
        for (const child of node.content) {
          const c = convertNode(child)
          if (Array.isArray(c)) parts.push(...c)
          else if (c) parts.push(c)
        }
        if (parts.length > 0 && parts[0] instanceof Paragraph) return parts[0]
        if (parts.length > 0) return new Paragraph({ children: parts })
      }
      return null
  }
}

function convertParagraph(node: any): Paragraph {
  const children = extractTextRuns(node.content || [])
  const alignment = mapAlignment(node.attrs?.textAlign)
  return new Paragraph({
    alignment,
    children: children.length > 0 ? children : [new TextRun('')],
  })
}

function convertHeading(node: any): Paragraph {
  const level = node.attrs?.level || 1
  const children = extractTextRuns(node.content || [])
  const headingLevel = mapHeadingLevel(level)
  return new Paragraph({
    heading: headingLevel,
    children: children.length > 0 ? children : [new TextRun('')],
  })
}

function convertBulletList(node: any): Paragraph[] {
  const paragraphs: Paragraph[] = []
  if (Array.isArray(node.content)) {
    for (const item of node.content) {
      if (item.type === 'listItem' && Array.isArray(item.content)) {
        for (const p of item.content) {
          if (p.type === 'paragraph') {
            const children = extractTextRuns(p.content || [])
            paragraphs.push(
              new Paragraph({
                bullet: { level: 0 },
                children: children.length > 0 ? children : [new TextRun('')],
              }),
            )
          }
        }
      }
    }
  }
  return paragraphs
}

function convertOrderedList(node: any): Paragraph[] {
  const paragraphs: Paragraph[] = []
  if (Array.isArray(node.content)) {
    for (const item of node.content) {
      if (item.type === 'listItem' && Array.isArray(item.content)) {
        for (const p of item.content) {
          if (p.type === 'paragraph') {
            const children = extractTextRuns(p.content || [])
            paragraphs.push(
              new Paragraph({
                numbering: { reference: 'default-numbering', level: 0 },
                children: children.length > 0 ? children : [new TextRun('')],
              }),
            )
          }
        }
      }
    }
  }
  return paragraphs
}

function convertTable(node: any): Table | null {
  if (!Array.isArray(node.content)) return null
  const rows: TableRow[] = []

  for (const row of node.content) {
    if (row.type !== 'tableRow' || !Array.isArray(row.content)) continue
    const cells: TableCell[] = []
    for (const cell of row.content) {
      if (cell.type !== 'tableCell' && cell.type !== 'tableHeader') continue
      const cellChildren: any[] = []
      if (Array.isArray(cell.content)) {
        for (const c of cell.content) {
          const conv = convertNode(c)
          if (Array.isArray(conv)) cellChildren.push(...conv)
          else if (conv) cellChildren.push(conv)
        }
      }
      if (cellChildren.length === 0) {
        cellChildren.push(new Paragraph(''))
      }
      cells.push(
        new TableCell({
          children: cellChildren,
          width: { size: 100, type: WidthType.PERCENTAGE },
        }),
      )
    }
    if (cells.length > 0) {
      rows.push(new TableRow({ children: cells }))
    }
  }

  if (rows.length === 0) return null
  return new Table({
    rows,
    width: { size: 100, type: WidthType.PERCENTAGE },
  })
}

function extractTextRuns(content: any[]): TextRun[] {
  const runs: TextRun[] = []
  if (!Array.isArray(content)) return runs

  for (const node of content) {
    if (node.type === 'text') {
      const text = node.text || ''
      const marks = node.marks || []
      const bold = marks.some((m: any) => m.type === 'bold')
      const italic = marks.some((m: any) => m.type === 'italic')
      const underline = marks.some((m: any) => m.type === 'underline')
      runs.push(new TextRun({ text, bold, italics: italic, underline }))
    } else if (node.type === 'hardBreak') {
      runs.push(new TextRun({ break: 1 }))
    } else if (Array.isArray(node.content)) {
      runs.push(...extractTextRuns(node.content))
    }
  }
  return runs
}

function mapAlignment(align?: string): (typeof AlignmentType)[keyof typeof AlignmentType] | undefined {
  if (align === 'center') return AlignmentType.CENTER
  if (align === 'right') return AlignmentType.RIGHT
  if (align === 'justify') return AlignmentType.JUSTIFIED
  if (align === 'left') return AlignmentType.LEFT
  return undefined
}

function mapHeadingLevel(level: number) {
  if (level === 1) return HeadingLevel.HEADING_1
  if (level === 2) return HeadingLevel.HEADING_2
  if (level === 3) return HeadingLevel.HEADING_3
  if (level === 4) return HeadingLevel.HEADING_4
  if (level === 5) return HeadingLevel.HEADING_5
  return HeadingLevel.HEADING_6
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function getEditedFileName(originalName: string): string {
  if (originalName.toLowerCase().endsWith('.docx')) {
    return originalName.replace(/\.docx$/i, '_edit.docx')
  }
  return `${originalName}_edit.docx`
}
