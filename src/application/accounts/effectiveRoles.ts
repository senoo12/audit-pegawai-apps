/** Satu baris `asdp_spi_jabatan_peran`: jabatan ini otomatis mendapat peran itu. */
export interface JabatanPeranLink {
  jabatanId: string
  peranId: string
}

/**
 * Peran efektif seorang pegawai = peran dari jabatannya + peran tambahan
 * (kolom `asdp_spi_peran_aplikasi`). Hasil unik, urutan: jabatan dulu.
 */
export function peranEfektifIds(input: {
  jabatanId?: string | null
  tambahanId?: string | null
  links: readonly JabatanPeranLink[]
}): string[] {
  const hasil: string[] = []
  const tambah = (id: string | null | undefined) => {
    if (id && !hasil.includes(id)) hasil.push(id)
  }
  if (input.jabatanId) {
    for (const link of input.links) {
      if (link.jabatanId === input.jabatanId) tambah(link.peranId)
    }
  }
  tambah(input.tambahanId)
  return hasil
}
