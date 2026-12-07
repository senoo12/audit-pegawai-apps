import type { AccountRecord } from '../auth/AccountRepository'

export interface AccountInput {
  email: string
  employeeName: string
  /**
   * Kode peran lama (1/2/3). Opsional; hanya dipakai halaman Admin lama.
   * Halaman Data Akun memakai `peranTambahanId`.
   */
  role?: number
  status: number
  employeeId?: string
  /**
   * Divisi dan jabatan berupa teks bebas; repository mencari nama itu (tanpa
   * membedakan huruf besar-kecil) atau membuat barisnya bila belum ada.
   * Peran tambahan berupa id baris peran.
   * - `undefined` = tidak diubah,
   * - `null` atau teks kosong = dikosongkan.
   */
  divisiNama?: string | null
  jabatanNama?: string | null
  peranTambahanId?: string | null
}

export interface ReferenceItem {
  id: string
  nama: string
}

export interface JabatanReference extends ReferenceItem {
  divisiId: string
}

/** Data pilihan untuk form akun, semuanya dibaca dari tabel (bukan daftar di kode). */
export interface AccountReferences {
  divisi: ReferenceItem[]
  jabatan: JabatanReference[]
  peran: ReferenceItem[]
  jabatanPeran: { jabatanId: string; peranId: string }[]
}

export interface AccountAdminRepository {
  list(): Promise<AccountRecord[]>
  references(): Promise<AccountReferences>
  create(input: AccountInput): Promise<void>
  update(id: string, input: AccountInput): Promise<void>
  remove(id: string): Promise<void>
}
