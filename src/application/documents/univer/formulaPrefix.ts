/**
 * Excel menyimpan fungsi "future function" dengan awalan `_xlfn.` /
 * `_xlfn._xlws.`. Univer memakai nama fungsi polos. Saat mengekspor kembali ke
 * XLSX, awalan itu perlu dipasang lagi agar Excel tidak menampilkan #NAME?.
 *
 * Daftar di bawah adalah fungsi yang memang memerlukan awalan di OOXML.
 * Fungsi lama (SUM, IF, VLOOKUP, ...) tidak boleh diberi awalan.
 */

const DYNAMIC_ARRAY_FUNCTIONS = new Set([
  'ANCHORARRAY',
  'FILTER',
  'RANDARRAY',
  'SEQUENCE',
  'SINGLE',
  'SORT',
  'SORTBY',
  'UNIQUE',
  'XLOOKUP',
  'XMATCH',
])

const FUTURE_FUNCTIONS = new Set([
  'AGGREGATE',
  'ARABIC',
  'BASE',
  'BETA.DIST',
  'BETA.INV',
  'BINOM.DIST',
  'BINOM.DIST.RANGE',
  'BINOM.INV',
  'BITAND',
  'BITLSHIFT',
  'BITOR',
  'BITRSHIFT',
  'BITXOR',
  'CEILING.MATH',
  'CEILING.PRECISE',
  'CHISQ.DIST',
  'CHISQ.DIST.RT',
  'CHISQ.INV',
  'CHISQ.INV.RT',
  'CHISQ.TEST',
  'COMBINA',
  'CONFIDENCE.NORM',
  'CONFIDENCE.T',
  'COVARIANCE.P',
  'COVARIANCE.S',
  'DECIMAL',
  'ERF.PRECISE',
  'ERFC.PRECISE',
  'EXPON.DIST',
  'F.DIST',
  'F.DIST.RT',
  'F.INV',
  'F.INV.RT',
  'F.TEST',
  'FLOOR.MATH',
  'FLOOR.PRECISE',
  'FORMULATEXT',
  'GAMMA',
  'GAMMA.DIST',
  'GAMMA.INV',
  'GAMMALN.PRECISE',
  'GAUSS',
  'HYPGEOM.DIST',
  'IFERROR',
  'IFNA',
  'IFS',
  'ISFORMULA',
  'ISOWEEKNUM',
  'LET',
  'LOGNORM.DIST',
  'LOGNORM.INV',
  'MAXIFS',
  'MINIFS',
  'MODE.MULT',
  'MODE.SNGL',
  'NEGBINOM.DIST',
  'NORM.DIST',
  'NORM.INV',
  'NORM.S.DIST',
  'NORM.S.INV',
  'NUMBERVALUE',
  'PERCENTILE.EXC',
  'PERCENTILE.INC',
  'PERCENTRANK.EXC',
  'PERCENTRANK.INC',
  'PERMUTATIONA',
  'PHI',
  'POISSON.DIST',
  'QUARTILE.EXC',
  'QUARTILE.INC',
  'RANK.AVG',
  'RANK.EQ',
  'SEC',
  'SECH',
  'SHEET',
  'SHEETS',
  'SKEW.P',
  'STDEV.P',
  'STDEV.S',
  'SWITCH',
  'T.DIST',
  'T.DIST.2T',
  'T.DIST.RT',
  'T.INV',
  'T.INV.2T',
  'T.TEST',
  'TEXTJOIN',
  'UNICHAR',
  'UNICODE',
  'VAR.P',
  'VAR.S',
  'WEBSERVICE',
  'XOR',
])

/** Menghapus awalan `_xlfn.` / `_xlws.` di luar string literal. */
export function stripExcelFormulaPrefixes(formula: string): string {
  return mapFormulaOutsideStrings(formula, (chunk) =>
    chunk.replace(/_xlfn\./gi, '').replace(/_xlws\./gi, ''),
  )
}

/** Memasang kembali awalan yang diperlukan Excel di luar string literal. */
export function restoreExcelFormulaPrefixes(formula: string): string {
  return mapFormulaOutsideStrings(formula, (chunk) =>
    chunk.replace(/\b([A-Za-z][A-Za-z0-9._]*)\s*\(/g, (match, rawName: string) => {
      const name = rawName.toUpperCase()
      if (name.startsWith('_XLFN') || name.startsWith('_XLWS')) return match
      if (DYNAMIC_ARRAY_FUNCTIONS.has(name)) return `_xlfn._xlws.${rawName}(`
      if (FUTURE_FUNCTIONS.has(name)) return `_xlfn.${rawName}(`
      return match
    }),
  )
}

/**
 * Memecah formula menjadi bagian di dalam tanda kutip ganda (string literal)
 * dan bagian lain. Kutip ganda di dalam string ditulis dua kali (`""`).
 */
function mapFormulaOutsideStrings(formula: string, transform: (chunk: string) => string): string {
  let result = ''
  let buffer = ''
  let inString = false

  const flush = () => {
    if (buffer) {
      result += transform(buffer)
      buffer = ''
    }
  }

  for (let index = 0; index < formula.length; index += 1) {
    const char = formula[index]
    if (char === '"') {
      if (inString && formula[index + 1] === '"') {
        result += '""'
        index += 1
        continue
      }
      if (inString) {
        inString = false
        result += char
      } else {
        flush()
        inString = true
        result += char
      }
      continue
    }
    if (inString) result += char
    else buffer += char
  }
  flush()
  return result
}
