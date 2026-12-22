import { normalizeEmail } from '../../config/authConfig'
import { formatTanggalIndonesia, penugasanTerealisasiIds, potongTanggal, statusLangkah } from './berandaCalculator'
import type { PenugasanBeranda, PersetujuanBeranda } from './berandaTypes'
import type { PegawaiOption, PenugasanRecord } from './spiTypes'

export type NotifikasiKategori = 'terlambat' | 'berjalan'

export interface NotifikasiPenugasanItem {
  id: string
  penugasanId: string
  /** Sidik jari keadaan notifikasi; berubah bila status naik ke terlambat atau langkah terlambat bertambah. */
  fingerprint: string
  kategori: NotifikasiKategori
  badgeLabel: string
  judul: string
  auditee: string
  peranTim: string
  ringkasan: string
  detail: string
  targetSelesai: string
  progres: number
  langkahSelesai: number
  langkahTotal: number
  hariSelisih: number | null
}

export interface HitungNotifikasiInput {
  penugasan: PenugasanRecord[]
  penugasanBeranda: PenugasanBeranda[]
  persetujuanBeranda?: PersetujuanBeranda[]
  pegawai: PegawaiOption[]
  user: {
    employeeId?: string | null
    email?: string | null
    employeeName?: string | null
    displayName?: string | null
    fullName?: string | null
  }
  hariIni: string
}

const STATUS_PERSETUJUAN_SETUJU = 30
const STATUS_PERSETUJUAN_MENUNGGU = 20
const STATUS_PERSETUJUAN_TOLAK = 40

function normalizeId(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

function normalizeNama(value: string | null | undefined): string {
  return (value ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
}

/** Selisih hari (target - hariIni). Negatif berarti sudah lewat deadline. */
export function selisihHari(targetIso: string, hariIniIso: string): number | null {
  const target = potongTanggal(targetIso)
  const kini = potongTanggal(hariIniIso)
  if (!target || !kini) return null
  const [ty, tm, td] = target.split('-').map(Number)
  const [ky, km, kd] = kini.split('-').map(Number)
  const msTarget = Date.UTC(ty, tm - 1, td)
  const msKini = Date.UTC(ky, km - 1, kd)
  return Math.round((msTarget - msKini) / 86_400_000)
}

function cocokkanPegawaiIds(
  pegawai: PegawaiOption[],
  user: HitungNotifikasiInput['user'],
): { ids: Set<string>; namaKandidat: Set<string> } {
  const ids = new Set<string>()
  const email = normalizeEmail(user.email)
  const empId = normalizeId(user.employeeId)
  const namaKandidat = new Set<string>(
    [
      normalizeNama(user.employeeName),
      normalizeNama(user.displayName),
      normalizeNama(user.fullName),
    ].filter(Boolean),
  )

  if (empId) ids.add(empId)

  for (const item of pegawai) {
    const id = normalizeId(item.id)
    if (!id) continue
    if ((email && normalizeEmail(item.emailLogin) === email) || (empId && id === empId)) {
      ids.add(id)
      const namaPegawai = normalizeNama(item.nama)
      if (namaPegawai) namaKandidat.add(namaPegawai)
    }
  }

  for (const item of pegawai) {
    const id = normalizeId(item.id)
    if (id && namaKandidat.has(normalizeNama(item.nama))) {
      ids.add(id)
    }
  }

  return { ids, namaKandidat }
}

/**
 * Susun notifikasi in-app KHUSUS untuk penugasan milik pengguna saat ini
 * yang sedang dalam pengerjaan atau sudah melewati deadline (target penugasan
 * maupun target langkah). Penugasan yang sudah selesai atau dihapus tidak muncul.
 */
export function hitungNotifikasiPenugasan(input: HitungNotifikasiInput): NotifikasiPenugasanItem[] {
  const { ids: pegawaiIds, namaKandidat } = cocokkanPegawaiIds(input.pegawai, input.user)
  if (pegawaiIds.size === 0 && namaKandidat.size === 0) return []

  const berandaById = new Map(input.penugasanBeranda.map((item) => [item.id, item]))
  const terealisasiIds = penugasanTerealisasiIds(input.persetujuanBeranda ?? [])
  const hasil: NotifikasiPenugasanItem[] = []

  for (const item of input.penugasan) {
    if (item.dihapus) continue
    if (terealisasiIds.has(item.id)) continue

    const keanggotaan = item.anggota.filter(
      (anggota) =>
        pegawaiIds.has(normalizeId(anggota.pegawaiId))
        || namaKandidat.has(normalizeNama(anggota.nama)),
    )
    if (keanggotaan.length === 0) continue

    const peranTim = [...new Set(keanggotaan.map((a) => a.peranTim).filter(Boolean))].join(', ') || 'Anggota tim'
    const beranda = berandaById.get(item.id)
    const langkah = beranda?.langkah ?? []
    const langkahTotal = langkah.length
    const langkahSelesai = langkah.filter((l) => {
      const kind = statusLangkah(l, input.hariIni).kind
      return kind === 'selesaiTepatWaktu' || kind === 'selesaiTerlambat'
    }).length

    // Penugasan yang sudah selesai (semua langkah selesai atau langkah akhir sudah memiliki realisasi selesai) tidak perlu notifikasi lagi.
    const langkahTerakhir = langkah[langkah.length - 1]
    const selesaiLewatLangkahAkhir = Boolean(potongTanggal(langkahTerakhir?.realisasiSelesai))
    if (selesaiLewatLangkahAkhir || (langkahTotal > 0 && langkahSelesai === langkahTotal)) continue

    const langkahTerlambat = langkah
      .filter((l) => statusLangkah(l, input.hariIni).kind === 'terlambat')
      .sort((a, b) => potongTanggal(a.rencanaSelesai).localeCompare(potongTanggal(b.rencanaSelesai)))

    const targetSelesai = potongTanggal(item.rencanaSelesai)
    const diff = selisihHari(targetSelesai, input.hariIni)
    const penugasanLewat = diff !== null && diff < 0
    const terlambat = penugasanLewat || langkahTerlambat.length > 0
    const progres = langkahTotal === 0 ? 0 : Math.round((langkahSelesai / langkahTotal) * 100)

    let badgeLabel = 'Dalam pengerjaan'
    let ringkasan = ''
    let detail = ''

    if (terlambat) {
      badgeLabel = 'Deadline lewat'
      const bagian: string[] = []
      if (penugasanLewat && diff !== null) {
        bagian.push(`Target penugasan lewat ${Math.abs(diff)} hari (${formatTanggalIndonesia(targetSelesai)})`)
      }
      if (langkahTerlambat.length > 0) {
        const terlama = langkahTerlambat[0]
        const namaLangkah = [terlama.kode, terlama.nama].filter(Boolean).join(' ')
        bagian.push(
          langkahTerlambat.length === 1
            ? `Langkah ${namaLangkah} lewat target (${formatTanggalIndonesia(terlama.rencanaSelesai)})`
            : `${langkahTerlambat.length} langkah melewati target (terlama: ${terlama.kode || namaLangkah})`,
        )
      }
      ringkasan = bagian[0] ?? 'Penugasan melewati batas waktu'
      detail = bagian.slice(1).join(' · ')
        || (langkahTotal > 0
          ? `Progres ${langkahSelesai}/${langkahTotal} langkah (${progres}%)`
          : `Target selesai ${formatTanggalIndonesia(targetSelesai)}`)
    } else {
      if (item.statusPersetujuan === STATUS_PERSETUJUAN_SETUJU) {
        badgeLabel = 'Dalam pengerjaan'
      } else if (item.statusPersetujuan === STATUS_PERSETUJUAN_MENUNGGU) {
        badgeLabel = 'Menunggu persetujuan'
      } else if (item.statusPersetujuan === STATUS_PERSETUJUAN_TOLAK) {
        badgeLabel = 'Perlu revisi'
      } else {
        badgeLabel = 'Draf penugasan'
      }

      const sisaTeks = diff === null
        ? ''
        : diff === 0
          ? 'Target hari ini'
          : `Sisa ${diff} hari`
      ringkasan = langkahTotal > 0
        ? `Progres ${langkahSelesai}/${langkahTotal} langkah (${progres}%)`
        : 'Penugasan aktif untuk Anda'
      detail = [
        targetSelesai ? `Target ${formatTanggalIndonesia(targetSelesai)}` : '',
        sisaTeks,
      ].filter(Boolean).join(' · ')
    }

    const kategori: NotifikasiKategori = terlambat ? 'terlambat' : 'berjalan'
    const fingerprint = [
      item.id,
      kategori,
      penugasanLewat ? 'late' : 'on',
      langkahTerlambat.length,
      item.statusPersetujuan,
    ].join(':')

    hasil.push({
      id: item.id,
      penugasanId: item.id,
      fingerprint,
      kategori,
      badgeLabel,
      judul: item.nama,
      auditee: item.auditee,
      peranTim,
      ringkasan,
      detail,
      targetSelesai,
      progres,
      langkahSelesai,
      langkahTotal,
      hariSelisih: diff,
    })
  }

  return hasil.sort((a, b) => {
    if (a.kategori !== b.kategori) return a.kategori === 'terlambat' ? -1 : 1
    const diffA = a.hariSelisih ?? 99999
    const diffB = b.hariSelisih ?? 99999
    if (diffA !== diffB) return diffA - diffB
    return a.judul.localeCompare(b.judul)
  })
}

const STORAGE_PREFIX = 'asdp_spi_notif_penugasan_dibaca_v1:'

function storageKey(userKey: string): string {
  return `${STORAGE_PREFIX}${normalizeNama(userKey) || 'default'}`
}

export function bacaNotifikasiDibaca(userKey: string): Set<string> {
  try {
    const raw = localStorage.getItem(storageKey(userKey))
    if (!raw) return new Set()
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((item): item is string => typeof item === 'string'))
  } catch {
    return new Set()
  }
}

export function simpanNotifikasiDibaca(userKey: string, fingerprints: Iterable<string>): void {
  try {
    const unik = [...new Set(fingerprints)].slice(-300)
    localStorage.setItem(storageKey(userKey), JSON.stringify(unik))
  } catch {
    // Abaikan bila localStorage tidak tersedia.
  }
}

type ChangeListener = () => void
const penugasanListeners = new Set<ChangeListener>()

/** Panggil saat data penugasan berubah agar ikon lonceng langsung menyegarkan daftar. */
export function beritahuPenugasanBerubah(): void {
  for (const listener of penugasanListeners) listener()
}

export function langgananPenugasanBerubah(listener: ChangeListener): () => void {
  penugasanListeners.add(listener)
  return () => {
    penugasanListeners.delete(listener)
  }
}
