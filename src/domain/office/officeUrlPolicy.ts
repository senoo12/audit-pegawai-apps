/**
 * Kebijakan URL untuk pratinjau dokumen Office.
 *
 * Spike ini sengaja tidak memanggil Microsoft Graph dari browser (token
 * exposure/CORS). Penguji menempelkan URL web/embed dokumen secara manual,
 * lalu lapisan ini memastikan hanya host Office/SharePoint resmi yang boleh
 * dimuat ke dalam iframe.
 *
 * Tidak ada logging di modul ini: URL dokumen bisa mengandung token.
 */

export type OfficeUrlErrorCode =
  | 'empty'
  | 'too-long'
  | 'invalid'
  | 'protocol'
  | 'credentials'
  | 'port'
  | 'host'

export type OfficeUrlValidation =
  | { ok: true; url: string; host: string }
  | { ok: false; code: OfficeUrlErrorCode }

export const OFFICE_URL_ERROR_MESSAGES: Record<OfficeUrlErrorCode, string> = {
  empty: 'URL wajib diisi.',
  'too-long': 'URL terlalu panjang.',
  invalid: 'URL tidak valid. Periksa kembali tautannya.',
  protocol: 'Hanya URL https yang diizinkan.',
  credentials: 'URL tidak boleh memuat username atau password.',
  port: 'Port selain 443 tidak diizinkan.',
  host:
    'Domain tidak diizinkan. Gunakan tautan dari *.sharepoint.com, *.office.com, atau onedrive.live.com.',
}

const MAX_URL_LENGTH = 4096

/**
 * `*.sharepoint.com` dan `*.office.com` wajib berupa subdomain.
 * `onedrive.live.com` dicocokkan persis sesuai daftar putih.
 */
function isAllowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  if (host === 'onedrive.live.com') return true
  return host.endsWith('.sharepoint.com') || host.endsWith('.office.com')
}

export function validateOfficeUrl(raw: string): OfficeUrlValidation {
  const trimmed = raw.trim()
  if (!trimmed) return { ok: false, code: 'empty' }
  if (trimmed.length > MAX_URL_LENGTH) return { ok: false, code: 'too-long' }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return { ok: false, code: 'invalid' }
  }

  if (parsed.protocol !== 'https:') return { ok: false, code: 'protocol' }
  if (parsed.username || parsed.password) return { ok: false, code: 'credentials' }
  // URL API menormalkan port default (443) menjadi string kosong.
  if (parsed.port && parsed.port !== '443') return { ok: false, code: 'port' }
  if (!isAllowedHost(parsed.hostname)) return { ok: false, code: 'host' }

  return { ok: true, url: parsed.href, host: parsed.hostname.toLowerCase() }
}
