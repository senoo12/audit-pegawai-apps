import { currentUserName } from '../../infrastructure/auth/powerAppsUserContext'
import { formatTanggalIndonesia, potongTanggal } from './berandaCalculator'

export type RiwayatArea =
  | 'Alur Persetujuan'
  | 'Peran & Akses'
  | 'Pegawai & Peran Tim'
  | 'Ekspor & Impor'
  | 'Sistem'

export interface RiwayatDetailBaris {
  label: string
  sebelum?: string
  sesudah?: string
  keterangan?: string
}

export interface RiwayatKonfigurasiItem {
  id: string
  /** ISO timestamp (tanggal & jam) saat perubahan dicatat. */
  tanggal: string
  /** Peran dan/atau nama pengguna yang melakukan perubahan. */
  oleh: string
  area: RiwayatArea
  /** Jenis tindakan singkat, mis. "Ubah alur persetujuan", "Ubah nama fase". */
  aksi: string
  /** Ringkasan satu baris perubahan. */
  ringkasan: string
  /** Rincian apa yang diubah (nilai sebelum → sesudah atau butir keterangan). */
  detail: RiwayatDetailBaris[]
}

export interface CatatRiwayatInput {
  area: RiwayatArea
  aksi: string
  ringkasan: string
  detail?: RiwayatDetailBaris[]
  oleh?: string
}

const STORAGE_KEY = 'asdp_spi_riwayat_konfigurasi_v1'
const BATAS_ENTRI = 300

const BULAN_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

/** Format ISO timestamp menjadi "16 Des 2026, 08:25"; bila hanya YYYY-MM-DD tetap "16 Des 2026". */
export function formatWaktuIndonesia(nilai: string | null | undefined): string {
  if (!nilai) return '—'
  const teks = nilai.trim()
  if (!teks) return '—'
  if (/^\d{4}-\d{2}-\d{2}$/.test(teks)) return formatTanggalIndonesia(teks)
  const date = new Date(teks)
  if (Number.isNaN(date.getTime())) return formatTanggalIndonesia(potongTanggal(teks))
  const hari = String(date.getDate()).padStart(2, '0')
  const bulan = BULAN_ID[date.getMonth()] ?? ''
  const tahun = date.getFullYear()
  const jam = String(date.getHours()).padStart(2, '0')
  const menit = String(date.getMinutes()).padStart(2, '0')
  return `${hari} ${bulan} ${tahun}, ${jam}:${menit}`
}

/** Label pelaku perubahan konfigurasi: gabungkan peran dan nama pengguna sesi bila tersedia. */
export function pelakuKonfigurasi(peran = 'Superuser'): string {
  const nama = currentUserName()?.trim()
  if (!nama) return peran
  if (nama.toLowerCase() === peran.toLowerCase()) return peran
  return `${peran} · ${nama}`
}

function buatId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `rw-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

function bacaSemua(): RiwayatKonfigurasiItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is RiwayatKonfigurasiItem => (
      typeof item === 'object'
      && item !== null
      && typeof (item as RiwayatKonfigurasiItem).id === 'string'
      && typeof (item as RiwayatKonfigurasiItem).ringkasan === 'string'
    ))
  } catch {
    return []
  }
}

function simpanSemua(items: RiwayatKonfigurasiItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, BATAS_ENTRI)))
  } catch {
    // Penyimpanan lokal bisa penuh atau diblokir; jangan gagalkan operasi utama.
  }
}

type Listener = () => void

/**
 * Pencatat riwayat perubahan konfigurasi SPI (Alur Persetujuan, Peran & Akses,
 * Pegawai & Peran Tim, Ekspor & Impor) beserta rincian sebelum -> sesudah.
 *
 * Saat ini disimpan di localStorage browser karena tabel Dataverse
 * `asdp_spi_riwayat_konfigurasi` belum tersedia di `src/generated/`.
 */
class RiwayatKonfigurasiService {
  private listeners = new Set<Listener>()

  list(): RiwayatKonfigurasiItem[] {
    return bacaSemua().sort((a, b) => b.tanggal.localeCompare(a.tanggal))
  }

  catat(input: CatatRiwayatInput): RiwayatKonfigurasiItem {
    const item: RiwayatKonfigurasiItem = {
      id: buatId(),
      tanggal: new Date().toISOString(),
      oleh: input.oleh?.trim() || pelakuKonfigurasi(),
      area: input.area,
      aksi: input.aksi,
      ringkasan: input.ringkasan,
      detail: (input.detail ?? []).filter(
        (baris) => Boolean(baris.label && (baris.sebelum !== undefined || baris.sesudah !== undefined || baris.keterangan)),
      ),
    }
    const sekarang = bacaSemua()
    simpanSemua([item, ...sekarang])
    for (const listener of this.listeners) listener()
    return item
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
}

export const riwayatKonfigurasiService = new RiwayatKonfigurasiService()
