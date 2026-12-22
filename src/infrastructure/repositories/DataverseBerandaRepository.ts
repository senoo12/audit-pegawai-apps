import type { IOperationResult } from '@microsoft/power-apps/data'
import type {
  BerandaData,
  BerandaRepository,
  LangkahBeranda,
  LogPersetujuanBeranda,
  PenugasanBeranda,
  PersetujuanBeranda,
  TahapPersetujuanBeranda,
  TemuanBeranda,
} from '../../application/spi/berandaTypes'
import { adalahPeranKetuaTim } from '../../application/spi/berandaCalculator'
import { PREFIKS_HAPUS } from '../../application/spi/persetujuanPreview'
import { Asdp_spi_penugasansasdp_spi_status_persetujuan } from '../../generated/models/Asdp_spi_penugasansModel'
import { Asdp_spi_persetujuan_logsasdp_spi_keputusan } from '../../generated/models/Asdp_spi_persetujuan_logsModel'
import { Asdp_spi_temuansasdp_spi_status, Asdp_spi_temuansasdp_spi_tingkat_risiko } from '../../generated/models/Asdp_spi_temuansModel'
import type { Asdp_spi_langkahs } from '../../generated/models/Asdp_spi_langkahsModel'
import type { Asdp_spi_penugasans } from '../../generated/models/Asdp_spi_penugasansModel'
import type { Asdp_spi_peran_tims } from '../../generated/models/Asdp_spi_peran_timsModel'
import type { Asdp_spi_persetujuan_logs } from '../../generated/models/Asdp_spi_persetujuan_logsModel'
import type { Asdp_spi_persetujuan_tahaps } from '../../generated/models/Asdp_spi_persetujuan_tahapsModel'
import type { Asdp_spi_persetujuans } from '../../generated/models/Asdp_spi_persetujuansModel'
import type { Asdp_spi_temuans } from '../../generated/models/Asdp_spi_temuansModel'
import type { Asdp_spi_tim_penugasans } from '../../generated/models/Asdp_spi_tim_penugasansModel'
import { Asdp_spi_langkahsService } from '../../generated/services/Asdp_spi_langkahsService'
import { Asdp_spi_penugasansService } from '../../generated/services/Asdp_spi_penugasansService'
import { Asdp_spi_peran_timsService } from '../../generated/services/Asdp_spi_peran_timsService'
import { Asdp_spi_persetujuan_logsService } from '../../generated/services/Asdp_spi_persetujuan_logsService'
import { Asdp_spi_persetujuan_tahapsService } from '../../generated/services/Asdp_spi_persetujuan_tahapsService'
import { Asdp_spi_persetujuansService } from '../../generated/services/Asdp_spi_persetujuansService'
import { Asdp_spi_temuansService } from '../../generated/services/Asdp_spi_temuansService'
import { Asdp_spi_tim_penugasansService } from '../../generated/services/Asdp_spi_tim_penugasansService'

function ensureSuccess<T>(result: IOperationResult<T>): T {
  if (!result.success) throw new Error(result.error?.message || 'Operasi Dataverse gagal.')
  return result.data
}

function labelDariEnum<T extends Record<number, string>>(tabel: T, nilai: unknown): string {
  return typeof nilai === 'number' ? tabel[nilai] ?? '' : ''
}

function teks(nilai: string | null | undefined): string {
  return nilai ?? ''
}

const STATE = 'statecode' as const
const PENUGASAN_ID = 'asdp_spi_penugasanid' as const
const PENUGASAN_NAMA = 'asdp_spi_nama_penugasan' as const
const PENUGASAN_MULAI = 'asdp_spi_mulai' as const
const PENUGASAN_SELESAI = 'asdp_spi_rencana_selesai' as const
const PENUGASAN_STATUS = 'asdp_spi_status_persetujuan' as const
const LANGKAH_ID = 'asdp_spi_langkahid' as const
const LANGKAH_PENUGASAN = '_asdp_spi_penugasan_value' as const
const LANGKAH_KODE = 'asdp_spi_kode' as const
const LANGKAH_NAMA = 'asdp_spi_rincian_prosedur' as const
const LANGKAH_FASE = 'asdp_spi_fase' as const
const LANGKAH_RENCANA = 'asdp_spi_rencana_selesai' as const
const LANGKAH_REALISASI = 'asdp_spi_realisasi_selesai' as const
const LANGKAH_STATUS = 'asdp_spi_status_persetujuan' as const
const LANGKAH_URUTAN_FASE = 'asdp_spi_urutan_fase' as const
const LANGKAH_URUTAN = 'asdp_spi_urutan_langkah' as const
const TEMUAN_ID = 'asdp_spi_temuanid' as const
const TEMUAN_KODE = 'asdp_spi_kode' as const
const TEMUAN_JUDUL = 'asdp_spi_judul' as const
const TEMUAN_TARGET = 'asdp_spi_target_penyelesaian' as const
const TEMUAN_STATUS = 'asdp_spi_status' as const
const TEMUAN_RISIKO = 'asdp_spi_tingkat_risiko' as const
const TEMUAN_PENUGASAN = '_asdp_spi_penugasan_value' as const
const SETUJU_ID = 'asdp_spi_persetujuanid' as const
const SETUJU_JUDUL = 'asdp_spi_judul' as const
const SETUJU_JENIS = 'asdp_spi_jenis_dokumen' as const
const SETUJU_STATUS = 'asdp_spi_status' as const
const SETUJU_TANGGAL = 'asdp_spi_tanggal_diajukan' as const
const SETUJU_PENUGASAN = '_asdp_spi_penugasan_value' as const
const SETUJU_TEMUAN = '_asdp_spi_temuan_value' as const
const SETUJU_RENSTRA = '_asdp_spi_renstra_value' as const
const SETUJU_VERSI = '_asdp_spi_universe_versi_value' as const
const SETUJU_LANGKAH_WAKIL = '_asdp_spi_langkah_wakil_value' as const
const TAHAP_ID = 'asdp_spi_persetujuan_tahapid' as const
const TAHAP_PERESETUJUAN = '_asdp_spi_persetujuan_value' as const
const TAHAP_PERAN = '_asdp_spi_peran_penyetuju_value' as const
const TAHAP_URUTAN = 'asdp_spi_urutan' as const
const TAHAP_NAMA = 'asdp_spi_nama_tahap' as const
const LOG_ID = 'asdp_spi_persetujuan_logid' as const
const LOG_PERESETUJUAN = '_asdp_spi_persetujuan_value' as const
const LOG_PEMBUAT = 'asdp_spi_pembuat_asli' as const
const LOG_KEPUTUSAN = 'asdp_spi_keputusan' as const
const LOG_TAHAP = 'asdp_spi_tahap' as const
const LOG_CATATAN = 'asdp_spi_catatan' as const
const LOG_TANGGAL = 'asdp_spi_tanggal' as const
const LOG_WAKTU_ASLI = 'asdp_spi_waktu_asli' as const
const LOG_CREATEDON = 'createdon' as const
const TIM_ID = 'asdp_spi_tim_penugasanid' as const
const TIM_NAMA = 'asdp_spi_nama_anggota' as const
const TIM_PENUGASAN = '_asdp_spi_penugasan_value' as const
const TIM_PEGAWAI = '_asdp_spi_pegawai_value' as const
const TIM_PERAN = '_asdp_spi_peran_tim_value' as const
const PERANTIM_ID = 'asdp_spi_peran_timid' as const
const PERANTIM_NAMA = 'asdp_spi_nama_peran_tim' as const
const RIWAYAT_HAPUS_KEY = 'asdp_spi_riwayat_penghapusan_penugasan'

/**
 * Setiap tabel dibaca tepat sekali lewat `getAll`. Perhitungan Beranda
 * dilakukan di klien; `roles` diisi pemanggil dari `SpiAccessService`
 * supaya tabel Peran tidak dibaca dua kali dalam satu halaman.
 */
export class DataverseBerandaRepository implements BerandaRepository {
  async load(): Promise<BerandaData> {
    const [
      penugasanResult,
      langkahResult,
      temuanResult,
      persetujuanResult,
      tahapResult,
      logResult,
      timResult,
      peranTimResult,
    ] = await Promise.all([
      Asdp_spi_penugasansService.getAll({
        select: [PENUGASAN_ID, PENUGASAN_NAMA, PENUGASAN_MULAI, PENUGASAN_SELESAI, PENUGASAN_STATUS, STATE, 'modifiedon'],
      }),
      Asdp_spi_langkahsService.getAll({
        select: [
          LANGKAH_ID,
          LANGKAH_PENUGASAN,
          LANGKAH_KODE,
          LANGKAH_NAMA,
          LANGKAH_FASE,
          LANGKAH_RENCANA,
          LANGKAH_REALISASI,
          LANGKAH_STATUS,
          LANGKAH_URUTAN_FASE,
          LANGKAH_URUTAN,
          STATE,
        ],
      }),
      Asdp_spi_temuansService.getAll({
        select: [TEMUAN_ID, TEMUAN_KODE, TEMUAN_JUDUL, TEMUAN_TARGET, TEMUAN_STATUS, TEMUAN_RISIKO, TEMUAN_PENUGASAN, STATE],
      }),
      Asdp_spi_persetujuansService.getAll({
        select: [
          SETUJU_ID,
          SETUJU_JUDUL,
          SETUJU_JENIS,
          SETUJU_STATUS,
          SETUJU_TANGGAL,
          SETUJU_PENUGASAN,
          SETUJU_TEMUAN,
          SETUJU_RENSTRA,
          SETUJU_VERSI,
          SETUJU_LANGKAH_WAKIL,
          STATE,
        ],
      }),
      Asdp_spi_persetujuan_tahapsService.getAll({
        select: [TAHAP_ID, TAHAP_PERESETUJUAN, TAHAP_PERAN, TAHAP_URUTAN, TAHAP_NAMA, STATE],
      }),
      Asdp_spi_persetujuan_logsService.getAll({
        select: [
          LOG_ID,
          LOG_PERESETUJUAN,
          LOG_PEMBUAT,
          LOG_KEPUTUSAN,
          LOG_TAHAP,
          LOG_CATATAN,
          LOG_TANGGAL,
          LOG_WAKTU_ASLI,
          LOG_CREATEDON,
          STATE,
        ],
      }),
      Asdp_spi_tim_penugasansService.getAll({
        select: [TIM_ID, TIM_NAMA, TIM_PENUGASAN, TIM_PEGAWAI, TIM_PERAN, STATE],
        filter: `${STATE} eq 0`,
      }).catch(() => null),
      Asdp_spi_peran_timsService.getAll({
        select: [PERANTIM_ID, PERANTIM_NAMA, STATE],
        filter: `${STATE} eq 0`,
      }).catch(() => null),
    ])

    const langkahMentah = (ensureSuccess(langkahResult) ?? []) as Asdp_spi_langkahs[]
    const langkahPerPenugasan = new Map<string, LangkahBeranda[]>()
    for (const baris of langkahMentah) {
      if (baris[STATE] !== 0) continue
      const langkah: LangkahBeranda = {
        id: baris[LANGKAH_ID],
        penugasanId: baris[LANGKAH_PENUGASAN] ?? '',
        kode: teks(baris[LANGKAH_KODE]),
        // Kolom `mulai` tidak ada di tabel Langkah; pakai rincian prosedur
        // sebagai nama tampilan langkah.
        nama: teks(baris[LANGKAH_NAMA]),
        fase: teks(baris[LANGKAH_FASE]),
        rencanaSelesai: baris[LANGKAH_RENCANA],
        realisasiSelesai: baris[LANGKAH_REALISASI] ?? null,
        statusPersetujuan: Number(baris[LANGKAH_STATUS] ?? 0),
        urutanFase: Number(baris[LANGKAH_URUTAN_FASE] ?? 0),
        urutanLangkah: Number(baris[LANGKAH_URUTAN] ?? 0),
      }
      const daftar = langkahPerPenugasan.get(langkah.penugasanId) ?? []
      daftar.push(langkah)
      langkahPerPenugasan.set(langkah.penugasanId, daftar)
    }
    for (const daftar of langkahPerPenugasan.values()) {
      daftar.sort((a, b) => a.urutanFase - b.urutanFase || a.urutanLangkah - b.urutanLangkah)
    }

    const peranTimKetuaIds = new Set<string>()
    if (peranTimResult?.success) {
      for (const baris of (peranTimResult.data ?? []) as Asdp_spi_peran_tims[]) {
        if (baris[STATE] !== 0) continue
        if (adalahPeranKetuaTim(teks(baris[PERANTIM_NAMA]))) {
          peranTimKetuaIds.add(baris[PERANTIM_ID])
        }
      }
    }

    const ketuaTimIdsPerPenugasan = new Map<string, string[]>()
    const ketuaTimNamaPerPenugasan = new Map<string, string[]>()
    if (timResult?.success && peranTimKetuaIds.size > 0) {
      for (const baris of (timResult.data ?? []) as Asdp_spi_tim_penugasans[]) {
        if (baris[STATE] !== 0) continue
        const penugasanId = baris[TIM_PENUGASAN] ?? ''
        const peranTimId = baris[TIM_PERAN] ?? ''
        if (!penugasanId || !peranTimKetuaIds.has(peranTimId)) continue

        const pegawaiId = (baris[TIM_PEGAWAI] ?? '').trim()
        if (pegawaiId) {
          const daftarId = ketuaTimIdsPerPenugasan.get(penugasanId) ?? []
          if (!daftarId.includes(pegawaiId)) daftarId.push(pegawaiId)
          ketuaTimIdsPerPenugasan.set(penugasanId, daftarId)
        }

        const namaAnggota = teks(baris[TIM_NAMA]).trim()
        if (namaAnggota) {
          const daftarNama = ketuaTimNamaPerPenugasan.get(penugasanId) ?? []
          if (!daftarNama.includes(namaAnggota)) daftarNama.push(namaAnggota)
          ketuaTimNamaPerPenugasan.set(penugasanId, daftarNama)
        }
      }
    }

    const penugasan: PenugasanBeranda[] = ((ensureSuccess(penugasanResult) ?? []) as Asdp_spi_penugasans[])
      .filter((baris) => baris[STATE] === 0)
      .map((baris) => {
        const id = baris[PENUGASAN_ID]
        const ketuaTimIds = ketuaTimIdsPerPenugasan.get(id) ?? []
        const ketuaTimNama = ketuaTimNamaPerPenugasan.get(id) ?? []
        return {
          id,
          nama: teks(baris[PENUGASAN_NAMA]),
          mulai: baris[PENUGASAN_MULAI],
          rencanaSelesai: baris[PENUGASAN_SELESAI],
          statusPersetujuan: Number(baris[PENUGASAN_STATUS]),
          statusPersetujuanLabel: labelDariEnum(
            Asdp_spi_penugasansasdp_spi_status_persetujuan,
            baris[PENUGASAN_STATUS],
          ),
          langkah: langkahPerPenugasan.get(id) ?? [],
          ...(ketuaTimIds.length > 0 ? { ketuaTimIds } : {}),
          ...(ketuaTimNama.length > 0 ? { ketuaTimNama } : {}),
        }
      })

    const temuan: TemuanBeranda[] = ((ensureSuccess(temuanResult) ?? []) as Asdp_spi_temuans[])
      .filter((baris) => baris[STATE] === 0)
      .map((baris) => ({
        id: baris[TEMUAN_ID],
        kode: teks(baris[TEMUAN_KODE]),
        judul: teks(baris[TEMUAN_JUDUL]),
        target: baris[TEMUAN_TARGET],
        status: Number(baris[TEMUAN_STATUS]),
        statusLabel: labelDariEnum(Asdp_spi_temuansasdp_spi_status, baris[TEMUAN_STATUS]),
        tingkatRisiko: Number(baris[TEMUAN_RISIKO] ?? 0),
        risikoLabel: labelDariEnum(Asdp_spi_temuansasdp_spi_tingkat_risiko, baris[TEMUAN_RISIKO]),
        penugasanId: baris[TEMUAN_PENUGASAN] ?? null,
      }))

    const penugasanDihapus = new Map<string, { tanggal: string; nama: string }>()
    for (const baris of (ensureSuccess(penugasanResult) ?? []) as Asdp_spi_penugasans[]) {
      if (baris[STATE] !== 1) continue
      const lokal = bacaRiwayatHapus(baris[PENUGASAN_ID])
      const modified = (baris as unknown as Record<string, unknown>).modifiedon
      penugasanDihapus.set(baris[PENUGASAN_ID], {
        tanggal: lokal?.tanggal ?? (typeof modified === 'string' ? modified : ''),
        nama: lokal?.nama ?? 'Tidak tercatat',
      })
    }

    const temuanPenugasanById = new Map<string, string>()
    for (const item of temuan) {
      if (item.penugasanId) temuanPenugasanById.set(item.id, item.penugasanId)
    }

    const persetujuanRows = (ensureSuccess(persetujuanResult) ?? []) as Asdp_spi_persetujuans[]
    const persetujuan: PersetujuanBeranda[] = persetujuanRows
      .filter((baris) => baris[STATE] === 0)
      .map((baris) => {
        const temuanId = baris[SETUJU_TEMUAN] ?? null
        const penugasanId = baris[SETUJU_PENUGASAN] ?? (temuanId ? (temuanPenugasanById.get(temuanId) ?? null) : null)
        const riwayat = penugasanId ? penugasanDihapus.get(penugasanId) : undefined
        const judul = teks(baris[SETUJU_JUDUL])
        const adalahHapus = judul.startsWith(PREFIKS_HAPUS)
        const matchLangkah = /^\[Langkah:([^\]]+)\]/.exec(judul)
        const langkahId = matchLangkah ? matchLangkah[1] : (baris[SETUJU_LANGKAH_WAKIL] ?? null)
        return {
          id: baris[SETUJU_ID],
          judul,
          jenisDokumen: Number(baris[SETUJU_JENIS] ?? 0),
          // Pengajuan hapus yang telah disetujui/ditolak tetap menampilkan hasil keputusannya.
          status: riwayat && !adalahHapus ? 50 : Number(baris[SETUJU_STATUS] ?? 0),
          tanggalDiajukan: baris[SETUJU_TANGGAL],
          penugasanId,
          temuanId,
          renstraId: baris[SETUJU_RENSTRA] ?? null,
          universeVersiId: baris[SETUJU_VERSI] ?? null,
          langkahId,
          ...(riwayat ? { tanggalDihapus: riwayat.tanggal, namaPenghapus: riwayat.nama } : {}),
        }
      })

    const tahap: TahapPersetujuanBeranda[] = ((ensureSuccess(tahapResult) ?? []) as Asdp_spi_persetujuan_tahaps[])
      .filter((baris) => baris[STATE] === 0)
      .map((baris) => ({
        id: baris[TAHAP_ID],
        persetujuanId: baris[TAHAP_PERESETUJUAN] ?? '',
        peranId: baris[TAHAP_PERAN] ?? '',
        urutan: Number(baris[TAHAP_URUTAN] ?? 0),
        namaTahap: teks(baris[TAHAP_NAMA]),
      }))

    const log: LogPersetujuanBeranda[] = ((ensureSuccess(logResult) ?? []) as Asdp_spi_persetujuan_logs[])
      .filter((baris) => baris[STATE] === 0)
      .map((baris) => ({
        id: baris[LOG_ID],
        persetujuanId: baris[LOG_PERESETUJUAN] ?? '',
        pembuat: teks(baris[LOG_PEMBUAT]),
        keputusan: Number(baris[LOG_KEPUTUSAN] ?? 0),
        keputusanLabel: labelDariEnum(
          Asdp_spi_persetujuan_logsasdp_spi_keputusan,
          baris[LOG_KEPUTUSAN],
        ),
        tanggal: baris[LOG_TANGGAL],
        waktuAsli: teks(baris[LOG_WAKTU_ASLI]),
        tahap: Number(baris[LOG_TAHAP] ?? 0),
        catatan: teks(baris[LOG_CATATAN]),
        createdOn: teks(baris[LOG_CREATEDON]),
      }))

    return { penugasan, temuan, persetujuan, tahap, log, roles: [] }
  }
}

function bacaRiwayatHapus(id: string): { tanggal: string; nama: string } | null {
  try {
    const raw = localStorage.getItem(RIWAYAT_HAPUS_KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as Record<string, { tanggal: string; nama: string }>
    return data[id] ?? null
  } catch {
    return null
  }
}
