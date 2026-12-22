import type { FaseConfig } from './prosedurConfig'
import { KUNCI_EXTEND_DEADLINE } from './penugasanExtend'
import {
  SPI_KUNCI_UMUM,
  SPI_NAMA_TAHAP_KETUA_TIM,
  SPI_PERAN_KETUA_TIM_ID,
  type SpiApprovalPeran,
  type SpiApprovalRepository,
  type SpiApprovalScope,
  type SpiApprovalStep,
  type SpiLaranganPengaju,
  type SpiRole,
  type SpiSalinanAlur,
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
/** Kunci blok alur Realisasi biaya (jenis dokumen Penugasan); tidak bentrok dengan alur persetujuan penugasan. */
export const KUNCI_REALISASI_BIAYA = 'REALISASI_BIAYA'
export { KUNCI_EXTEND_DEADLINE }

export class SpiApprovalService {
  private readonly repo: SpiApprovalRepository
  private cached: SpiApprovalStep[] | null = null

  constructor(repo: SpiApprovalRepository) {
    this.repo = repo
  }

  async load(force = false): Promise<void> {
    if (this.cached && !force) return
    const [steps, larangan] = await Promise.all([this.repo.load(), this.muatLarangan()])
    this.cached = steps
    this.larangan = larangan
  }

  private larangan: SpiLaranganPengaju[] = []

  /** Galat membaca larangan tidak boleh menghalangi alur persetujuan; daftar dianggap kosong. */
  private async muatLarangan(): Promise<SpiLaranganPengaju[]> {
    try {
      return await this.repo.loadLarangan()
    } catch {
      return []
    }
  }
  private peranSaatIni: Pick<SpiRole, 'id' | 'gabunganIds'> | null = null

  /** Peran pengguna yang sedang aktif; dipakai untuk memeriksa larangan mengajukan. */
  setPeranSaatIni(peran: Pick<SpiRole, 'id' | 'gabunganIds'> | null): void {
    this.peranSaatIni = peran
  }

  laranganUntuk(jenisDokumen: number, kunciBlok: string = SPI_KUNCI_UMUM): SpiLaranganPengaju[] {
    const kunci = kunciBlok || SPI_KUNCI_UMUM
    return this.larangan.filter(
      (item) => item.jenisDokumen === jenisDokumen && (item.kunciBlok || SPI_KUNCI_UMUM) === kunci,
    )
  }

  async tambahLarangan(jenisDokumen: number, peranId: string, kunciBlok: string = SPI_KUNCI_UMUM): Promise<void> {
    const kunci = kunciBlok || SPI_KUNCI_UMUM
    if (this.laranganUntuk(jenisDokumen, kunci).some((item) => item.peranId === peranId)) return
    await this.repo.createLarangan(jenisDokumen, peranId, kunci)
    this.larangan = await this.repo.loadLarangan()
  }

  async hapusLarangan(id: string): Promise<void> {
    await this.repo.deleteLarangan(id)
    this.larangan = await this.repo.loadLarangan()
  }

  /**
   * Peran (atau gabungan peran) boleh mengajukan kecuali semua peran miliknya
   * ada di daftar larangan jenis dokumen itu. Tanpa peran aktif: tidak dibatasi.
   */
  bolehMengajukan(jenisDokumen: number, kunciBlok: string = SPI_KUNCI_UMUM): boolean {
    const peran = this.peranSaatIni
    if (!peran) return true
    const ids = peran.gabunganIds && peran.gabunganIds.length > 0 ? peran.gabunganIds : [peran.id]
    const dilarang = new Set(this.laranganUntuk(jenisDokumen, kunciBlok).map((item) => item.peranId))
    return !ids.every((id) => dilarang.has(id))
  }

  laranganExtendDeadline(): SpiLaranganPengaju[] {
    return this.laranganUntuk(SPI_JENIS_DOKUMEN.penugasan, KUNCI_EXTEND_DEADLINE)
  }

  async tambahLaranganExtendDeadline(peranId: string): Promise<void> {
    await this.tambahLarangan(SPI_JENIS_DOKUMEN.penugasan, peranId, KUNCI_EXTEND_DEADLINE)
  }

  bolehMengajukanExtendDeadline(): boolean {
    return this.bolehMengajukan(SPI_JENIS_DOKUMEN.penugasan, KUNCI_EXTEND_DEADLINE)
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
    const [steps, larangan, roles, template] = await Promise.all([
      this.repo.load(),
      this.muatLarangan(),
      this.repo.loadRoles(),
      this.repo.loadTemplate(),
    ])
    this.cached = steps
    this.larangan = larangan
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
        if (row.peranId !== peranIds[i]) {
          await this.repo.updateStepRole(row.id, peranIds[i], { scope: { ...scope, kunciBlok }, urutan: i + 1 })
        }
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

  private salinan = new Map<string, SpiSalinanAlur[]>()

  /** Muat salinan alur milik satu penugasan (ada bila penugasan sudah pernah disetujui). */
  async muatSalinan(penugasanId: string): Promise<void> {
    try {
      this.salinan.set(penugasanId, await this.repo.loadSalinanAlur(penugasanId))
    } catch {
      // Tanpa salinan, alur terbaru dipakai seperti sebelumnya.
      this.salinan.set(penugasanId, [])
    }
  }

  punyaSalinan(penugasanId: string): boolean {
    return (this.salinan.get(penugasanId) ?? []).length > 0
  }

  /**
   * Penugasan yang sudah disetujui tetapi belum punya salinan (disetujui sebelum fitur ini ada,
   * atau penyimpanan salinan gagal) dibekukan dari alur yang berlaku saat ini. Tidak berbuat apa-apa
   * bila alur Output langkah kosong, agar salinan tidak dibuat dari alur yang sudah dihapus.
   */
  async bekukanBilaBelum(penugasanId: string, jenisPenugasan: number): Promise<void> {
    if (this.punyaSalinan(penugasanId)) return
    await this.loadAll()
    const adaAlur = this.all().some((step) => step.jenisDokumen === SPI_JENIS_DOKUMEN.outputLangkah)
    if (!adaAlur) return
    await this.bekukanAlurPenugasan(penugasanId, jenisPenugasan)
  }

  /**
   * Bekukan alur Output langkah yang berlaku sekarang ke penugasan ini. Dipanggil saat
   * penugasan disetujui agar perubahan Alur Persetujuan sesudahnya tidak memengaruhinya.
   */
  async bekukanAlurPenugasan(penugasanId: string, jenisPenugasan: number): Promise<void> {
    const kunciSet = new Set<string>([SPI_KUNCI_UMUM])
    for (const step of this.all()) {
      if (step.jenisDokumen !== SPI_JENIS_DOKUMEN.outputLangkah) continue
      if (step.jenisPenugasan !== null && step.jenisPenugasan !== jenisPenugasan) continue
      kunciSet.add(step.kunciBlok || SPI_KUNCI_UMUM)
    }
    const baris: SpiSalinanAlur[] = []
    for (const kunci of kunciSet) {
      for (const step of this.flowForLangkah(jenisPenugasan, kunci)) {
        baris.push({ jenisDokumen: SPI_JENIS_DOKUMEN.outputLangkah, kunciBlok: kunci, urutan: step.urutan, peranId: step.peranId })
      }
    }
    await this.repo.simpanSalinanAlur(penugasanId, baris)
    this.salinan.set(penugasanId, baris)
  }

  /** Alur Output langkah untuk satu langkah penugasan: salinan saat disetujui bila ada, selain itu alur terbaru. */
  flowForLangkahPenugasan(penugasanId: string, jenisPenugasan: number, kunciBlok: string): SpiApprovalStep[] {
    const salinan = this.salinan.get(penugasanId) ?? []
    if (salinan.length > 0) {
      const kunci = kunciBlok && kunciBlok !== '-' ? kunciBlok : SPI_KUNCI_UMUM
      const pilih = (k: string) => salinan.filter((item) => item.kunciBlok === k).sort((a, b) => a.urutan - b.urutan)
      const baris = pilih(kunci).length > 0 ? pilih(kunci) : pilih(SPI_KUNCI_UMUM)
      if (baris.length > 0) {
        const namaPeran = new Map(this.rolesCache.map((role) => [role.id, role.nama]))
        return baris.map((item) => ({
          id: `${penugasanId}:${item.kunciBlok}:${item.urutan}`,
          namaAturan: '',
          urutan: item.urutan,
          jenisDokumen: item.jenisDokumen,
          jenisPenugasan,
          peranPenyetuju:
            item.peranId === SPI_PERAN_KETUA_TIM_ID
              ? SPI_NAMA_TAHAP_KETUA_TIM
              : (namaPeran.get(item.peranId) ?? 'Peran tidak ditemukan'),
          peranId: item.peranId,
          kunciBlok: item.kunciBlok,
        }))
      }
    }
    return this.flowForLangkah(jenisPenugasan, kunciBlok)
  }

  /** Alur khusus Realisasi biaya per jenis penugasan: dokumen Penugasan dengan kunci blok tersendiri. */
  flowRealisasiBiaya(jenisPenugasan: number): SpiApprovalStep[] {
    return this.stepsInScope({
      jenisDokumen: SPI_JENIS_DOKUMEN.penugasan,
      jenisPenugasan,
      kunciBlok: KUNCI_REALISASI_BIAYA,
    })
  }

  /**
   * Alur Prosedur Extend Deadline (berlaku untuk Extend deadline penugasan maupun langkah).
   * Bila ada alur khusus untuk jenis penugasan tertentu, itu yang dipakai; selain itu alur umum.
   */
  flowExtendDeadline(jenisPenugasan?: number | null): SpiApprovalStep[] {
    if (jenisPenugasan !== undefined && jenisPenugasan !== null) {
      const khusus = this.stepsInScope({
        jenisDokumen: SPI_JENIS_DOKUMEN.penugasan,
        jenisPenugasan,
        kunciBlok: KUNCI_EXTEND_DEADLINE,
      })
      if (khusus.length > 0) return khusus
    }
    return this.stepsInScope({
      jenisDokumen: SPI_JENIS_DOKUMEN.penugasan,
      jenisPenugasan: null,
      kunciBlok: KUNCI_EXTEND_DEADLINE,
    })
  }

  /**
   * Alur Tindak lanjut temuan per jenis penugasan; bila tidak diatur khusus
   * untuk jenis penugasan tersebut, memakai alur umum Tindak lanjut temuan.
   */
  flowTindakLanjut(jenisPenugasan: number): SpiApprovalStep[] {
    const khusus = this.stepsInScope({
      jenisDokumen: SPI_JENIS_DOKUMEN.tindakLanjutTemuan,
      jenisPenugasan,
      kunciBlok: SPI_KUNCI_UMUM,
    })
    if (khusus.length > 0) return khusus
    return this.stepsInScope({
      jenisDokumen: SPI_JENIS_DOKUMEN.tindakLanjutTemuan,
      jenisPenugasan: null,
      kunciBlok: SPI_KUNCI_UMUM,
    })
  }

  flowForLangkah(jenisPenugasan: number, kunciBlok: string): SpiApprovalStep[] {
    const kunci = kunciBlok && kunciBlok !== '-' ? kunciBlok : SPI_KUNCI_UMUM
    const exact = this.stepsInScope({
      jenisDokumen: SPI_JENIS_DOKUMEN.outputLangkah,
      jenisPenugasan,
      kunciBlok: kunci,
    })
    if (exact.length > 0) return exact

    return this.flowFor(SPI_JENIS_DOKUMEN.outputLangkah, jenisPenugasan)
      .filter((step) => (step.kunciBlok || SPI_KUNCI_UMUM) === SPI_KUNCI_UMUM)
  }
}
