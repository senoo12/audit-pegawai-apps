export interface AnggotaTimInput {
  pegawaiId: string
  peranTimId: string
  pegawaiNama?: string
}

export interface ValidasiAnggotaTimOptions {
  pegawaiNamaById?: ReadonlyMap<string, string>
  peranNamaById?: ReadonlyMap<string, string>
}

export function normalisasiId(id: string): string {
  return id.trim().toLowerCase()
}

/**
 * Mengembalikan indeks baris anggota tim yang memiliki `pegawaiId` duplikat
 * (satu pegawai muncul lebih dari satu kali, baik pada peran berbeda maupun sama).
 */
export function indeksPegawaiDuplikat(anggota: readonly { pegawaiId: string }[]): Set<number> {
  const indeksByPegawai = new Map<string, number[]>()
  anggota.forEach((item, index) => {
    const key = normalisasiId(item.pegawaiId)
    if (!key) return
    const list = indeksByPegawai.get(key)
    if (list) list.push(index)
    else indeksByPegawai.set(key, [index])
  })

  const duplikat = new Set<number>()
  for (const indices of indeksByPegawai.values()) {
    if (indices.length > 1) {
      for (const idx of indices) duplikat.add(idx)
    }
  }
  return duplikat
}

/**
 * Mengembalikan peta `pegawaiId (ternormalisasi) -> nama peran` untuk pegawai yang
 * sudah dipilih pada baris lain (selain `currentIndex`).
 */
export function peranPegawaiDiBarisLain(
  anggota: readonly { pegawaiId: string; peranTimId: string }[],
  currentIndex: number,
  peranNamaById?: ReadonlyMap<string, string>,
): Map<string, string> {
  const dipakai = new Map<string, string>()
  anggota.forEach((item, index) => {
    if (index === currentIndex) return
    const key = normalisasiId(item.pegawaiId)
    if (!key || dipakai.has(key)) return
    const peranNama = peranNamaById?.get(item.peranTimId) ?? ''
    dipakai.set(key, peranNama)
  })
  return dipakai
}

/**
 * Validasi daftar anggota tim penugasan:
 * 1. Minimal satu anggota.
 * 2. Setiap baris wajib memilih pegawai dan peran.
 * 3. Satu pegawai hanya boleh memiliki satu peran dalam satu penugasan
 *    (tidak boleh merangkap peran seperti Ketua Tim Audit + Tim Audit + Tim QA).
 */
export function validasiAnggotaTim(
  anggota: readonly AnggotaTimInput[],
  options: ValidasiAnggotaTimOptions = {},
): string | null {
  if (anggota.length === 0) return 'Tambahkan minimal satu anggota tim.'
  if (anggota.some((a) => !a.pegawaiId.trim() || !a.peranTimId.trim())) {
    return 'Pilih pegawai dan peran untuk setiap anggota.'
  }

  const { pegawaiNamaById, peranNamaById } = options
  const grupByPegawai = new Map<string, AnggotaTimInput[]>()
  for (const item of anggota) {
    const key = normalisasiId(item.pegawaiId)
    const list = grupByPegawai.get(key)
    if (list) list.push(item)
    else grupByPegawai.set(key, [item])
  }

  const detailDuplikat: string[] = []
  for (const items of grupByPegawai.values()) {
    if (items.length <= 1) continue
    const pertama = items[0]
    const namaPegawai =
      pegawaiNamaById?.get(pertama.pegawaiId)?.trim()
      || pertama.pegawaiNama?.trim()
      || ''
    const daftarPeran = [
      ...new Set(
        items
          .map((item) => peranNamaById?.get(item.peranTimId)?.trim() ?? '')
          .filter(Boolean),
      ),
    ]
    if (namaPegawai && daftarPeran.length > 0) {
      detailDuplikat.push(`${namaPegawai} (${daftarPeran.join(', ')})`)
    } else if (namaPegawai) {
      detailDuplikat.push(namaPegawai)
    } else if (daftarPeran.length > 0) {
      detailDuplikat.push(daftarPeran.join(', '))
    }
  }

  const adaDuplikat = [...grupByPegawai.values()].some((items) => items.length > 1)
  if (!adaDuplikat) return null

  return detailDuplikat.length > 0
    ? `Satu pegawai hanya boleh memiliki satu peran dalam satu penugasan: ${detailDuplikat.join('; ')}.`
    : 'Satu pegawai hanya boleh memiliki satu peran dalam satu penugasan.'
}
