import type {
  AuditUniverseEdit,
  AuditUniverseRecord,
  UniverseVersiRecord,
  BerkasAudit,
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
  PersetujuanRingkas,
  PutuskanPersetujuanInput,
  RenstraItemEdit,
  RenstraItemRecord,
  RenstraRecord,
  SpiDataRepository,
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

  createPenugasan(edit: PenugasanEdit, template: PenugasanTemplate): Promise<string> {
    return this.repo.createPenugasan(edit, template)
  }

  updatePenugasan(id: string, edit: PenugasanEdit, anggotaLama: PenugasanAnggota[]): Promise<void> {
    return this.repo.updatePenugasan(id, edit, anggotaLama)
  }

  deletePenugasan(id: string): Promise<void> {
    return this.repo.deletePenugasan(id)
  }

  loadPenugasanDetail(penugasanId: string): Promise<PenugasanDetailData> {
    return this.repo.loadPenugasanDetail(penugasanId)
  }

  updatePenugasanBiaya(id: string, biaya: number | null): Promise<void> {
    return this.repo.updatePenugasanBiaya(id, biaya)
  }

  createLangkahPenugasan(
    penugasanId: string,
    edit: LangkahBaruEdit,
    urutanFase: number,
    urutanLangkah: number,
  ): Promise<void> {
    return this.repo.createLangkahPenugasan(penugasanId, edit, urutanFase, urutanLangkah)
  }

  createKomentar(langkahId: string, judul: string, isi: string): Promise<void> {
    return this.repo.createKomentar(langkahId, judul, isi)
  }

  updateRingkasanOutput(langkahId: string, ringkasan: string): Promise<void> {
    return this.repo.updateRingkasanOutput(langkahId, ringkasan)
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

  createTemuan(penugasanId: string, edit: TemuanBaruEdit): Promise<void> {
    return this.repo.createTemuan(penugasanId, edit)
  }

  updatePenugasanStatus(id: string, status: number): Promise<void> {
    return this.repo.updatePenugasanStatus(id, status)
  }

  ajukanRenstra(input: AjukanRenstraInput): Promise<void> {
    if (input.tahap.length === 0) {
      return Promise.reject(new Error('Alur persetujuan Renstra Tahunan belum diatur di halaman Alur Persetujuan.'))
    }
    return this.repo.ajukanRenstra(input)
  }

  ajukanUniverse(input: AjukanUniverseInput): Promise<void> {
    if (input.tahap.length === 0) {
      return Promise.reject(new Error('Alur persetujuan Audit Universe belum diatur di halaman Alur Persetujuan.'))
    }
    return this.repo.ajukanUniverse(input)
  }

  putuskanPersetujuan(input: PutuskanPersetujuanInput): Promise<void> {
    return this.repo.putuskanPersetujuan(input)
  }

  listPersetujuan(): Promise<PersetujuanRingkas[]> {
    return this.repo.listPersetujuan()
  }
}
