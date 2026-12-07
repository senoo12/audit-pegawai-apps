export const USER_ROLES = ['Superuser', 'Auditor Tata Kelola', 'Auditor Pelaksana Audit'] as const
/** Peran bawaan yang masih dikenal logika lama (kode numerik 1/2/3). */
export type KnownRole = (typeof USER_ROLES)[number]
/**
 * Nama peran apa pun yang ada di tabel `asdp_spi_peran`. Peran baru cukup
 * ditambahkan di tabel; tidak perlu mengubah kode.
 */
export type UserRole = string

export const ROLE_SUPERUSER = 'Superuser'

/** Nilai peran akun yang dipetakan ke peran aplikasi SPI. */
export const ROLE_VALUES: Record<KnownRole, number> = {
  Superuser: 1,
  'Auditor Tata Kelola': 2,
  'Auditor Pelaksana Audit': 3,
}

/** Nilai picklist cr123_accountstatus di Dataverse. */
export const ACCOUNT_STATUS_ACTIVE = 1

export interface AuthUser {
  displayName: string
  /** Kolom Employee Name di Employee Account (untuk inisial avatar). */
  employeeName?: string
  /** Peran utama (paling berhak) dari semua peran efektif; dipakai cek UI lama. */
  role: UserRole
  /** Semua peran efektif: peran dari jabatan ditambah peran tambahan. */
  roles?: UserRole[]
  employeeId?: string
}

export type AuthDeniedReason =
  | 'DOMAIN_TIDAK_DIIZINKAN'
  | 'TIDAK_TERDAFTAR'
  | 'STATUS_NONAKTIF'
  | 'ROLE_TIDAK_DIKETAHUI'
  | 'GAGAL_BACA_DATA'

export type AuthResult =
  | { status: 'allowed'; user: AuthUser }
  | { status: 'denied'; reason: AuthDeniedReason; errorMessage?: string }

export function roleFromValue(value: number): KnownRole | null {
  const entry = Object.entries(ROLE_VALUES).find(([, numeric]) => numeric === value)
  return entry ? (entry[0] as KnownRole) : null
}

/**
 * Peran utama dari daftar peran efektif. Urutan prioritas mengikuti
 * `USER_ROLES`; peran lain (peran baru dari tabel) dipakai bila tidak ada
 * peran bawaan. Peran di luar daftar tidak mendapat hak UI lama
 * (deny by default); aksesnya ditentukan tabel Akses Peran.
 */
export function pickPrimaryRole(names: readonly string[]): UserRole | null {
  for (const known of USER_ROLES) {
    if (names.includes(known)) return known
  }
  return names[0] ?? null
}

/**
 * Inisial dari nama: huruf pertama kata pertama + kata terakhir.
 * "Agus Wijaya" → "AW", "Agus" → "AG", kosong → "?".
 */
export function getInitials(name: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[words.length - 1][0]).toUpperCase()
}
