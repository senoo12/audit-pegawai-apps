import type { FaseConfig } from './prosedurConfig'
import {
  SPI_KUNCI_UMUM,
  type SpiApprovalPeran,
  type SpiApprovalRepository,
  type SpiApprovalScope,
  type SpiApprovalStep,
  type SpiTemplateFase,
  type SpiTemplateLangkah,
  type SpiTemplateLangkahEdit,
} from './spiTypes'

export const SPI_JENIS_DOKUMEN = {
  auditUniverse: 10,
  renstra: 20,
  penugasan: 30,
  outputLangkah: 40,
  tindakLanjutTemuan: 50,
} as const

export const SPI_JENIS_PENUGASAN = {
  assurance: 10,
  advisory: 20,
  investigatif: 30,
} as const

/**
 * Alur persetujuan seluruhnya berasal dari `asdp_spi_alur_tahap`.
 * Tidak ada daftar penyetuju/urutan yang ditulis tetap di aplikasi.
 */
export class SpiApprovalService {
  private readonly repo: SpiApprovalRepository
  private cached: SpiApprovalStep[] | null = null

  constructor(repo: SpiApprovalRepository) {
    this.repo = repo
  }

  async load(force = false): Promise<void> {
    if (this.cached && !force) return
    this.cached = await this.repo.load()
  }

  all(): SpiApprovalStep[] {
    return this.cached ?? []
  }

  /**
   * Aturan umum (jenis penugasan kosong) dipakai semua. Bila ada aturan khusus
   * untuk jenis penugasan tertentu pada urutan yang sama, aturan khusus yang
   * dipakai untuk urutan itu.
   */
  flowFor(jenisDokumen: number, jenisPenugasan?: number | null): SpiApprovalStep[] {
    const steps = (this.cached ?? []).filter(
      (step) =>
        step.jenisDokumen === jenisDokumen &&
        (step.jenisPenugasan === null || step.jenisPenugasan === jenisPenugasan),
    )
    const byUrutan = new Map<number, SpiApprovalStep>()
    for (const step of steps) {
      const current = byUrutan.get(step.urutan)
      if (!current || (step.jenisPenugasan !== null && current.jenisPenugasan === null)) {
        byUrutan.set(step.urutan, step)
      }
    }
    return [...byUrutan.values()].sort((a, b) => a.urutan - b.urutan)
  }

  private rolesCache: SpiApprovalPeran[] = []
  private fases: SpiTemplateFase[] = []
  private langkahs: SpiTemplateLangkah[] = []

  /** Muat ulang alur, daftar peran, dan templat fase/langkah. */
  async loadAll(): Promise<void> {
    const [steps, roles, template] = await Promise.all([
      this.repo.load(),
      this.repo.loadRoles(),
      this.repo.loadTemplate(),
    ])
    this.cached = steps
    this.rolesCache = roles
    this.fases = template.fases
    this.langkahs = template.langkahs
  }

  roles(): SpiApprovalPeran[] {
    return this.rolesCache
  }

  /** Fase + langkah templat untuk satu jenis penugasan, urut sesuai templat. */
  templateFor(jenisPenugasan: number): { fase: SpiTemplateFase; langkahs: SpiTemplateLangkah[] }[] {
    return this.fases
      .filter((fase) => fase.jenisPenugasan === jenisPenugasan)
      .sort((a, b) => a.urutan - b.urutan)
      .map((fase) => ({
        fase,
        langkahs: this.langkahs
          .filter((langkah) => langkah.faseId === fase.id)
          .sort((a, b) => a.urutan - b.urutan),
      }))
  }

  /** Baris Alur Tahap persis untuk satu cakupan, urut tahap. */
  stepsInScope(scope: SpiApprovalScope): SpiApprovalStep[] {
    const kunci = scope.kunciBlok || SPI_KUNCI_UMUM
    return (this.cached ?? [])
      .filter(
        (step) =>
          step.jenisDokumen === scope.jenisDokumen &&
          step.jenisPenugasan === scope.jenisPenugasan &&
          (step.kunciBlok || SPI_KUNCI_UMUM) === kunci,
      )
      .sort((a, b) => a.urutan - b.urutan)
  }

  /**
   * Simpan rantai penyetuju untuk satu cakupan. Urutan baris yang ada tidak
   * diubah (alternate key memuat urutan): baris diperbarui di tempat, baris
   * baru ditambah di akhir, kelebihan baris dihapus dari akhir.
   */
  async saveChain(scope: SpiApprovalScope, peranIds: string[]): Promise<void> {
    const existing = this.stepsInScope(scope)
    const kunciBlok = scope.kunciBlok || SPI_KUNCI_UMUM
    for (let i = 0; i < peranIds.length; i += 1) {
      const row = existing[i]
      if (row) {
        if (row.peranId !== peranIds[i]) await this.repo.updateStepRole(row.id, peranIds[i])
      } else {
        await this.repo.createStep({ ...scope, kunciBlok }, i + 1, peranIds[i])
      }
    }
    for (let i = existing.length - 1; i >= peranIds.length; i -= 1) {
      await this.repo.deleteStep(existing[i].id)
    }
    this.cached = await this.repo.load()
  }

  /** Semua perubahan templat memuat ulang data agar tampilan selalu sama dengan database. */
  private async afterTemplateChange(): Promise<void> {
    await this.loadAll()
  }

  async tambahFase(jenisPenugasan: number, nama: string): Promise<void> {
    const urutan = this.fases.filter((f) => f.jenisPenugasan === jenisPenugasan).reduce((m, f) => Math.max(m, f.urutan), 0) + 1
    await this.repo.createFase(jenisPenugasan, nama, urutan)
    await this.afterTemplateChange()
  }

  async ubahNamaFase(id: string, nama: string): Promise<void> {
    await this.repo.renameFase(id, nama)
    await this.afterTemplateChange()
  }

  async hapusFase(id: string): Promise<void> {
    await this.repo.deleteFase(id)
    await this.afterTemplateChange()
  }

  /** arah -1 = naik, +1 = turun, dalam daftar fase satu jenis penugasan. */
  async geserFase(id: string, jenisPenugasan: number, arah: -1 | 1): Promise<void> {
    const daftar = this.fases.filter((f) => f.jenisPenugasan === jenisPenugasan).sort((a, b) => a.urutan - b.urutan)
    const index = daftar.findIndex((f) => f.id === id)
    const tetangga = daftar[index + arah]
    if (index < 0 || !tetangga) return
    await this.repo.swapFaseUrutan(daftar[index], tetangga)
    await this.afterTemplateChange()
  }

  async tambahLangkah(faseId: string, edit: SpiTemplateLangkahEdit): Promise<void> {
    const urutan = this.langkahs.filter((l) => l.faseId === faseId).reduce((m, l) => Math.max(m, l.urutan), 0) + 1
    await this.repo.createLangkah(faseId, edit, urutan)
    await this.afterTemplateChange()
  }

  async ubahLangkah(id: string, edit: SpiTemplateLangkahEdit): Promise<void> {
    await this.repo.updateLangkah(id, edit)
    await this.afterTemplateChange()
  }

  async hapusLangkah(id: string): Promise<void> {
    await this.repo.deleteLangkah(id)
    await this.afterTemplateChange()
  }

  async geserLangkah(id: string, faseId: string, arah: -1 | 1): Promise<void> {
    const daftar = this.langkahs.filter((l) => l.faseId === faseId).sort((a, b) => a.urutan - b.urutan)
    const index = daftar.findIndex((l) => l.id === id)
    const tetangga = daftar[index + arah]
    if (index < 0 || !tetangga) return
    await this.repo.swapLangkahUrutan(daftar[index], tetangga)
    await this.afterTemplateChange()
  }

  /** Tepat satu langkah laporan akhir per jenis penugasan: yang lama dimatikan dulu. */
  async aturLaporanAkhir(langkahId: string, jenisPenugasan: number): Promise<void> {
    const faseIds = new Set(this.fases.filter((f) => f.jenisPenugasan === jenisPenugasan).map((f) => f.id))
    const sebelumnya = this.langkahs.find((l) => faseIds.has(l.faseId) && l.laporanAkhir)
    if (sebelumnya?.id === langkahId) return
    await this.repo.setLaporanAkhir(langkahId, sebelumnya?.id ?? null)
    await this.afterTemplateChange()
  }

  /**
   * Ganti seluruh fase dan langkah templat satu jenis penugasan (dipakai impor).
   * Penugasan yang sudah ada tidak tersentuh karena langkahnya salinan.
   */
  async gantiTemplat(jenisPenugasan: number, fases: FaseConfig[], kodeFinal?: string): Promise<void> {
    const faseLama = this.fases.filter((f) => f.jenisPenugasan === jenisPenugasan)
    for (const fase of faseLama) {
      for (const langkah of this.langkahs.filter((l) => l.faseId === fase.id)) await this.repo.deleteLangkah(langkah.id)
      await this.repo.deleteFase(fase.id)
    }
    let idFinal: string | null = null
    for (let i = 0; i < fases.length; i += 1) {
      const faseId = await this.repo.createFase(jenisPenugasan, fases[i].nama, i + 1)
      for (let j = 0; j < fases[i].langkah.length; j += 1) {
        const langkah = fases[i].langkah[j]
        const id = await this.repo.createLangkah(
          faseId,
          {
            kode: langkah.kode,
            rincian: langkah.rincian,
            deliverable: langkah.deliverable,
            subKegiatanDari: langkah.subKegiatanDari,
            kelompok: langkah.kelompok,
            perluPersetujuan: langkah.perluPersetujuan,
          },
          j + 1,
        )
        if (kodeFinal && langkah.kode.toLowerCase() === kodeFinal.toLowerCase()) idFinal = id
      }
    }
    if (idFinal) await this.repo.setLaporanAkhir(idFinal, null)
    await this.afterTemplateChange()
  }
}
