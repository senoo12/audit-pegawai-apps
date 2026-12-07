import type { IOperationResult } from '@microsoft/power-apps/data'
import type {
  SpiApprovalPeran,
  SpiApprovalRepository,
  SpiApprovalScope,
  SpiApprovalStep,
  SpiTemplateFase,
  SpiTemplateLangkah,
  SpiTemplateLangkahEdit,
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
const STATE = 'statecode' as const

function toChoiceOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  return Number.isFinite(num) && num > 0 ? num : null
}

/** Alur Tahap + nama Peran penyetuju, semuanya dari Dataverse. */
export class DataverseSpiApprovalRepository implements SpiApprovalRepository {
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
        select: [PERAN_ID, PERAN_NAMA, STATE],
        filter: `${STATE} eq 0`,
      }),
    ])

    const peranRows: Asdp_spi_perans[] = ensureSuccess(peranResult) ?? []
    const peranById = new Map<string, string>()
    for (const row of peranRows) {
      peranById.set(row[PERAN_ID], row[PERAN_NAMA] ?? '')
    }

    return (ensureSuccess(alurResult) ?? []).map((row: Asdp_spi_alur_tahaps) => ({
      id: row[ALUR_ID],
      namaAturan: row[ALUR_ATURAN] ?? '',
      urutan: Number(row[ALUR_URUTAN] ?? 0),
      jenisDokumen: Number(row[ALUR_JENIS_DOK]),
      // Dataverse mengembalikan null (bukan undefined) untuk choice kosong; nilai choice selalu >= 10.
      jenisPenugasan: toChoiceOrNull(row[ALUR_JENIS_PENUGASAN]),
      peranPenyetuju: peranById.get(row[ALUR_PENYETUJU] ?? '') ?? 'Peran tidak ditemukan',
      peranId: row[ALUR_PENYETUJU] ?? '',
      kunciBlok: row[ALUR_KUNCI] ?? '',
    }))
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

  async createStep(scope: SpiApprovalScope, urutan: number, peranId: string): Promise<void> {
    const dok = JenisDokumenChoice[scope.jenisDokumen as keyof typeof JenisDokumenChoice] ?? ''
    const pen =
      scope.jenisPenugasan === null
        ? ''
        : JenisPenugasanChoice[scope.jenisPenugasan as keyof typeof JenisPenugasanChoice] ?? ''
    ensureSuccess(
      await Asdp_spi_alur_tahapsService.create({
        asdp_spi_nama_aturan: `${dok}|${pen}|${scope.kunciBlok}|${urutan}`.slice(0, 100),
        asdp_spi_jenis_dokumen: scope.jenisDokumen as Asdp_spi_alur_tahaps['asdp_spi_jenis_dokumen'],
        ...(scope.jenisPenugasan === null
          ? {}
          : { asdp_spi_jenis_penugasan: scope.jenisPenugasan as Asdp_spi_alur_tahaps['asdp_spi_jenis_penugasan'] }),
        asdp_spi_kunci_blok: scope.kunciBlok,
        asdp_spi_urutan_tahap: urutan,
        'asdp_spi_peran_penyetuju@odata.bind': `/asdp_spi_perans(${peranId})`,
        statecode: 0,
      }),
    )
  }

  async updateStepRole(id: string, peranId: string): Promise<void> {
    ensureSuccess(
      await Asdp_spi_alur_tahapsService.update(id, {
        'asdp_spi_peran_penyetuju@odata.bind': `/asdp_spi_perans(${peranId})`,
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
