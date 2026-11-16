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
}

export interface AuthAccountRepository {
  /** Pencocokan email dilakukan tanpa membedakan huruf besar-kecil. */
  findByEmail(email: string): Promise<AccountRecord | null>
}
