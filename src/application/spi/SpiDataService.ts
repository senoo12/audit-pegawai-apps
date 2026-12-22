import { beritahuPenugasanBerubah } from './penugasanNotifications'
import { validasiAnggotaTim } from './penugasanTimValidation'
import type {
  AuditUniverseEdit,
  AuditUniverseRecord,
  UniverseVersiRecord,
  BerkasAudit,
  DokumenProsedurMeta,
  DokumenProsedurRecord,
  ExtendPenugasanResult,
  LangkahBaruEdit,
  PegawaiOption,
  PenugasanDetailData,
  TemuanBaruEdit,
  TemuanRecord,
  PenugasanAnggota,
  PenugasanEdit,
  PenugasanRecord,
  PenugasanTemplate,
  PeranTimOption,
  AjukanRenstraInput,
  AjukanUniverseInput,
  AjukanPenugasanInput,
  AjukanExtendDeadlineInput,
  PersetujuanRingkas,
  PutuskanPersetujuanInput,
  RenstraItemEdit,
  RenstraItemRecord,
  RenstraRecord,
  SpiDataRepository,
  AjukanLangkahInput,
  AjukanRealisasiBiayaInput,
  AjukanTindakLanjutTemuanInput,
  SaveTindakLanjutDokumenInput,
  SaveTindakLanjutDokumenResult,
} from './spiTypes'

/** Jembatan tipis antara repository Dataverse dan halaman UI. */
export class SpiDataService {
  private readonly repo: SpiDataRepository

  constructor(repo: SpiDataRepository) {
    this.repo = repo
  }

  listAuditUniverse(): Promise<AuditUniverseRecord[]> {
    return this.repo.listAuditUniverse()
  }

  updateAuditUniverse(id: string, edit: Parameters<SpiDataRepository['updateAuditUniverse']>[1]): Promise<void> {
    return this.repo.updateAuditUniverse(id, edit)
  }

  /**
   * Nama dan jabatan pembuat dicari dari tabel pegawai (email login); bila tidak
   * ada, dipakai nama dari akun yang login dan jabatan dikosongkan.
   */
  async createAuditUniverse(
    versiId: string,
    edit: AuditUniverseEdit,
    identitas: { email: string | null; namaAkun: string | null },
  ): Promise<void> {
    const pegawai = identitas.email ? await this.repo.findPembuat(identitas.email) : null
    const pembuat = pegawai ?? { nama: identitas.namaAkun?.trim() ?? '', jabatan: '' }
    return this.repo.createAuditUniverse(versiId, edit, pembuat)
  }

  deleteAuditUniverse(id: string): Promise<void> {
    return this.repo.deleteAuditUniverse(id)
  }

  listUniverseVersi(): Promise<UniverseVersiRecord[]> {
    return this.repo.listUniverseVersi()
  }

  createUniverseVersi(nama: string): Promise<string> {
    return this.repo.createUniverseVersi(nama)
  }

  updateUniverseVersiStatus(id: string, status: number): Promise<void> {
    return this.repo.updateUniverseVersiStatus(id, status)
  }

  listRenstra(): Promise<RenstraRecord[]> {
    return this.repo.listRenstra()
  }

  listRenstraItems(): Promise<RenstraItemRecord[]> {
    return this.repo.listRenstraItems()
  }

  updateRenstraStatus(id: string, status: number): Promise<void> {
    return this.repo.updateRenstraStatus(id, status)
  }

  createRenstra(tahun: number): Promise<void> {
    return this.repo.createRenstra(tahun)
  }

  createRenstraItem(renstraId: string, edit: RenstraItemEdit): Promise<void> {
    return this.repo.createRenstraItem(renstraId, edit)
  }

  updateRenstraItem(id: string, edit: RenstraItemEdit): Promise<void> {
    return this.repo.updateRenstraItem(id, edit)
  }

  deleteRenstraItem(id: string): Promise<void> {
    return this.repo.deleteRenstraItem(id)
  }

  listPenugasan(): Promise<PenugasanRecord[]> {
    return this.repo.listPenugasan()
  }

  listRiwayatPenugasan(): Promise<PenugasanRecord[]> {
    return this.repo.listRiwayatPenugasan()
  }

  listPegawaiOptions(): Promise<PegawaiOption[]> {
    return this.repo.listPegawaiOptions()
  }

  createPegawai(nama: string): Promise<void> {
    return this.repo.createPegawai(nama)
  }

  deletePegawai(id: string): Promise<void> {
    return this.repo.deletePegawai(id)
  }

  createPeranTim(nama: string): Promise<void> {
    return this.repo.createPeranTim(nama)
  }

  deletePeranTim(id: string): Promise<void> {
    return this.repo.deletePeranTim(id)
  }

  listPeranTimOptions(): Promise<PeranTimOption[]> {
    return this.repo.listPeranTimOptions()
  }

  async createPenugasan(edit: PenugasanEdit, template: PenugasanTemplate): Promise<string> {
    const errorTim = validasiAnggotaTim(edit.anggota)
    if (errorTim) throw new Error(errorTim)
    const id = await this.repo.createPenugasan(edit, template)
    beritahuPenugasanBerubah()
    return id
  }

  async updatePenugasan(id: string, edit: PenugasanEdit, anggotaLama: PenugasanAnggota[]): Promise<void> {
    const errorTim = validasiAnggotaTim(edit.anggota)
    if (errorTim) throw new Error(errorTim)
    await this.repo.updatePenugasan(id, edit, anggotaLama)
    beritahuPenugasanBerubah()
  }

  async deletePenugasan(id: string, namaPenghapus: string): Promise<void> {
    await this.repo.deletePenugasan(id, namaPenghapus)
    beritahuPenugasanBerubah()
  }

  async hardDeletePenugasan(id: string): Promise<void> {
    await this.repo.hardDeletePenugasan(id)
    beritahuPenugasanBerubah()
  }

  loadPenugasanDetail(penugasanId: string): Promise<PenugasanDetailData> {
    return this.repo.loadPenugasanDetail(penugasanId)
  }

  updatePenugasanBiaya(id: string, biaya: number | null): Promise<void> {
    return this.repo.updatePenugasanBiaya(id, biaya)
  }

  deleteBuktiRealisasiBiaya(id: string): Promise<void> {
    return this.repo.deleteBuktiRealisasiBiaya(id)
  }

  uploadBuktiRealisasiBiaya(id: string, biaya: number | null, file: File): Promise<void> {
    return this.repo.uploadBuktiRealisasiBiaya(id, biaya, file)
  }

  downloadBuktiRealisasiBiaya(id: string): Promise<Uint8Array> {
    return this.repo.downloadBuktiRealisasiBiaya(id)
  }

  createLangkahPenugasan(
    penugasanId: string,
    edit: LangkahBaruEdit,
    urutanFase: number,
    urutanLangkah: number,
  ): Promise<void> {
    return this.repo.createLangkahPenugasan(penugasanId, edit, urutanFase, urutanLangkah)
  }

  tukarUrutanLangkah(
    penugasanId: string,
    langkahAId: string,
    urutanA: number,
    langkahBId: string,
    urutanB: number,
  ): Promise<void> {
    return this.repo.tukarUrutanLangkah(penugasanId, langkahAId, urutanA, langkahBId, urutanB)
  }

  createKomentar(langkahId: string, judul: string, isi: string): Promise<void> {
    return this.repo.createKomentar(langkahId, judul, isi)
  }

  updateRingkasanOutput(langkahId: string, ringkasan: string): Promise<void> {
    return this.repo.updateRingkasanOutput(langkahId, ringkasan)
  }

  uploadLampiranLangkah(langkahId: string, file: File): Promise<void> {
    return this.repo.uploadLampiranLangkah(langkahId, file)
  }

  downloadLampiran(id: string): Promise<Uint8Array> {
    return this.repo.downloadLampiran(id)
  }

  deleteLampiran(id: string, namaPenghapus?: string): Promise<void> {
    return this.repo.deleteLampiran(id, namaPenghapus)
  }

  loadDokumenProsedur(penugasanId: string): Promise<DokumenProsedurRecord | null> {
    return this.repo.loadDokumenProsedur(penugasanId)
  }

  saveDokumenProsedur(penugasanId: string, file: File, existingBerkasId?: string | null): Promise<DokumenProsedurMeta> {
    return this.repo.saveDokumenProsedur(penugasanId, file, existingBerkasId)
  }

  listBerkasAudit(): Promise<BerkasAudit[]> {
    return this.repo.listBerkasAudit()
  }

  listTemuan(): Promise<TemuanRecord[]> {
    return this.repo.listTemuan()
  }

  updateTemuanStatus(id: string, status: number, tanggalClosed: string | null): Promise<void> {
    return this.repo.updateTemuanStatus(id, status, tanggalClosed)
  }

  createTindakLanjut(temuanId: string, catatan: string, tanggal: string): Promise<void> {
    return this.repo.createTindakLanjut(temuanId, catatan, tanggal)
  }

  saveTindakLanjutDokumen(input: SaveTindakLanjutDokumenInput): Promise<SaveTindakLanjutDokumenResult> {
    return this.repo.saveTindakLanjutDokumen(input)
  }

  deleteTindakLanjut(tindakLanjutId: string, namaPenghapus?: string): Promise<void> {
    return this.repo.deleteTindakLanjut(tindakLanjutId, namaPenghapus)
  }

  async ajukanTindakLanjutTemuan(input: AjukanTindakLanjutTemuanInput): Promise<void> {
    if (input.tahap.length === 0) {
      throw new Error('Alur persetujuan Tindak lanjut temuan belum diatur di halaman Alur Persetujuan.')
    }
    await this.repo.ajukanTindakLanjutTemuan(input)
    beritahuPenugasanBerubah()
  }

  async createTemuan(
    penugasanId: string,
    edit: TemuanBaruEdit,
    identitas?: { email?: string | null; employeeName?: string | null },
  ): Promise<void> {
    const pegawai = identitas?.email ? await this.repo.findPembuat(identitas.email) : null
    const namaPegawai = pegawai?.nama.trim() || identitas?.employeeName?.trim() || ''
    const pembuat = namaPegawai ? { nama: namaPegawai, jabatan: pegawai?.jabatan ?? '' } : undefined
    return this.repo.createTemuan(penugasanId, edit, pembuat)
  }

  async updatePenugasanStatus(id: string, status: number): Promise<void> {
    await this.repo.updatePenugasanStatus(id, status)
    beritahuPenugasanBerubah()
  }

  ajukanRenstra(input: AjukanRenstraInput): Promise<void> {
    if (input.tahap.length === 0) {
      return Promise.reject(new Error('Alur persetujuan PKAIT (Program Kerja Audit Internal Tahunan) belum diatur di halaman Alur Persetujuan.'))
    }
    return this.repo.ajukanRenstra(input)
  }

  ajukanUniverse(input: AjukanUniverseInput): Promise<void> {
    if (input.tahap.length === 0) {
      return Promise.reject(new Error('Alur persetujuan Audit Universe belum diatur di halaman Alur Persetujuan.'))
    }
    return this.repo.ajukanUniverse(input)
  }

  async ajukanPenugasan(input: AjukanPenugasanInput): Promise<void> {
    if (input.tahap.length === 0) {
      throw new Error('Alur persetujuan Penugasan belum diatur di halaman Alur Persetujuan.')
    }
    await this.repo.ajukanPenugasan(input)
    beritahuPenugasanBerubah()
  }

  async ajukanHapusPenugasan(input: AjukanPenugasanInput): Promise<void> {
    if (input.tahap.length === 0) {
      throw new Error('Alur persetujuan Penugasan belum diatur di halaman Alur Persetujuan.')
    }
    await this.repo.ajukanHapusPenugasan(input)
    beritahuPenugasanBerubah()
  }

  async ajukanExtendDeadline(input: AjukanExtendDeadlineInput): Promise<void> {
    if (input.tahap.length === 0) {
      throw new Error('Alur persetujuan Extend Deadline belum diatur di halaman Alur Persetujuan.')
    }
    await this.repo.ajukanExtendDeadline(input)
    beritahuPenugasanBerubah()
  }

  async ajukanLangkah(input: AjukanLangkahInput): Promise<void> {
    await this.repo.ajukanLangkah(input)
    beritahuPenugasanBerubah()
  }

  async putuskanPersetujuan(input: PutuskanPersetujuanInput): Promise<void> {
    await this.repo.putuskanPersetujuan(input)
    beritahuPenugasanBerubah()
  }

  listPersetujuan(): Promise<PersetujuanRingkas[]> {
    return this.repo.listPersetujuan()
  }

  uploadOutputLangkah(langkahId: string, file: File): Promise<void> {
    return this.repo.uploadOutputLangkah(langkahId, file)
  }

  ajukanRealisasiBiaya(input: AjukanRealisasiBiayaInput): Promise<void> {
    return this.repo.ajukanRealisasiBiaya(input)
  }

  async completePenugasan(id: string, tanggalSelesai: string): Promise<void> {
    await this.repo.completePenugasan(id, tanggalSelesai)
    beritahuPenugasanBerubah()
  }

  async extendPenugasanDeadline(
    id: string,
    rencanaSelesaiBaru: string,
    perpanjangLangkahTerlambat: boolean,
    hariIni: string,
  ): Promise<ExtendPenugasanResult> {
    const hasil = await this.repo.extendPenugasanDeadline(
      id,
      rencanaSelesaiBaru,
      perpanjangLangkahTerlambat,
      hariIni,
    )
    beritahuPenugasanBerubah()
    return hasil
  }

  async extendLangkahDeadline(
    langkahId: string,
    penugasanId: string,
    rencanaSelesaiBaru: string,
    rencanaPenugasanSaatIni: string,
  ): Promise<void> {
    await this.repo.extendLangkahDeadline(
      langkahId,
      penugasanId,
      rencanaSelesaiBaru,
      rencanaPenugasanSaatIni,
    )
    beritahuPenugasanBerubah()
  }
}
