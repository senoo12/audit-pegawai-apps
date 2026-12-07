/**
 * Potret baris tabel Akun yang dibutuhkan lapisan application.
 * PasswordHash sengaja tidak termasuk: aplikasi tidak pernah membacanya.
 */
export interface AccountRecord {
  id: string
  email: string
  role: number
  status: number
  employeeName?: string
  employeeId?: string
  /** Semua peran efektif (nama). Bila ada, menggantikan `role` untuk keputusan login. */
  roleNames?: string[]
  divisiId?: string
  divisiNama?: string
  jabatanId?: string
  jabatanNama?: string
  /** Peran tambahan per pegawai (kolom `asdp_spi_peran_aplikasi`). */
  peranTambahanId?: string
  peranTambahanNama?: string
}

export interface AuthAccountRepository {
  /** Pencocokan email dilakukan tanpa membedakan huruf besar-kecil. */
  findByEmail(email: string): Promise<AccountRecord | null>
}
