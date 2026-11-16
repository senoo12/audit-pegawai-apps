export interface XlsxPackageFeatures {
  /** Fitur yang tidak didukung ExcelJS dan akan hilang saat ekspor. */
  unsupported: string[]
  /** Fitur yang ikut dipertahankan oleh ExcelJS saat baca/tulis ulang. */
  preserved: string[]
}

const UNSUPPORTED: Array<[RegExp, string]> = [
  [/^xl\/charts\//, 'chart'],
  [/^xl\/drawings\//, 'gambar/bentuk (drawing)'],
  [/^xl\/pivotTables\/|^xl\/pivotCache\//, 'pivot table'],
  [/^xl\/slicers\/|^xl\/slicerCaches\//, 'slicer'],
  [/^xl\/ctrlProps\/|^xl\/activeX\//, 'kontrol ActiveX'],
  [/^xl\/vbaProject\.bin$/, 'makro VBA'],
  [/^xl\/model\//, 'data model (Power Pivot)'],
  [/^xl\/diagrams\//, 'diagram/SmartArt'],
]

const PRESERVED: Array<[RegExp, string]> = [
  [/^xl\/media\//, 'gambar (media)'],
  [/^xl\/comments\d*\.xml$|^xl\/threadedComments\//, 'komentar'],
  [/^xl\/tables\//, 'tabel Excel (ListObject)'],
  [/^xl\/sharedStrings\.xml$/, 'shared strings'],
]

/**
 * Memindai daftar entri di central directory ZIP XLSX tanpa mengekstrak isi.
 * Nama entri disimpan tanpa kompresi, jadi cukup membaca header ZIP.
 */
export function scanXlsxPackage(data: ArrayBuffer): XlsxPackageFeatures {
  const names = readCentralDirectoryNames(data)
  const unsupported = new Set<string>()
  const preserved = new Set<string>()

  for (const name of names) {
    for (const [pattern, label] of UNSUPPORTED) {
      if (pattern.test(name)) unsupported.add(label)
    }
    for (const [pattern, label] of PRESERVED) {
      if (pattern.test(name)) preserved.add(label)
    }
  }

  return { unsupported: [...unsupported], preserved: [...preserved] }
}

function readCentralDirectoryNames(data: ArrayBuffer): string[] {
  const bytes = new Uint8Array(data)
  if (bytes.length < 22) return []
  const view = new DataView(data)
  const decoder = new TextDecoder('utf-8')
  const minOffset = Math.max(0, bytes.length - 65_557)

  let eocd = -1
  for (let offset = bytes.length - 22; offset >= minOffset; offset -= 1) {
    if (view.getUint32(offset, true) === 0x0605_4b50) {
      eocd = offset
      break
    }
  }
  if (eocd < 0) return []

  const total = view.getUint16(eocd + 10, true)
  let offset = view.getUint32(eocd + 16, true)
  const names: string[] = []

  for (let index = 0; index < total; index += 1) {
    if (offset + 46 > bytes.length) break
    if (view.getUint32(offset, true) !== 0x0201_4b50) break
    const nameLength = view.getUint16(offset + 28, true)
    const extraLength = view.getUint16(offset + 30, true)
    const commentLength = view.getUint16(offset + 32, true)
    const start = offset + 46
    const end = start + nameLength
    if (end > bytes.length) break
    names.push(decoder.decode(bytes.subarray(start, end)))
    offset = end + extraLength + commentLength
  }

  return names
}
