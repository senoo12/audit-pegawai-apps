import { SPI_KUNCI_UMUM, type SpiTemplateFase, type SpiTemplateLangkah } from './spiTypes'

export interface ApprovalBlock {
  key: string
  kelompok: string
  langkahs: SpiTemplateLangkah[]
}

export type FaseItem =
  | { type: 'free'; langkah: SpiTemplateLangkah }
  | { type: 'block'; block: ApprovalBlock; colorIndex: number }


/** Kelompokkan langkah templat menjadi baris bebas dan blok persetujuan berwarna. */
export function buildFaseItems(
  fases: { fase: SpiTemplateFase; langkahs: SpiTemplateLangkah[] }[],
): { fase: SpiTemplateFase; items: FaseItem[] }[] {
  let colorCounter = 0
  return fases.map(({ fase, langkahs }) => {
    const items: FaseItem[] = []
    const blockByKey = new Map<string, ApprovalBlock>()
    for (const langkah of langkahs) {
      if (!langkah.perluPersetujuan) {
        items.push({ type: 'free', langkah })
        continue
      }
      const kelompok = langkah.kelompok && langkah.kelompok !== SPI_KUNCI_UMUM ? langkah.kelompok : ''
      const key = kelompok || langkah.kode || langkah.id
      const existing = blockByKey.get(key)
      if (existing) {
        existing.langkahs.push(langkah)
      } else {
        const block: ApprovalBlock = { key, kelompok, langkahs: [langkah] }
        blockByKey.set(key, block)
        items.push({ type: 'block', block, colorIndex: colorCounter })
        colorCounter += 1
      }
    }
    return { fase, items }
  })
}
