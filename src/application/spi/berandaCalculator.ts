import {
  NAMA_JENIS_DOKUMEN,
  WARNA_STATUS,
  type AktivitasItem,
  type BerandaData,
  type BerandaOpsi,
  type BerandaViewModel,
  type KartuMenungguItem,
  type KartuPenugasan,
  type LangkahBeranda,
  type PenugasanBeranda,
  type PersetujuanBeranda,
  type PerluPerhatianItem,
  type ProgresPenugasanItem,
  type StatusInfo,
  type StatusLangkahKind,
  type TahapPersetujuanBeranda,
} from './berandaTypes'
import { SPI_NAMA_TAHAP_KETUA_TIM, SPI_PERAN_KETUA_TIM_ID } from './spiTypes'

const STATUS_SETUJU = 30
const STATUS_MENUNGGU = 10
const STATUS_TEMUAN_CLOSED = 40
const BATAS_BERANDA = 8
const HARI_DEKAT = 14
const HARI_JAUH = 30

function normalizeId(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

function normalizeNama(value: string | null | undefined): string {
  return (value ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
}

/** True bila nama peran tim menandakan Ketua Tim (mis. "Ketua Tim Audit", "Ketua Tim"). */
export function adalahPeranKetuaTim(namaPeranTim: string | null | undefined): boolean {
  return /ketua\s*tim/i.test((namaPeranTim ?? '').trim())
}

/**
 * True bila pegawai aktif terdaftar sebagai Ketua Tim pada penugasan ini.
 * Utama memakai `pegawaiId` (`asdp_spi_pegawaiid`); cadangan nama hanya bila
 * `ketuaTimIds` kosong (data lama tanpa lookup pegawai).
 */
export function adalahKetuaTimPenugasan(
  penugasan: Pick<PenugasanBeranda, 'ketuaTimIds' | 'ketuaTimNama'> | undefined,
  pegawaiId?: string | null,
  employeeName?: string | null,
): boolean {
  if (!penugasan) return false
  const targetId = normalizeId(pegawaiId)
  const daftarIds = (penugasan.ketuaTimIds ?? []).map(normalizeId).filter(Boolean)
  if (targetId && daftarIds.length > 0) {
    return daftarIds.includes(targetId)
  }
  if (daftarIds.length === 0) {
    const targetNama = normalizeNama(employeeName)
    if (targetNama) {
      return (penugasan.ketuaTimNama ?? []).some((nama) => normalizeNama(nama) === targetNama)
    }
  }
  return false
}

/** True bila tahap persetujuan diarahkan ke Ketua Tim aktif penugasan (bukan peran statis). */
export function adalahTahapKetuaTim(
  tahap: Pick<TahapPersetujuanBeranda, 'peranId' | 'namaTahap'> | null | undefined,
): boolean {
  if (!tahap) return false
  if (tahap.peranId === SPI_PERAN_KETUA_TIM_ID) return true
  return adalahPeranKetuaTim(tahap.namaTahap)
}

export interface WewenangTahapResult {
  boleh: boolean
  lewatPeran: boolean
  lewatKetuaTim: boolean
  adalahTahapKetuaTim: boolean
}

/**
 * Tentukan apakah pengguna aktif boleh memutuskan tahap aktif persetujuan.
 * - Tahap `Ketua Tim Penugasan`: hanya Ketua Tim aktif pada penugasan terkait (atau Superuser).
 * - Tahap peran biasa: peran yang cocok dengan `tahap.peranId` (atau Superuser).
 */
export function wewenangTahapPersetujuan(params: {
  tahap: Pick<TahapPersetujuanBeranda, 'peranId' | 'namaTahap'> | null | undefined
  peran: BerandaOpsi['peran']
  penugasan?: Pick<PenugasanBeranda, 'ketuaTimIds' | 'ketuaTimNama'>
  pegawaiId?: string | null
  employeeName?: string | null
}): WewenangTahapResult {
  const { tahap, peran, penugasan, pegawaiId, employeeName } = params
  const tahapKetua = adalahTahapKetuaTim(tahap)
  if (tahapKetua) {
    const lewatPeran = Boolean(peran?.bawaanSistem)
    const lewatKetuaTim = adalahKetuaTimPenugasan(penugasan, pegawaiId, employeeName)
    return {
      boleh: lewatPeran || lewatKetuaTim,
      lewatPeran,
      lewatKetuaTim,
      adalahTahapKetuaTim: true,
    }
  }
  const lewatPeran = Boolean(
    peran && (peran.bawaanSistem || (tahap?.peranId ? (peran.gabunganIds ?? [peran.id]).includes(tahap.peranId) : false)),
  )
  return {
    boleh: lewatPeran,
    lewatPeran,
    lewatKetuaTim: false,
    adalahTahapKetuaTim: false,
  }
}

const BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

/**
 * Ambil bagian `YYYY-MM-DD` apa adanya. Tidak ada konversi zona/timezone:
 * `2026-04-09T00:00:00Z` tetap `2026-04-09`.
 */
/** Dataverse (CrmDateTime) menolak tanggal sebelum 1753; batasi ke rentang tahun yang wajar. */
export const TAHUN_MIN_TANGGAL = 2000
export const TAHUN_MAX_TANGGAL = 2100

export function tanggalDalamRentang(value: string): boolean {
  const tahun = Number(value.slice(0, 4))
  return Number.isInteger(tahun) && tahun >= TAHUN_MIN_TANGGAL && tahun <= TAHUN_MAX_TANGGAL
}

export function potongTanggal(value: string | null | undefined): string {
  if (!value) return ''
  const bagian = value.slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(bagian) ? bagian : ''
}

export function formatTanggalIndonesia(value: string | null | undefined): string {
  const tanggal = potongTanggal(value)
  if (!tanggal) return '—'
  const [tahun, bulan, hari] = tanggal.split('-')
  const namaBulan = BULAN[Number(bulan) - 1]
  return namaBulan ? `${Number(hari)} ${namaBulan} ${tahun}` : tanggal
}

/** Hari ini mengikuti Asia/Jakarta, sesuai aturan batas tanggal. */
export function hariIniJakarta(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const ambil = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return `${ambil('year')}-${ambil('month')}-${ambil('day')}`
}

/** Penambahan hari memakai UTC murni pada string tanggal, bukan Date lokal. */
export function tambahHari(tanggal: string, jumlahHari: number): string {
  const iso = potongTanggal(tanggal)
  if (!iso) return ''
  const [tahun, bulan, hari] = iso.split('-').map(Number)
  const waktu = new Date(Date.UTC(tahun, bulan - 1, hari + jumlahHari))
  return waktu.toISOString().slice(0, 10)
}

function status(kind: StatusInfo['kind'], label: string, tone: StatusInfo['tone']): StatusInfo {
  return { kind, label, tone }
}

/** Tabel Langkah tidak punya kolom tanggal mulai; yang belum selesai/lewat = Berjalan. */
export function statusLangkah(langkah: LangkahBeranda, hariIni: string): StatusInfo {
  const rencana = potongTanggal(langkah.rencanaSelesai)
  const realisasi = potongTanggal(langkah.realisasiSelesai)
  if (realisasi) {
    return realisasi <= rencana
      ? status('selesaiTepatWaktu', 'Selesai tepat waktu', 'hijau')
      : status('selesaiTerlambat', 'Selesai terlambat', 'hijau')
  }
  if (rencana && rencana < hariIni) return status('terlambat', 'Terlambat', 'merah')
  return status('berjalan', 'Berjalan', 'biru')
}

function selesai(kind: StatusLangkahKind | StatusInfo['kind']): boolean {
  return kind === 'selesaiTepatWaktu' || kind === 'selesaiTerlambat'
}

/** ID penugasan yang persetujuan realisasi biayanya sudah disetujui (status Terealisasi). */
export function penugasanTerealisasiIds(persetujuan: PersetujuanBeranda[]): Set<string> {
  return new Set(
    persetujuan
      .filter((item) => item.penugasanId && item.judul.startsWith('[Realisasi biaya]') && item.status === 20)
      .map((item) => item.penugasanId as string),
  )
}

export function statusPenugasan(
  penugasan: PenugasanBeranda,
  hariIni: string,
  terealisasiIds?: ReadonlySet<string>,
): StatusInfo {
  if (terealisasiIds?.has(penugasan.id)) {
    return status('terealisasi', 'Terealisasi', 'hijau')
  }
  if (penugasan.statusPersetujuan !== STATUS_SETUJU) {
    return status('belumDisetujui', penugasan.statusPersetujuanLabel || 'Belum disetujui', 'abu')
  }
  if (penugasan.langkah.length === 0) {
    return status('belumAdaLangkah', 'Belum ada langkah', 'abu')
  }
  const daftar = penugasan.langkah.map((langkah) => statusLangkah(langkah, hariIni))
  const terakhir = daftar[daftar.length - 1]
  // Penugasan dianggap selesai bila semua langkah selesai ATAU langkah akhir sudah memiliki realisasi selesai (tombol "Selesaikan penugasan").
  if (daftar.every((item) => selesai(item.kind)) || (terakhir && selesai(terakhir.kind))) {
    return (terakhir?.kind === 'selesaiTerlambat' || daftar.some((item) => item.kind === 'selesaiTerlambat'))
      ? status('selesai', 'Selesai terlambat', 'hijau')
      : status('selesai', 'Selesai', 'hijau')
  }
  if (daftar.some((item) => item.kind === 'terlambat')) return status('terlambat', 'Terlambat', 'merah')
  return status('berjalan', 'Berjalan', 'biru')
}

function progres(
  penugasan: PenugasanBeranda,
  hariIni: string,
  st: StatusInfo,
): { selesai: number; total: number; progres: number } {
  const total = penugasan.langkah.length
  if (st.kind === 'selesai' || st.kind === 'terealisasi') {
    return { selesai: total, total, progres: 100 }
  }
  const selesaiCount = penugasan.langkah.filter((langkah) =>
    selesai(statusLangkah(langkah, hariIni).kind),
  ).length
  const angka = total === 0 ? 0 : Math.round((selesaiCount / total) * 100)
  return { selesai: selesaiCount, total, progres: angka }
}

function buatKartu(
  penugasan: PenugasanBeranda,
  hariIni: string,
  terealisasiIds?: ReadonlySet<string>,
): KartuPenugasan {
  const st = statusPenugasan(penugasan, hariIni, terealisasiIds)
  return {
    id: penugasan.id,
    nama: penugasan.nama,
    status: st,
    ...progres(penugasan, hariIni, st),
    tanggalRencanaSelesai: potongTanggal(penugasan.rencanaSelesai),
  }
}

/**
 * Satu-satunya pembentuk butir bobot 0. Kartu "Menunggu keputusan Anda"
 * memakai hasil filter dari fungsi yang sama, sehingga angkanya tidak bisa beda.
 */
export function susunMenungguKeputusan(data: BerandaData, opsi: BerandaOpsi): PerluPerhatianItem[] {
  const peran = opsi.peran
  if (!peran && !opsi.pegawaiId && !opsi.employeeName) return []
  const logById = new Map<string, typeof data.log>()
  for (const entri of data.log) {
    const daftar = logById.get(entri.persetujuanId) ?? []
    daftar.push(entri)
    logById.set(entri.persetujuanId, daftar)
  }
  const penugasanById = new Map(data.penugasan.map((item) => [item.id, item]))

  const hasil: PerluPerhatianItem[] = []
  for (const persetujuan of data.persetujuan) {
    if (persetujuan.status !== STATUS_MENUNGGU) continue
    const log = logById.get(persetujuan.id) ?? []
    const sudahDisetujui = log.filter((entri) => entri.keputusan === 20).length
    const urutanAktif = Math.max(1, sudahDisetujui + 1)
    const tahapAktif = data.tahap
      .filter((tahap) => tahap.persetujuanId === persetujuan.id)
      .sort((a, b) => a.urutan - b.urutan)
    const tahap = tahapAktif.find((item) => item.urutan === urutanAktif) ?? tahapAktif[0]
    const penugasan = persetujuan.penugasanId ? penugasanById.get(persetujuan.penugasanId) : undefined
    // Superuser memiliki 10 aturan bawaan di tabel Akses Peran, sehingga
    // berwenang pada semua tahap alur. Tahap yang diatur ke "Ketua Tim Penugasan"
    // di Alur Persetujuan diarahkan ke Ketua Tim yang sedang aktif pada penugasan terkait.
    const wewenang = wewenangTahapPersetujuan({
      tahap,
      peran,
      penugasan,
      pegawaiId: opsi.pegawaiId,
      employeeName: opsi.employeeName,
    })
    if (!wewenang.boleh) continue

    const labelTahapAktif = wewenang.adalahTahapKetuaTim
      ? SPI_NAMA_TAHAP_KETUA_TIM
      : (peran?.nama ?? tahap?.namaTahap ?? '—')
    hasil.push({
      id: `persetujuan-${persetujuan.id}`,
      bobot: 0,
      judul: persetujuan.judul,
      keterangan: `Tahap aktif: ${labelTahapAktif}`,
      tanggal: potongTanggal(persetujuan.tanggalDiajukan),
      status: status('menunggu', 'Menunggu', 'abu'),
      persetujuanId: persetujuan.id,
      penugasanId: persetujuan.penugasanId,
      temuanId: persetujuan.temuanId,
      bisaUbah: opsi.bisaUbahPersetujuan,
    })
  }
  return hasil
}

export function susunPerluPerhatian(data: BerandaData, opsi: BerandaOpsi): PerluPerhatianItem[] {
  const hariIni = opsi.hariIni
  const hariKe14 = tambahHari(hariIni, HARI_DEKAT)
  const hariKe30 = tambahHari(hariIni, HARI_JAUH)
  const terealisasiIds = penugasanTerealisasiIds(data.persetujuan)
  const hasil: PerluPerhatianItem[] = susunMenungguKeputusan(data, opsi)

  for (const penugasan of data.penugasan) {
    // Pakai status yang sama dengan kartu: penugasan selesai tidak dianggap
    // terlambat hanya karena tanggal rencananya sudah lewat. Penugasan belum
    // disetujui juga otomatis tersaring di sini.
    if (statusPenugasan(penugasan, hariIni, terealisasiIds).kind !== 'terlambat') continue
    const rencana = potongTanggal(penugasan.rencanaSelesai)
    hasil.push({
      id: `penugasan-${penugasan.id}`,
      bobot: 4,
      judul: penugasan.nama,
      keterangan: `Rencana selesai ${formatTanggalIndonesia(rencana)}`,
      tanggal: rencana,
      status: status('terlambat', 'Terlambat', 'merah'),
      persetujuanId: null,
      penugasanId: penugasan.id,
      temuanId: null,
      bisaUbah: false,
    })
    // Penugasan belum disetujui sengaja tidak menghasilkan butir langkah.
    for (const langkah of penugasan.langkah) {
      if (statusLangkah(langkah, hariIni).kind !== 'terlambat') continue
      const rencanaLangkah = potongTanggal(langkah.rencanaSelesai)
      hasil.push({
        id: `langkah-${langkah.id}`,
        bobot: 3,
        judul: [langkah.kode, langkah.nama].filter(Boolean).join(' '),
        keterangan: `${langkah.fase} · rencana ${formatTanggalIndonesia(rencanaLangkah)}`,
        tanggal: rencanaLangkah,
        status: status('terlambat', 'Terlambat', 'merah'),
        persetujuanId: null,
        penugasanId: penugasan.id,
        temuanId: null,
        bisaUbah: false,
      })
    }
  }

  for (const temuan of data.temuan) {
    if (temuan.status === STATUS_TEMUAN_CLOSED) continue
    const target = potongTanggal(temuan.target)
    if (!target) continue
    if (target < hariIni) {
      hasil.push({
        id: `temuan-${temuan.id}`,
        bobot: 4,
        judul: `${temuan.kode} ${temuan.judul}`.trim(),
        keterangan: `Target ${formatTanggalIndonesia(target)} · ${temuan.risikoLabel}`,
        tanggal: target,
        status: status('terlambat', 'Terlambat', 'merah'),
        persetujuanId: null,
        penugasanId: temuan.penugasanId ?? null,
        temuanId: temuan.id,
        bisaUbah: false,
      })
    } else if (target <= hariKe14) {
      hasil.push({
        id: `temuan-${temuan.id}`,
        bobot: 2,
        judul: `${temuan.kode} ${temuan.judul}`.trim(),
        keterangan: `Target dalam 14 hari · ${formatTanggalIndonesia(target)}`,
        tanggal: target,
        status: status('jatuhTempo', 'Jatuh tempo', 'biru'),
        persetujuanId: null,
        penugasanId: temuan.penugasanId ?? null,
        temuanId: temuan.id,
        bisaUbah: false,
      })
    } else if (target <= hariKe30) {
      hasil.push({
        id: `temuan-${temuan.id}`,
        bobot: 1,
        judul: `${temuan.kode} ${temuan.judul}`.trim(),
        keterangan: `Target dalam 30 hari · ${formatTanggalIndonesia(target)}`,
        tanggal: target,
        status: status('jatuhTempo', 'Jatuh tempo', 'biru'),
        persetujuanId: null,
        penugasanId: temuan.penugasanId ?? null,
        temuanId: temuan.id,
        bisaUbah: false,
      })
    }
  }

  return hasil.sort((a, b) => {
    if (b.bobot !== a.bobot) return b.bobot - a.bobot
    const tanggal = (a.tanggal || '9999-99-99').localeCompare(b.tanggal || '9999-99-99')
    return tanggal !== 0 ? tanggal : a.id.localeCompare(b.id)
  })
}

export function susunAktivitas(data: BerandaData): AktivitasItem[] {
  const judulById = new Map(
    data.persetujuan.map((item) => [item.id, item.judul.replace(/^\[Langkah:[^\]]+\]\s*/, '').trim() || item.judul]),
  )
  const jenisById = new Map(data.persetujuan.map((item) => [item.id, NAMA_JENIS_DOKUMEN[item.jenisDokumen] ?? 'Persetujuan']))
  return data.log
    .map((entri) => ({
      id: entri.id,
      tanggal: potongTanggal(entri.waktuAsli) || potongTanggal(entri.tanggal),
      pembuat: entri.pembuat || 'Sistem',
      aksi: entri.keputusanLabel,
      judul: judulById.get(entri.persetujuanId) ?? 'Persetujuan',
      jenisDokumen: jenisById.get(entri.persetujuanId) ?? 'Persetujuan',
      ...(entri.tahap && entri.tahap > 0 ? { tahap: entri.tahap } : {}),
      ...(entri.catatan?.trim() ? { catatan: entri.catatan.trim() } : {}),
    }))
    .sort((a, b) => {
      const urut = b.tanggal.localeCompare(a.tanggal)
      return urut !== 0 ? urut : b.id.localeCompare(a.id)
    })
    .slice(0, 6)
}

export function susunBeranda(data: BerandaData, opsi: BerandaOpsi): BerandaViewModel {
  const terealisasiIds = penugasanTerealisasiIds(data.persetujuan)
  const kartu = data.penugasan.map((penugasan) => buatKartu(penugasan, opsi.hariIni, terealisasiIds))
  const berjalan = kartu.filter((item) => item.status.kind === 'berjalan')
  const terlambat = kartu.filter((item) => item.status.kind === 'terlambat')
  const progres: ProgresPenugasanItem[] = data.penugasan
    .map((penugasan) => {
      const basis = kartu.find((item) => item.id === penugasan.id)
      return basis
        ? { ...basis, statusPersetujuanLabel: penugasan.statusPersetujuanLabel }
        : null
    })
    .filter((item): item is ProgresPenugasanItem => item !== null)

  const perlu = susunPerluPerhatian(data, opsi)
  const menunggu: KartuMenungguItem[] = perlu
    .filter((item) => item.bobot === 0)
    .map((item) => ({ ...item, tahapAktif: item.keterangan.replace('Tahap aktif: ', '') }))

  const temuanLeWatTarget = data.temuan.filter((item) => {
    if (item.status === STATUS_TEMUAN_CLOSED) return false
    const target = potongTanggal(item.target)
    return Boolean(target && target < opsi.hariIni)
  }).length

  return {
    namaPeran: opsi.peran?.nama ?? 'Tanpa peran',
    hariIni: opsi.hariIni,
    berjalan,
    terlambat,
    progres,
    perluPerhatian: perlu.slice(0, BATAS_BERANDA),
    perluPerhatianSembunyi: Math.max(0, perlu.length - BATAS_BERANDA),
    menungguKeputusan: menunggu,
    aktivitas: susunAktivitas(data),
    ringkasan: {
      penugasanBerjalan: berjalan.length,
      penugasanTerlambat: terlambat.length,
      temuanLeWatTarget,
      persetujuanMenunggu: menunggu.length,
    },
  }
}

export { STATUS_SETUJU, STATUS_MENUNGGU, STATUS_TEMUAN_CLOSED, WARNA_STATUS }
