/**
 * Konfigurasi autentikasi aplikasi.
 *
 * Power Apps host menangani login SSO (Entra ID). Aplikasi hanya membaca
 * identitas yang sudah tersedia lewat getContext().
 *
 * Ganti daftar di bawah bila domain email organisasi berubah. Semua
 * pengecekan domain memakai konstanta ini agar tidak tersebar di banyak file.
 */
export const ALLOWED_EMAIL_DOMAINS: readonly string[] = [
  'asdp.co.id',
  'mhs.unj.ac.id',
]

export function normalizeEmail(email: string | null | undefined): string {
  return email?.trim().toLowerCase() ?? ''
}

export function getEmailDomain(email: string | null | undefined): string {
  const normalized = normalizeEmail(email)
  const at = normalized.lastIndexOf('@')
  if (at < 1 || at === normalized.length - 1) return ''
  return normalized.slice(at + 1)
}

export function isAllowedEmailDomain(email: string | null | undefined): boolean {
  const domain = getEmailDomain(email)
  return ALLOWED_EMAIL_DOMAINS.some((allowed) => allowed.toLowerCase() === domain)
}
