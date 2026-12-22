import type { AccountRecord } from './AccountRepository'
import { pickPrimaryRole, type AuthUser } from '../../domain/auth/authTypes'

/**
 * Susun objek `AuthUser` simulasi dari satu baris pegawai (`AccountRecord`)
 * untuk pengujian lokal (mode DEV).
 *
 * Catatan keamanan: hanya dipakai untuk simulasi tampilan/alur klien saat
 * `import.meta.env.DEV`; keamanan data sebenarnya tetap diatur Security Role Dataverse.
 */
export function buildSimulatedAuthUser(account: AccountRecord, baseUser: AuthUser): AuthUser {
  const roleNames = (account.roleNames ?? []).filter((name) => name.trim().length > 0)
  const primaryRole = pickPrimaryRole(roleNames) ?? ''
  const namaPegawai = account.employeeName?.trim() || account.email?.trim() || 'Pegawai'

  return {
    displayName: namaPegawai || baseUser.displayName,
    employeeName: namaPegawai,
    role: primaryRole,
    roles: roleNames,
    employeeId: account.employeeId ?? account.id,
  }
}

/** Filter daftar pegawai untuk pencarian cepat di pemilih Simulasi Pegawai. */
export function filterSimulatedAccounts(
  accounts: readonly AccountRecord[],
  query: string,
): AccountRecord[] {
  const q = query.trim().toLowerCase()
  if (!q) return [...accounts]
  return accounts.filter((item) => {
    const haystack = [
      item.employeeName,
      item.email,
      item.jabatanNama,
      item.divisiNama,
      ...(item.roleNames ?? []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return haystack.includes(q)
  })
}
