export const USER_ROLES = ['Admin', 'Operator', 'Viewer'] as const
export type UserRole = (typeof USER_ROLES)[number]

/** Nilai picklist cr123_userrole di Dataverse. */
export const ROLE_VALUES: Record<UserRole, number> = {
  Admin: 1,
  Operator: 2,
  Viewer: 3,
}

/** Nilai picklist cr123_accountstatus di Dataverse. */
export const ACCOUNT_STATUS_ACTIVE = 1

export interface AuthUser {
  displayName: string
  /** Kolom Employee Name di Employee Account (untuk inisial avatar). */
  employeeName?: string
  role: UserRole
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

export function roleFromValue(value: number): UserRole | null {
  const entry = Object.entries(ROLE_VALUES).find(([, numeric]) => numeric === value)
  return entry ? (entry[0] as UserRole) : null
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
