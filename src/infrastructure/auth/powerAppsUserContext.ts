import { getContext } from '@microsoft/power-apps/app'
import type { UserContextSnapshot } from '../../application/auth/AuthService'

/**
 * Satu-satunya adapter ke context host Power Apps.
 * Tidak ada logging identitas di sini.
 *
 * Email disimpan di memori setelah `getContext()` pertama (dipanggil AuthService
 * sebelum halaman apa pun dirender) supaya resolver peran SPI bisa memakai UPN
 * tanpa menambah kolom ke `AuthUser` atau memanggil context dua kali.
 */
let emailSesi: string | null = null
let namaSesi: string | null = null

export async function readCurrentUserContext(): Promise<UserContextSnapshot> {
  const context = await getContext()
  emailSesi = context.user.userPrincipalName ?? null
  namaSesi = context.user.fullName ?? null
  return {
    email: context.user.userPrincipalName,
    fullName: context.user.fullName,
  }
}

/** Nama tampilan pengguna sesi ini; dipakai sebagai pencatat di riwayat persetujuan. */
export function currentUserName(): string | null {
  return namaSesi
}

export function currentUserEmail(): string | null {
  return emailSesi
}
