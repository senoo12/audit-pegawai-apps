import type { SpiRole } from './spiTypes'

/**
 * Tipe untuk halaman Beranda SPI.
 *
 * Semua angka/status dihitung di klien dari data yang dibaca sekali per tabel,
 * lalu disusun oleh `berandaCalculator`. Lapisan ini tidak memanggil Dataverse.
 */

export type StatusTone = 'biru' | 'merah' | 'hijau' | 'abu'

/** Pasangan warna lencana sesuai prototipe. */
export const WARNA_STATUS: Record<StatusTone, { background: string; color: string }> = {
  biru: { background: '#1f4f98', color: '#cfe3ff' },
  merah: { background: '#681d38', color: '#ffb1bd' },
  hijau: { background: '#0b5a3a', color: '#35e08c' },
  abu: { background: '#272d52', color: '#e8ecff' },
}

/** Nama jenis dokumen persetujuan (choice `asdp_spi_jenis_dokumen`). */
export const NAMA_JENIS_DOKUMEN: Record<number, string> = {
  10: 'Audit Universe',
  20: 'PKAIT (Program Kerja Audit Internal Tahunan)',
  30: 'Penugasan',
  40: 'Output langkah',
  50: 'Tindak lanjut temuan',
}

export type StatusLangkahKind =
  | 'selesaiTepatWaktu'
  | 'selesaiTerlambat'
  | 'terlambat'
  | 'berjalan'
  | 'belumAdaLangkah'

export type StatusPenugasanKind =
  | 'selesai'
  | 'terlambat'
  | 'berjalan'
  | 'belumAdaLangkah'
  | 'belumDisetujui'
  | 'terealisasi'

export interface StatusInfo {
  kind: StatusLangkahKind | StatusPenugasanKind | 'menunggu' | 'jatuhTempo'
  label: string
  tone: StatusTone
}

export interface LangkahBeranda {
  id: string
  penugasanId: string
  kode: string
  nama: string
  fase: string
  rencanaSelesai: string
  realisasiSelesai: string | null
  statusPersetujuan: number
  urutanFase: number
  urutanLangkah: number
}

export interface PenugasanBeranda {
  id: string
  nama: string
  mulai: string
  rencanaSelesai: string
  statusPersetujuan: number
  statusPersetujuanLabel: string
  langkah: LangkahBeranda[]
  /** ID pegawai SPI (`asdp_spi_pegawaiid`) yang menjadi Ketua Tim pada penugasan ini. */
  ketuaTimIds?: string[]
  /** Nama pegawai Ketua Tim pada penugasan ini (opsional, untuk tampilan & cadangan pencocokan). */
  ketuaTimNama?: string[]
}

export interface TemuanBeranda {
  id: string
  kode: string
  judul: string
  target: string
  status: number
  statusLabel: string
  tingkatRisiko: number
  risikoLabel: string
  /** Penugasan induk temuan (opsional agar data lama/tes tetap valid). */
  penugasanId?: string | null
}

export interface PersetujuanBeranda {
  id: string
  judul: string
  jenisDokumen: number
  status: number
  tanggalDiajukan: string
  penugasanId: string | null
  temuanId: string | null
  /** Renstra yang diajukan (jenis dokumen Renstra Tahunan); null untuk jenis lain. */
  renstraId?: string | null
  /** Daftar Audit Universe yang diajukan (jenis dokumen Audit Universe). */
  universeVersiId?: string | null
  /** ID langkah wakil (dari penanda judul atau lookup langkah wakil) untuk Output langkah. */
  langkahId?: string | null
  tanggalDihapus?: string
  namaPenghapus?: string
}

/** Satu baris `asdp_spi_persetujuan_tahap`; urutan mulai dari 1. */
export interface TahapPersetujuanBeranda {
  id: string
  persetujuanId: string
  peranId: string
  urutan: number
  namaTahap: string
}

export interface LogPersetujuanBeranda {
  id: string
  persetujuanId: string
  pembuat: string
  keputusan: number
  keputusanLabel: string
  tanggal: string
  waktuAsli: string
  tahap?: number
  catatan?: string
  createdOn?: string
}

/** Data mentah yang sudah dinormalisasi repository, sebelum dihitung UI. */
export interface BerandaData {
  penugasan: PenugasanBeranda[]
  temuan: TemuanBeranda[]
  persetujuan: PersetujuanBeranda[]
  tahap: TahapPersetujuanBeranda[]
  log: LogPersetujuanBeranda[]
  roles: SpiRole[]
}

export interface BerandaRepository {
  load(): Promise<BerandaData>
}

export interface BerandaOpsi {
  /** `YYYY-MM-DD` Asia/Jakarta; disuntikkan agar calculator murni. */
  hariIni: string
  /** Peran SPI aktif, sudah diresolusi dari email Pegawai atau pemilih UI. */
  peran: SpiRole | null
  /** Level akses halaman Persetujuan sudah `Ubah`. */
  bisaUbahPersetujuan: boolean
  /** ID pegawai SPI (`asdp_spi_pegawaiid`) untuk memeriksa wewenang Ketua Tim pada Output langkah. */
  pegawaiId?: string | null
  /** Nama pegawai SPI aktif (cadangan pencocokan bila lookup pegawai pada tim kosong). */
  employeeName?: string | null
}

export interface PerluPerhatianItem {
  id: string
  bobot: number
  judul: string
  keterangan: string
  tanggal: string
  status: StatusInfo
  persetujuanId: string | null
  penugasanId: string | null
  temuanId: string | null
  bisaUbah: boolean
}

export interface KartuMenungguItem extends PerluPerhatianItem {
  /** Sesuai permintaan: tahap aktif ditulis dengan peran pengguna. */
  tahapAktif: string
}

export interface KartuPenugasan {
  id: string
  nama: string
  status: StatusInfo
  progres: number
  selesai: number
  total: number
  tanggalRencanaSelesai: string
}

export interface ProgresPenugasanItem extends KartuPenugasan {
  statusPersetujuanLabel: string
}

export interface AktivitasItem {
  id: string
  tanggal: string
  pembuat: string
  aksi: string
  judul: string
  /** Nama jenis dokumen persetujuan (mis. "Output langkah"). */
  jenisDokumen: string
  tahap?: number
  catatan?: string
}

export interface BerandaViewModel {
  namaPeran: string
  hariIni: string
  berjalan: KartuPenugasan[]
  terlambat: KartuPenugasan[]
  progres: ProgresPenugasanItem[]
  perluPerhatian: PerluPerhatianItem[]
  perluPerhatianSembunyi: number
  menungguKeputusan: KartuMenungguItem[]
  aktivitas: AktivitasItem[]
  ringkasan: {
    penugasanBerjalan: number
    penugasanTerlambat: number
    temuanLeWatTarget: number
    persetujuanMenunggu: number
  }
}
