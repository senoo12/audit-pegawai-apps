/**
 * Tipe SPI yang dipakai lintas lapisan.
 *
 * Nama halaman di sini harus sama dengan label choice `asdp_spi_halaman`
 * pada tabel `asdp_spi_akses_peran`. Yang dibaca dari tabel adalah LEVEL
 * aksesnya, bukan daftar halaman/haknya.
 */
export const SPI_PAGES = {
  beranda: 'Beranda',
  renstra: 'Renstra Tahunan',
  auditUniverse: 'Audit Universe',
  penugasan: 'Penugasan',
  temuan: 'Temuan dan Tindak Lanjut',
  berkas: 'Berkas Audit',
  persetujuan: 'Persetujuan',
  alur: 'Alur Persetujuan',
  prosedur: 'Pengaturan Prosedur',
  ai: 'Generate Draf AI',
} as const

export type SpiPage = (typeof SPI_PAGES)[keyof typeof SPI_PAGES]

/** Level choice `asdp_spi_level`: 0 = tidak ada, 1 = lihat, 2 = ubah. */
export const SPI_LEVEL = { tidakAda: 0, lihat: 1, ubah: 2 } as const
export type SpiLevel = (typeof SPI_LEVEL)[keyof typeof SPI_LEVEL]

export interface SpiRole {
  id: string
  nama: string
  bawaanSistem: boolean
  /**
   * Hanya untuk peran gabungan (pegawai dengan banyak peran): id semua peran
   * yang digabung. Level akses = level tertinggi di antara peran-peran itu.
   */
  gabunganIds?: string[]
}

export interface SpiAccessRule {
  id: string
  peranId: string
  halaman: string
  level: number
  namaAturan: string
}

export interface SpiAccessSnapshot {
  roles: SpiRole[]
  rules: SpiAccessRule[]
  /**
   * Pemetaan permanen email/UPN login Pegawai → peran tambahan (`peranId`,
   * boleh kosong) dan jabatan (`jabatanId`, boleh kosong).
   */
  identitasPeran: { email: string; peranId: string; jabatanId?: string }[]
  /** Pemetaan jabatan → peran (`asdp_spi_jabatan_peran`). */
  jabatanPeran?: { jabatanId: string; peranId: string }[]
}

export interface SpiAccessRepository {
  load(): Promise<SpiAccessSnapshot>
  /** Atur level satu peran pada satu halaman: ubah baris yang ada, atau buat baru. */
  aturLevel(peran: SpiRole, halaman: string, level: number, aturanId: string | null): Promise<void>
  buatPeran(nama: string): Promise<void>
  ubahNamaPeran(id: string, nama: string): Promise<void>
  /** Hapus peran beserta seluruh aturan aksesnya. */
  hapusPeran(id: string, aturanIds: string[]): Promise<void>
}

/** Satu baris `asdp_spi_alur_tahap`, sudah diterjemahkan ke nama peran. */
export interface SpiApprovalStep {
  id: string
  namaAturan: string
  urutan: number
  jenisDokumen: number
  /** null = berlaku untuk semua jenis penugasan. */
  jenisPenugasan: number | null
  peranPenyetuju: string
  peranId: string
  kunciBlok: string
}

/** Kunci blok `-` = alur umum untuk jenis dokumen itu. */
export const SPI_KUNCI_UMUM = '-'

export interface SpiApprovalPeran {
  id: string
  nama: string
}

export interface SpiTemplateFase {
  id: string
  nama: string
  urutan: number
  jenisPenugasan: number
}

export interface SpiTemplateLangkah {
  id: string
  faseId: string
  kode: string
  rincian: string
  kelompok: string
  perluPersetujuan: boolean
  urutan: number
  deliverable: string
  subKegiatanDari: string
  /** Langkah laporan akhir: penentu selesai tepat waktu atau terlambat. */
  laporanAkhir: boolean
}

/** Isi yang dapat diubah pada satu Templat Langkah. */
export interface SpiTemplateLangkahEdit {
  kode: string
  rincian: string
  deliverable: string
  subKegiatanDari: string
  /** Kosong dinormalisasi menjadi `-` (langkah berdiri sendiri). */
  kelompok: string
  perluPersetujuan: boolean
}

/** Cakupan satu rantai persetujuan di tabel Alur Tahap. */
export interface SpiApprovalScope {
  jenisDokumen: number
  jenisPenugasan: number | null
  kunciBlok: string
}

export interface SpiApprovalRepository {
  load(): Promise<SpiApprovalStep[]>
  loadRoles(): Promise<SpiApprovalPeran[]>
  loadTemplate(): Promise<{ fases: SpiTemplateFase[]; langkahs: SpiTemplateLangkah[] }>
  createStep(scope: SpiApprovalScope, urutan: number, peranId: string): Promise<void>
  updateStepRole(id: string, peranId: string): Promise<void>
  deleteStep(id: string): Promise<void>
  createFase(jenisPenugasan: number, nama: string, urutan: number): Promise<string>
  renameFase(id: string, nama: string): Promise<void>
  deleteFase(id: string): Promise<void>
  swapFaseUrutan(a: SpiTemplateFase, b: SpiTemplateFase): Promise<void>
  createLangkah(faseId: string, edit: SpiTemplateLangkahEdit, urutan: number): Promise<string>
  updateLangkah(id: string, edit: SpiTemplateLangkahEdit): Promise<void>
  deleteLangkah(id: string): Promise<void>
  swapLangkahUrutan(a: SpiTemplateLangkah, b: SpiTemplateLangkah): Promise<void>
  setLaporanAkhir(langkahId: string, sebelumnyaId: string | null): Promise<void>
}

export interface AuditUniverseRecord {
  id: string
  namaObjek: string
  unitFungsi: string
  kategori: number
  tingkatRisiko: number | null
  dampak: number
  kemungkinan: number
  skorRisiko: number | null
  versiId: string
  versiNama: string
  /** Nama pegawai yang menambahkan objek; kosong untuk objek lama. */
  ditambahkanOleh: string
  jabatanPembuat: string
}

/** Identitas pegawai yang sedang login, dicatat saat menambah objek. */
export interface PembuatCatatan {
  nama: string
  jabatan: string
}

/** Skor dan tingkat risiko adalah kolom Calculated di Dataverse, jadi tidak ditulis. */
export interface AuditUniverseEdit {
  namaObjek: string
  unitFungsi: string
  kategori: number
  dampak: number
  kemungkinan: number
}

/** Satu baris `asdp_spi_universe_versi`; statusnya adalah status persetujuan daftar. */
export interface UniverseVersiRecord {
  id: string
  nama: string
  status: number
}

export interface RenstraRecord {
  id: string
  nama: string
  tahun: number
  status: number
}

export interface RenstraItemRecord {
  id: string
  renstraId: string
  judul: string
  jenisPenugasan: number
  triwulan: number
  hariKerja: number
  auditUniverseId: string
  namaObjek: string
}

export interface RenstraItemEdit {
  judul: string
  jenisPenugasan: number
  triwulan: number
  hariKerja: number
  /** null = rencana cadangan tanpa objek audit. */
  auditUniverseId: string | null
}

export interface PenugasanAnggota {
  id: string
  nama: string
  peranTim: string
  pegawaiId: string
  peranTimId: string
}

export interface PegawaiOption {
  id: string
  nama: string
  /** Email/UPN login; bila terisi, pegawai ini dipakai untuk mencocokkan akun. */
  emailLogin: string
}

export interface PeranTimOption {
  id: string
  nama: string
  /** Peran penanda QA bawaan; tidak boleh dihapus. */
  penandaQa: boolean
}

export interface PenugasanEdit {
  jenis: number
  nama: string
  auditee: string
  picAuditee: string
  mulai: string
  rencanaSelesai: string
  itemRenstraId: string | null
  anggota: { pegawaiId: string; pegawaiNama: string; peranTimId: string }[]
}

export interface BerkasRingkas {
  id: string
  nama: string
  /** 10 Lampiran, 20 Output langkah, 30 Bukti tindak lanjut, 40 Draf AI */
  jenis: number
}

export interface KomentarRingkas {
  id: string
  judul: string
  isi: string
  tanggal: string
}

export interface LangkahDetail {
  id: string
  kode: string
  rincian: string
  deliverable: string
  fase: string
  urutanFase: number
  urutanLangkah: number
  perluPersetujuan: boolean
  statusPersetujuan: number
  rencanaSelesai: string
  realisasiSelesai: string | null
  penandaQa: boolean
  tanggalQa: string | null
  petugasQaId: string
  ringkasanOutput: string
  lampiran: BerkasRingkas[]
  output: BerkasRingkas[]
  komentar: KomentarRingkas[]
}

export interface TindakLanjutRingkas {
  id: string
  judul: string
  catatan: string
  tanggal: string
  /** Bukti tindak lanjut (berkas jenis 30); hanya diisi oleh `listTemuan`. */
  berkas?: BerkasRingkas[]
}

export interface TemuanDetail {
  id: string
  kode: string
  judul: string
  kondisi: string
  kriteria: string
  rekomendasi: string
  picAuditee: string
  target: string
  status: number
  tingkatRisiko: number
  tindakLanjut: TindakLanjutRingkas[]
}

/** Temuan lintas penugasan untuk halaman Temuan & Tindak Lanjut. */
export interface TemuanRecord extends TemuanDetail {
  penugasanId: string
  penugasanNama: string
  tanggalClosed: string | null
}

/** Satu berkas (tanpa isi file) beserta asalnya, untuk halaman Berkas Audit. */
export interface BerkasAudit {
  id: string
  nama: string
  /** 10 Lampiran, 20 Output langkah, 30 Bukti tindak lanjut, 40 Draf AI */
  jenis: number
  penugasanId: string
  penugasanNama: string
  langkahId: string | null
  langkahLabel: string
  temuanId: string | null
  temuanLabel: string
}

export interface PenugasanDetailData {
  langkah: LangkahDetail[]
  temuan: TemuanDetail[]
}

export interface LangkahBaruEdit {
  fase: string
  kode: string
  rincian: string
  deliverable: string
  rencanaSelesai: string
  perluPersetujuan: boolean
}

export interface TemuanBaruEdit {
  kode: string
  judul: string
  kondisi: string
  kriteria: string
  rekomendasi: string
  picAuditee: string
  target: string
  tingkatRisiko: number
}

/** Fase dan langkah templat yang disalin menjadi Langkah saat penugasan dibuat. */
export interface PenugasanTemplate {
  fases: { fase: SpiTemplateFase; langkahs: SpiTemplateLangkah[] }[]
}

export interface PenugasanRecord {
  id: string
  nama: string
  jenis: number
  auditee: string
  mulai: string
  rencanaSelesai: string
  statusPersetujuan: number
  picAuditee: string
  biaya: number | null
  itemRenstraId: string | null
  itemRenstraJudul: string
  anggota: PenugasanAnggota[]
}

export interface SpiDataRepository {
  listAuditUniverse(): Promise<AuditUniverseRecord[]>
  updateAuditUniverse(id: string, edit: AuditUniverseEdit): Promise<void>
  createAuditUniverse(versiId: string, edit: AuditUniverseEdit, pembuat: PembuatCatatan): Promise<void>
  /** Cari nama dan jabatan pegawai menurut email login; null bila tidak ada barisnya. */
  findPembuat(email: string): Promise<PembuatCatatan | null>
  deleteAuditUniverse(id: string): Promise<void>
  listUniverseVersi(): Promise<UniverseVersiRecord[]>
  createUniverseVersi(nama: string): Promise<string>
  updateUniverseVersiStatus(id: string, status: number): Promise<void>
  listRenstra(): Promise<RenstraRecord[]>
  listRenstraItems(): Promise<RenstraItemRecord[]>
  updateRenstraStatus(id: string, status: number): Promise<void>
  createRenstra(tahun: number): Promise<void>
  createRenstraItem(renstraId: string, edit: RenstraItemEdit): Promise<void>
  updateRenstraItem(id: string, edit: RenstraItemEdit): Promise<void>
  deleteRenstraItem(id: string): Promise<void>
  listPenugasan(): Promise<PenugasanRecord[]>
  listPegawaiOptions(): Promise<PegawaiOption[]>
  listPeranTimOptions(): Promise<PeranTimOption[]>
  createPegawai(nama: string): Promise<void>
  deletePegawai(id: string): Promise<void>
  createPeranTim(nama: string): Promise<void>
  deletePeranTim(id: string): Promise<void>
  createPenugasan(edit: PenugasanEdit, template: PenugasanTemplate): Promise<string>
  updatePenugasan(id: string, edit: PenugasanEdit, anggotaLama: PenugasanAnggota[]): Promise<void>
  deletePenugasan(id: string): Promise<void>
  loadPenugasanDetail(penugasanId: string): Promise<PenugasanDetailData>
  updatePenugasanBiaya(id: string, biaya: number | null): Promise<void>
  createLangkahPenugasan(penugasanId: string, edit: LangkahBaruEdit, urutanFase: number, urutanLangkah: number): Promise<void>
  createKomentar(langkahId: string, judul: string, isi: string): Promise<void>
  updateRingkasanOutput(langkahId: string, ringkasan: string): Promise<void>
  createTemuan(penugasanId: string, edit: TemuanBaruEdit): Promise<void>
  listTemuan(): Promise<TemuanRecord[]>
  listBerkasAudit(): Promise<BerkasAudit[]>
  updateTemuanStatus(id: string, status: number, tanggalClosed: string | null): Promise<void>
  createTindakLanjut(temuanId: string, catatan: string, tanggal: string): Promise<void>
  updatePenugasanStatus(id: string, status: number): Promise<void>
  listPersetujuan(): Promise<PersetujuanRingkas[]>
  /** Buat baris persetujuan Renstra beserta tahapnya, catat "Diajukan", dan ubah status Renstra menjadi Proses. */
  ajukanRenstra(input: AjukanRenstraInput): Promise<void>
  /** Sama seperti Renstra, untuk daftar Audit Universe (versi). */
  ajukanUniverse(input: AjukanUniverseInput): Promise<void>
  /** Catat keputusan satu tahap; hasilnya memajukan tahap atau menutup persetujuan dan Renstra. */
  putuskanPersetujuan(input: PutuskanPersetujuanInput): Promise<void>
}

export interface AjukanRenstraInput {
  renstraId: string
  judul: string
  /** Tanggal pengajuan `YYYY-MM-DD`. */
  tanggal: string
  /** Nama pencatat, mis. "Budi · Auditor Tata Kelola". */
  pembuat: string
  tahap: { urutan: number; peranId: string; nama: string }[]
}

export interface AjukanUniverseInput extends Omit<AjukanRenstraInput, 'renstraId'> {
  versiId: string
}

/** Dokumen yang statusnya ikut berubah saat persetujuan selesai atau ditolak. */
export interface DokumenPersetujuan {
  jenis: 'renstra' | 'universe'
  id: string
}

export interface PutuskanPersetujuanInput {
  persetujuanId: string
  dokumen: DokumenPersetujuan | null
  /** 20 = setuju, 30 = tolak. */
  keputusan: 20 | 30
  tahap: number
  jumlahTahap: number
  catatan: string
  tanggal: string
  pembuat: string
}

/** Ringkasan status persetujuan yang benar-benar tersimpan di tabel. */
export interface PersetujuanRingkas {
  id: string
  judul: string
  penugasanId: string | null
  jenisDokumen: number
  status: number
  tahapSaatIni: number
  jumlahTahap: number
  tanggalDiajukan: string
}
