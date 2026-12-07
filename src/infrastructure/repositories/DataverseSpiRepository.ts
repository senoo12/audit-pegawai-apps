import type { IOperationResult } from '@microsoft/power-apps/data'
import type {
  AuditUniverseEdit,
  AuditUniverseRecord,
  BerkasAudit,
  BerkasRingkas,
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
  PutuskanPersetujuanInput,
  RenstraRecord,
  SpiDataRepository,
  UniverseVersiRecord,
} from '../../application/spi/spiTypes'
import type { Asdp_spi_audit_universes } from '../../generated/models/Asdp_spi_audit_universesModel'
import type { Asdp_spi_penugasans } from '../../generated/models/Asdp_spi_penugasansModel'
import type { Asdp_spi_persetujuans } from '../../generated/models/Asdp_spi_persetujuansModel'
import { Asdp_spi_persetujuan_logsService } from '../../generated/services/Asdp_spi_persetujuan_logsService'
import { Asdp_spi_persetujuan_tahapsService } from '../../generated/services/Asdp_spi_persetujuan_tahapsService'
import type { Asdp_spi_pegawais } from '../../generated/models/Asdp_spi_pegawaisModel'
import type { Asdp_spi_peran_tims } from '../../generated/models/Asdp_spi_peran_timsModel'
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
        asdp_spi_nama_renstra: `Renstra ${tahun}`,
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
      biaya: row[PENUGASAN_BIAYA] === undefined ? null : Number(row[PENUGASAN_BIAYA]),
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
  ): Promise<void> {
    const record = {
      asdp_spi_nama_anggota: anggota.pegawaiNama,
      'asdp_spi_pegawai@odata.bind': `/asdp_spi_pegawais(${anggota.pegawaiId})`,
      'asdp_spi_penugasan@odata.bind': `/asdp_spi_penugasans(${penugasanId})`,
      'asdp_spi_peran_tim@odata.bind': `/asdp_spi_peran_tims(${anggota.peranTimId})`,
      statecode: 0,
    }
    ensureSuccess(
      await Asdp_spi_tim_penugasansService.create(
        record as unknown as Parameters<typeof Asdp_spi_tim_penugasansService.create>[0],
      ),
    )
  }

  /**
   * Buat Penugasan (status Draf) + tim + Langkah yang disalin dari templat.
   * Bila salah satu langkah gagal, Penugasan yang setengah jadi dihapus lagi.
   */
  async createPenugasan(edit: PenugasanEdit, template: PenugasanTemplate): Promise<string> {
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
    try {
      for (const anggota of edit.anggota) await this.createAnggota(id, anggota)
      for (const { fase, langkahs } of template.fases) {
        for (const langkah of langkahs) {
          const langkahRecord: Record<string, unknown> = {
            asdp_spi_fase: fase.nama,
            asdp_spi_urutan_fase: fase.urutan,
            asdp_spi_urutan_langkah: langkah.urutan,
            asdp_spi_rincian_prosedur: langkah.rincian,
            asdp_spi_perlu_persetujuan: langkah.perluPersetujuan,
            asdp_spi_kelompok_persetujuan: langkah.kelompok || '-',
            asdp_spi_rencana_selesai: edit.rencanaSelesai,
            asdp_spi_status_persetujuan: 0,
            'asdp_spi_penugasan@odata.bind': `/asdp_spi_penugasans(${id})`,
            statecode: 0,
            ...(langkah.kode ? { asdp_spi_kode: langkah.kode } : {}),
            ...(langkah.deliverable ? { asdp_spi_deliverable: langkah.deliverable } : {}),
            ...(langkah.subKegiatanDari ? { asdp_spi_sub_kegiatan_dari: langkah.subKegiatanDari } : {}),
          }
          ensureSuccess(
            await Asdp_spi_langkahsService.create(
              langkahRecord as unknown as Parameters<typeof Asdp_spi_langkahsService.create>[0],
            ),
          )
        }
      }
    } catch (err) {
      try {
        await this.deletePenugasan(id)
      } catch {
        /* pembersihan gagal: galat asli tetap dilaporkan */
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

  async deletePenugasan(id: string): Promise<void> {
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

  async createLangkahPenugasan(
    penugasanId: string,
    edit: LangkahBaruEdit,
    urutanFase: number,
    urutanLangkah: number,
  ): Promise<void> {
    const record: Record<string, unknown> = {
      asdp_spi_fase: edit.fase,
      asdp_spi_urutan_fase: urutanFase,
      asdp_spi_urutan_langkah: urutanLangkah,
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

  /** Semua berkas (tanpa isi file) dengan asal langkah atau temuan dan penugasannya. */
  async listBerkasAudit(): Promise<BerkasAudit[]> {
    const [berkasResult, langkahResult, tindakResult, temuanResult, penugasanResult] = await Promise.all([
      Asdp_spi_berkasesService.getAll({
        select: [
          'asdp_spi_berkasid', 'asdp_spi_nama_berkas', 'asdp_spi_jenis', '_asdp_spi_langkah_value',
          '_asdp_spi_tindak_lanjut_value', STATE,
        ],
        filter: `${STATE} eq 0`,
        orderBy: ['createdon asc'],
      }),
      Asdp_spi_langkahsService.getAll({
        select: ['asdp_spi_langkahid', 'asdp_spi_kode', 'asdp_spi_rincian_prosedur', '_asdp_spi_penugasan_value', STATE],
        filter: `${STATE} eq 0`,
      }),
      Asdp_spi_tindak_lanjutsService.getAll({
        select: ['asdp_spi_tindak_lanjutid', '_asdp_spi_temuan_value', STATE],
        filter: `${STATE} eq 0`,
      }),
      Asdp_spi_temuansService.getAll({
        select: ['asdp_spi_temuanid', 'asdp_spi_kode', 'asdp_spi_judul', '_asdp_spi_penugasan_value', STATE],
        filter: `${STATE} eq 0`,
      }),
      Asdp_spi_penugasansService.getAll({
        select: [PENUGASAN_ID, PENUGASAN_NAMA, STATE],
        filter: `${STATE} eq 0`,
      }),
    ])
    const teks = (value: unknown): string => (typeof value === 'string' ? value : '')
    const baris = (r: IOperationResult<unknown[]>) => (ensureSuccess(r) ?? []) as unknown as Record<string, unknown>[]

    const namaPenugasan = new Map<string, string>()
    for (const row of (ensureSuccess(penugasanResult) ?? []) as Asdp_spi_penugasans[]) {
      namaPenugasan.set(row[PENUGASAN_ID], row[PENUGASAN_NAMA] ?? '')
    }
    const langkah = new Map<string, { label: string; penugasanId: string }>()
    for (const row of baris(langkahResult)) {
      const kode = teks(row.asdp_spi_kode)
      langkah.set(teks(row.asdp_spi_langkahid), {
        label: `Langkah ${kode ? `${kode} ` : ''}${teks(row.asdp_spi_rincian_prosedur)}`.trim(),
        penugasanId: teks(row._asdp_spi_penugasan_value),
      })
    }
    const temuan = new Map<string, { label: string; penugasanId: string }>()
    for (const row of baris(temuanResult)) {
      temuan.set(teks(row.asdp_spi_temuanid), {
        label: `Temuan ${teks(row.asdp_spi_kode)} ${teks(row.asdp_spi_judul)}`.trim(),
        penugasanId: teks(row._asdp_spi_penugasan_value),
      })
    }
    const temuanDariTindak = new Map<string, string>()
    for (const row of baris(tindakResult)) {
      temuanDariTindak.set(teks(row.asdp_spi_tindak_lanjutid), teks(row._asdp_spi_temuan_value))
    }

    return baris(berkasResult).map((row) => {
      const langkahId = teks(row._asdp_spi_langkah_value) || null
      const tindakId = teks(row._asdp_spi_tindak_lanjut_value)
      const temuanId = tindakId ? (temuanDariTindak.get(tindakId) ?? null) : null
      const dariLangkah = langkahId ? langkah.get(langkahId) : undefined
      const dariTemuan = temuanId ? temuan.get(temuanId) : undefined
      const penugasanId = dariLangkah?.penugasanId ?? dariTemuan?.penugasanId ?? ''
      return {
        id: teks(row.asdp_spi_berkasid),
        nama: teks(row.asdp_spi_nama_berkas),
        jenis: Number(row.asdp_spi_jenis ?? 0),
        penugasanId,
        penugasanNama: namaPenugasan.get(penugasanId) ?? '—',
        langkahId: dariLangkah ? langkahId : null,
        langkahLabel: dariLangkah?.label ?? '',
        temuanId: dariTemuan ? temuanId : null,
        temuanLabel: dariTemuan?.label ?? '',
      }
    })
  }

  /** Semua temuan beserta tindak lanjut dan bukti (berkas jenis 30, tanpa isi file). */
  async listTemuan(): Promise<TemuanRecord[]> {
    const [temuanResult, penugasanResult, tindakResult, berkasResult] = await Promise.all([
      Asdp_spi_temuansService.getAll({
        select: [
          'asdp_spi_temuanid', 'asdp_spi_kode', 'asdp_spi_judul', 'asdp_spi_kondisi', 'asdp_spi_kriteria',
          'asdp_spi_rekomendasi', 'asdp_spi_pic_auditee', 'asdp_spi_target_penyelesaian', 'asdp_spi_status',
          'asdp_spi_tingkat_risiko', 'asdp_spi_tanggal_closed', '_asdp_spi_penugasan_value', STATE,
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
          '_asdp_spi_temuan_value', STATE,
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
        berkas: buktiPerTindak.get(id) ?? [],
      })
      tindakPerTemuan.set(temuanId, list)
    }
    return ((ensureSuccess(temuanResult) ?? []) as unknown as Record<string, unknown>[]).map((row) => {
      const id = teks(row.asdp_spi_temuanid)
      const penugasanId = teks(row._asdp_spi_penugasan_value)
      return {
        id,
        kode: teks(row.asdp_spi_kode),
        judul: teks(row.asdp_spi_judul),
        kondisi: teks(row.asdp_spi_kondisi),
        kriteria: teks(row.asdp_spi_kriteria),
        rekomendasi: teks(row.asdp_spi_rekomendasi),
        picAuditee: teks(row.asdp_spi_pic_auditee),
        target: teks(row.asdp_spi_target_penyelesaian),
        status: angka(row.asdp_spi_status),
        tingkatRisiko: angka(row.asdp_spi_tingkat_risiko),
        tindakLanjut: tindakPerTemuan.get(id) ?? [],
        penugasanId,
        penugasanNama: namaPenugasan.get(penugasanId) ?? '—',
        tanggalClosed: teks(row.asdp_spi_tanggal_closed) || null,
      }
    })
  }

  async createTemuan(penugasanId: string, edit: TemuanBaruEdit): Promise<void> {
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
    ensureSuccess(
      await Asdp_spi_temuansService.create(
        record as unknown as Parameters<typeof Asdp_spi_temuansService.create>[0],
      ),
    )
  }

  /** Langkah, berkas (tanpa isi file), komentar, temuan, dan tindak lanjut satu penugasan. */
  async loadPenugasanDetail(penugasanId: string): Promise<PenugasanDetailData> {
    const [langkahResult, temuanResult, berkasResult, komentarResult, tindakResult] = await Promise.all([
      Asdp_spi_langkahsService.getAll({
        select: [
          'asdp_spi_langkahid', 'asdp_spi_kode', 'asdp_spi_rincian_prosedur', 'asdp_spi_deliverable',
          'asdp_spi_fase', 'asdp_spi_urutan_fase', 'asdp_spi_urutan_langkah', 'asdp_spi_perlu_persetujuan',
          'asdp_spi_status_persetujuan', 'asdp_spi_rencana_selesai', 'asdp_spi_realisasi_selesai',
          'asdp_spi_penanda_qa', 'asdp_spi_tanggal_qa', 'asdp_spi_ringkasan_output',
          '_asdp_spi_petugas_qa_value', STATE,
        ],
        filter: `${STATE} eq 0 and _asdp_spi_penugasan_value eq ${penugasanId}`,
      }),
      Asdp_spi_temuansService.getAll({
        select: [
          'asdp_spi_temuanid', 'asdp_spi_kode', 'asdp_spi_judul', 'asdp_spi_kondisi', 'asdp_spi_kriteria',
          'asdp_spi_rekomendasi', 'asdp_spi_pic_auditee', 'asdp_spi_target_penyelesaian', 'asdp_spi_status',
          'asdp_spi_tingkat_risiko', STATE,
        ],
        filter: `${STATE} eq 0 and _asdp_spi_penugasan_value eq ${penugasanId}`,
        orderBy: ['asdp_spi_kode asc'],
      }),
      // Kolom file tidak dipilih agar tidak mengunduh isi berkas.
      Asdp_spi_berkasesService.getAll({
        select: ['asdp_spi_berkasid', 'asdp_spi_nama_berkas', 'asdp_spi_jenis', '_asdp_spi_langkah_value', STATE],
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
          '_asdp_spi_temuan_value', STATE,
        ],
        filter: `${STATE} eq 0`,
        orderBy: ['asdp_spi_tanggal asc'],
      }),
    ])

    const teks = (value: unknown): string => (typeof value === 'string' ? value : '')
    const angka = (value: unknown): number => Number(value ?? 0)
    const benar = (value: unknown): boolean => value === true || String(value) === 'true'

    const berkasPerLangkah = new Map<string, BerkasRingkas[]>()
    for (const row of (ensureSuccess(berkasResult) ?? []) as unknown as Record<string, unknown>[]) {
      const langkahId = teks(row._asdp_spi_langkah_value)
      if (!langkahId) continue
      const list = berkasPerLangkah.get(langkahId) ?? []
      list.push({ id: teks(row.asdp_spi_berkasid), nama: teks(row.asdp_spi_nama_berkas), jenis: angka(row.asdp_spi_jenis) })
      berkasPerLangkah.set(langkahId, list)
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
      const list = tindakPerTemuan.get(temuanId) ?? []
      list.push({
        id: teks(row.asdp_spi_tindak_lanjutid),
        judul: teks(row.asdp_spi_judul_tindak_lanjut),
        catatan: teks(row.asdp_spi_catatan),
        tanggal: teks(row.asdp_spi_tanggal),
      })
      tindakPerTemuan.set(temuanId, list)
    }

    const langkah: LangkahDetail[] = ((ensureSuccess(langkahResult) ?? []) as unknown as Record<string, unknown>[]).map((row) => {
      const id = teks(row.asdp_spi_langkahid)
      const berkas = berkasPerLangkah.get(id) ?? []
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
        rencanaSelesai: teks(row.asdp_spi_rencana_selesai),
        realisasiSelesai: teks(row.asdp_spi_realisasi_selesai) || null,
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
      return {
        id,
        kode: teks(row.asdp_spi_kode),
        judul: teks(row.asdp_spi_judul),
        kondisi: teks(row.asdp_spi_kondisi),
        kriteria: teks(row.asdp_spi_kriteria),
        rekomendasi: teks(row.asdp_spi_rekomendasi),
        picAuditee: teks(row.asdp_spi_pic_auditee),
        target: teks(row.asdp_spi_target_penyelesaian),
        status: angka(row.asdp_spi_status),
        tingkatRisiko: angka(row.asdp_spi_tingkat_risiko),
        tindakLanjut: tindakPerTemuan.get(id) ?? [],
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
      tahap: input.tahap,
      lookupKey: 'asdp_spi_universe_versi@odata.bind',
      lookupPath: `/asdp_spi_universe_versis(${input.versiId})`,
      setelahDibuat: () => this.updateUniverseVersiStatus(input.versiId, STATUS_RENSTRA_PROSES),
    })
  }

  /** Buat persetujuan + tahap + log "Diajukan"; bila gagal di tengah, baris persetujuan dibersihkan. */
  private async ajukanDokumen(input: {
    jenisDokumen: number
    judul: string
    tanggal: string
    pembuat: string
    tahap: { urutan: number; peranId: string; nama: string }[]
    lookupKey: string
    lookupPath: string
    setelahDibuat: () => Promise<void>
  }): Promise<void> {
    const created = ensureSuccess(
      await Asdp_spi_persetujuansService.create({
        asdp_spi_judul: input.judul,
        asdp_spi_jenis_dokumen: input.jenisDokumen,
        asdp_spi_status: STATUS_SETUJU_MENUNGGU,
        asdp_spi_tahap_saat_ini: 1,
        asdp_spi_jumlah_tahap: input.tahap.length,
        asdp_spi_tanggal_diajukan: input.tanggal,
        [input.lookupKey]: input.lookupPath,
        statecode: 0,
      } as unknown as Parameters<typeof Asdp_spi_persetujuansService.create>[0]),
    )
    const persetujuanId = created[SETUJU_ID]

    try {
      for (const tahap of input.tahap) {
        ensureSuccess(
          await Asdp_spi_persetujuan_tahapsService.create({
            asdp_spi_nama_tahap: tahap.nama,
            asdp_spi_urutan: tahap.urutan,
            'asdp_spi_peran_penyetuju@odata.bind': `/asdp_spi_perans(${tahap.peranId})`,
            'asdp_spi_persetujuan@odata.bind': `/asdp_spi_persetujuans(${persetujuanId})`,
            statecode: 0,
          } as unknown as Parameters<typeof Asdp_spi_persetujuan_tahapsService.create>[0]),
        )
      }
      await this.catatLog(persetujuanId, KEPUTUSAN_DIAJUKAN, 0, '', input.tanggal, input.pembuat)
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
        else await this.updateUniverseVersiStatus(input.dokumen.id, status)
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
    const rows: Asdp_spi_persetujuans[] =
      ensureSuccess(
        await Asdp_spi_persetujuansService.getAll({
          select: [
            SETUJU_ID,
            SETUJU_JUDUL,
            SETUJU_JENIS_DOK,
            SETUJU_STATUS,
            SETUJU_TAHAP,
            SETUJU_JUMLAH,
            SETUJU_TANGGAL,
            SETUJU_PENUGASAN,
            STATE,
          ],
          filter: `${STATE} eq 0`,
        }),
      ) ?? []
    return rows.map((row) => ({
      id: row[SETUJU_ID],
      judul: row[SETUJU_JUDUL] ?? '',
      penugasanId: row[SETUJU_PENUGASAN] ?? null,
      jenisDokumen: Number(row[SETUJU_JENIS_DOK]),
      status: Number(row[SETUJU_STATUS]),
      tahapSaatIni: Number(row[SETUJU_TAHAP] ?? 0),
      jumlahTahap: Number(row[SETUJU_JUMLAH] ?? 0),
      tanggalDiajukan: row[SETUJU_TANGGAL],
    }))
  }
}
