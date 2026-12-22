import { dataSourcesInfo } from '../../../.power/schemas/appschemas/dataSourcesInfo'
import { getClient, type IOperationResult } from '@microsoft/power-apps/data'

const spiDataverseClient = getClient(dataSourcesInfo)

import { SPI_NAMA_TAHAP_KETUA_TIM, SPI_PERAN_KETUA_TIM_ID } from '../../application/spi/spiTypes'
import type {
  AuditUniverseEdit,
  AuditUniverseRecord,
  BerkasAudit,
  BerkasRingkas,
  DokumenProsedurMeta,
  DokumenProsedurRecord,
  ExtendPenugasanResult,
  KomentarRingkas,
  LangkahBaruEdit,
  LangkahDetail,
  PegawaiOption,
  PenugasanDetailData,
  TemuanBaruEdit,
  TemuanRecord,
  TemuanDetail,
  TindakLanjutRingkas,
  PenugasanAnggota,
  PenugasanEdit,
  PenugasanRecord,
  PenugasanTemplate,
  PeranTimOption,
  PersetujuanRingkas,
  RenstraItemEdit,
  RenstraItemRecord,
  AjukanRenstraInput,
  PembuatCatatan,
  AjukanUniverseInput,
  AjukanPenugasanInput,
  AjukanExtendDeadlineInput,
  PutuskanPersetujuanInput,
  RenstraRecord,
  SpiDataRepository,
  UniverseVersiRecord,
  AjukanLangkahInput,
  AjukanRealisasiBiayaInput,
  AjukanTindakLanjutTemuanInput,
  SaveTindakLanjutDokumenInput,
  SaveTindakLanjutDokumenResult,
} from '../../application/spi/spiTypes'
import { bangunBerkasAudit } from '../../application/spi/berkasAudit'
import {
  PREFIKS_EXTEND_LANGKAH,
  PREFIKS_EXTEND_PENUGASAN,
  adalahErrorKunciAlternatifRenstra,
  bangunPayloadLangkahExtend,
  bangunPayloadPenugasanExtend,
  namaFileBuktiBiayaDariBytes,
  statusTemuanUntukSalinan,
} from '../../application/spi/penugasanExtend'
import { kunciDokumenProsedur, kunciDokumenTindakLanjut } from '../../application/spi/prosedurDokumen'
import { PREFIKS_HAPUS } from '../../application/spi/persetujuanPreview'
import type { Asdp_spi_audit_universes } from '../../generated/models/Asdp_spi_audit_universesModel'
import type { Asdp_spi_penugasans } from '../../generated/models/Asdp_spi_penugasansModel'
import type { Asdp_spi_persetujuans } from '../../generated/models/Asdp_spi_persetujuansModel'
import { Asdp_spi_persetujuan_logsService } from '../../generated/services/Asdp_spi_persetujuan_logsService'
import { Asdp_spi_persetujuan_tahapsService } from '../../generated/services/Asdp_spi_persetujuan_tahapsService'
import type { Asdp_spi_pegawais } from '../../generated/models/Asdp_spi_pegawaisModel'
import type { Asdp_spi_peran_tims } from '../../generated/models/Asdp_spi_peran_timsModel'
import type { Asdp_spi_perans } from '../../generated/models/Asdp_spi_peransModel'
import type { Asdp_spi_renstra_items } from '../../generated/models/Asdp_spi_renstra_itemsModel'
import type { Asdp_spi_renstras } from '../../generated/models/Asdp_spi_renstrasModel'
import type { Asdp_spi_tim_penugasans } from '../../generated/models/Asdp_spi_tim_penugasansModel'
import type { Asdp_spi_universe_versis } from '../../generated/models/Asdp_spi_universe_versisModel'
import { Asdp_spi_audit_universesService } from '../../generated/services/Asdp_spi_audit_universesService'
import { Asdp_spi_berkasesService } from '../../generated/services/Asdp_spi_berkasesService'
import { Asdp_spi_komentarsService } from '../../generated/services/Asdp_spi_komentarsService'
import { Asdp_spi_temuansService } from '../../generated/services/Asdp_spi_temuansService'
import { Asdp_spi_tindak_lanjutsService } from '../../generated/services/Asdp_spi_tindak_lanjutsService'
import { Asdp_spi_langkahsService } from '../../generated/services/Asdp_spi_langkahsService'
import { Asdp_spi_penugasansService } from '../../generated/services/Asdp_spi_penugasansService'
import { Asdp_spi_persetujuansService } from '../../generated/services/Asdp_spi_persetujuansService'
import { Asdp_spi_jabatansService } from '../../generated/services/Asdp_spi_jabatansService'
import { Asdp_spi_pegawaisService } from '../../generated/services/Asdp_spi_pegawaisService'
import { Asdp_spi_peran_timsService } from '../../generated/services/Asdp_spi_peran_timsService'
import { Asdp_spi_peransService } from '../../generated/services/Asdp_spi_peransService'
import { Asdp_spi_renstra_itemsService } from '../../generated/services/Asdp_spi_renstra_itemsService'
import { Asdp_spi_renstrasService } from '../../generated/services/Asdp_spi_renstrasService'
import { Asdp_spi_tim_penugasansService } from '../../generated/services/Asdp_spi_tim_penugasansService'
import { Asdp_spi_universe_versisService } from '../../generated/services/Asdp_spi_universe_versisService'

function ensureSuccess<T>(result: IOperationResult<T>): T {
  if (!result.success) throw new Error(result.error?.message || 'Operasi Dataverse gagal.')
  return result.data
}

const STATE = 'statecode' as const
const AU_ID = 'asdp_spi_audit_universeid' as const
const AU_OLEH = 'asdp_spi_ditambahkan_oleh' as const
const AU_JABATAN_PEMBUAT = 'asdp_spi_jabatan_pembuat' as const
const AU_NAMA = 'asdp_spi_nama_objek' as const
const AU_UNIT = 'asdp_spi_unit_fungsi' as const
const AU_KATEGORI = 'asdp_spi_kategori' as const
const AU_RISIKO = 'asdp_spi_tingkat_risiko' as const
const AU_DAMPAK = 'asdp_spi_dampak' as const
const AU_KEMUNGKINAN = 'asdp_spi_kemungkinan' as const
const AU_SKOR = 'asdp_spi_skor_risiko' as const
const AU_VERSI = '_asdp_spi_universe_versi_value' as const
const VERSI_ID = 'asdp_spi_universe_versiid' as const
const VERSI_NAMA = 'asdp_spi_nama_versi' as const
const RENSTRA_ID = 'asdp_spi_renstraid' as const
const RENSTRA_NAMA = 'asdp_spi_nama_renstra' as const
const RENSTRA_TAHUN = 'asdp_spi_tahun' as const
const RENSTRA_STATUS = 'asdp_spi_status' as const
const ITEM_ID = 'asdp_spi_renstra_itemid' as const
const ITEM_JUDUL = 'asdp_spi_judul' as const
const ITEM_JENIS = 'asdp_spi_jenis_penugasan' as const
const ITEM_HARI = 'asdp_spi_perkiraan_hari_kerja' as const
const ITEM_TRIWULAN = 'asdp_spi_triwulan' as const
const ITEM_RENSTRA = '_asdp_spi_renstra_value' as const
const ITEM_AU = '_asdp_spi_audit_universe_value' as const
const PENUGASAN_ID = 'asdp_spi_penugasanid' as const
const PENUGASAN_NAMA = 'asdp_spi_nama_penugasan' as const
const PENUGASAN_JENIS = 'asdp_spi_jenis' as const
const PENUGASAN_AUDITEE = 'asdp_spi_auditee' as const
const PENUGASAN_MULAI = 'asdp_spi_mulai' as const
const PENUGASAN_SELESAI = 'asdp_spi_rencana_selesai' as const
const PENUGASAN_STATUS = 'asdp_spi_status_persetujuan' as const
const PENUGASAN_PIC = 'asdp_spi_pic_auditee' as const
const PENUGASAN_BIAYA = 'asdp_spi_realisasi_biaya' as const
const PENUGASAN_ITEM = '_asdp_spi_item_renstra_value' as const
const TIM_ID = 'asdp_spi_tim_penugasanid' as const
const TIM_NAMA = 'asdp_spi_nama_anggota' as const
const TIM_PENUGASAN = '_asdp_spi_penugasan_value' as const
const TIM_PEGAWAI = '_asdp_spi_pegawai_value' as const
const TIM_PERAN = '_asdp_spi_peran_tim_value' as const
const SETUJU_ID = 'asdp_spi_persetujuanid' as const
const SETUJU_JUDUL = 'asdp_spi_judul' as const
const SETUJU_JENIS_DOK = 'asdp_spi_jenis_dokumen' as const
const SETUJU_STATUS = 'asdp_spi_status' as const
const SETUJU_TAHAP = 'asdp_spi_tahap_saat_ini' as const
const JENIS_UNIVERSE = 10
const JENIS_RENSTRA = 20
const JENIS_PENUGASAN = 30
/** Batas panjang kolom asdp_spi_judul pada asdp_spi_persetujuan. */
const JUDUL_PERSETUJUAN_MAKS = 100
const JENIS_OUTPUT_LANGKAH = 40
const JENIS_TINDAK_LANJUT_DOK = 50
/** Realisasi biaya diajukan sebagai dokumen Penugasan (30); 50 adalah Tindak lanjut temuan. */
const JENIS_PENUGASAN_DOK = 30
const STATUS_SETUJU_MENUNGGU = 10
const STATUS_SETUJU_DISETUJUI = 20
const STATUS_SETUJU_DITOLAK = 30
const KEPUTUSAN_DIAJUKAN = 10
const KEPUTUSAN_DITOLAK = 30
const STATUS_RENSTRA_PROSES = 20
const STATUS_RENSTRA_DISETUJUI = 30
const STATUS_RENSTRA_DITOLAK = 40
const SETUJU_JUMLAH = 'asdp_spi_jumlah_tahap' as const
const SETUJU_TANGGAL = 'asdp_spi_tanggal_diajukan' as const
const SETUJU_PENUGASAN = '_asdp_spi_penugasan_value' as const
const SETUJU_TEMUAN = '_asdp_spi_temuan_value' as const
const SETUJU_LANGKAH_WAKIL = '_asdp_spi_langkah_wakil_value' as const
const PEGAWAI_ID = 'asdp_spi_pegawaiid' as const
const PEGAWAI_NAMA = 'asdp_spi_nama_pegawai' as const
const PERANTIM_ID = 'asdp_spi_peran_timid' as const
const PERANTIM_NAMA = 'asdp_spi_nama_peran_tim' as const

/** Tingkat risiko: >=15 Tinggi (10), 8-14 Sedang (20), <8 Rendah (30). */
function hitungRisiko(kemungkinan: number, dampak: number): { skorRisiko: number; tingkatRisiko: number } {
  const skor = kemungkinan * dampak
  return { skorRisiko: skor, tingkatRisiko: skor >= 15 ? 10 : skor >= 8 ? 20 : 30 }
}

function kolomRisiko(kemungkinan: number, dampak: number): Record<string, number> {
  const { skorRisiko, tingkatRisiko } = hitungRisiko(kemungkinan, dampak)
  return { [AU_SKOR]: skorRisiko, [AU_RISIKO]: tingkatRisiko }
}

/** Semua data SPI dibaca lewat service hasil generate; tidak ada query bespoke. */
export class DataverseSpiRepository implements SpiDataRepository {
  async listAuditUniverse(): Promise<AuditUniverseRecord[]> {
    const [versiResult, auResult] = await Promise.all([
      Asdp_spi_universe_versisService.getAll({
        select: [VERSI_ID, VERSI_NAMA, STATE],
        filter: `${STATE} eq 0`,
      }),
      Asdp_spi_audit_universesService.getAll({
        select: [
          AU_ID,
          AU_NAMA,
          AU_UNIT,
          AU_KATEGORI,
          AU_RISIKO,
          AU_DAMPAK,
          AU_KEMUNGKINAN,
          AU_SKOR,
          AU_OLEH,
          AU_JABATAN_PEMBUAT,
          AU_VERSI,
          'createdon',
          'modifiedon',
          STATE,
        ],
        filter: `${STATE} eq 0`,
        orderBy: [`${AU_NAMA} asc`],
      }),
    ])

    const versiById = new Map<string, string>()
    for (const row of ensureSuccess(versiResult) ?? [] as Asdp_spi_universe_versis[]) {
      versiById.set(row[VERSI_ID], row[VERSI_NAMA] ?? '')
    }

    const rows: Asdp_spi_audit_universes[] = ensureSuccess(auResult) ?? []
    return rows.map((row) => ({
      id: row[AU_ID],
      namaObjek: row[AU_NAMA] ?? '',
      unitFungsi: row[AU_UNIT] ?? '',
      kategori: Number(row[AU_KATEGORI]),
      // Skor dan tingkat dihitung dari kemungkinan x dampak. Kolom di Dataverse
      // hanya kolom biasa (bukan Calculated) dan bisa kosong atau 0 pada baris lama.
      ...hitungRisiko(Number(row[AU_KEMUNGKINAN] ?? 0), Number(row[AU_DAMPAK] ?? 0)),
      dampak: Number(row[AU_DAMPAK] ?? 0),
      kemungkinan: Number(row[AU_KEMUNGKINAN] ?? 0),
      versiId: row[AU_VERSI] ?? '',
      versiNama: versiById.get(row[AU_VERSI] ?? '') ?? '—',
      ditambahkanOleh: row[AU_OLEH] ?? '',
      jabatanPembuat: row[AU_JABATAN_PEMBUAT] ?? '',
      createdOn: row.createdon,
      modifiedOn: row.modifiedon,
    }))
  }

  async updateAuditUniverse(id: string, edit: AuditUniverseEdit): Promise<void> {
    // Skor dan tingkat risiko dihitung di sini lalu ditulis ke kolom biasa.
    // null mengosongkan tanggal; tipe generated tidak memperbolehkan null,
    // jadi payload diketik longgar di sini.
    const payload: Record<string, unknown> = {
      [AU_NAMA]: edit.namaObjek,
      [AU_UNIT]: edit.unitFungsi,
      [AU_KATEGORI]: edit.kategori,
      [AU_DAMPAK]: edit.dampak,
      [AU_KEMUNGKINAN]: edit.kemungkinan,
      ...kolomRisiko(edit.kemungkinan, edit.dampak),
    }
    ensureSuccess(
      await Asdp_spi_audit_universesService.update(
        id,
        payload as Parameters<typeof Asdp_spi_audit_universesService.update>[1],
      ),
    )
  }

  async findPembuat(email: string): Promise<PembuatCatatan | null> {
    const target = email.trim().toLowerCase()
    if (!target) return null
    const pegawai = ensureSuccess(
      await Asdp_spi_pegawaisService.getAll({
        select: [PEGAWAI_NAMA, 'asdp_spi_email_login', '_asdp_spi_jabatan_value', STATE],
        filter: `${STATE} eq 0`,
      }),
    ) as Asdp_spi_pegawais[]
    const baris = pegawai.find((row) => (row.asdp_spi_email_login ?? '').trim().toLowerCase() === target)
    if (!baris) return null

    let jabatan = ''
    const jabatanId = baris._asdp_spi_jabatan_value
    if (jabatanId) {
      const daftar = ensureSuccess(
        await Asdp_spi_jabatansService.getAll({ select: ['asdp_spi_jabatanid', 'asdp_spi_nama_jabatan'] }),
      )
      jabatan = daftar.find((item) => item.asdp_spi_jabatanid === jabatanId)?.asdp_spi_nama_jabatan ?? ''
    }
    return { nama: baris[PEGAWAI_NAMA] ?? '', jabatan }
  }

  async createAuditUniverse(versiId: string, edit: AuditUniverseEdit, pembuat: PembuatCatatan): Promise<void> {
    const payload: Record<string, unknown> = {
      [AU_NAMA]: edit.namaObjek,
      [AU_UNIT]: edit.unitFungsi,
      [AU_KATEGORI]: edit.kategori,
      [AU_DAMPAK]: edit.dampak,
      [AU_KEMUNGKINAN]: edit.kemungkinan,
      ...kolomRisiko(edit.kemungkinan, edit.dampak),
      ...(pembuat.nama ? { asdp_spi_ditambahkan_oleh: pembuat.nama.slice(0, 200) } : {}),
      ...(pembuat.jabatan ? { asdp_spi_jabatan_pembuat: pembuat.jabatan.slice(0, 200) } : {}),
      'asdp_spi_universe_versi@odata.bind': `/asdp_spi_universe_versis(${versiId})`,
      statecode: 0,
    }
    ensureSuccess(
      await Asdp_spi_audit_universesService.create(
        payload as Parameters<typeof Asdp_spi_audit_universesService.create>[0],
      ),
    )
  }

  async deleteAuditUniverse(id: string): Promise<void> {
    ensureSuccess(await Asdp_spi_audit_universesService.delete(id))
  }

  async listUniverseVersi(): Promise<UniverseVersiRecord[]> {
    const rows: Asdp_spi_universe_versis[] =
      ensureSuccess(
        await Asdp_spi_universe_versisService.getAll({
          select: [VERSI_ID, VERSI_NAMA, 'asdp_spi_status', STATE],
          filter: `${STATE} eq 0`,
        }),
      ) ?? []
    return rows.map((row) => ({
      id: row[VERSI_ID],
      nama: row[VERSI_NAMA] ?? '',
      status: Number(row.asdp_spi_status),
    }))
  }

  /** Versi baru selalu berstatus Draf (10). Mengembalikan id versi. */
  async createUniverseVersi(nama: string): Promise<string> {
    const created = ensureSuccess(
      await Asdp_spi_universe_versisService.create({
        asdp_spi_nama_versi: nama,
        asdp_spi_status: 10,
        statecode: 0,
      }),
    )
    return created[VERSI_ID]
  }

  async updateUniverseVersiStatus(id: string, status: number): Promise<void> {
    ensureSuccess(
      await Asdp_spi_universe_versisService.update(id, {
        asdp_spi_status: status as Asdp_spi_universe_versis['asdp_spi_status'],
      }),
    )
  }

  async listRenstra(): Promise<RenstraRecord[]> {
    const rows: Asdp_spi_renstras[] =
      ensureSuccess(
        await Asdp_spi_renstrasService.getAll({
          select: [RENSTRA_ID, RENSTRA_NAMA, RENSTRA_TAHUN, RENSTRA_STATUS, STATE],
          filter: `${STATE} eq 0`,
          orderBy: [`${RENSTRA_TAHUN} desc`],
        }),
      ) ?? []
    return rows.map((row) => ({
      id: row[RENSTRA_ID],
      nama: row[RENSTRA_NAMA] ?? '',
      tahun: Number(row[RENSTRA_TAHUN] ?? 0),
      status: Number(row[RENSTRA_STATUS]),
    }))
  }

  async listRenstraItems(): Promise<RenstraItemRecord[]> {
    const [itemResult, auResult] = await Promise.all([
      Asdp_spi_renstra_itemsService.getAll({
        select: [
          ITEM_ID,
          ITEM_JUDUL,
          ITEM_JENIS,
          ITEM_HARI,
          ITEM_TRIWULAN,
          ITEM_RENSTRA,
          ITEM_AU,
          'createdon',
          'modifiedon',
          STATE,
        ],
        filter: `${STATE} eq 0`,
        orderBy: [`${ITEM_JUDUL} asc`],
      }),
      Asdp_spi_audit_universesService.getAll({
        select: [AU_ID, AU_NAMA, STATE],
        filter: `${STATE} eq 0`,
      }),
    ])

    const auById = new Map<string, string>()
    for (const row of ensureSuccess(auResult) ?? [] as Asdp_spi_audit_universes[]) {
      auById.set(row[AU_ID], row[AU_NAMA] ?? '')
    }

    const rows: Asdp_spi_renstra_items[] = ensureSuccess(itemResult) ?? []
    return rows.map((row) => ({
      id: row[ITEM_ID],
      renstraId: row[ITEM_RENSTRA] ?? '',
      judul: row[ITEM_JUDUL] ?? '',
      jenisPenugasan: Number(row[ITEM_JENIS]),
      triwulan: Number(row[ITEM_TRIWULAN]),
      hariKerja: Number(row[ITEM_HARI] ?? 0),
      auditUniverseId: row[ITEM_AU] ?? '',
      namaObjek: auById.get(row[ITEM_AU] ?? '') ?? '—',
      createdOn: row.createdon,
      modifiedOn: row.modifiedon,
    }))
  }

  async updateRenstraStatus(id: string, status: number): Promise<void> {
    ensureSuccess(
      await Asdp_spi_renstrasService.update(id, {
        [RENSTRA_STATUS]: status as Asdp_spi_renstras['asdp_spi_status'],
      }),
    )
  }

  /** Renstra baru selalu berstatus Draf (10). Tahun unik di tabel (alternate key). */
  async createRenstra(tahun: number): Promise<void> {
    ensureSuccess(
      await Asdp_spi_renstrasService.create({
        asdp_spi_nama_renstra: `PKAIT ${tahun}`,
        asdp_spi_tahun: tahun,
        asdp_spi_status: 10,
        statecode: 0,
      }),
    )
  }

  async createRenstraItem(renstraId: string, edit: RenstraItemEdit): Promise<void> {
    const record = {
      asdp_spi_judul: edit.judul,
      asdp_spi_jenis_penugasan: edit.jenisPenugasan as Asdp_spi_renstra_items['asdp_spi_jenis_penugasan'],
      asdp_spi_triwulan: edit.triwulan as Asdp_spi_renstra_items['asdp_spi_triwulan'],
      asdp_spi_perkiraan_hari_kerja: edit.hariKerja,
      'asdp_spi_renstra@odata.bind': `/asdp_spi_renstras(${renstraId})`,
      statecode: 0 as Asdp_spi_renstra_items['statecode'],
      ...(edit.auditUniverseId
        ? { 'asdp_spi_audit_universe@odata.bind': `/asdp_spi_audit_universes(${edit.auditUniverseId})` }
        : {}),
    }
    ensureSuccess(
      await Asdp_spi_renstra_itemsService.create(
        record as unknown as Parameters<typeof Asdp_spi_renstra_itemsService.create>[0],
      ),
    )
  }

  async updateRenstraItem(id: string, edit: RenstraItemEdit): Promise<void> {
    const changes = {
      asdp_spi_judul: edit.judul,
      asdp_spi_jenis_penugasan: edit.jenisPenugasan,
      asdp_spi_triwulan: edit.triwulan,
      asdp_spi_perkiraan_hari_kerja: edit.hariKerja,
      // null pada bind melepas lookup (rencana cadangan tanpa objek audit).
      'asdp_spi_audit_universe@odata.bind': edit.auditUniverseId
        ? `/asdp_spi_audit_universes(${edit.auditUniverseId})`
        : null,
    }
    ensureSuccess(
      await Asdp_spi_renstra_itemsService.update(
        id,
        changes as unknown as Parameters<typeof Asdp_spi_renstra_itemsService.update>[1],
      ),
    )
  }

  async deleteRenstraItem(id: string): Promise<void> {
    ensureSuccess(await Asdp_spi_renstra_itemsService.delete(id))
  }

  async listPenugasan(): Promise<PenugasanRecord[]> {
    const [penugasanResult, itemResult, timResult, pegawaiResult, peranTimResult] =
      await Promise.all([
        Asdp_spi_penugasansService.getAll({
          select: [
            PENUGASAN_ID,
            PENUGASAN_NAMA,
            PENUGASAN_JENIS,
            PENUGASAN_AUDITEE,
            PENUGASAN_MULAI,
            PENUGASAN_SELESAI,
            PENUGASAN_STATUS,
            PENUGASAN_PIC,
            PENUGASAN_BIAYA,
            PENUGASAN_ITEM,
            STATE,
          ],
          filter: `${STATE} eq 0`,
          orderBy: [`${PENUGASAN_MULAI} asc`],
        }),
        Asdp_spi_renstra_itemsService.getAll({
          select: [ITEM_ID, ITEM_JUDUL, STATE],
          filter: `${STATE} eq 0`,
        }),
        Asdp_spi_tim_penugasansService.getAll({
          select: [TIM_ID, TIM_NAMA, TIM_PENUGASAN, TIM_PEGAWAI, TIM_PERAN, STATE],
          filter: `${STATE} eq 0`,
        }),
        Asdp_spi_pegawaisService.getAll({
          select: [PEGAWAI_ID, PEGAWAI_NAMA, STATE],
          filter: `${STATE} eq 0`,
        }),
        Asdp_spi_peran_timsService.getAll({
          select: [PERANTIM_ID, PERANTIM_NAMA, STATE],
          filter: `${STATE} eq 0`,
        }),
      ])

    const itemById = new Map<string, string>()
    for (const row of ensureSuccess(itemResult) ?? [] as Asdp_spi_renstra_items[]) {
      itemById.set(row[ITEM_ID], row[ITEM_JUDUL] ?? '')
    }
    const pegawaiById = new Map<string, string>()
    for (const row of ensureSuccess(pegawaiResult) ?? [] as Asdp_spi_pegawais[]) {
      pegawaiById.set(row[PEGAWAI_ID], row[PEGAWAI_NAMA] ?? '')
    }
    const peranTimById = new Map<string, string>()
    for (const row of ensureSuccess(peranTimResult) ?? [] as Asdp_spi_peran_tims[]) {
      peranTimById.set(row[PERANTIM_ID], row[PERANTIM_NAMA] ?? '')
    }

    const anggotaByPenugasan = new Map<string, PenugasanRecord['anggota']>()
    for (const row of ensureSuccess(timResult) ?? [] as Asdp_spi_tim_penugasans[]) {
      const penugasanId = row[TIM_PENUGASAN] ?? ''
      const list = anggotaByPenugasan.get(penugasanId) ?? []
      list.push({
        id: row[TIM_ID],
        nama: pegawaiById.get(row[TIM_PEGAWAI] ?? '') ?? row[TIM_NAMA] ?? '—',
        peranTim: peranTimById.get(row[TIM_PERAN] ?? '') ?? '—',
        pegawaiId: row[TIM_PEGAWAI] ?? '',
        peranTimId: row[TIM_PERAN] ?? '',
      })
      anggotaByPenugasan.set(penugasanId, list)
    }

    const rows: Asdp_spi_penugasans[] = ensureSuccess(penugasanResult) ?? []
    return rows.map((row) => ({
      id: row[PENUGASAN_ID],
      nama: row[PENUGASAN_NAMA] ?? '',
      jenis: Number(row[PENUGASAN_JENIS]),
      auditee: row[PENUGASAN_AUDITEE] ?? '',
      mulai: row[PENUGASAN_MULAI],
      rencanaSelesai: row[PENUGASAN_SELESAI],
      statusPersetujuan: Number(row[PENUGASAN_STATUS]),
      picAuditee: row[PENUGASAN_PIC] ?? '',
      biaya: row[PENUGASAN_BIAYA] === undefined || row[PENUGASAN_BIAYA] === null ? null : Number(row[PENUGASAN_BIAYA]),
      itemRenstraId: row[PENUGASAN_ITEM] ?? null,
      itemRenstraJudul: itemById.get(row[PENUGASAN_ITEM] ?? '') ?? '—',
      anggota: anggotaByPenugasan.get(row[PENUGASAN_ID]) ?? [],
    }))
  }

  async listPegawaiOptions(): Promise<PegawaiOption[]> {
    const rows: Asdp_spi_pegawais[] =
      ensureSuccess(
        await Asdp_spi_pegawaisService.getAll({
          select: [PEGAWAI_ID, PEGAWAI_NAMA, 'asdp_spi_email_login', STATE],
          filter: `${STATE} eq 0`,
          orderBy: [`${PEGAWAI_NAMA} asc`],
        }),
      ) ?? []
    return rows.map((row) => ({
      id: row[PEGAWAI_ID],
      nama: row[PEGAWAI_NAMA] ?? '',
      emailLogin: row.asdp_spi_email_login ?? '',
    }))
  }

  async listPeranTimOptions(): Promise<PeranTimOption[]> {
    const rows: Asdp_spi_peran_tims[] =
      ensureSuccess(
        await Asdp_spi_peran_timsService.getAll({
          select: [PERANTIM_ID, PERANTIM_NAMA, 'asdp_spi_penanda_qa', STATE],
          filter: `${STATE} eq 0`,
        }),
      ) ?? []
    return rows.map((row) => ({
      id: row[PERANTIM_ID],
      nama: row[PERANTIM_NAMA] ?? '',
      penandaQa: row.asdp_spi_penanda_qa === true || String(row.asdp_spi_penanda_qa) === 'true',
    }))
  }

  async createPegawai(nama: string): Promise<void> {
    ensureSuccess(
      await Asdp_spi_pegawaisService.create({
        asdp_spi_nama_pegawai: nama,
        asdp_spi_aktif: true,
        // Model Pegawai hasil generate bertipe string; Dataverse tetap butuh angka 0 (Active).
        statecode: 0 as unknown as string,
      }),
    )
  }

  async deletePegawai(id: string): Promise<void> {
    ensureSuccess(await Asdp_spi_pegawaisService.delete(id))
  }

  async createPeranTim(nama: string): Promise<void> {
    ensureSuccess(
      await Asdp_spi_peran_timsService.create({
        asdp_spi_nama_peran_tim: nama,
        asdp_spi_penanda_qa: false,
        statecode: 0,
      }),
    )
  }

  async deletePeranTim(id: string): Promise<void> {
    ensureSuccess(await Asdp_spi_peran_timsService.delete(id))
  }

  private async createAnggota(
    penugasanId: string,
    anggota: { pegawaiId: string; pegawaiNama: string; peranTimId: string },
  ): Promise<string> {
    const record = {
      asdp_spi_nama_anggota: anggota.pegawaiNama,
      'asdp_spi_pegawai@odata.bind': `/asdp_spi_pegawais(${anggota.pegawaiId})`,
      'asdp_spi_penugasan@odata.bind': `/asdp_spi_penugasans(${penugasanId})`,
      'asdp_spi_peran_tim@odata.bind': `/asdp_spi_peran_tims(${anggota.peranTimId})`,
      statecode: 0,
    }
    const created = ensureSuccess(
      await Asdp_spi_tim_penugasansService.create(
        record as unknown as Parameters<typeof Asdp_spi_tim_penugasansService.create>[0],
      ),
    )
    return created[TIM_ID]
  }

  /**
   * Buat Penugasan (status Draf) + tim + Langkah yang disalin dari templat.
   * Bila salah satu langkah gagal, Penugasan yang setengah jadi dihapus permanen agar tidak mengunci relasi Renstra.
   */
  async createPenugasan(edit: PenugasanEdit, template: PenugasanTemplate): Promise<string> {
    const potongTeks = (nilai: string, maks: number): string => {
      const teks = nilai.trim()
      return teks.length <= maks ? teks : `${teks.slice(0, maks - 1).trimEnd()}…`
    }

    const record: Record<string, unknown> = {
      asdp_spi_nama_penugasan: edit.nama,
      asdp_spi_jenis: edit.jenis,
      asdp_spi_auditee: edit.auditee,
      asdp_spi_mulai: edit.mulai,
      asdp_spi_rencana_selesai: edit.rencanaSelesai,
      asdp_spi_status_persetujuan: 10,
      statecode: 0,
      ...(edit.picAuditee ? { asdp_spi_pic_auditee: edit.picAuditee } : {}),
      ...(edit.itemRenstraId
        ? { 'asdp_spi_item_renstra@odata.bind': `/asdp_spi_renstra_items(${edit.itemRenstraId})` }
        : {}),
    }
    const created = ensureSuccess(
      await Asdp_spi_penugasansService.create(
        record as unknown as Parameters<typeof Asdp_spi_penugasansService.create>[0],
      ),
    )
    const id = created[PENUGASAN_ID]
    const anggotaIds: string[] = []
    const langkahIds: string[] = []
    try {
      for (const anggota of edit.anggota) anggotaIds.push(await this.createAnggota(id, anggota))
      let urutanLangkahGlobal = 0
      for (const { fase, langkahs } of template.fases) {
        for (const langkah of langkahs) {
          urutanLangkahGlobal += 1
          // Batas panjang kolom Dataverse pada `asdp_spi_langkah`:
          // `asdp_spi_sub_kegiatan_dari`, `asdp_spi_fase`, dan `asdp_spi_kode` maksimal 100 karakter;
          // `rincian_prosedur`, `deliverable`, dan `kelompok_persetujuan` sudah dilebarkan ke 800 karakter.
          const kode = langkah.kode ? potongTeks(langkah.kode, 100) : ''
          const deliverable = langkah.deliverable ? potongTeks(langkah.deliverable, 800) : ''
          const subKegiatanDari = langkah.subKegiatanDari ? potongTeks(langkah.subKegiatanDari, 100) : ''
          const langkahRecord: Record<string, unknown> = {
            asdp_spi_fase: potongTeks(fase.nama, 100),
            asdp_spi_urutan_fase: fase.urutan,
            asdp_spi_urutan_langkah: urutanLangkahGlobal,
            asdp_spi_rincian_prosedur: potongTeks(langkah.rincian, 800),
            asdp_spi_perlu_persetujuan: langkah.perluPersetujuan,
            asdp_spi_kelompok_persetujuan: potongTeks(langkah.kelompok || '-', 800),
            asdp_spi_rencana_selesai: edit.rencanaSelesai,
            asdp_spi_status_persetujuan: 0,
            'asdp_spi_penugasan@odata.bind': `/asdp_spi_penugasans(${id})`,
            statecode: 0,
            ...(kode ? { asdp_spi_kode: kode } : {}),
            ...(deliverable ? { asdp_spi_deliverable: deliverable } : {}),
            ...(subKegiatanDari ? { asdp_spi_sub_kegiatan_dari: subKegiatanDari } : {}),
          }
          const createdLangkah = ensureSuccess(
            await Asdp_spi_langkahsService.create(
              langkahRecord as unknown as Parameters<typeof Asdp_spi_langkahsService.create>[0],
            ),
          )
          langkahIds.push(createdLangkah.asdp_spi_langkahid)
        }
      }
    } catch (err) {
      try {
        for (const langkahId of langkahIds) await Asdp_spi_langkahsService.delete(langkahId)
        for (const anggotaId of anggotaIds) await Asdp_spi_tim_penugasansService.delete(anggotaId)
        ensureSuccess(await Asdp_spi_penugasansService.delete(id))
      } catch {
        try {
          await this.deletePenugasan(id, 'Sistem (rollback)')
        } catch {
          /* pembersihan gagal: galat asli tetap dilaporkan */
        }
      }
      throw err
    }
    return id
  }

  async updatePenugasan(id: string, edit: PenugasanEdit, anggotaLama: PenugasanAnggota[]): Promise<void> {
    const changes: Record<string, unknown> = {
      asdp_spi_nama_penugasan: edit.nama,
      asdp_spi_jenis: edit.jenis,
      asdp_spi_auditee: edit.auditee,
      asdp_spi_pic_auditee: edit.picAuditee || null,
      asdp_spi_mulai: edit.mulai,
      asdp_spi_rencana_selesai: edit.rencanaSelesai,
      'asdp_spi_item_renstra@odata.bind': edit.itemRenstraId
        ? `/asdp_spi_renstra_items(${edit.itemRenstraId})`
        : null,
    }
    ensureSuccess(
      await Asdp_spi_penugasansService.update(
        id,
        changes as unknown as Parameters<typeof Asdp_spi_penugasansService.update>[1],
      ),
    )
    // Sinkronkan tim: baris yang pegawai+perannya masih ada dibiarkan.
    const sisa = [...anggotaLama]
    const baru: PenugasanEdit['anggota'] = []
    for (const anggota of edit.anggota) {
      const index = sisa.findIndex(
        (lama) => lama.pegawaiId === anggota.pegawaiId && lama.peranTimId === anggota.peranTimId,
      )
      if (index >= 0) sisa.splice(index, 1)
      else baru.push(anggota)
    }
    for (const lama of sisa) ensureSuccess(await Asdp_spi_tim_penugasansService.delete(lama.id))
    for (const anggota of baru) await this.createAnggota(id, anggota)
  }

  async deletePenugasan(id: string, namaPenghapus: string): Promise<void> {
    simpanRiwayatHapus(id, namaPenghapus)
    // Coba lepas relasi item Renstra sebelum menonaktifkan agar Alternate Key tidak mengunci item Renstra.
    try {
      await Asdp_spi_penugasansService.update(id, {
        'asdp_spi_item_renstra@odata.bind': null,
      } as unknown as Parameters<typeof Asdp_spi_penugasansService.update>[1])
    } catch {
      /* bila Dataverse menolak null pada @odata.bind, lanjutkan soft-delete seperti biasa */
    }
    ensureSuccess(
      await Asdp_spi_penugasansService.update(id, {
        statecode: 1,
        statuscode: 2,
      } as unknown as Parameters<typeof Asdp_spi_penugasansService.update>[1]),
    )
  }

  async hardDeletePenugasan(id: string): Promise<void> {
    const [langkahRes, timRes] = await Promise.all([
      Asdp_spi_langkahsService.getAll({
        select: ['asdp_spi_langkahid'],
        filter: `_asdp_spi_penugasan_value eq ${id}`,
      }),
      Asdp_spi_tim_penugasansService.getAll({
        select: [TIM_ID],
        filter: `${TIM_PENUGASAN} eq ${id}`,
      }),
    ])
    for (const row of ensureSuccess(langkahRes) ?? []) {
      ensureSuccess(await Asdp_spi_langkahsService.delete(row.asdp_spi_langkahid))
    }
    for (const row of ensureSuccess(timRes) ?? []) {
      ensureSuccess(await Asdp_spi_tim_penugasansService.delete(row[TIM_ID]))
    }
    ensureSuccess(await Asdp_spi_penugasansService.delete(id))
  }

  async updatePenugasanBiaya(id: string, biaya: number | null): Promise<void> {
    // null mengosongkan kolom; tipe generated tidak memperbolehkan null.
    ensureSuccess(
      await Asdp_spi_penugasansService.update(
        id,
        { asdp_spi_realisasi_biaya: biaya } as unknown as Parameters<typeof Asdp_spi_penugasansService.update>[1],
      ),
    )
  }

  async uploadBuktiRealisasiBiaya(id: string, biaya: number | null, file: File): Promise<void> {
    if (biaya !== null && (!Number.isFinite(biaya) || biaya < 0)) throw new Error('Realisasi biaya harus berupa angka yang tidak negatif.')
    if (!file.name || file.size === 0) throw new Error('Pilih file bukti realisasi biaya yang valid.')
    if (file.size > 10 * 1024 * 1024) throw new Error('Ukuran bukti realisasi biaya maksimal 10 MB.')

    // biaya null = hanya mengganti berkas bukti, nilai realisasi biaya yang tersimpan tidak diubah.
    if (biaya !== null) {
      ensureSuccess(await Asdp_spi_penugasansService.update(id, {
        asdp_spi_realisasi_biaya: biaya,
      } as unknown as Parameters<typeof Asdp_spi_penugasansService.update>[1]))
    }

    const arrayBuffer = await file.arrayBuffer()
    const data = new Uint8Array(arrayBuffer)
    ensureSuccess(await spiDataverseClient.uploadFileToRecord(
      'asdp_spi_penugasans',
      id,
      'asdp_spi_bukti_realisasi_biaya',
      file.name,
      data,
    ))
  }

  async downloadBuktiRealisasiBiaya(id: string): Promise<Uint8Array> {
    return ensureSuccess(await spiDataverseClient.downloadFileFromRecord(
      'asdp_spi_penugasans',
      id,
      'asdp_spi_bukti_realisasi_biaya',
    ))
  }

  async deleteBuktiRealisasiBiaya(id: string): Promise<void> {
    ensureSuccess(await spiDataverseClient.deleteFileOrImageFromRecord(
      'asdp_spi_penugasans',
      id,
      'asdp_spi_bukti_realisasi_biaya',
    ))
  }

  async createLangkahPenugasan(
    penugasanId: string,
    edit: LangkahBaruEdit,
    urutanFase: number,
    urutanLangkah: number,
  ): Promise<void> {
    // Kunci alternatif Dataverse memakai Penugasan + Urutan langkah.
    // Jangan bergantung pada data tampilan UI yang mungkin sudah usang.
    const existing = ensureSuccess(await Asdp_spi_langkahsService.getAll({
      select: ['asdp_spi_urutan_langkah'],
      filter: `_asdp_spi_penugasan_value eq ${penugasanId}`,
    }))
    const urutanTerpakai = (existing ?? []).map((row) => {
      const value = (row as unknown as Record<string, unknown>).asdp_spi_urutan_langkah
      return typeof value === 'number' ? value : Number(value ?? 0)
    })
    const urutanTerbesar = urutanTerpakai.reduce((max, value) => Math.max(max, value), 0)
    const urutanUnik = urutanTerbesar >= urutanLangkah ? urutanTerbesar + 1 : urutanLangkah

    const record: Record<string, unknown> = {
      asdp_spi_fase: edit.fase,
      asdp_spi_urutan_fase: urutanFase,
      asdp_spi_urutan_langkah: urutanUnik,
      asdp_spi_rincian_prosedur: edit.rincian,
      asdp_spi_perlu_persetujuan: edit.perluPersetujuan,
      asdp_spi_kelompok_persetujuan: '-',
      asdp_spi_rencana_selesai: edit.rencanaSelesai,
      asdp_spi_status_persetujuan: 0,
      'asdp_spi_penugasan@odata.bind': `/asdp_spi_penugasans(${penugasanId})`,
      statecode: 0,
      ...(edit.kode ? { asdp_spi_kode: edit.kode } : {}),
      ...(edit.deliverable ? { asdp_spi_deliverable: edit.deliverable } : {}),
    }
    ensureSuccess(
      await Asdp_spi_langkahsService.create(
        record as unknown as Parameters<typeof Asdp_spi_langkahsService.create>[0],
      ),
    )
  }

  async tukarUrutanLangkah(
    penugasanId: string,
    langkahAId: string,
    urutanA: number,
    langkahBId: string,
    urutanB: number,
  ): Promise<void> {
    // Kunci alternatif Dataverse memakai Penugasan + Urutan langkah,
    // sehingga pertukaran dilakukan lewat nilai sementara yang dijamin belum terpakai.
    const existing = ensureSuccess(await Asdp_spi_langkahsService.getAll({
      select: ['asdp_spi_urutan_langkah'],
      filter: `_asdp_spi_penugasan_value eq ${penugasanId}`,
    }))
    const maxUrutan = (existing ?? []).reduce((max, row) => {
      const value = (row as unknown as Record<string, unknown>).asdp_spi_urutan_langkah
      const num = typeof value === 'number' ? value : Number(value ?? 0)
      return Number.isFinite(num) ? Math.max(max, num) : max
    }, Math.max(urutanA, urutanB, 0))
    const tempUrutan = maxUrutan + 100
    const targetB = urutanA
    const targetA = urutanA === urutanB ? maxUrutan + 1 : urutanB

    ensureSuccess(await Asdp_spi_langkahsService.update(langkahAId, { asdp_spi_urutan_langkah: tempUrutan }))
    try {
      ensureSuccess(await Asdp_spi_langkahsService.update(langkahBId, { asdp_spi_urutan_langkah: targetB }))
      ensureSuccess(await Asdp_spi_langkahsService.update(langkahAId, { asdp_spi_urutan_langkah: targetA }))
    } catch (err) {
      try {
        await Asdp_spi_langkahsService.update(langkahAId, { asdp_spi_urutan_langkah: urutanA })
      } catch {
        /* abaikan galat rollback; galat utama tetap dilaporkan */
      }
      throw err
    }
  }

  async createKomentar(langkahId: string, judul: string, isi: string): Promise<void> {
    const record = {
      asdp_spi_judul_komentar: judul,
      asdp_spi_isi: isi,
      'asdp_spi_langkah@odata.bind': `/asdp_spi_langkahs(${langkahId})`,
      statecode: 0,
    }
    ensureSuccess(
      await Asdp_spi_komentarsService.create(
        record as unknown as Parameters<typeof Asdp_spi_komentarsService.create>[0],
      ),
    )
  }

  async updateRingkasanOutput(langkahId: string, ringkasan: string): Promise<void> {
    ensureSuccess(
      await Asdp_spi_langkahsService.update(langkahId, { asdp_spi_ringkasan_output: ringkasan }),
    )
  }

  async uploadLampiranLangkah(langkahId: string, file: File): Promise<void> {
    if (!file.name || file.size === 0) throw new Error('Pilih berkas lampiran yang valid.')
    if (file.size > 10 * 1024 * 1024) throw new Error('Ukuran lampiran maksimal 10 MB.')

    const record = {
      asdp_spi_nama_berkas: file.name,
      asdp_spi_jenis: 10,
      'asdp_spi_langkah@odata.bind': `/asdp_spi_langkahs(${langkahId})`,
      statecode: 0,
    } as unknown as Parameters<typeof Asdp_spi_berkasesService.create>[0]
    const created = await Asdp_spi_berkasesService.create(record)
    ensureSuccess(created)
    const id = created.data?.asdp_spi_berkasid
    if (!id) throw new Error('Dataverse tidak mengembalikan ID lampiran.')

    try {
      ensureSuccess(await Asdp_spi_berkasesService.upload(id, 'asdp_spi_file', file, file.name))
    } catch (error) {
      try { await Asdp_spi_berkasesService.delete(id) } catch { /* lanjutkan melempar error asli */ }
      throw error
    }
  }

  async uploadOutputLangkah(langkahId: string, file: File): Promise<void> {
    if (!file.name || file.size === 0) throw new Error('Pilih berkas output yang valid.')
    if (file.size > 10 * 1024 * 1024) throw new Error('Ukuran output maksimal 10 MB.')

    const record = {
      asdp_spi_nama_berkas: file.name,
      asdp_spi_jenis: 20,
      'asdp_spi_langkah@odata.bind': `/asdp_spi_langkahs(${langkahId})`,
      statecode: 0,
    } as unknown as Parameters<typeof Asdp_spi_berkasesService.create>[0]
    const created = await Asdp_spi_berkasesService.create(record)
    ensureSuccess(created)
    const id = created.data?.asdp_spi_berkasid
    if (!id) throw new Error('Dataverse tidak mengembalikan ID berkas output.')

    try {
      ensureSuccess(await Asdp_spi_berkasesService.upload(id, 'asdp_spi_file', file, file.name))
    } catch (error) {
      try { await Asdp_spi_berkasesService.delete(id) } catch { /* rollback terbaik */ }
      throw error
    }
  }

  async downloadLampiran(id: string): Promise<Uint8Array> {
    return ensureSuccess(await Asdp_spi_berkasesService.downloadFile(id, 'asdp_spi_file'))
  }

  async deleteLampiran(id: string, namaPenghapus = 'Pengguna saat ini'): Promise<void> {
    simpanRiwayatHapusBerkas(id, namaPenghapus)
    ensureSuccess(
      await Asdp_spi_berkasesService.update(id, {
        statecode: 1,
        statuscode: 2,
      }),
    )
  }

  async loadDokumenProsedur(penugasanId: string): Promise<DokumenProsedurRecord | null> {
    const kunci = kunciDokumenProsedur(penugasanId).replace(/'/g, "''")
    const rows = (ensureSuccess(
      await Asdp_spi_berkasesService.getAll({
        select: ['asdp_spi_berkasid', 'asdp_spi_nama_berkas', 'asdp_spi_nama_dokumen', 'modifiedon', STATE],
        filter: `${STATE} eq 0 and asdp_spi_nama_dokumen eq '${kunci}'`,
        orderBy: ['modifiedon desc'],
      }),
    ) ?? []) as unknown as Record<string, unknown>[]
    const baris = rows[0]
    if (!baris) return null
    const berkasId = typeof baris.asdp_spi_berkasid === 'string' ? baris.asdp_spi_berkasid : ''
    if (!berkasId) return null
    const data = ensureSuccess(await Asdp_spi_berkasesService.downloadFile(berkasId, 'asdp_spi_file'))
    return {
      berkasId,
      namaBerkas: typeof baris.asdp_spi_nama_berkas === 'string' ? baris.asdp_spi_nama_berkas : 'Prosedur Audit.docx',
      modifiedOn: typeof baris.modifiedon === 'string' ? baris.modifiedon : undefined,
      data,
    }
  }

  async saveDokumenProsedur(
    penugasanId: string,
    file: File,
    existingBerkasId?: string | null,
  ): Promise<DokumenProsedurMeta> {
    if (!file.name || file.size === 0) throw new Error('Berkas dokumen prosedur tidak valid.')
    if (file.size > 10 * 1024 * 1024) throw new Error('Ukuran dokumen maksimal 10 MB.')
    const namaBerkas = file.name.slice(0, 100)
    const kunci = kunciDokumenProsedur(penugasanId)

    let berkasId = existingBerkasId?.trim() || ''
    if (!berkasId) {
      const existing = (ensureSuccess(
        await Asdp_spi_berkasesService.getAll({
          select: ['asdp_spi_berkasid', STATE],
          filter: `${STATE} eq 0 and asdp_spi_nama_dokumen eq '${kunci.replace(/'/g, "''")}'`,
          orderBy: ['modifiedon desc'],
        }),
      ) ?? []) as unknown as Record<string, unknown>[]
      if (typeof existing[0]?.asdp_spi_berkasid === 'string') {
        berkasId = existing[0].asdp_spi_berkasid
      }
    }

    if (berkasId) {
      ensureSuccess(
        await Asdp_spi_berkasesService.update(berkasId, {
          asdp_spi_nama_berkas: namaBerkas,
          asdp_spi_sudah_disunting_manual: true,
        } as unknown as Parameters<typeof Asdp_spi_berkasesService.update>[1]),
      )
      ensureSuccess(await Asdp_spi_berkasesService.upload(berkasId, 'asdp_spi_file', file, namaBerkas))
      return { berkasId, namaBerkas, modifiedOn: new Date().toISOString() }
    }

    const record = {
      asdp_spi_nama_berkas: namaBerkas,
      asdp_spi_nama_dokumen: kunci,
      asdp_spi_jenis: 10,
      asdp_spi_sudah_disunting_manual: true,
      statecode: 0,
    } as unknown as Parameters<typeof Asdp_spi_berkasesService.create>[0]
    const created = await Asdp_spi_berkasesService.create(record)
    ensureSuccess(created)
    const newId = created.data?.asdp_spi_berkasid
    if (!newId) throw new Error('Dataverse tidak mengembalikan ID berkas dokumen prosedur.')

    try {
      ensureSuccess(await Asdp_spi_berkasesService.upload(newId, 'asdp_spi_file', file, namaBerkas))
    } catch (error) {
      try { await Asdp_spi_berkasesService.delete(newId) } catch { /* rollback terbaik */ }
      throw error
    }
    return { berkasId: newId, namaBerkas, modifiedOn: new Date().toISOString() }
  }

  async updateTemuanStatus(id: string, status: number, tanggalClosed: string | null): Promise<void> {
    // null mengosongkan tanggal tutup (saat dikembalikan); tipe generated tidak memperbolehkan null.
    const changes: Record<string, unknown> = { asdp_spi_status: status, asdp_spi_tanggal_closed: tanggalClosed }
    ensureSuccess(
      await Asdp_spi_temuansService.update(id, changes as unknown as Parameters<typeof Asdp_spi_temuansService.update>[1]),
    )
  }

  async createTindakLanjut(temuanId: string, catatan: string, tanggal: string): Promise<void> {
    const record = {
      asdp_spi_judul_tindak_lanjut: catatan.slice(0, 100),
      asdp_spi_catatan: catatan,
      asdp_spi_tanggal: tanggal,
      'asdp_spi_temuan@odata.bind': `/asdp_spi_temuans(${temuanId})`,
      statecode: 0,
    }
    ensureSuccess(
      await Asdp_spi_tindak_lanjutsService.create(
        record as unknown as Parameters<typeof Asdp_spi_tindak_lanjutsService.create>[0],
      ),
    )
  }

  /**
   * Simpan atau perbarui satu catatan Tindak Lanjut (1-to-many per Temuan) beserta berkas
   * Word (`.docx`) di tabel `asdp_spi_berkas` (`asdp_spi_jenis = 30` / Bukti tindak lanjut).
   */
  async saveTindakLanjutDokumen(input: SaveTindakLanjutDokumenInput): Promise<SaveTindakLanjutDokumenResult> {
    if (!input.file.name || input.file.size === 0) throw new Error('Berkas dokumen tindak lanjut tidak valid.')
    if (input.file.size > 10 * 1024 * 1024) throw new Error('Ukuran dokumen maksimal 10 MB.')
    const namaBerkas = input.file.name.slice(0, 100)
    const judul = (input.judul.trim() || input.catatan.trim() || namaBerkas).slice(0, 100)
    const catatan = (input.catatan.trim() || judul).slice(0, 2000)

    let tindakLanjutId = input.tindakLanjutId?.trim() || ''
    let baruDibuatTindak = false
    if (tindakLanjutId) {
      ensureSuccess(
        await Asdp_spi_tindak_lanjutsService.update(tindakLanjutId, {
          asdp_spi_judul_tindak_lanjut: judul,
          asdp_spi_catatan: catatan,
          asdp_spi_tanggal: input.tanggal,
          'asdp_spi_temuan@odata.bind': `/asdp_spi_temuans(${input.temuanId})`,
        } as unknown as Parameters<typeof Asdp_spi_tindak_lanjutsService.update>[1]),
      )
    } else {
      const created = ensureSuccess(
        await Asdp_spi_tindak_lanjutsService.create({
          asdp_spi_judul_tindak_lanjut: judul,
          asdp_spi_catatan: catatan,
          asdp_spi_tanggal: input.tanggal,
          'asdp_spi_temuan@odata.bind': `/asdp_spi_temuans(${input.temuanId})`,
          statecode: 0,
        } as unknown as Parameters<typeof Asdp_spi_tindak_lanjutsService.create>[0]),
      )
      tindakLanjutId = created.asdp_spi_tindak_lanjutid
      if (!tindakLanjutId) throw new Error('Dataverse tidak mengembalikan ID tindak lanjut.')
      baruDibuatTindak = true
    }

    const kunci = kunciDokumenTindakLanjut(tindakLanjutId)
    let berkasId = input.berkasId?.trim() || ''
    if (!berkasId && !baruDibuatTindak) {
      const existing = (ensureSuccess(
        await Asdp_spi_berkasesService.getAll({
          select: ['asdp_spi_berkasid', STATE],
          filter: `${STATE} eq 0 and _asdp_spi_tindak_lanjut_value eq ${tindakLanjutId} and asdp_spi_jenis eq 30`,
          orderBy: ['modifiedon desc'],
        }),
      ) ?? []) as unknown as Record<string, unknown>[]
      if (typeof existing[0]?.asdp_spi_berkasid === 'string') {
        berkasId = existing[0].asdp_spi_berkasid
      }
    }

    if (berkasId) {
      ensureSuccess(
        await Asdp_spi_berkasesService.update(berkasId, {
          asdp_spi_nama_berkas: namaBerkas,
          asdp_spi_nama_dokumen: kunci,
          asdp_spi_sudah_disunting_manual: true,
        } as unknown as Parameters<typeof Asdp_spi_berkasesService.update>[1]),
      )
      ensureSuccess(await Asdp_spi_berkasesService.upload(berkasId, 'asdp_spi_file', input.file, namaBerkas))
      return { tindakLanjutId, berkasId, namaBerkas, modifiedOn: new Date().toISOString() }
    }

    let createdBerkasId = ''
    try {
      const createdBerkas = ensureSuccess(
        await Asdp_spi_berkasesService.create({
          asdp_spi_nama_berkas: namaBerkas,
          asdp_spi_nama_dokumen: kunci,
          asdp_spi_jenis: 30,
          'asdp_spi_tindak_lanjut@odata.bind': `/asdp_spi_tindak_lanjuts(${tindakLanjutId})`,
          asdp_spi_sudah_disunting_manual: true,
          statecode: 0,
        } as unknown as Parameters<typeof Asdp_spi_berkasesService.create>[0]),
      )
      createdBerkasId = createdBerkas.asdp_spi_berkasid
      if (!createdBerkasId) throw new Error('Dataverse tidak mengembalikan ID berkas tindak lanjut.')
      ensureSuccess(await Asdp_spi_berkasesService.upload(createdBerkasId, 'asdp_spi_file', input.file, namaBerkas))
      return { tindakLanjutId, berkasId: createdBerkasId, namaBerkas, modifiedOn: new Date().toISOString() }
    } catch (error) {
      if (createdBerkasId) {
        try { await Asdp_spi_berkasesService.delete(createdBerkasId) } catch { /* rollback terbaik */ }
      }
      if (baruDibuatTindak) {
        try { await Asdp_spi_tindak_lanjutsService.delete(tindakLanjutId) } catch { /* rollback terbaik */ }
      }
      throw error
    }
  }

  async deleteTindakLanjut(tindakLanjutId: string, namaPenghapus = 'Pengguna saat ini'): Promise<void> {
    const berkasTerkait = (ensureSuccess(
      await Asdp_spi_berkasesService.getAll({
        select: ['asdp_spi_berkasid', STATE],
        filter: `${STATE} eq 0 and _asdp_spi_tindak_lanjut_value eq ${tindakLanjutId}`,
      }),
    ) ?? []) as unknown as Record<string, unknown>[]
    for (const baris of berkasTerkait) {
      const berkasId = typeof baris.asdp_spi_berkasid === 'string' ? baris.asdp_spi_berkasid : ''
      if (berkasId) await this.deleteLampiran(berkasId, namaPenghapus)
    }
    ensureSuccess(
      await Asdp_spi_tindak_lanjutsService.update(tindakLanjutId, {
        statecode: 1,
        statuscode: 2,
      }),
    )
  }

  /** Semua berkas (aktif dan soft-deleted, tanpa isi file) beserta asal dan nama penugasannya (termasuk penugasan yang dihapus). */
  async listBerkasAudit(): Promise<BerkasAudit[]> {
    const [berkasResult, langkahResult, tindakResult, temuanResult, penugasanResult] = await Promise.all([
      Asdp_spi_berkasesService.getAll({
        select: [
          'asdp_spi_berkasid', 'asdp_spi_nama_berkas', 'asdp_spi_nama_dokumen', 'asdp_spi_jenis',
          '_asdp_spi_langkah_value', '_asdp_spi_tindak_lanjut_value', 'createdon', 'modifiedon', STATE,
        ],
        orderBy: ['createdon asc'],
      }),
      Asdp_spi_langkahsService.getAll({
        select: ['asdp_spi_langkahid', 'asdp_spi_kode', 'asdp_spi_rincian_prosedur', '_asdp_spi_penugasan_value', STATE],
      }),
      Asdp_spi_tindak_lanjutsService.getAll({
        select: ['asdp_spi_tindak_lanjutid', '_asdp_spi_temuan_value', STATE],
      }),
      Asdp_spi_temuansService.getAll({
        select: ['asdp_spi_temuanid', 'asdp_spi_kode', 'asdp_spi_judul', '_asdp_spi_penugasan_value', STATE],
      }),
      Asdp_spi_penugasansService.getAll({
        select: [PENUGASAN_ID, PENUGASAN_NAMA, STATE, 'modifiedon'],
      }),
    ])
    const teks = (value: unknown): string => (typeof value === 'string' ? value : '')
    const baris = (r: IOperationResult<unknown[]>) => (ensureSuccess(r) ?? []) as unknown as Record<string, unknown>[]

    return bangunBerkasAudit({
      berkas: baris(berkasResult).map((row) => ({
        id: teks(row.asdp_spi_berkasid),
        nama: teks(row.asdp_spi_nama_berkas),
        namaDokumen: teks(row.asdp_spi_nama_dokumen) || null,
        jenis: Number(row.asdp_spi_jenis ?? 0),
        langkahId: teks(row._asdp_spi_langkah_value) || null,
        tindakLanjutId: teks(row._asdp_spi_tindak_lanjut_value) || null,
        statecode: Number(row.statecode ?? 0),
        createdOn: teks(row.createdon) || undefined,
        modifiedOn: teks(row.modifiedon) || undefined,
      })),
      langkah: baris(langkahResult).map((row) => ({
        id: teks(row.asdp_spi_langkahid),
        kode: teks(row.asdp_spi_kode),
        rincian: teks(row.asdp_spi_rincian_prosedur),
        penugasanId: teks(row._asdp_spi_penugasan_value),
      })),
      tindakLanjut: baris(tindakResult).map((row) => ({
        id: teks(row.asdp_spi_tindak_lanjutid),
        temuanId: teks(row._asdp_spi_temuan_value),
      })),
      temuan: baris(temuanResult).map((row) => ({
        id: teks(row.asdp_spi_temuanid),
        kode: teks(row.asdp_spi_kode),
        judul: teks(row.asdp_spi_judul),
        penugasanId: teks(row._asdp_spi_penugasan_value),
      })),
      penugasan: ((ensureSuccess(penugasanResult) ?? []) as Asdp_spi_penugasans[]).map((row) => ({
        id: row[PENUGASAN_ID],
        nama: row[PENUGASAN_NAMA] ?? '',
        statecode: Number(row[STATE] ?? 0),
        modifiedOn: typeof (row as unknown as Record<string, unknown>).modifiedon === 'string'
          ? ((row as unknown as Record<string, unknown>).modifiedon as string)
          : undefined,
      })),
      riwayatHapusBerkas: bacaRiwayatHapusBerkas,
      riwayatHapusPenugasan: bacaRiwayatHapus,
    })
  }

  /** Semua temuan beserta tindak lanjut dan bukti (berkas jenis 30, tanpa isi file). */
  async listTemuan(): Promise<TemuanRecord[]> {
    const [temuanResult, penugasanResult, tindakResult, berkasResult] = await Promise.all([
      Asdp_spi_temuansService.getAll({
        select: [
          'asdp_spi_temuanid', 'asdp_spi_kode', 'asdp_spi_judul', 'asdp_spi_kondisi', 'asdp_spi_kriteria',
          'asdp_spi_rekomendasi', 'asdp_spi_pic_auditee', 'asdp_spi_target_penyelesaian', 'asdp_spi_status',
          'asdp_spi_tingkat_risiko', 'asdp_spi_tanggal_closed', '_asdp_spi_penugasan_value',
          'createdon', STATE,
        ],
        filter: `${STATE} eq 0`,
        orderBy: ['asdp_spi_kode asc'],
      }),
      Asdp_spi_penugasansService.getAll({
        select: [PENUGASAN_ID, PENUGASAN_NAMA, STATE],
        filter: `${STATE} eq 0`,
      }),
      Asdp_spi_tindak_lanjutsService.getAll({
        select: [
          'asdp_spi_tindak_lanjutid', 'asdp_spi_judul_tindak_lanjut', 'asdp_spi_catatan', 'asdp_spi_tanggal',
          '_asdp_spi_temuan_value', 'createdon', STATE,
        ],
        filter: `${STATE} eq 0`,
        orderBy: ['asdp_spi_tanggal asc'],
      }),
      Asdp_spi_berkasesService.getAll({
        select: ['asdp_spi_berkasid', 'asdp_spi_nama_berkas', 'asdp_spi_jenis', '_asdp_spi_tindak_lanjut_value', STATE],
        filter: `${STATE} eq 0 and asdp_spi_jenis eq 30`,
      }),
    ])
    const teks = (value: unknown): string => (typeof value === 'string' ? value : '')
    const angka = (value: unknown): number => Number(value ?? 0)

    const namaPenugasan = new Map<string, string>()
    for (const row of (ensureSuccess(penugasanResult) ?? []) as Asdp_spi_penugasans[]) {
      namaPenugasan.set(row[PENUGASAN_ID], row[PENUGASAN_NAMA] ?? '')
    }
    const buktiPerTindak = new Map<string, BerkasRingkas[]>()
    for (const row of (ensureSuccess(berkasResult) ?? []) as unknown as Record<string, unknown>[]) {
      const id = teks(row._asdp_spi_tindak_lanjut_value)
      if (!id) continue
      const list = buktiPerTindak.get(id) ?? []
      list.push({ id: teks(row.asdp_spi_berkasid), nama: teks(row.asdp_spi_nama_berkas), jenis: angka(row.asdp_spi_jenis) })
      buktiPerTindak.set(id, list)
    }
    const tindakPerTemuan = new Map<string, TindakLanjutRingkas[]>()
    for (const row of (ensureSuccess(tindakResult) ?? []) as unknown as Record<string, unknown>[]) {
      const temuanId = teks(row._asdp_spi_temuan_value)
      if (!temuanId) continue
      const id = teks(row.asdp_spi_tindak_lanjutid)
      const list = tindakPerTemuan.get(temuanId) ?? []
      list.push({
        id,
        judul: teks(row.asdp_spi_judul_tindak_lanjut),
        catatan: teks(row.asdp_spi_catatan),
        tanggal: teks(row.asdp_spi_tanggal),
        createdOn: teks(row.createdon) || undefined,
        berkas: buktiPerTindak.get(id) ?? [],
      })
      tindakPerTemuan.set(temuanId, list)
    }
    return ((ensureSuccess(temuanResult) ?? []) as unknown as Record<string, unknown>[]).map((row) => {
      const id = teks(row.asdp_spi_temuanid)
      const penugasanId = teks(row._asdp_spi_penugasan_value)
      const kode = teks(row.asdp_spi_kode)
      const pembuat = bacaPembuatTemuan(id, penugasanId, kode)
      return {
        id,
        kode,
        judul: teks(row.asdp_spi_judul),
        kondisi: teks(row.asdp_spi_kondisi),
        kriteria: teks(row.asdp_spi_kriteria),
        rekomendasi: teks(row.asdp_spi_rekomendasi),
        picAuditee: teks(row.asdp_spi_pic_auditee),
        target: teks(row.asdp_spi_target_penyelesaian),
        status: angka(row.asdp_spi_status),
        tingkatRisiko: angka(row.asdp_spi_tingkat_risiko),
        tindakLanjut: tindakPerTemuan.get(id) ?? [],
        ditambahkanOleh: pembuat?.nama || '',
        jabatanPembuat: pembuat?.jabatan || '',
        createdOn: teks(row.createdon) || undefined,
        penugasanId,
        penugasanNama: namaPenugasan.get(penugasanId) ?? '—',
        tanggalClosed: teks(row.asdp_spi_tanggal_closed) || null,
      }
    })
  }

  async createTemuan(penugasanId: string, edit: TemuanBaruEdit, pembuat?: PembuatCatatan): Promise<void> {
    const record = {
      asdp_spi_kode: edit.kode,
      asdp_spi_judul: edit.judul,
      asdp_spi_kondisi: edit.kondisi,
      asdp_spi_kriteria: edit.kriteria,
      asdp_spi_rekomendasi: edit.rekomendasi,
      asdp_spi_pic_auditee: edit.picAuditee,
      asdp_spi_target_penyelesaian: edit.target,
      asdp_spi_tingkat_risiko: edit.tingkatRisiko,
      asdp_spi_status: 10,
      'asdp_spi_penugasan@odata.bind': `/asdp_spi_penugasans(${penugasanId})`,
      statecode: 0,
    }
    const created = ensureSuccess(
      await Asdp_spi_temuansService.create(
        record as unknown as Parameters<typeof Asdp_spi_temuansService.create>[0],
      ),
    ) as unknown as Record<string, unknown> | undefined
    if (pembuat?.nama?.trim()) {
      const createdId = typeof created?.asdp_spi_temuanid === 'string' ? created.asdp_spi_temuanid : ''
      simpanPembuatTemuan(createdId, penugasanId, edit.kode, {
        nama: pembuat.nama.trim(),
        jabatan: pembuat.jabatan.trim(),
      })
    }
  }

  /** Langkah, berkas (tanpa isi file), komentar, temuan, dan tindak lanjut satu penugasan. */
  async loadPenugasanDetail(penugasanId: string): Promise<PenugasanDetailData> {
    const [langkahResult, temuanResult, berkasResult, komentarResult, tindakResult] = await Promise.all([
      Asdp_spi_langkahsService.getAll({
        select: [
          'asdp_spi_langkahid', 'asdp_spi_kode', 'asdp_spi_rincian_prosedur', 'asdp_spi_deliverable',
          'asdp_spi_fase', 'asdp_spi_urutan_fase', 'asdp_spi_urutan_langkah', 'asdp_spi_perlu_persetujuan',
          'asdp_spi_status_persetujuan', 'asdp_spi_rencana_selesai', 'asdp_spi_realisasi_selesai',
          'asdp_spi_kelompok_persetujuan',
        ],
        filter: `${STATE} eq 0 and _asdp_spi_penugasan_value eq ${penugasanId}`,
      }),
      Asdp_spi_temuansService.getAll({
        select: [
          'asdp_spi_temuanid', 'asdp_spi_kode', 'asdp_spi_judul', 'asdp_spi_kondisi', 'asdp_spi_kriteria',
          'asdp_spi_rekomendasi', 'asdp_spi_pic_auditee', 'asdp_spi_target_penyelesaian', 'asdp_spi_status',
          'asdp_spi_tingkat_risiko', 'createdon', STATE,
        ],
        filter: `${STATE} eq 0 and _asdp_spi_penugasan_value eq ${penugasanId}`,
        orderBy: ['asdp_spi_kode asc'],
      }),
      // Kolom file tidak dipilih agar tidak mengunduh isi berkas.
      Asdp_spi_berkasesService.getAll({
        select: [
          'asdp_spi_berkasid', 'asdp_spi_nama_berkas', 'asdp_spi_jenis',
          '_asdp_spi_langkah_value', '_asdp_spi_tindak_lanjut_value', 'createdon', STATE,
        ],
        filter: `${STATE} eq 0`,
      }),
      Asdp_spi_komentarsService.getAll({
        select: ['asdp_spi_komentarid', 'asdp_spi_judul_komentar', 'asdp_spi_isi', '_asdp_spi_langkah_value', 'createdon', STATE],
        filter: `${STATE} eq 0`,
        orderBy: ['createdon asc'],
      }),
      Asdp_spi_tindak_lanjutsService.getAll({
        select: [
          'asdp_spi_tindak_lanjutid', 'asdp_spi_judul_tindak_lanjut', 'asdp_spi_catatan', 'asdp_spi_tanggal',
          '_asdp_spi_temuan_value', 'createdon', STATE,
        ],
        filter: `${STATE} eq 0`,
        orderBy: ['asdp_spi_tanggal asc'],
      }),
    ])

    const teks = (value: unknown): string => (typeof value === 'string' ? value : '')
    const angka = (value: unknown): number => Number(value ?? 0)
    const benar = (value: unknown): boolean => value === true || String(value) === 'true'

    const berkasPerLangkah = new Map<string, BerkasRingkas[]>()
    const berkasPerTindak = new Map<string, BerkasRingkas[]>()
    for (const row of (ensureSuccess(berkasResult) ?? []) as unknown as Record<string, unknown>[]) {
      const item: BerkasRingkas = {
        id: teks(row.asdp_spi_berkasid),
        nama: teks(row.asdp_spi_nama_berkas),
        jenis: angka(row.asdp_spi_jenis),
        tanggalUpload: teks(row.createdon) || undefined,
      }
      const langkahId = teks(row._asdp_spi_langkah_value)
      if (langkahId) {
        const list = berkasPerLangkah.get(langkahId) ?? []
        list.push(item)
        berkasPerLangkah.set(langkahId, list)
      }
      const tindakId = teks(row._asdp_spi_tindak_lanjut_value)
      if (tindakId && item.jenis === 30) {
        const list = berkasPerTindak.get(tindakId) ?? []
        list.push(item)
        berkasPerTindak.set(tindakId, list)
      }
    }
    const komentarPerLangkah = new Map<string, KomentarRingkas[]>()
    for (const row of (ensureSuccess(komentarResult) ?? []) as unknown as Record<string, unknown>[]) {
      const langkahId = teks(row._asdp_spi_langkah_value)
      if (!langkahId) continue
      const list = komentarPerLangkah.get(langkahId) ?? []
      list.push({
        id: teks(row.asdp_spi_komentarid),
        judul: teks(row.asdp_spi_judul_komentar),
        isi: teks(row.asdp_spi_isi),
        tanggal: teks(row.createdon),
      })
      komentarPerLangkah.set(langkahId, list)
    }
    const tindakPerTemuan = new Map<string, TindakLanjutRingkas[]>()
    for (const row of (ensureSuccess(tindakResult) ?? []) as unknown as Record<string, unknown>[]) {
      const temuanId = teks(row._asdp_spi_temuan_value)
      if (!temuanId) continue
      const tindakId = teks(row.asdp_spi_tindak_lanjutid)
      const list = tindakPerTemuan.get(temuanId) ?? []
      list.push({
        id: tindakId,
        judul: teks(row.asdp_spi_judul_tindak_lanjut),
        catatan: teks(row.asdp_spi_catatan),
        tanggal: teks(row.asdp_spi_tanggal),
        createdOn: teks(row.createdon) || undefined,
        berkas: berkasPerTindak.get(tindakId) ?? [],
      })
      tindakPerTemuan.set(temuanId, list)
    }

    const langkah: LangkahDetail[] = ((ensureSuccess(langkahResult) ?? []) as unknown as Record<string, unknown>[]).map((row) => {
      const id = teks(row.asdp_spi_langkahid)
      const berkas = berkasPerLangkah.get(id) ?? []
      const tanggalUpload = berkas
        .map((b) => b.tanggalUpload)
        .filter((tanggal): tanggal is string => !!tanggal)
        .sort((a, b) => a.localeCompare(b))
      const akhir = tanggalUpload[tanggalUpload.length - 1] ?? null
      return {
        id,
        kode: teks(row.asdp_spi_kode),
        rincian: teks(row.asdp_spi_rincian_prosedur),
        deliverable: teks(row.asdp_spi_deliverable),
        fase: teks(row.asdp_spi_fase),
        urutanFase: angka(row.asdp_spi_urutan_fase),
        urutanLangkah: angka(row.asdp_spi_urutan_langkah),
        perluPersetujuan: benar(row.asdp_spi_perlu_persetujuan),
        statusPersetujuan: angka(row.asdp_spi_status_persetujuan),
        kelompokPersetujuan: teks(row.asdp_spi_kelompok_persetujuan) || '-',
        rencanaSelesai: teks(row.asdp_spi_rencana_selesai),
        realisasiSelesai: teks(row.asdp_spi_realisasi_selesai) || null,
        realisasiSelesaiUpload: akhir,
        penandaQa: benar(row.asdp_spi_penanda_qa),
        tanggalQa: teks(row.asdp_spi_tanggal_qa) || null,
        petugasQaId: teks(row._asdp_spi_petugas_qa_value),
        ringkasanOutput: teks(row.asdp_spi_ringkasan_output),
        lampiran: berkas.filter((b) => b.jenis === 10),
        output: berkas.filter((b) => b.jenis === 20),
        komentar: komentarPerLangkah.get(id) ?? [],
      }
    })

    const temuan: TemuanDetail[] = ((ensureSuccess(temuanResult) ?? []) as unknown as Record<string, unknown>[]).map((row) => {
      const id = teks(row.asdp_spi_temuanid)
      const kode = teks(row.asdp_spi_kode)
      const pembuat = bacaPembuatTemuan(id, penugasanId, kode)
      return {
        id,
        kode,
        judul: teks(row.asdp_spi_judul),
        kondisi: teks(row.asdp_spi_kondisi),
        kriteria: teks(row.asdp_spi_kriteria),
        rekomendasi: teks(row.asdp_spi_rekomendasi),
        picAuditee: teks(row.asdp_spi_pic_auditee),
        target: teks(row.asdp_spi_target_penyelesaian),
        status: angka(row.asdp_spi_status),
        tingkatRisiko: angka(row.asdp_spi_tingkat_risiko),
        tindakLanjut: tindakPerTemuan.get(id) ?? [],
        ditambahkanOleh: pembuat?.nama || '',
        jabatanPembuat: pembuat?.jabatan || '',
        createdOn: teks(row.createdon) || undefined,
      }
    })
    return { langkah, temuan }
  }

  async updatePenugasanStatus(id: string, status: number): Promise<void> {
    ensureSuccess(
      await Asdp_spi_penugasansService.update(id, {
        [PENUGASAN_STATUS]: status as Asdp_spi_penugasans['asdp_spi_status_persetujuan'],
      }),
    )
  }

  async ajukanRenstra(input: AjukanRenstraInput): Promise<void> {
    await this.ajukanDokumen({
      jenisDokumen: JENIS_RENSTRA,
      judul: input.judul,
      tanggal: input.tanggal,
      pembuat: input.pembuat,
      catatan: input.catatan,
      tahap: input.tahap,
      lookupKey: 'asdp_spi_renstra@odata.bind',
      lookupPath: `/asdp_spi_renstras(${input.renstraId})`,
      setelahDibuat: () => this.updateRenstraStatus(input.renstraId, STATUS_RENSTRA_PROSES),
    })
  }

  async ajukanUniverse(input: AjukanUniverseInput): Promise<void> {
    await this.ajukanDokumen({
      jenisDokumen: JENIS_UNIVERSE,
      judul: input.judul,
      tanggal: input.tanggal,
      pembuat: input.pembuat,
      catatan: input.catatan,
      tahap: input.tahap,
      lookupKey: 'asdp_spi_universe_versi@odata.bind',
      lookupPath: `/asdp_spi_universe_versis(${input.versiId})`,
      setelahDibuat: () => this.updateUniverseVersiStatus(input.versiId, STATUS_RENSTRA_PROSES),
    })
  }

  async ajukanPenugasan(input: AjukanPenugasanInput): Promise<void> {
    await this.ajukanDokumen({
      jenisDokumen: JENIS_PENUGASAN,
      judul: input.judul,
      tanggal: input.tanggal,
      pembuat: input.pembuat,
      catatan: input.catatan,
      tahap: input.tahap,
      lookupKey: 'asdp_spi_penugasan@odata.bind',
      lookupPath: `/asdp_spi_penugasans(${input.penugasanId})`,
      setelahDibuat: () => this.updatePenugasanStatus(input.penugasanId, STATUS_RENSTRA_PROSES),
    })
  }

  async ajukanHapusPenugasan(input: AjukanPenugasanInput): Promise<void> {
    const judul = input.judul.startsWith(PREFIKS_HAPUS) ? input.judul : `${PREFIKS_HAPUS} ${input.judul}`
    await this.ajukanDokumen({
      jenisDokumen: JENIS_PENUGASAN,
      judul,
      tanggal: input.tanggal,
      pembuat: input.pembuat,
      catatan: input.catatan,
      tahap: input.tahap,
      lookupKey: 'asdp_spi_penugasan@odata.bind',
      lookupPath: `/asdp_spi_penugasans(${input.penugasanId})`,
      // Status persetujuan penugasan tidak diubah saat pengajuan hapus, agar bila ditolak status aslinya tetap utuh.
      setelahDibuat: async () => undefined,
    })
  }

  async ajukanExtendDeadline(input: AjukanExtendDeadlineInput): Promise<void> {
    if (input.tahap.length === 0) {
      throw new Error('Alur persetujuan Extend Deadline belum diatur di halaman Alur Persetujuan.')
    }
    const prefiks = input.langkahId ? PREFIKS_EXTEND_LANGKAH : PREFIKS_EXTEND_PENUGASAN
    const judul = input.judul.startsWith(prefiks) ? input.judul : `${prefiks} ${input.judul}`
    await this.ajukanDokumen({
      jenisDokumen: JENIS_PENUGASAN_DOK,
      judul,
      tanggal: input.tanggal,
      pembuat: input.pembuat,
      catatan: input.catatan,
      tahap: input.tahap,
      lookupKey: 'asdp_spi_penugasan@odata.bind',
      lookupPath: `/asdp_spi_penugasans(${input.penugasanId})`,
      ...(input.langkahId
        ? {
            extraLookups: {
              'asdp_spi_langkah_wakil@odata.bind': `/asdp_spi_langkahs(${input.langkahId})`,
            },
          }
        : {}),
      // Status persetujuan penugasan tidak diubah saat pengajuan extend; eksekusi dilakukan setelah tahap akhir menyetujui.
      setelahDibuat: async () => undefined,
    })
  }

  async ajukanLangkah(input: AjukanLangkahInput): Promise<void> {
    if (input.tahap.length === 0) {
      throw new Error('Alur persetujuan Output Langkah belum diatur untuk kelompok langkah ini.')
    }

    await this.ajukanDokumen({
      jenisDokumen: JENIS_OUTPUT_LANGKAH,
      judul: `[Langkah:${input.langkahId}] ${input.judul}`,
      tanggal: input.tanggal,
      pembuat: input.pembuat,
      tahap: input.tahap,
      lookupKey: 'asdp_spi_penugasan@odata.bind',
      lookupPath: `/asdp_spi_penugasans(${input.penugasanId})`,
      setelahDibuat: async () => {
        const semuaId = [...new Set([input.langkahId, ...(input.langkahIds ?? [])])]
        for (const id of semuaId) {
          ensureSuccess(await Asdp_spi_langkahsService.update(id, {
            asdp_spi_status_persetujuan: 10,
          } as unknown as Parameters<typeof Asdp_spi_langkahsService.update>[1]))
        }
      },
    })
  }

  async ajukanRealisasiBiaya(input: AjukanRealisasiBiayaInput): Promise<void> {
    if (input.tahap.length === 0) {
      throw new Error('Alur persetujuan Penugasan belum diatur untuk kategori penugasan ini.')
    }

    await this.ajukanDokumen({
      jenisDokumen: JENIS_PENUGASAN_DOK,
      judul: `[Realisasi biaya] ${input.judul}`,
      tanggal: input.tanggal,
      pembuat: input.pembuat,
      tahap: input.tahap,
      lookupKey: 'asdp_spi_penugasan@odata.bind',
      lookupPath: `/asdp_spi_penugasans(${input.penugasanId})`,
      setelahDibuat: async () => undefined,
    })
  }

  async ajukanTindakLanjutTemuan(input: AjukanTindakLanjutTemuanInput): Promise<void> {
    if (input.tahap.length === 0) {
      throw new Error('Alur persetujuan Tindak lanjut temuan belum diatur di halaman Alur Persetujuan.')
    }

    await this.ajukanDokumen({
      jenisDokumen: JENIS_TINDAK_LANJUT_DOK,
      judul: input.judul,
      tanggal: input.tanggal,
      pembuat: input.pembuat,
      tahap: input.tahap,
      lookupKey: 'asdp_spi_temuan@odata.bind',
      lookupPath: `/asdp_spi_temuans(${input.temuanId})`,
      extraLookups: {
        'asdp_spi_penugasan@odata.bind': `/asdp_spi_penugasans(${input.penugasanId})`,
      },
      // Status temuan masuk "Menunggu verifikasi" (30) selama persetujuan diproses.
      setelahDibuat: () => this.updateTemuanStatus(input.temuanId, 30, null),
    })
  }

  private fallbackPeranIdCache: string | null = null

  /**
   * Lookup `asdp_spi_peran_penyetuju` pada tahap persetujuan wajib diisi di Dataverse.
   * Untuk tahap dinamis `Ketua Tim Penugasan`, tautkan lookup ke peran bawaan sistem
   * (Superuser) agar aman, sementara `asdp_spi_nama_tahap = 'Ketua Tim Penugasan'`
   * menandakan penyetujunya adalah Ketua Tim aktif penugasan terkait.
   */
  private async resolveFallbackPeranId(): Promise<string> {
    if (this.fallbackPeranIdCache) return this.fallbackPeranIdCache
    const rows = (ensureSuccess(
      await Asdp_spi_peransService.getAll({
        select: ['asdp_spi_peranid', 'asdp_spi_nama_peran', 'asdp_spi_bawaan_sistem', STATE],
        filter: `${STATE} eq 0`,
      }),
    ) ?? []) as Asdp_spi_perans[]
    const pilih =
      rows.find((row) => row.asdp_spi_bawaan_sistem === true) ??
      rows.find((row) => (row.asdp_spi_nama_peran ?? '').toLowerCase() === 'superuser') ??
      rows[0]
    if (!pilih) throw new Error('Belum ada peran aktif di tabel Peran SPI.')
    this.fallbackPeranIdCache = pilih.asdp_spi_peranid
    return this.fallbackPeranIdCache
  }

  /** Buat persetujuan + tahap + log "Diajukan"; bila gagal di tengah, baris persetujuan dibersihkan. */
  private async ajukanDokumen(input: {
    jenisDokumen: number
    judul: string
    tanggal: string
    pembuat: string
    catatan?: string
    tahap: { urutan: number; peranId: string; nama: string }[]
    lookupKey: string
    lookupPath: string
    extraLookups?: Record<string, string>
    setelahDibuat: () => Promise<void>
  }): Promise<void> {
    // Kolom asdp_spi_judul dibatasi 100 karakter; penanda di awal judul (mis. [Langkah:<id>]) tetap utuh.
    const judul = input.judul.length > JUDUL_PERSETUJUAN_MAKS
      ? `${input.judul.slice(0, JUDUL_PERSETUJUAN_MAKS - 1).trimEnd()}…`
      : input.judul
    const created = ensureSuccess(
      await Asdp_spi_persetujuansService.create({
        asdp_spi_judul: judul,
        asdp_spi_jenis_dokumen: input.jenisDokumen,
        asdp_spi_status: STATUS_SETUJU_MENUNGGU,
        asdp_spi_tahap_saat_ini: 1,
        asdp_spi_jumlah_tahap: input.tahap.length,
        asdp_spi_tanggal_diajukan: input.tanggal,
        [input.lookupKey]: input.lookupPath,
        ...(input.extraLookups ?? {}),
        statecode: 0,
      } as unknown as Parameters<typeof Asdp_spi_persetujuansService.create>[0]),
    )
    const persetujuanId = created[SETUJU_ID]

    try {
      for (const tahap of input.tahap) {
        const isKetuaTim = tahap.peranId === SPI_PERAN_KETUA_TIM_ID
        const bindPeranId = isKetuaTim ? await this.resolveFallbackPeranId() : tahap.peranId
        ensureSuccess(
          await Asdp_spi_persetujuan_tahapsService.create({
            asdp_spi_nama_tahap: isKetuaTim ? SPI_NAMA_TAHAP_KETUA_TIM : tahap.nama,
            asdp_spi_urutan: tahap.urutan,
            'asdp_spi_peran_penyetuju@odata.bind': `/asdp_spi_perans(${bindPeranId})`,
            'asdp_spi_persetujuan@odata.bind': `/asdp_spi_persetujuans(${persetujuanId})`,
            statecode: 0,
          } as unknown as Parameters<typeof Asdp_spi_persetujuan_tahapsService.create>[0]),
        )
      }
      await this.catatLog(persetujuanId, KEPUTUSAN_DIAJUKAN, 0, input.catatan ?? '', input.tanggal, input.pembuat)
      await input.setelahDibuat()
    } catch (error) {
      // Jangan tinggalkan persetujuan setengah jadi yang tidak punya tahap.
      await Asdp_spi_persetujuansService.delete(persetujuanId).catch(() => undefined)
      throw error
    }
  }

  async putuskanPersetujuan(input: PutuskanPersetujuanInput): Promise<void> {
    await this.catatLog(
      input.persetujuanId,
      input.keputusan,
      input.tahap,
      input.catatan,
      input.tanggal,
      input.pembuat,
    )

    const ditolak = input.keputusan === KEPUTUSAN_DITOLAK
    const selesai = !ditolak && input.tahap >= input.jumlahTahap
    if (ditolak || selesai) {
      ensureSuccess(
        await Asdp_spi_persetujuansService.update(input.persetujuanId, {
          [SETUJU_STATUS]: ditolak ? STATUS_SETUJU_DITOLAK : STATUS_SETUJU_DISETUJUI,
        } as unknown as Parameters<typeof Asdp_spi_persetujuansService.update>[1]),
      )
      if (input.dokumen) {
        const status = ditolak ? STATUS_RENSTRA_DITOLAK : STATUS_RENSTRA_DISETUJUI
        if (input.dokumen.jenis === 'renstra') await this.updateRenstraStatus(input.dokumen.id, status)
        else if (input.dokumen.jenis === 'universe') await this.updateUniverseVersiStatus(input.dokumen.id, status)
        else if (input.dokumen.jenis === 'temuan') {
          // Disetujui di tahap akhir -> Closed (40) + tanggal tutup; ditolak -> kembali Dalam proses (20).
          await this.updateTemuanStatus(input.dokumen.id, ditolak ? 20 : 40, ditolak ? null : input.tanggal)
        } else if (input.dokumen.jenis === 'langkah') {
          // Status persetujuan langkah memakai nilai yang sama: 20 Disetujui, 30 Ditolak.
          const semuaId = [...new Set([input.dokumen.id, ...input.dokumen.ids])]
          for (const id of semuaId) {
            ensureSuccess(await Asdp_spi_langkahsService.update(id, {
              asdp_spi_status_persetujuan: ditolak ? 30 : 20,
            } as unknown as Parameters<typeof Asdp_spi_langkahsService.update>[1]))
          }
        } else await this.updatePenugasanStatus(input.dokumen.id, status)
      }
      return
    }

    ensureSuccess(
      await Asdp_spi_persetujuansService.update(input.persetujuanId, {
        [SETUJU_TAHAP]: input.tahap + 1,
      } as unknown as Parameters<typeof Asdp_spi_persetujuansService.update>[1]),
    )
  }

  private async catatLog(
    persetujuanId: string,
    keputusan: number,
    tahap: number,
    catatan: string,
    tanggal: string,
    pembuat: string,
  ): Promise<void> {
    ensureSuccess(
      await Asdp_spi_persetujuan_logsService.create({
        asdp_spi_keputusan: keputusan,
        asdp_spi_tahap: tahap,
        asdp_spi_tanggal: tanggal,
        asdp_spi_waktu_asli: tanggal,
        asdp_spi_pembuat_asli: pembuat,
        ...(catatan ? { asdp_spi_catatan: catatan } : {}),
        'asdp_spi_persetujuan@odata.bind': `/asdp_spi_persetujuans(${persetujuanId})`,
        statecode: 0,
      } as unknown as Parameters<typeof Asdp_spi_persetujuan_logsService.create>[0]),
    )
  }

  async listPersetujuan(): Promise<PersetujuanRingkas[]> {
    const [rowsResult, penugasanResult] = await Promise.all([
      Asdp_spi_persetujuansService.getAll({
        select: [
          SETUJU_ID, SETUJU_JUDUL, SETUJU_JENIS_DOK, SETUJU_STATUS,
          SETUJU_TAHAP, SETUJU_JUMLAH, SETUJU_TANGGAL, SETUJU_PENUGASAN, SETUJU_LANGKAH_WAKIL, SETUJU_TEMUAN, STATE,
        ],
        filter: `${STATE} eq 0`,
      }),
      Asdp_spi_penugasansService.getAll({
        select: [PENUGASAN_ID, STATE, 'modifiedon'],
      }),
    ])
    const rows: Asdp_spi_persetujuans[] = ensureSuccess(rowsResult) ?? []
    const penugasanRows: Asdp_spi_penugasans[] = ensureSuccess(penugasanResult) ?? []
    const penugasanState = new Map<string, Asdp_spi_penugasans>()
    for (const penugasan of penugasanRows) {
      penugasanState.set(penugasan[PENUGASAN_ID], penugasan)
    }

    return rows.map((row) => {
      const penugasanId = row[SETUJU_PENUGASAN] ?? null
      const penugasan = penugasanId ? penugasanState.get(penugasanId) : null
      const dihapus = penugasan?.statecode === 1
      const judul = row[SETUJU_JUDUL] ?? ''
      const adalahHapus = judul.startsWith(PREFIKS_HAPUS)
      const lokal = penugasanId ? bacaRiwayatHapus(penugasanId) : null
      const modified = dihapus ? (penugasan as unknown as Record<string, unknown>)?.modifiedon : undefined
      return {
        id: row[SETUJU_ID],
        judul,
        penugasanId,
        langkahId: row[SETUJU_LANGKAH_WAKIL] ?? null,
        temuanId: row[SETUJU_TEMUAN] ?? null,
        jenisDokumen: Number(row[SETUJU_JENIS_DOK]),
        // Pengajuan hapus yang sudah disetujui/ditolak tetap mempertahankan status keputusannya.
        status: dihapus && !adalahHapus ? 50 : Number(row[SETUJU_STATUS]),
        tahapSaatIni: Number(row[SETUJU_TAHAP] ?? 0),
        jumlahTahap: Number(row[SETUJU_JUMLAH] ?? 0),
        tanggalDiajukan: row[SETUJU_TANGGAL],
        ...(dihapus ? {
          tanggalDihapus: lokal?.tanggal ?? (typeof modified === 'string' ? modified : undefined),
          namaPenghapus: lokal?.nama ?? 'Tidak tercatat',
        } : {}),
      }
    })
  }

  async listRiwayatPenugasan(): Promise<PenugasanRecord[]> {
    const penugasanResult = await Asdp_spi_penugasansService.getAll({
      select: [
        PENUGASAN_ID, PENUGASAN_NAMA, PENUGASAN_JENIS, PENUGASAN_AUDITEE,
        PENUGASAN_MULAI, PENUGASAN_SELESAI, PENUGASAN_STATUS, PENUGASAN_PIC,
        PENUGASAN_BIAYA, PENUGASAN_ITEM, STATE, 'modifiedon', '_modifiedby_value',
      ],
      filter: `${STATE} eq 1`,
      orderBy: ['modifiedon desc'],
    })

    const rows: Asdp_spi_penugasans[] = ensureSuccess(penugasanResult) ?? []
    return rows.map((row) => {
      const id = row[PENUGASAN_ID]
      const lokal = bacaRiwayatHapus(id)
      return {
        id,
        nama: row[PENUGASAN_NAMA] ?? '',
        jenis: Number(row[PENUGASAN_JENIS]),
        auditee: row[PENUGASAN_AUDITEE] ?? '',
        mulai: row[PENUGASAN_MULAI],
        rencanaSelesai: row[PENUGASAN_SELESAI],
        statusPersetujuan: Number(row[PENUGASAN_STATUS]),
        picAuditee: row[PENUGASAN_PIC] ?? '',
        biaya: row[PENUGASAN_BIAYA] === undefined || row[PENUGASAN_BIAYA] === null ? null : Number(row[PENUGASAN_BIAYA]),
        itemRenstraId: row[PENUGASAN_ITEM] ?? null,
        itemRenstraJudul: '—',
        anggota: [],
        dihapus: true,
        tanggalDihapus: lokal?.tanggal ?? (row as unknown as Record<string, unknown>).modifiedon as string | undefined,
        namaPenghapus: lokal?.nama ?? 'Tidak tercatat',
      }
    })
  }

  async completePenugasan(id: string, tanggalSelesai: string): Promise<void> {
    const rows = ensureSuccess(await Asdp_spi_langkahsService.getAll({
      select: ['asdp_spi_langkahid', 'asdp_spi_urutan_langkah', 'asdp_spi_urutan_fase', STATE],
      filter: `${STATE} eq 0 and _asdp_spi_penugasan_value eq ${id}`,
    })) ?? []
    const sorted = (rows as unknown as Record<string, unknown>[]).sort((a, b) =>
      (Number(a.asdp_spi_urutan_fase ?? 0) - Number(b.asdp_spi_urutan_fase ?? 0)) ||
      (Number(a.asdp_spi_urutan_langkah ?? 0) - Number(b.asdp_spi_urutan_langkah ?? 0)),
    )
    const finalStep = sorted[sorted.length - 1]
    if (!finalStep) throw new Error('Penugasan tidak memiliki langkah yang dapat diselesaikan.')
    ensureSuccess(await Asdp_spi_langkahsService.update(String(finalStep.asdp_spi_langkahid), {
      asdp_spi_realisasi_selesai: tanggalSelesai,
    } as unknown as Parameters<typeof Asdp_spi_langkahsService.update>[1]))
  }

  /**
   * Extend deadline penugasan dengan membuat data penugasan baru sebagai salinan utuh dari
   * penugasan lama (tim, langkah, komentar, berkas/lampiran/output, dokumen prosedur, bukti biaya,
   * temuan, tindak lanjut & buktinya) dengan deadline baru. Penugasan lama dibiarkan utuh apa adanya.
   */
  async extendPenugasanDeadline(
    id: string,
    rencanaSelesaiBaru: string,
    perpanjangLangkahTerlambat: boolean,
    hariIni: string,
  ): Promise<ExtendPenugasanResult> {
    const teks = (value: unknown): string => (typeof value === 'string' ? value : '')
    const angka = (value: unknown): number => Number(value ?? 0)
    const benar = (value: unknown): boolean => value === true || String(value) === 'true'

    const sumberRow = ensureSuccess(
      await Asdp_spi_penugasansService.get(id, {
        select: [
          PENUGASAN_ID,
          PENUGASAN_NAMA,
          PENUGASAN_JENIS,
          PENUGASAN_AUDITEE,
          PENUGASAN_MULAI,
          PENUGASAN_SELESAI,
          PENUGASAN_STATUS,
          PENUGASAN_PIC,
          PENUGASAN_BIAYA,
          PENUGASAN_ITEM,
          STATE,
        ],
      }),
    )
    if (!sumberRow) throw new Error('Data penugasan yang akan di-extend tidak ditemukan.')

    const sumberPenugasan = {
      nama: sumberRow[PENUGASAN_NAMA] ?? '',
      jenis: Number(sumberRow[PENUGASAN_JENIS]),
      auditee: sumberRow[PENUGASAN_AUDITEE] ?? '',
      picAuditee: sumberRow[PENUGASAN_PIC] ?? '',
      mulai: sumberRow[PENUGASAN_MULAI],
      statusPersetujuan: Number(sumberRow[PENUGASAN_STATUS]),
      biaya:
        sumberRow[PENUGASAN_BIAYA] === undefined || sumberRow[PENUGASAN_BIAYA] === null
          ? null
          : Number(sumberRow[PENUGASAN_BIAYA]),
      itemRenstraId: sumberRow[PENUGASAN_ITEM] ?? null,
    }

    const [timResult, langkahResult, temuanResult, berkasResult, komentarResult, tindakResult] =
      await Promise.all([
        Asdp_spi_tim_penugasansService.getAll({
          select: [TIM_ID, TIM_NAMA, TIM_PEGAWAI, TIM_PERAN, STATE],
          filter: `${STATE} eq 0 and ${TIM_PENUGASAN} eq ${id}`,
        }),
        Asdp_spi_langkahsService.getAll({
          select: [
            'asdp_spi_langkahid',
            'asdp_spi_kode',
            'asdp_spi_rincian_prosedur',
            'asdp_spi_deliverable',
            'asdp_spi_fase',
            'asdp_spi_kelompok_persetujuan',
            'asdp_spi_sub_kegiatan_dari',
            'asdp_spi_urutan_fase',
            'asdp_spi_urutan_langkah',
            'asdp_spi_perlu_persetujuan',
            'asdp_spi_status_persetujuan',
            'asdp_spi_rencana_selesai',
            'asdp_spi_realisasi_selesai',
            'asdp_spi_penanda_qa',
            'asdp_spi_tanggal_qa',
            '_asdp_spi_petugas_qa_value',
            'asdp_spi_ringkasan_output',
            STATE,
          ],
          filter: `${STATE} eq 0 and _asdp_spi_penugasan_value eq ${id}`,
        }),
        Asdp_spi_temuansService.getAll({
          select: [
            'asdp_spi_temuanid',
            'asdp_spi_kode',
            'asdp_spi_judul',
            'asdp_spi_kondisi',
            'asdp_spi_kriteria',
            'asdp_spi_rekomendasi',
            'asdp_spi_pic_auditee',
            'asdp_spi_target_penyelesaian',
            'asdp_spi_status',
            'asdp_spi_tingkat_risiko',
            'asdp_spi_tanggal_closed',
            STATE,
          ],
          filter: `${STATE} eq 0 and _asdp_spi_penugasan_value eq ${id}`,
          orderBy: ['asdp_spi_kode asc'],
        }),
        Asdp_spi_berkasesService.getAll({
          select: [
            'asdp_spi_berkasid',
            'asdp_spi_nama_berkas',
            'asdp_spi_nama_dokumen',
            'asdp_spi_jenis',
            'asdp_spi_sudah_disunting_manual',
            'asdp_spi_versi_prompt',
            '_asdp_spi_langkah_value',
            '_asdp_spi_tindak_lanjut_value',
            'createdon',
            STATE,
          ],
          filter: `${STATE} eq 0`,
          orderBy: ['createdon asc'],
        }),
        Asdp_spi_komentarsService.getAll({
          select: [
            'asdp_spi_komentarid',
            'asdp_spi_judul_komentar',
            'asdp_spi_isi',
            '_asdp_spi_langkah_value',
            'createdon',
            STATE,
          ],
          filter: `${STATE} eq 0`,
          orderBy: ['createdon asc'],
        }),
        Asdp_spi_tindak_lanjutsService.getAll({
          select: [
            'asdp_spi_tindak_lanjutid',
            'asdp_spi_judul_tindak_lanjut',
            'asdp_spi_catatan',
            'asdp_spi_tanggal',
            '_asdp_spi_temuan_value',
            STATE,
          ],
          filter: `${STATE} eq 0`,
          orderBy: ['asdp_spi_tanggal asc'],
        }),
      ])

    const timRows = (ensureSuccess(timResult) ?? []) as Asdp_spi_tim_penugasans[]
    const langkahRows = ((ensureSuccess(langkahResult) ?? []) as unknown as Record<string, unknown>[]).sort(
      (a, b) =>
        (angka(a.asdp_spi_urutan_fase) - angka(b.asdp_spi_urutan_fase))
        || (angka(a.asdp_spi_urutan_langkah) - angka(b.asdp_spi_urutan_langkah)),
    )
    const temuanRows = (ensureSuccess(temuanResult) ?? []) as unknown as Record<string, unknown>[]
    const berkasRows = (ensureSuccess(berkasResult) ?? []) as unknown as Record<string, unknown>[]
    const komentarRows = (ensureSuccess(komentarResult) ?? []) as unknown as Record<string, unknown>[]
    const tindakRows = (ensureSuccess(tindakResult) ?? []) as unknown as Record<string, unknown>[]

    let relasiRenstraDilepas = false
    let createdPenugasan: Asdp_spi_penugasans
    try {
      const payload = bangunPayloadPenugasanExtend(sumberPenugasan, rencanaSelesaiBaru, {
        sertakanItemRenstra: true,
      })
      createdPenugasan = ensureSuccess(
        await Asdp_spi_penugasansService.create(
          payload as unknown as Parameters<typeof Asdp_spi_penugasansService.create>[0],
        ),
      )
    } catch (err) {
      if (!sumberPenugasan.itemRenstraId || !adalahErrorKunciAlternatifRenstra(err)) throw err
      // Alternate Key `item_renstra` tidak mengizinkan 2 penugasan berbagi 1 item Renstra yang sama.
      relasiRenstraDilepas = true
      const payloadTanpaRenstra = bangunPayloadPenugasanExtend(sumberPenugasan, rencanaSelesaiBaru, {
        sertakanItemRenstra: false,
      })
      createdPenugasan = ensureSuccess(
        await Asdp_spi_penugasansService.create(
          payloadTanpaRenstra as unknown as Parameters<typeof Asdp_spi_penugasansService.create>[0],
        ),
      )
    }

    const newPenugasanId = createdPenugasan[PENUGASAN_ID]
    const anggotaIds: string[] = []
    const langkahIds: string[] = []
    const komentarIds: string[] = []
    const temuanIds: string[] = []
    const tindakIds: string[] = []
    const berkasIds: string[] = []

    const salinBerkas = async (
      sumberBerkas: Record<string, unknown>,
      override: Record<string, unknown>,
    ): Promise<void> => {
      const sumberBerkasId = teks(sumberBerkas.asdp_spi_berkasid)
      const namaBerkas = teks(sumberBerkas.asdp_spi_nama_berkas) || 'berkas'
      let fileBytes: Uint8Array | null = null
      if (sumberBerkasId) {
        try {
          const downloaded = await Asdp_spi_berkasesService.downloadFile(sumberBerkasId, 'asdp_spi_file')
          if (downloaded.success && downloaded.data && downloaded.data.length > 0) {
            fileBytes = downloaded.data
          }
        } catch {
          // Berkas sumber tidak memiliki isi biner (metadata saja).
        }
      }

      const namaDokumenAsli = teks(sumberBerkas.asdp_spi_nama_dokumen)
      const versiPrompt = teks(sumberBerkas.asdp_spi_versi_prompt)
      const berkasRecord: Record<string, unknown> = {
        asdp_spi_nama_berkas: namaBerkas,
        asdp_spi_jenis: angka(sumberBerkas.asdp_spi_jenis) || 10,
        statecode: 0,
        ...(namaDokumenAsli ? { asdp_spi_nama_dokumen: namaDokumenAsli } : {}),
        ...(sumberBerkas.asdp_spi_sudah_disunting_manual !== undefined
          ? { asdp_spi_sudah_disunting_manual: benar(sumberBerkas.asdp_spi_sudah_disunting_manual) }
          : {}),
        ...(versiPrompt ? { asdp_spi_versi_prompt: versiPrompt } : {}),
        ...override,
      }
      const createdBerkas = ensureSuccess(
        await Asdp_spi_berkasesService.create(
          berkasRecord as unknown as Parameters<typeof Asdp_spi_berkasesService.create>[0],
        ),
      )
      const newBerkasId = createdBerkas.asdp_spi_berkasid
      if (!newBerkasId) throw new Error('Dataverse tidak mengembalikan ID salinan berkas.')
      berkasIds.push(newBerkasId)

      if (fileBytes && fileBytes.length > 0) {
        ensureSuccess(
          await spiDataverseClient.uploadFileToRecord(
            'asdp_spi_berkases',
            newBerkasId,
            'asdp_spi_file',
            namaBerkas,
            fileBytes,
          ),
        )
      }
    }

    let langkahDiperpanjang = 0
    try {
      // 1. Salin bukti realisasi biaya (jika ada pada penugasan sumber).
      try {
        const buktiBytes = await this.downloadBuktiRealisasiBiaya(id)
        if (buktiBytes.length > 0) {
          ensureSuccess(
            await spiDataverseClient.uploadFileToRecord(
              'asdp_spi_penugasans',
              newPenugasanId,
              'asdp_spi_bukti_realisasi_biaya',
              namaFileBuktiBiayaDariBytes(buktiBytes),
              buktiBytes,
            ),
          )
        }
      } catch {
        // Penugasan sumber belum memiliki berkas bukti realisasi biaya.
      }

      // 2. Salin dokumen prosedur penugasan (jika ada).
      const kunciProsedurLama = kunciDokumenProsedur(id)
      const berkasProsedur = berkasRows.find((row) => teks(row.asdp_spi_nama_dokumen) === kunciProsedurLama)
      if (berkasProsedur) {
        await salinBerkas(berkasProsedur, {
          asdp_spi_nama_dokumen: kunciDokumenProsedur(newPenugasanId),
        })
      }

      // 3. Salin seluruh anggota tim penugasan.
      for (const row of timRows) {
        const pegawaiId = row[TIM_PEGAWAI] ?? ''
        const peranTimId = row[TIM_PERAN] ?? ''
        const timRecord: Record<string, unknown> = {
          asdp_spi_nama_anggota: row[TIM_NAMA] ?? '',
          'asdp_spi_penugasan@odata.bind': `/asdp_spi_penugasans(${newPenugasanId})`,
          statecode: 0,
          ...(pegawaiId ? { 'asdp_spi_pegawai@odata.bind': `/asdp_spi_pegawais(${pegawaiId})` } : {}),
          ...(peranTimId ? { 'asdp_spi_peran_tim@odata.bind': `/asdp_spi_peran_tims(${peranTimId})` } : {}),
        }
        const createdTim = ensureSuccess(
          await Asdp_spi_tim_penugasansService.create(
            timRecord as unknown as Parameters<typeof Asdp_spi_tim_penugasansService.create>[0],
          ),
        )
        anggotaIds.push(createdTim[TIM_ID])
      }

      // 4. Salin seluruh langkah penugasan (dengan pemetaan ID lama -> ID baru).
      const langkahIdMap = new Map<string, string>()
      const urutanTerpakai = new Set<number>()
      let urutanMaks = 0
      for (const row of langkahRows) {
        const oldLangkahId = teks(row.asdp_spi_langkahid)
        const urutanAsli = angka(row.asdp_spi_urutan_langkah)
        const urutanLangkah = urutanAsli > 0 && !urutanTerpakai.has(urutanAsli) ? urutanAsli : urutanMaks + 1
        urutanTerpakai.add(urutanLangkah)
        urutanMaks = Math.max(urutanMaks, urutanLangkah)

        const { record, diperpanjang } = bangunPayloadLangkahExtend({
          sumber: {
            id: oldLangkahId,
            kode: teks(row.asdp_spi_kode),
            rincian: teks(row.asdp_spi_rincian_prosedur),
            deliverable: teks(row.asdp_spi_deliverable),
            fase: teks(row.asdp_spi_fase),
            kelompokPersetujuan: teks(row.asdp_spi_kelompok_persetujuan) || '-',
            subKegiatanDari: teks(row.asdp_spi_sub_kegiatan_dari),
            urutanFase: angka(row.asdp_spi_urutan_fase),
            urutanLangkah,
            perluPersetujuan: benar(row.asdp_spi_perlu_persetujuan),
            statusPersetujuan: angka(row.asdp_spi_status_persetujuan),
            rencanaSelesai: teks(row.asdp_spi_rencana_selesai),
            realisasiSelesai: teks(row.asdp_spi_realisasi_selesai),
            penandaQa: benar(row.asdp_spi_penanda_qa),
            tanggalQa: teks(row.asdp_spi_tanggal_qa),
            petugasQaId: teks(row._asdp_spi_petugas_qa_value),
            ringkasanOutput: teks(row.asdp_spi_ringkasan_output),
          },
          newPenugasanId,
          urutanLangkah,
          rencanaSelesaiBaru,
          perpanjangLangkahTerlambat,
          hariIni,
        })
        const createdLangkah = ensureSuccess(
          await Asdp_spi_langkahsService.create(
            record as unknown as Parameters<typeof Asdp_spi_langkahsService.create>[0],
          ),
        )
        const newLangkahId = createdLangkah.asdp_spi_langkahid
        langkahIds.push(newLangkahId)
        if (oldLangkahId) langkahIdMap.set(oldLangkahId, newLangkahId)
        if (diperpanjang) langkahDiperpanjang += 1
      }

      // 5. Salin komentar pada setiap langkah.
      for (const row of komentarRows) {
        const newLangkahId = langkahIdMap.get(teks(row._asdp_spi_langkah_value))
        if (!newLangkahId) continue
        const createdKomentar = ensureSuccess(
          await Asdp_spi_komentarsService.create({
            asdp_spi_judul_komentar: teks(row.asdp_spi_judul_komentar),
            asdp_spi_isi: teks(row.asdp_spi_isi),
            'asdp_spi_langkah@odata.bind': `/asdp_spi_langkahs(${newLangkahId})`,
            statecode: 0,
          } as unknown as Parameters<typeof Asdp_spi_komentarsService.create>[0]),
        )
        komentarIds.push(createdKomentar.asdp_spi_komentarid)
      }

      // 6. Salin berkas (lampiran, output langkah, draf AI) pada setiap langkah.
      for (const row of berkasRows) {
        const newLangkahId = langkahIdMap.get(teks(row._asdp_spi_langkah_value))
        if (!newLangkahId) continue
        await salinBerkas(row, {
          'asdp_spi_langkah@odata.bind': `/asdp_spi_langkahs(${newLangkahId})`,
        })
      }

      // 7. Salin temuan penugasan.
      const temuanIdMap = new Map<string, string>()
      for (const row of temuanRows) {
        const oldTemuanId = teks(row.asdp_spi_temuanid)
        const kode = teks(row.asdp_spi_kode)
        const tanggalClosed = teks(row.asdp_spi_tanggal_closed)
        const temuanRecord: Record<string, unknown> = {
          asdp_spi_kode: kode,
          asdp_spi_judul: teks(row.asdp_spi_judul),
          asdp_spi_kondisi: teks(row.asdp_spi_kondisi),
          asdp_spi_kriteria: teks(row.asdp_spi_kriteria),
          asdp_spi_rekomendasi: teks(row.asdp_spi_rekomendasi),
          asdp_spi_pic_auditee: teks(row.asdp_spi_pic_auditee),
          asdp_spi_target_penyelesaian: teks(row.asdp_spi_target_penyelesaian),
          asdp_spi_status: statusTemuanUntukSalinan(angka(row.asdp_spi_status) || 10),
          asdp_spi_tingkat_risiko: angka(row.asdp_spi_tingkat_risiko) || 10,
          'asdp_spi_penugasan@odata.bind': `/asdp_spi_penugasans(${newPenugasanId})`,
          statecode: 0,
          ...(tanggalClosed ? { asdp_spi_tanggal_closed: tanggalClosed } : {}),
        }
        const createdTemuan = ensureSuccess(
          await Asdp_spi_temuansService.create(
            temuanRecord as unknown as Parameters<typeof Asdp_spi_temuansService.create>[0],
          ),
        )
        const newTemuanId = createdTemuan.asdp_spi_temuanid
        temuanIds.push(newTemuanId)
        if (oldTemuanId) temuanIdMap.set(oldTemuanId, newTemuanId)
        const pembuat = bacaPembuatTemuan(oldTemuanId, id, kode)
        if (pembuat) simpanPembuatTemuan(newTemuanId, newPenugasanId, kode, pembuat)
      }

      // 8. Salin tindak lanjut pada setiap temuan beserta bukti berkasnya.
      const tindakIdMap = new Map<string, string>()
      for (const row of tindakRows) {
        const oldTindakId = teks(row.asdp_spi_tindak_lanjutid)
        const newTemuanId = temuanIdMap.get(teks(row._asdp_spi_temuan_value))
        if (!newTemuanId) continue
        const createdTindak = ensureSuccess(
          await Asdp_spi_tindak_lanjutsService.create({
            asdp_spi_judul_tindak_lanjut: teks(row.asdp_spi_judul_tindak_lanjut),
            asdp_spi_catatan: teks(row.asdp_spi_catatan),
            asdp_spi_tanggal: teks(row.asdp_spi_tanggal),
            'asdp_spi_temuan@odata.bind': `/asdp_spi_temuans(${newTemuanId})`,
            statecode: 0,
          } as unknown as Parameters<typeof Asdp_spi_tindak_lanjutsService.create>[0]),
        )
        const newTindakId = createdTindak.asdp_spi_tindak_lanjutid
        tindakIds.push(newTindakId)
        if (oldTindakId) tindakIdMap.set(oldTindakId, newTindakId)
      }

      for (const row of berkasRows) {
        const newTindakId = tindakIdMap.get(teks(row._asdp_spi_tindak_lanjut_value))
        if (!newTindakId) continue
        const namaDokumenLama = teks(row.asdp_spi_nama_dokumen)
        const jenisBerkas = angka(row.asdp_spi_jenis)
        await salinBerkas(row, {
          'asdp_spi_tindak_lanjut@odata.bind': `/asdp_spi_tindak_lanjuts(${newTindakId})`,
          ...(namaDokumenLama || jenisBerkas === 30
            ? { asdp_spi_nama_dokumen: kunciDokumenTindakLanjut(newTindakId) }
            : {}),
        })
      }
    } catch (err) {
      // Rollback seluruh data salinan setengah jadi; penugasan sumber tidak pernah disentuh.
      const hapusAman = async (fn: () => Promise<unknown>) => {
        try { await fn() } catch { /* lanjutkan pembersihan */ }
      }
      for (const berkasId of berkasIds) await hapusAman(() => Asdp_spi_berkasesService.delete(berkasId))
      for (const komentarId of komentarIds) await hapusAman(() => Asdp_spi_komentarsService.delete(komentarId))
      for (const tindakId of tindakIds) await hapusAman(() => Asdp_spi_tindak_lanjutsService.delete(tindakId))
      for (const temuanId of temuanIds) await hapusAman(() => Asdp_spi_temuansService.delete(temuanId))
      for (const langkahId of langkahIds) await hapusAman(() => Asdp_spi_langkahsService.delete(langkahId))
      for (const anggotaId of anggotaIds) await hapusAman(() => Asdp_spi_tim_penugasansService.delete(anggotaId))
      await hapusAman(() => Asdp_spi_penugasansService.delete(newPenugasanId))
      throw err
    }

    return {
      newPenugasanId,
      langkahDiperpanjang,
      relasiRenstraDilepas,
    }
  }

  async extendLangkahDeadline(
    langkahId: string,
    penugasanId: string,
    rencanaSelesaiBaru: string,
    rencanaPenugasanSaatIni: string,
  ): Promise<void> {
    ensureSuccess(
      await Asdp_spi_langkahsService.update(langkahId, {
        asdp_spi_rencana_selesai: rencanaSelesaiBaru,
      } as unknown as Parameters<typeof Asdp_spi_langkahsService.update>[1]),
    )
    const batasLama = rencanaPenugasanSaatIni.slice(0, 10)
    const batasBaru = rencanaSelesaiBaru.slice(0, 10)
    if (batasBaru && (!batasLama || batasBaru > batasLama)) {
      ensureSuccess(
        await Asdp_spi_penugasansService.update(penugasanId, {
          asdp_spi_rencana_selesai: rencanaSelesaiBaru,
        } as unknown as Parameters<typeof Asdp_spi_penugasansService.update>[1]),
      )
    }
  }
}

const RIWAYAT_HAPUS_KEY = 'asdp_spi_riwayat_penghapusan_penugasan'
const RIWAYAT_HAPUS_BERKAS_KEY = 'asdp_spi_riwayat_penghapusan_berkas'
const PEMBUAT_TEMUAN_KEY = 'asdp_spi_pembuat_temuan_v1'

function simpanRiwayatPadaKey(storageKey: string, id: string, namaPenghapus: string): void {
  try {
    const raw = localStorage.getItem(storageKey)
    const data = raw ? JSON.parse(raw) as Record<string, { tanggal: string; nama: string }> : {}
    data[id] = { tanggal: new Date().toISOString(), nama: namaPenghapus }
    localStorage.setItem(storageKey, JSON.stringify(data))
  } catch {
    // Metadata tetap dibaca dari modifiedon; nama pelaku tanpa penyimpanan lokal tetap tidak dipastikan.
  }
}

function bacaRiwayatPadaKey(storageKey: string, id: string): { tanggal: string; nama: string } | null {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return null
    const data = JSON.parse(raw) as Record<string, { tanggal: string; nama: string }>
    return data[id] ?? null
  } catch {
    return null
  }
}

function simpanRiwayatHapus(id: string, namaPenghapus: string): void {
  simpanRiwayatPadaKey(RIWAYAT_HAPUS_KEY, id, namaPenghapus)
}

function bacaRiwayatHapus(id: string): { tanggal: string; nama: string } | null {
  return bacaRiwayatPadaKey(RIWAYAT_HAPUS_KEY, id)
}

function simpanRiwayatHapusBerkas(id: string, namaPenghapus: string): void {
  simpanRiwayatPadaKey(RIWAYAT_HAPUS_BERKAS_KEY, id, namaPenghapus)
}

function bacaRiwayatHapusBerkas(id: string): { tanggal: string; nama: string } | null {
  return bacaRiwayatPadaKey(RIWAYAT_HAPUS_BERKAS_KEY, id)
}

function kunciKodeTemuan(penugasanId: string, kode: string): string {
  return `kode:${penugasanId}|${kode.trim().toLowerCase()}`
}

function simpanPembuatTemuan(
  temuanId: string,
  penugasanId: string,
  kode: string,
  pembuat: PembuatCatatan,
): void {
  try {
    const raw = localStorage.getItem(PEMBUAT_TEMUAN_KEY)
    const data: Record<string, PembuatCatatan> = raw ? JSON.parse(raw) : {}
    if (temuanId) data[temuanId] = pembuat
    if (penugasanId && kode.trim()) data[kunciKodeTemuan(penugasanId, kode)] = pembuat
    localStorage.setItem(PEMBUAT_TEMUAN_KEY, JSON.stringify(data))
  } catch {
    // Abaikan bila storage diblokir.
  }
}

function bacaPembuatTemuan(
  temuanId: string,
  penugasanId: string,
  kode: string,
): PembuatCatatan | null {
  try {
    const raw = localStorage.getItem(PEMBUAT_TEMUAN_KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as Record<string, PembuatCatatan>
    return data[temuanId] ?? data[kunciKodeTemuan(penugasanId, kode)] ?? null
  } catch {
    return null
  }
}
