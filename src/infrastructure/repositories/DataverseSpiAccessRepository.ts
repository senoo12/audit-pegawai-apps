import type { IOperationResult } from '@microsoft/power-apps/data'
import type {
  SpiAccessRepository,
  SpiAccessRule,
  SpiAccessSnapshot,
  SpiRole,
} from '../../application/spi/spiTypes'
import {
  Asdp_spi_akses_peransasdp_spi_halaman,
  type Asdp_spi_akses_perans,
} from '../../generated/models/Asdp_spi_akses_peransModel'
import type { Asdp_spi_jabatan_perans } from '../../generated/models/Asdp_spi_jabatan_peransModel'
import type { Asdp_spi_perans } from '../../generated/models/Asdp_spi_peransModel'
import type { Asdp_spi_pegawais } from '../../generated/models/Asdp_spi_pegawaisModel'
import { Asdp_spi_jabatan_peransService } from '../../generated/services/Asdp_spi_jabatan_peransService'
import { Asdp_spi_akses_peransService } from '../../generated/services/Asdp_spi_akses_peransService'
import { Asdp_spi_pegawaisService } from '../../generated/services/Asdp_spi_pegawaisService'
import { Asdp_spi_peransService } from '../../generated/services/Asdp_spi_peransService'

function ensureSuccess<T>(result: IOperationResult<T>): T {
  if (!result.success) throw new Error(result.error?.message || 'Operasi Dataverse gagal.')
  return result.data
}

const PERAN_ID = 'asdp_spi_peranid' as const
const PERAN_NAMA = 'asdp_spi_nama_peran' as const
const PERAN_SISTEM = 'asdp_spi_bawaan_sistem' as const
const AKSES_ID = 'asdp_spi_akses_peranid' as const
const AKSES_ATURAN = 'asdp_spi_nama_aturan' as const
const AKSES_PERAN = '_asdp_spi_peran_value' as const
const AKSES_HALAMAN = 'asdp_spi_halaman' as const
const AKSES_LEVEL = 'asdp_spi_level' as const
const PEGAWAI_ID = 'asdp_spi_pegawaiid' as const
const PEGAWAI_EMAIL = 'asdp_spi_email_login' as const
const PEGAWAI_PERAN = '_asdp_spi_peran_aplikasi_value' as const
const PEGAWAI_JABATAN = '_asdp_spi_jabatan_value' as const
const PEGAWAI_AKTIF = 'asdp_spi_aktif' as const
const STATE = 'statecode' as const

/** Peran + aturan akses dibaca dari tabel; aplikasi tidak menyimpan salinan. */
export class DataverseSpiAccessRepository implements SpiAccessRepository {
  async load(): Promise<SpiAccessSnapshot> {
    const [peranResult, aksesResult, pegawaiResult] = await Promise.all([
      Asdp_spi_peransService.getAll({
        select: [PERAN_ID, PERAN_NAMA, PERAN_SISTEM, STATE],
        filter: `${STATE} eq 0`,
        orderBy: [`${PERAN_NAMA} asc`],
      }),
      Asdp_spi_akses_peransService.getAll({
        select: [AKSES_ID, AKSES_ATURAN, AKSES_PERAN, AKSES_HALAMAN, AKSES_LEVEL, STATE],
        filter: `${STATE} eq 0`,
      }),
      Asdp_spi_pegawaisService.getAll({
        select: [PEGAWAI_ID, PEGAWAI_EMAIL, PEGAWAI_PERAN, PEGAWAI_JABATAN, PEGAWAI_AKTIF, STATE],
      }),
    ])

    const roles: SpiRole[] = (ensureSuccess(peranResult) ?? []).map((row: Asdp_spi_perans) => ({
      id: row[PERAN_ID],
      nama: row[PERAN_NAMA] ?? '',
      bawaanSistem: Boolean(row[PERAN_SISTEM]),
    }))

    const rules: SpiAccessRule[] = (ensureSuccess(aksesResult) ?? []).map(
      (row: Asdp_spi_akses_perans) => ({
        id: row[AKSES_ID],
        namaAturan: row[AKSES_ATURAN] ?? '',
        peranId: row[AKSES_PERAN] ?? '',
        halaman: row[AKSES_HALAMAN] === undefined ? '' : labelHalaman(row[AKSES_HALAMAN]),
        level: Number(row[AKSES_LEVEL] ?? 0),
      }),
    )

    const identitasPeran = ((ensureSuccess(pegawaiResult) ?? []) as Asdp_spi_pegawais[])
      .filter((row) => Number(row[STATE]) === 0 && row[PEGAWAI_AKTIF] !== false)
      .filter((row) => Boolean(row[PEGAWAI_PERAN] || row[PEGAWAI_JABATAN]))
      .map((row) => ({
        pegawaiId: row[PEGAWAI_ID] ?? undefined,
        email: row[PEGAWAI_EMAIL] ?? '',
        peranId: row[PEGAWAI_PERAN] ?? '',
        jabatanId: row[PEGAWAI_JABATAN] ?? undefined,
      }))

    return { roles, rules, identitasPeran, jabatanPeran: await this.loadJabatanPeran() }
  }

  /** Gagal baca (mis. hak belum ada) = tanpa peran dari jabatan; peran tambahan tetap jalan. */
  private async loadJabatanPeran(): Promise<{ jabatanId: string; peranId: string }[]> {
    try {
      const result = await Asdp_spi_jabatan_peransService.getAll({
        select: ['_asdp_spi_jabatan_value', '_asdp_spi_peran_value', STATE],
        filter: `${STATE} eq 0`,
      })
      if (!result.success) return []
      return ((result.data ?? []) as Asdp_spi_jabatan_perans[])
        .filter((row) => row._asdp_spi_jabatan_value && row._asdp_spi_peran_value)
        .map((row) => ({
          jabatanId: row._asdp_spi_jabatan_value ?? '',
          peranId: row._asdp_spi_peran_value ?? '',
        }))
    } catch {
      return []
    }
  }

  async aturLevel(peran: SpiRole, halaman: string, level: number, aturanId: string | null): Promise<void> {
    if (aturanId) {
      ensureSuccess(
        await Asdp_spi_akses_peransService.update(aturanId, {
          asdp_spi_level: level as Asdp_spi_akses_perans['asdp_spi_level'],
        }),
      )
      return
    }
    const kode = kodeHalaman(halaman)
    if (kode === null) throw new Error(`Halaman "${halaman}" tidak dikenal di tabel Akses Peran.`)
    const record = {
      asdp_spi_nama_aturan: `${peran.nama}|${halaman}`.slice(0, 100),
      asdp_spi_halaman: kode,
      asdp_spi_level: level,
      'asdp_spi_peran@odata.bind': `/asdp_spi_perans(${peran.id})`,
      statecode: 0,
    }
    ensureSuccess(
      await Asdp_spi_akses_peransService.create(
        record as unknown as Parameters<typeof Asdp_spi_akses_peransService.create>[0],
      ),
    )
  }

  async buatPeran(nama: string): Promise<void> {
    ensureSuccess(
      await Asdp_spi_peransService.create({
        asdp_spi_nama_peran: nama,
        asdp_spi_bawaan_sistem: false,
        statecode: 0,
      }),
    )
  }

  async ubahNamaPeran(id: string, nama: string): Promise<void> {
    ensureSuccess(await Asdp_spi_peransService.update(id, { asdp_spi_nama_peran: nama }))
  }

  async hapusPeran(id: string, aturanIds: string[]): Promise<void> {
    for (const aturanId of aturanIds) ensureSuccess(await Asdp_spi_akses_peransService.delete(aturanId))
    ensureSuccess(await Asdp_spi_peransService.delete(id))
  }
}

function kodeHalaman(label: string): Asdp_spi_akses_perans['asdp_spi_halaman'] | null {
  const entry = Object.entries(Asdp_spi_akses_peransasdp_spi_halaman).find(([, nama]) => nama === label)
  return entry ? (Number(entry[0]) as Asdp_spi_akses_perans['asdp_spi_halaman']) : null
}

/** Label choice diambil dari model hasil generate, bukan ditulis ulang. */
function labelHalaman(value: Asdp_spi_akses_perans['asdp_spi_halaman']): string {
  return Asdp_spi_akses_peransasdp_spi_halaman[value] ?? ''
}
