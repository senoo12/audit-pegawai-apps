import { getContext } from '@microsoft/power-apps/app'
import type { UserContextSnapshot } from '../../application/auth/AuthService'

/**
 * Satu-satunya adapter ke context host Power Apps.
 * Tidak ada logging identitas di sini.
 */
export async function readCurrentUserContext(): Promise<UserContextSnapshot> {
  const context = await getContext()
  return {
    email: context.user.userPrincipalName,
    fullName: context.user.fullName,
  }
}
