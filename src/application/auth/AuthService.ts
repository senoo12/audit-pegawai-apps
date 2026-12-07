import {
  isAllowedEmailDomain,
  normalizeEmail,
} from '../../config/authConfig'
import {
  ACCOUNT_STATUS_ACTIVE,
  pickPrimaryRole,
  roleFromValue,
  type AuthResult,
} from '../../domain/auth/authTypes'
import type { AuthAccountRepository } from './AccountRepository'

export interface UserContextSnapshot {
  email?: string | null
  fullName?: string | null
}

export type UserContextReader = () => Promise<UserContextSnapshot>

/**
 * Memutuskan apakah pengguna yang sudah login lewat host Power Apps boleh
 * memakai aplikasi.
 *
 * Semua kegagalan (context tidak tersedia, akun tidak ada, status bukan Aktif,
 * role tidak dikenal, atau error repository) menghasilkan "denied"
 * (deny-by-default).
 *
 * Catatan keamanan: keputusan di sini hanya mengatur tampilan/kelayakan UI.
 * Pembatas data sebenarnya tetap security role Dataverse.
 */
export class AuthService {
  private readonly accounts: AuthAccountRepository
  private readonly readUserContext: UserContextReader

  constructor(
    accounts: AuthAccountRepository,
    readUserContext: UserContextReader,
  ) {
    this.accounts = accounts
    this.readUserContext = readUserContext
  }

  async authorizeCurrentUser(): Promise<AuthResult> {
    let context: UserContextSnapshot

    try {
      context = await this.readUserContext()
    } catch (error) {
      return {
        status: 'denied',
        reason: 'GAGAL_BACA_DATA',
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
      }
    }

    return this.authorize(context.email, context.fullName)
  }

  async authorize(
    email: string | null | undefined,
    fullName?: string | null,
  ): Promise<AuthResult> {
    const normalizedEmail = normalizeEmail(email)

    if (!normalizedEmail || !isAllowedEmailDomain(normalizedEmail)) {
      return { status: 'denied', reason: 'DOMAIN_TIDAK_DIIZINKAN' }
    }

    let account
    try {
      account = await this.accounts.findByEmail(normalizedEmail)
    } catch (error) {
      return {
        status: 'denied',
        reason: 'GAGAL_BACA_DATA',
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
      }
    }

    if (!account) return { status: 'denied', reason: 'TIDAK_TERDAFTAR' }
    if (account.status !== ACCOUNT_STATUS_ACTIVE) return { status: 'denied', reason: 'STATUS_NONAKTIF' }

    const role = account.roleNames
      ? pickPrimaryRole(account.roleNames)
      : roleFromValue(account.role)
    if (!role) return { status: 'denied', reason: 'ROLE_TIDAK_DIKETAHUI' }

    return {
      status: 'allowed',
      user: {
        displayName: fullName?.trim() || 'Pengguna',
        employeeName: account.employeeName?.trim() || undefined,
        role,
        ...(account.roleNames ? { roles: account.roleNames } : {}),
        employeeId: account.employeeId,
      },
    }
  }
}
