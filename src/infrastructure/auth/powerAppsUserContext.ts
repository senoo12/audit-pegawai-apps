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

/**
 * Override konteks khusus mode pengembangan (`import.meta.env.DEV`) untuk
 * simulasi pegawai di sesi UI. Tidak pernah aktif pada build produksi.
 */
let devSimulasiSesi: { email: string | null; fullName: string | null } | null = null

export async function readCurrentUserContext(): Promise<UserContextSnapshot> {
  const context = await getContext()
  emailSesi = context.user.userPrincipalName ?? null
  namaSesi = context.user.fullName ?? null
  return {
    email: context.user.userPrincipalName,
    fullName: context.user.fullName,
  }
}

/** Atur/hapus override nama & email sesi untuk Simulasi Pegawai (khusus DEV). */
export function setDevUserContextOverride(
  override: { email?: string | null; fullName?: string | null } | null,
): void {
  if (!import.meta.env.DEV) return
  if (!override) {
    devSimulasiSesi = null
    return
  }
  devSimulasiSesi = {
    email: override.email?.trim() || null,
    fullName: override.fullName?.trim() || null,
  }
}

/** Nama tampilan pengguna sesi ini; dipakai sebagai pencatat di riwayat persetujuan. */
export function currentUserName(): string | null {
  if (import.meta.env.DEV && devSimulasiSesi) return devSimulasiSesi.fullName
  return namaSesi
}

export function currentUserEmail(): string | null {
  if (import.meta.env.DEV && devSimulasiSesi) return devSimulasiSesi.email
  return emailSesi
}
