/** Jenis berkas dan tipe simpanan dalam bentuk domain (bukan angka choice). */
export type JenisBerkas = 'Word' | 'Excel'
export type TipeSimpanan = 'Asli' | 'Perubahan'

export interface BerkasAuditCreateInput {
  namaBerkas: string
  namaBerkasAsli: string
  versi: number
  jenis: JenisBerkas
  tipe: TipeSimpanan
  pengunggahAccountId: string
}

export interface BerkasAuditRow {
  id: string
  namaBerkas: string
  namaBerkasAsli: string
  versi: number
  jenis?: JenisBerkas
  tipe?: TipeSimpanan
  createdOn?: string
  pengunggahAccountId?: string
}

/** Kesalahan karena alternate key (Nama Berkas Asli, Versi) sudah dipakai. */
export class DuplicateVersionError extends Error {
  constructor(message = 'Versi berkas sudah dipakai.') {
    super(message)
    this.name = 'DuplicateVersionError'
  }
}

export interface BerkasAuditRepository {
  countByNamaBerkasAsli(namaBerkasAsli: string): Promise<number>
  /** Melempar DuplicateVersionError jika alternate key bentrok. */
  create(input: BerkasAuditCreateInput): Promise<string>
  uploadFile(id: string, file: File): Promise<void>
  remove(id: string): Promise<void>
  listByJenis(jenis: JenisBerkas): Promise<BerkasAuditRow[]>
  /** Isi kolom File "Berkas" dari satu baris. */
  downloadFile(id: string): Promise<Uint8Array>
}
