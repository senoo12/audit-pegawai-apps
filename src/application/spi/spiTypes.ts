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
  dataAkun: 'Data Akun',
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
   * Pemetaan identitas Pegawai (`pegawaiId` / email login) → peran tambahan (`peranId`,
   * boleh kosong) dan jabatan (`jabatanId`, boleh kosong).
   */
  identitasPeran: { pegawaiId?: string; email: string; peranId: string; jabatanId?: string }[]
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
/** Penanda khusus penyetuju dinamis pada Alur Persetujuan: Ketua Tim yang aktif di penugasan terkait. */
export const SPI_PERAN_KETUA_TIM_ID = '__KETUA_TIM_PENUGASAN__'
/** Nama tampilan tahap persetujuan Ketua Tim (juga tersimpan di `asdp_spi_nama_tahap`). */
export const SPI_NAMA_TAHAP_KETUA_TIM = 'Ketua Tim Penugasan'
/** Prefiks `asdp_spi_nama_aturan` di Dataverse agar tahap Ketua Tim terbedakan tanpa ubah skema. */
export const SPI_PREFIKS_ATURAN_KETUA_TIM = '[KETUA_TIM]'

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

/** Peran yang tidak boleh mengajukan satu jenis dokumen (atau kunci blok khusus seperti Extend Deadline). */
export interface SpiLaranganPengaju {
  id: string
  jenisDokumen: number
  peranId: string
  /** Kosong atau `-` = aturan umum jenis dokumen; mis. `EXTEND_DEADLINE` untuk prosedur Extend Deadline. */
  kunciBlok?: string
}

/** Satu tahap alur yang disalin ke penugasan saat penugasan disetujui. */
export interface SpiSalinanAlur {
  jenisDokumen: number
  kunciBlok: string
  urutan: number
  peranId: string
}

export interface SpiApprovalRepository {
  loadSalinanAlur(penugasanId: string): Promise<SpiSalinanAlur[]>
  /** Mengganti seluruh salinan alur milik satu penugasan. */
  simpanSalinanAlur(penugasanId: string, baris: SpiSalinanAlur[]): Promise<void>
  load(): Promise<SpiApprovalStep[]>
  loadLarangan(): Promise<SpiLaranganPengaju[]>
  createLarangan(jenisDokumen: number, peranId: string, kunciBlok?: string): Promise<void>
  deleteLarangan(id: string): Promise<void>
  loadRoles(): Promise<SpiApprovalPeran[]>
  loadTemplate(): Promise<{ fases: SpiTemplateFase[]; langkahs: SpiTemplateLangkah[] }>
  createStep(scope: SpiApprovalScope, urutan: number, peranId: string): Promise<void>
  updateStepRole(
    id: string,
    peranId: string,
    meta?: { scope: SpiApprovalScope; urutan: number },
  ): Promise<void>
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
  createdOn?: string
  modifiedOn?: string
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
  createdOn?: string
  modifiedOn?: string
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
  tanggalUpload?: string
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
  kelompokPersetujuan: string
  urutanFase: number
  urutanLangkah: number
  perluPersetujuan: boolean
  statusPersetujuan: number
  rencanaSelesai: string
  realisasiSelesai: string | null
  realisasiSelesaiUpload: string | null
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
  createdOn?: string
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
  /** Nama pengguna/pegawai yang menambahkan temuan. */
  ditambahkanOleh?: string
  /** Jabatan pembuat temuan bila tercatat di tabel pegawai. */
  jabatanPembuat?: string
  /** Waktu pembuatan temuan (ISO dari Dataverse). */
  createdOn?: string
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
  tanggalUpload?: string
  /** True bila berkas sendiri dihapus secara soft delete (statecode = 1). */
  berkasDihapus?: boolean
  /** True bila penugasan asal berkas telah dihapus (statecode = 1). */
  penugasanDihapus?: boolean
  tanggalDihapus?: string
  namaPenghapus?: string
}

export interface DokumenProsedurRecord {
  berkasId: string
  namaBerkas: string
  modifiedOn?: string
  data: Uint8Array
}

export interface DokumenProsedurMeta {
  berkasId: string
  namaBerkas: string
  modifiedOn?: string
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
  buktiRealisasiBiayaNama?: string
  itemRenstraId: string | null
  itemRenstraJudul: string
  anggota: PenugasanAnggota[]
  dihapus?: boolean
  tanggalDihapus?: string
  namaPenghapus?: string
}

export interface ExtendPenugasanResult {
  newPenugasanId: string
  langkahDiperpanjang: number
  /** True bila relasi PKAIT/Renstra tetap pada penugasan lama karena Alternate Key Dataverse. */
  relasiRenstraDilepas: boolean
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
  listRiwayatPenugasan(): Promise<PenugasanRecord[]>
  listPegawaiOptions(): Promise<PegawaiOption[]>
  listPeranTimOptions(): Promise<PeranTimOption[]>
  createPegawai(nama: string): Promise<void>
  deletePegawai(id: string): Promise<void>
  createPeranTim(nama: string): Promise<void>
  deletePeranTim(id: string): Promise<void>
  createPenugasan(edit: PenugasanEdit, template: PenugasanTemplate): Promise<string>
  updatePenugasan(id: string, edit: PenugasanEdit, anggotaLama: PenugasanAnggota[]): Promise<void>
  deletePenugasan(id: string, namaPenghapus: string): Promise<void>
  /** Hapus permanen penugasan yang sudah berada di riwayat (juga melepas kunci alternatif item Renstra). */
  hardDeletePenugasan(id: string): Promise<void>
  loadPenugasanDetail(penugasanId: string): Promise<PenugasanDetailData>
  updatePenugasanBiaya(id: string, biaya: number | null): Promise<void>
  uploadBuktiRealisasiBiaya(id: string, biaya: number | null, file: File): Promise<void>
  deleteBuktiRealisasiBiaya(id: string): Promise<void>
  downloadBuktiRealisasiBiaya(id: string): Promise<Uint8Array>
  createLangkahPenugasan(penugasanId: string, edit: LangkahBaruEdit, urutanFase: number, urutanLangkah: number): Promise<void>
  tukarUrutanLangkah(penugasanId: string, langkahAId: string, urutanA: number, langkahBId: string, urutanB: number): Promise<void>
  createKomentar(langkahId: string, judul: string, isi: string): Promise<void>
  updateRingkasanOutput(langkahId: string, ringkasan: string): Promise<void>
  uploadLampiranLangkah(langkahId: string, file: File): Promise<void>
  uploadOutputLangkah(langkahId: string, file: File): Promise<void>
  downloadLampiran(id: string): Promise<Uint8Array>
  deleteLampiran(id: string, namaPenghapus?: string): Promise<void>
  loadDokumenProsedur(penugasanId: string): Promise<DokumenProsedurRecord | null>
  saveDokumenProsedur(penugasanId: string, file: File, existingBerkasId?: string | null): Promise<DokumenProsedurMeta>
  createTemuan(penugasanId: string, edit: TemuanBaruEdit, pembuat?: PembuatCatatan): Promise<void>
  listTemuan(): Promise<TemuanRecord[]>
  listBerkasAudit(): Promise<BerkasAudit[]>
  updateTemuanStatus(id: string, status: number, tanggalClosed: string | null): Promise<void>
  createTindakLanjut(temuanId: string, catatan: string, tanggal: string): Promise<void>
  saveTindakLanjutDokumen(input: SaveTindakLanjutDokumenInput): Promise<SaveTindakLanjutDokumenResult>
  deleteTindakLanjut(tindakLanjutId: string, namaPenghapus?: string): Promise<void>
  ajukanTindakLanjutTemuan(input: AjukanTindakLanjutTemuanInput): Promise<void>
  updatePenugasanStatus(id: string, status: number): Promise<void>
  listPersetujuan(): Promise<PersetujuanRingkas[]>
  /** Buat baris persetujuan Renstra beserta tahapnya, catat "Diajukan", dan ubah status Renstra menjadi Proses. */
  ajukanRenstra(input: AjukanRenstraInput): Promise<void>
  /** Sama seperti Renstra, untuk daftar Audit Universe (versi). */
  ajukanUniverse(input: AjukanUniverseInput): Promise<void>
  /** Buat baris persetujuan Penugasan beserta tahapnya dan ubah status penugasan menjadi Proses. */
  ajukanPenugasan(input: AjukanPenugasanInput): Promise<void>
  /** Buat baris persetujuan penghapusan Penugasan mengikuti alur Penugasan tanpa mengubah status penugasan. */
  ajukanHapusPenugasan(input: AjukanPenugasanInput): Promise<void>
  /** Buat baris persetujuan Extend Deadline (penugasan maupun langkah) mengikuti Prosedur Extend Deadline. */
  ajukanExtendDeadline(input: AjukanExtendDeadlineInput): Promise<void>
  /** Catat keputusan satu tahap; hasilnya memajukan tahap atau menutup persetujuan dan dokumen. */
  putuskanPersetujuan(input: PutuskanPersetujuanInput): Promise<void>
  /** Buat baris persetujuan Langkah beserta tahapnya dan ubah status langkah menjadi Proses. */
  ajukanLangkah(input: AjukanLangkahInput): Promise<void>
  /** Buat baris persetujuan realisasi biaya dengan alur kategori penugasan. */
  ajukanRealisasiBiaya(input: AjukanRealisasiBiayaInput): Promise<void>
  completePenugasan(id: string, tanggalSelesai: string): Promise<void>
  extendPenugasanDeadline(
    id: string,
    rencanaSelesaiBaru: string,
    perpanjangLangkahTerlambat: boolean,
    hariIni: string,
  ): Promise<ExtendPenugasanResult>
  extendLangkahDeadline(
    langkahId: string,
    penugasanId: string,
    rencanaSelesaiBaru: string,
    rencanaPenugasanSaatIni: string,
  ): Promise<void>
}

export interface AjukanRenstraInput {
  renstraId: string
  judul: string
  tanggal: string
  pembuat: string
  /** Catatan opsional pada log pengajuan awal (mis. ringkasan objek/item yang berubah). */
  catatan?: string
  tahap: { urutan: number; peranId: string; nama: string }[]
}

export interface AjukanUniverseInput extends Omit<AjukanRenstraInput, 'renstraId'> {
  versiId: string
}

export interface AjukanPenugasanInput extends Omit<AjukanRenstraInput, 'renstraId'> {
  penugasanId: string
  /** Catatan opsional pada log pengajuan awal (mis. rincian perubahan penugasan). */
  catatan?: string
}

export interface AjukanExtendDeadlineInput {
  penugasanId: string
  /** Diisi bila pengajuan adalah Extend Deadline Langkah tertentu; kosong untuk Extend Deadline Penugasan. */
  langkahId?: string | null
  judul: string
  tanggal: string
  pembuat: string
  catatan: string
  tahap: { urutan: number; peranId: string; nama: string }[]
}

export interface AjukanLangkahInput {
  langkahId: string
  /** Seluruh langkah satu kelompok yang diajukan bersama; bila kosong hanya `langkahId`. */
  langkahIds?: string[]
  penugasanId: string
  judul: string
  tanggal: string
  pembuat: string
  tahap: { urutan: number; peranId: string; nama: string }[]
}

export interface AjukanRealisasiBiayaInput {
  penugasanId: string
  judul: string
  tanggal: string
  pembuat: string
  tahap: { urutan: number; peranId: string; nama: string }[]
}

export interface SaveTindakLanjutDokumenInput {
  tindakLanjutId?: string | null
  berkasId?: string | null
  temuanId: string
  judul: string
  catatan: string
  tanggal: string
  file: File
}

export interface SaveTindakLanjutDokumenResult {
  tindakLanjutId: string
  berkasId: string
  namaBerkas: string
  modifiedOn?: string
}

export interface AjukanTindakLanjutTemuanInput {
  temuanId: string
  penugasanId: string
  judul: string
  tanggal: string
  pembuat: string
  tahap: { urutan: number; peranId: string; nama: string }[]
}

export type DokumenPersetujuan =
  | { jenis: 'renstra' | 'universe' | 'penugasan' | 'temuan'; id: string }
  /** Output langkah: semua langkah dalam satu pengajuan ikut berubah status persetujuannya. */
  | { jenis: 'langkah'; id: string; ids: string[] }

export interface PutuskanPersetujuanInput {
  persetujuanId: string
  dokumen: DokumenPersetujuan | null
  keputusan: 20 | 30
  tahap: number
  jumlahTahap: number
  catatan: string
  tanggal: string
  pembuat: string
}

export interface PersetujuanRingkas {
  id: string
  judul: string
  penugasanId: string | null
  langkahId?: string | null
  temuanId?: string | null
  jenisDokumen: number
  status: number
  tahapSaatIni: number
  jumlahTahap: number
  tanggalDiajukan: string
  tanggalDihapus?: string
  namaPenghapus?: string
}
