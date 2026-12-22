import type { IOperationResult } from '@microsoft/power-apps/data'
import { KUNCI_EXTEND_DEADLINE, PREFIKS_LARANGAN_EXTEND } from '../../application/spi/penugasanExtend'
import {
  SPI_KUNCI_UMUM,
  SPI_NAMA_TAHAP_KETUA_TIM,
  SPI_PERAN_KETUA_TIM_ID,
  SPI_PREFIKS_ATURAN_KETUA_TIM,
  type SpiApprovalPeran,
  type SpiApprovalRepository,
  type SpiApprovalScope,
  type SpiApprovalStep,
  type SpiLaranganPengaju,
  type SpiSalinanAlur,
  type SpiTemplateFase,
  type SpiTemplateLangkah,
  type SpiTemplateLangkahEdit,
} from '../../application/spi/spiTypes'
import { Asdp_spi_templat_fasesService } from '../../generated/services/Asdp_spi_templat_fasesService'
import { Asdp_spi_templat_langkahsService } from '../../generated/services/Asdp_spi_templat_langkahsService'
import {
  Asdp_spi_alur_tahapsasdp_spi_jenis_dokumen as JenisDokumenChoice,
  Asdp_spi_alur_tahapsasdp_spi_jenis_penugasan as JenisPenugasanChoice,
} from '../../generated/models/Asdp_spi_alur_tahapsModel'
import type { Asdp_spi_alur_tahaps } from '../../generated/models/Asdp_spi_alur_tahapsModel'
import type { Asdp_spi_perans } from '../../generated/models/Asdp_spi_peransModel'
import { Asdp_spi_alur_tahapsService } from '../../generated/services/Asdp_spi_alur_tahapsService'
import { Asdp_asdp_spi_larangan_pengajusService } from '../../generated/services/Asdp_asdp_spi_larangan_pengajusService'
import type { Asdp_asdp_spi_larangan_pengajus } from '../../generated/models/Asdp_asdp_spi_larangan_pengajusModel'
import { Asdp_spi_penugasan_alursService } from '../../generated/services/Asdp_spi_penugasan_alursService'
import type { Asdp_spi_penugasan_alurs } from '../../generated/models/Asdp_spi_penugasan_alursModel'
import { Asdp_spi_peransService } from '../../generated/services/Asdp_spi_peransService'

function ensureSuccess<T>(result: IOperationResult<T>): T {
  if (!result.success) throw new Error(result.error?.message || 'Operasi Dataverse gagal.')
  return result.data
}

const ALUR_ID = 'asdp_spi_alur_tahapid' as const
const ALUR_ATURAN = 'asdp_spi_nama_aturan' as const
const ALUR_URUTAN = 'asdp_spi_urutan_tahap' as const
const ALUR_JENIS_DOK = 'asdp_spi_jenis_dokumen' as const
const ALUR_JENIS_PENUGASAN = 'asdp_spi_jenis_penugasan' as const
const ALUR_PENYETUJU = '_asdp_spi_peran_penyetuju_value' as const
const ALUR_KUNCI = 'asdp_spi_kunci_blok' as const
const PERAN_ID = 'asdp_spi_peranid' as const
const PERAN_NAMA = 'asdp_spi_nama_peran' as const
const PERAN_BAWAAN = 'asdp_spi_bawaan_sistem' as const
const STATE = 'statecode' as const
const SALINAN_ID = 'asdp_spi_penugasan_alurid' as const
const SALINAN_ATURAN = 'asdp_spi_nama_aturan' as const
const SALINAN_JENIS_DOK = 'asdp_jenisdokumen' as const
const SALINAN_KUNCI = 'asdp_spi_kunci_blok' as const
const SALINAN_URUTAN = 'asdp_spi_urutan_tahap' as const
const SALINAN_PERAN = '_asdp_peranpenyetuju_value' as const
const SALINAN_PENUGASAN = '_asdp_penugasan_value' as const
const LARANGAN_ID = 'asdp_asdp_spi_larangan_pengajuid' as const
const LARANGAN_ATURAN = 'asdp_asdp_spi_nama_aturan' as const
const LARANGAN_JENIS_DOK = 'asdp_asdp_spi_jenis_dokumen' as const
const LARANGAN_PERAN = '_asdp_asdp_spi_peran_value' as const

function toChoiceOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  return Number.isFinite(num) && num > 0 ? num : null
}

function formatNamaAturanAlur(scope: SpiApprovalScope, urutan: number, adalahKetuaTim: boolean): string {
  const dok = JenisDokumenChoice[scope.jenisDokumen as keyof typeof JenisDokumenChoice] ?? ''
  const pen =
    scope.jenisPenugasan === null
      ? ''
      : JenisPenugasanChoice[scope.jenisPenugasan as keyof typeof JenisPenugasanChoice] ?? ''
  const dasar = `${dok}|${pen}|${scope.kunciBlok}|${urutan}`
  return (adalahKetuaTim ? `${SPI_PREFIKS_ATURAN_KETUA_TIM}|${dasar}` : dasar).slice(0, 100)
}

function formatNamaAturanSalinan(item: SpiSalinanAlur, adalahKetuaTim: boolean): string {
  const dok = JenisDokumenChoice[item.jenisDokumen as keyof typeof JenisDokumenChoice] ?? ''
  const dasar = `${dok}|${item.kunciBlok}|${item.urutan}`
  return (adalahKetuaTim ? `${SPI_PREFIKS_ATURAN_KETUA_TIM}|${dasar}` : dasar).slice(0, 100)
}

function adalahAturanKetuaTim(namaAturan: string | null | undefined): boolean {
  return (namaAturan ?? '').startsWith(SPI_PREFIKS_ATURAN_KETUA_TIM)
}

/** Alur Tahap + nama Peran penyetuju, semuanya dari Dataverse. */
export class DataverseSpiApprovalRepository implements SpiApprovalRepository {
  private fallbackPeranIdCache: string | null = null

  /**
   * Lookup `asdp_spi_peran_penyetuju` wajib diisi di Dataverse. Untuk tahap dinamis
   * `Ketua Tim Penugasan`, tautkan lookup ke peran bawaan sistem (Superuser) agar
   * tidak pernah memberi wewenang tak sengaja ke peran non-admin, sementara penanda
   * `[KETUA_TIM]` pada `asdp_spi_nama_aturan` menentukan perilaku di aplikasi.
   */
  private async resolveFallbackPeranId(): Promise<string> {
    if (this.fallbackPeranIdCache) return this.fallbackPeranIdCache
    const rows: Asdp_spi_perans[] =
      ensureSuccess(
        await Asdp_spi_peransService.getAll({
          select: [PERAN_ID, PERAN_NAMA, PERAN_BAWAAN, STATE],
          filter: `${STATE} eq 0`,
        }),
      ) ?? []
    const pilih =
      rows.find((row) => row[PERAN_BAWAAN] === true) ??
      rows.find((row) => (row[PERAN_NAMA] ?? '').toLowerCase() === 'superuser') ??
      rows[0]
    if (!pilih) throw new Error('Belum ada peran aktif di tabel Peran SPI.')
    this.fallbackPeranIdCache = pilih[PERAN_ID]
    return this.fallbackPeranIdCache
  }

  async load(): Promise<SpiApprovalStep[]> {
    const [alurResult, peranResult] = await Promise.all([
      Asdp_spi_alur_tahapsService.getAll({
        select: [
          ALUR_ID,
          ALUR_ATURAN,
          ALUR_URUTAN,
          ALUR_JENIS_DOK,
          ALUR_JENIS_PENUGASAN,
          ALUR_PENYETUJU,
          ALUR_KUNCI,
          STATE,
        ],
        filter: `${STATE} eq 0`,
        orderBy: [`${ALUR_URUTAN} asc`],
      }),
      Asdp_spi_peransService.getAll({
        select: [PERAN_ID, PERAN_NAMA, PERAN_BAWAAN, STATE],
        filter: `${STATE} eq 0`,
      }),
    ])

    const peranRows: Asdp_spi_perans[] = ensureSuccess(peranResult) ?? []
    const peranById = new Map<string, string>()
    for (const row of peranRows) {
      peranById.set(row[PERAN_ID], row[PERAN_NAMA] ?? '')
    }
    const fallback =
      peranRows.find((row) => row[PERAN_BAWAAN] === true) ??
      peranRows.find((row) => (row[PERAN_NAMA] ?? '').toLowerCase() === 'superuser') ??
      peranRows[0]
    if (fallback) this.fallbackPeranIdCache = fallback[PERAN_ID]

    return (ensureSuccess(alurResult) ?? []).map((row: Asdp_spi_alur_tahaps) => {
      const namaAturan = row[ALUR_ATURAN] ?? ''
      const isKetuaTim = adalahAturanKetuaTim(namaAturan)
      return {
        id: row[ALUR_ID],
        namaAturan,
        urutan: Number(row[ALUR_URUTAN] ?? 0),
        jenisDokumen: Number(row[ALUR_JENIS_DOK]),
        // Dataverse mengembalikan null (bukan undefined) untuk choice kosong; nilai choice selalu >= 10.
        jenisPenugasan: toChoiceOrNull(row[ALUR_JENIS_PENUGASAN]),
        peranPenyetuju: isKetuaTim
          ? SPI_NAMA_TAHAP_KETUA_TIM
          : (peranById.get(row[ALUR_PENYETUJU] ?? '') ?? 'Peran tidak ditemukan'),
        peranId: isKetuaTim ? SPI_PERAN_KETUA_TIM_ID : (row[ALUR_PENYETUJU] ?? ''),
        kunciBlok: row[ALUR_KUNCI] ?? '',
      }
    })
  }

  async loadRoles(): Promise<SpiApprovalPeran[]> {
    const rows: Asdp_spi_perans[] =
      ensureSuccess(
        await Asdp_spi_peransService.getAll({
          select: [PERAN_ID, PERAN_NAMA, STATE],
          filter: `${STATE} eq 0`,
          orderBy: [`${PERAN_NAMA} asc`],
        }),
      ) ?? []
    return rows.map((row) => ({ id: row[PERAN_ID], nama: row[PERAN_NAMA] ?? '' }))
  }

  async loadTemplate(): Promise<{ fases: SpiTemplateFase[]; langkahs: SpiTemplateLangkah[] }> {
    const [faseResult, langkahResult] = await Promise.all([
      Asdp_spi_templat_fasesService.getAll({
        select: [
          'asdp_spi_templat_faseid',
          'asdp_spi_nama_fase',
          'asdp_spi_urutan_fase',
          'asdp_spi_jenis_penugasan',
          'asdp_spi_aktif',
          STATE,
        ],
        filter: `${STATE} eq 0`,
        orderBy: ['asdp_spi_urutan_fase asc'],
      }),
      Asdp_spi_templat_langkahsService.getAll({
        select: [
          'asdp_spi_templat_langkahid',
          '_asdp_spi_templat_fase_value',
          'asdp_spi_kode',
          'asdp_spi_rincian_prosedur',
          'asdp_spi_kelompok_persetujuan',
          'asdp_spi_perlu_persetujuan',
          'asdp_spi_urutan_langkah',
          'asdp_spi_deliverable',
          'asdp_spi_sub_kegiatan_dari',
          'asdp_spi_langkah_laporan_akhir',
          STATE,
        ],
        filter: `${STATE} eq 0`,
        orderBy: ['asdp_spi_urutan_langkah asc'],
      }),
    ])
    const fases = (ensureSuccess(faseResult) ?? [])
      .filter((row) => row.asdp_spi_aktif !== false)
      .map((row) => ({
        id: row.asdp_spi_templat_faseid,
        nama: row.asdp_spi_nama_fase ?? '',
        urutan: Number(row.asdp_spi_urutan_fase ?? 0),
        jenisPenugasan: Number(row.asdp_spi_jenis_penugasan),
      }))
    const langkahs = (ensureSuccess(langkahResult) ?? []).map((row) => ({
      id: row.asdp_spi_templat_langkahid,
      faseId: row._asdp_spi_templat_fase_value ?? '',
      kode: row.asdp_spi_kode ?? '',
      rincian: row.asdp_spi_rincian_prosedur ?? '',
      kelompok: row.asdp_spi_kelompok_persetujuan ?? '',
      perluPersetujuan: row.asdp_spi_perlu_persetujuan === true || String(row.asdp_spi_perlu_persetujuan) === 'true',
      urutan: Number(row.asdp_spi_urutan_langkah ?? 0),
      deliverable: row.asdp_spi_deliverable ?? '',
      subKegiatanDari: row.asdp_spi_sub_kegiatan_dari ?? '',
      laporanAkhir: row.asdp_spi_langkah_laporan_akhir === true || String(row.asdp_spi_langkah_laporan_akhir) === 'true',
    }))
    return { fases, langkahs }
  }

  async loadSalinanAlur(penugasanId: string): Promise<SpiSalinanAlur[]> {
    const result = await Asdp_spi_penugasan_alursService.getAll({
      select: [SALINAN_ID, SALINAN_ATURAN, SALINAN_JENIS_DOK, SALINAN_KUNCI, SALINAN_URUTAN, SALINAN_PERAN, STATE],
      filter: `${STATE} eq 0 and ${SALINAN_PENUGASAN} eq ${penugasanId}`,
      orderBy: [`${SALINAN_URUTAN} asc`],
    })
    return (ensureSuccess(result) ?? []).map((row: Asdp_spi_penugasan_alurs) => {
      const isKetuaTim = adalahAturanKetuaTim(row[SALINAN_ATURAN])
      return {
        jenisDokumen: Number(row[SALINAN_JENIS_DOK]),
        kunciBlok: row[SALINAN_KUNCI] ?? '',
        urutan: Number(row[SALINAN_URUTAN] ?? 0),
        peranId: isKetuaTim ? SPI_PERAN_KETUA_TIM_ID : (row[SALINAN_PERAN] ?? ''),
      }
    })
  }

  async simpanSalinanAlur(penugasanId: string, baris: SpiSalinanAlur[]): Promise<void> {
    const lama = ensureSuccess(await Asdp_spi_penugasan_alursService.getAll({
      select: [SALINAN_ID, STATE],
      filter: `${STATE} eq 0 and ${SALINAN_PENUGASAN} eq ${penugasanId}`,
    })) ?? []
    for (const row of lama as Asdp_spi_penugasan_alurs[]) {
      ensureSuccess(await Asdp_spi_penugasan_alursService.delete(row[SALINAN_ID]))
    }
    for (const item of baris) {
      const isKetuaTim = item.peranId === SPI_PERAN_KETUA_TIM_ID
      const bindPeranId = isKetuaTim ? await this.resolveFallbackPeranId() : item.peranId
      ensureSuccess(
        await Asdp_spi_penugasan_alursService.create({
          asdp_spi_nama_aturan: formatNamaAturanSalinan(item, isKetuaTim),
          asdp_jenisdokumen: item.jenisDokumen as Asdp_spi_penugasan_alurs['asdp_jenisdokumen'],
          asdp_spi_kunci_blok: item.kunciBlok,
          asdp_spi_urutan_tahap: item.urutan,
          'asdp_Penugasan@odata.bind': `/asdp_spi_penugasans(${penugasanId})`,
          'asdp_Peranpenyetuju@odata.bind': `/asdp_spi_perans(${bindPeranId})`,
          statecode: 0,
        }),
      )
    }
  }

  async loadLarangan(): Promise<SpiLaranganPengaju[]> {
    const result = await Asdp_asdp_spi_larangan_pengajusService.getAll({
      select: [LARANGAN_ID, LARANGAN_ATURAN, LARANGAN_JENIS_DOK, LARANGAN_PERAN, STATE],
      filter: `${STATE} eq 0`,
    })
    return (ensureSuccess(result) ?? []).map((row: Asdp_asdp_spi_larangan_pengajus) => {
      const namaAturan = row[LARANGAN_ATURAN] ?? ''
      const kunciBlok = namaAturan.startsWith(PREFIKS_LARANGAN_EXTEND) ? KUNCI_EXTEND_DEADLINE : SPI_KUNCI_UMUM
      return {
        id: row[LARANGAN_ID],
        jenisDokumen: Number(row[LARANGAN_JENIS_DOK]),
        peranId: row[LARANGAN_PERAN] ?? '',
        kunciBlok,
      }
    })
  }

  async createLarangan(jenisDokumen: number, peranId: string, kunciBlok: string = SPI_KUNCI_UMUM): Promise<void> {
    const dok = JenisDokumenChoice[jenisDokumen as keyof typeof JenisDokumenChoice] ?? ''
    const namaAturan =
      kunciBlok === KUNCI_EXTEND_DEADLINE
        ? `${PREFIKS_LARANGAN_EXTEND}|Larangan pengaju|Extend Deadline`
        : `Larangan pengaju|${dok}`
    ensureSuccess(
      await Asdp_asdp_spi_larangan_pengajusService.create({
        asdp_asdp_spi_nama_aturan: namaAturan.slice(0, 200),
        asdp_asdp_spi_jenis_dokumen: jenisDokumen as Asdp_asdp_spi_larangan_pengajus['asdp_asdp_spi_jenis_dokumen'],
        'asdp_asdp_spi_peran@odata.bind': `/asdp_spi_perans(${peranId})`,
        statecode: 0,
      }),
    )
  }

  async deleteLarangan(id: string): Promise<void> {
    ensureSuccess(await Asdp_asdp_spi_larangan_pengajusService.delete(id))
  }

  async createStep(scope: SpiApprovalScope, urutan: number, peranId: string): Promise<void> {
    const isKetuaTim = peranId === SPI_PERAN_KETUA_TIM_ID
    const bindPeranId = isKetuaTim ? await this.resolveFallbackPeranId() : peranId
    ensureSuccess(
      await Asdp_spi_alur_tahapsService.create({
        asdp_spi_nama_aturan: formatNamaAturanAlur(scope, urutan, isKetuaTim),
        asdp_spi_jenis_dokumen: scope.jenisDokumen as Asdp_spi_alur_tahaps['asdp_spi_jenis_dokumen'],
        ...(scope.jenisPenugasan === null
          ? {}
          : { asdp_spi_jenis_penugasan: scope.jenisPenugasan as Asdp_spi_alur_tahaps['asdp_spi_jenis_penugasan'] }),
        asdp_spi_kunci_blok: scope.kunciBlok,
        asdp_spi_urutan_tahap: urutan,
        'asdp_spi_peran_penyetuju@odata.bind': `/asdp_spi_perans(${bindPeranId})`,
        statecode: 0,
      }),
    )
  }

  async updateStepRole(
    id: string,
    peranId: string,
    meta?: { scope: SpiApprovalScope; urutan: number },
  ): Promise<void> {
    const isKetuaTim = peranId === SPI_PERAN_KETUA_TIM_ID
    const bindPeranId = isKetuaTim ? await this.resolveFallbackPeranId() : peranId
    ensureSuccess(
      await Asdp_spi_alur_tahapsService.update(id, {
        'asdp_spi_peran_penyetuju@odata.bind': `/asdp_spi_perans(${bindPeranId})`,
        ...(meta ? { asdp_spi_nama_aturan: formatNamaAturanAlur(meta.scope, meta.urutan, isKetuaTim) } : {}),
      }),
    )
  }

  async deleteStep(id: string): Promise<void> {
    ensureSuccess(await Asdp_spi_alur_tahapsService.delete(id))
  }

  async createFase(jenisPenugasan: number, nama: string, urutan: number): Promise<string> {
    const created = ensureSuccess(
      await Asdp_spi_templat_fasesService.create({
        asdp_spi_nama_fase: nama,
        asdp_spi_jenis_penugasan: jenisPenugasan as 10 | 20 | 30,
        asdp_spi_urutan_fase: urutan,
        asdp_spi_aktif: true,
        statecode: 0,
      }),
    )
    return created.asdp_spi_templat_faseid
  }

  async renameFase(id: string, nama: string): Promise<void> {
    ensureSuccess(await Asdp_spi_templat_fasesService.update(id, { asdp_spi_nama_fase: nama }))
  }

  async deleteFase(id: string): Promise<void> {
    ensureSuccess(await Asdp_spi_templat_fasesService.delete(id))
  }

  /** Alternate key memuat urutan, jadi tukar lewat nilai sementara agar tidak bentrok. */
  async swapFaseUrutan(a: SpiTemplateFase, b: SpiTemplateFase): Promise<void> {
    const sementara = Math.max(a.urutan, b.urutan) + 1000
    ensureSuccess(await Asdp_spi_templat_fasesService.update(a.id, { asdp_spi_urutan_fase: sementara }))
    ensureSuccess(await Asdp_spi_templat_fasesService.update(b.id, { asdp_spi_urutan_fase: a.urutan }))
    ensureSuccess(await Asdp_spi_templat_fasesService.update(a.id, { asdp_spi_urutan_fase: b.urutan }))
  }

  async createLangkah(faseId: string, edit: SpiTemplateLangkahEdit, urutan: number): Promise<string> {
    const record = {
      'asdp_spi_templat_fase@odata.bind': `/asdp_spi_templat_fases(${faseId})`,
      asdp_spi_rincian_prosedur: edit.rincian,
      asdp_spi_kode: edit.kode,
      asdp_spi_deliverable: edit.deliverable,
      asdp_spi_sub_kegiatan_dari: edit.subKegiatanDari,
      asdp_spi_kelompok_persetujuan: edit.kelompok || '-',
      asdp_spi_perlu_persetujuan: edit.perluPersetujuan,
      asdp_spi_langkah_laporan_akhir: false,
      asdp_spi_urutan_langkah: urutan,
      statecode: 0,
    }
    const created = ensureSuccess(
      await Asdp_spi_templat_langkahsService.create(
        record as unknown as Parameters<typeof Asdp_spi_templat_langkahsService.create>[0],
      ),
    )
    return created.asdp_spi_templat_langkahid
  }

  async updateLangkah(id: string, edit: SpiTemplateLangkahEdit): Promise<void> {
    ensureSuccess(
      await Asdp_spi_templat_langkahsService.update(id, {
        asdp_spi_rincian_prosedur: edit.rincian,
        asdp_spi_kode: edit.kode,
        asdp_spi_deliverable: edit.deliverable,
        asdp_spi_sub_kegiatan_dari: edit.subKegiatanDari,
        asdp_spi_kelompok_persetujuan: edit.kelompok || '-',
        asdp_spi_perlu_persetujuan: edit.perluPersetujuan,
      }),
    )
  }

  async deleteLangkah(id: string): Promise<void> {
    ensureSuccess(await Asdp_spi_templat_langkahsService.delete(id))
  }

  async swapLangkahUrutan(a: SpiTemplateLangkah, b: SpiTemplateLangkah): Promise<void> {
    const sementara = Math.max(a.urutan, b.urutan) + 1000
    ensureSuccess(await Asdp_spi_templat_langkahsService.update(a.id, { asdp_spi_urutan_langkah: sementara }))
    ensureSuccess(await Asdp_spi_templat_langkahsService.update(b.id, { asdp_spi_urutan_langkah: a.urutan }))
    ensureSuccess(await Asdp_spi_templat_langkahsService.update(a.id, { asdp_spi_urutan_langkah: b.urutan }))
  }

  async setLaporanAkhir(langkahId: string, sebelumnyaId: string | null): Promise<void> {
    if (sebelumnyaId) {
      ensureSuccess(await Asdp_spi_templat_langkahsService.update(sebelumnyaId, { asdp_spi_langkah_laporan_akhir: false }))
    }
    ensureSuccess(await Asdp_spi_templat_langkahsService.update(langkahId, { asdp_spi_langkah_laporan_akhir: true }))
  }
}
