import type { AccountRecord, AuthAccountRepository } from '../../application/auth/AccountRepository'
import { peranEfektifIds, type JabatanPeranLink } from '../../application/accounts/effectiveRoles'
import { normalizeEmail } from '../../config/authConfig'
import { ROLE_VALUES, pickPrimaryRole, type KnownRole } from '../../domain/auth/authTypes'
import type { Asdp_spi_jabatan_perans } from '../../generated/models/Asdp_spi_jabatan_peransModel'
import type { Asdp_spi_pegawais } from '../../generated/models/Asdp_spi_pegawaisModel'
import type { Asdp_spi_perans } from '../../generated/models/Asdp_spi_peransModel'
import { Asdp_spi_jabatan_peransService } from '../../generated/services/Asdp_spi_jabatan_peransService'
import { Asdp_spi_pegawaisService } from '../../generated/services/Asdp_spi_pegawaisService'
import { Asdp_spi_peransService } from '../../generated/services/Asdp_spi_peransService'

const EMAIL = 'asdp_spi_email_login' as const
const AKTIF = 'asdp_spi_aktif' as const
const NAMA = 'asdp_spi_nama_pegawai' as const
const PEGAWAI_ID = 'asdp_spi_pegawaiid' as const
const PERAN_VALUE = '_asdp_spi_peran_aplikasi_value' as const
const JABATAN_VALUE = '_asdp_spi_jabatan_value' as const
const STATE = 'statecode' as const

/** Autentikasi aplikasi diambil dari data pegawai, jabatan, dan peran SPI. */
export class DataverseSpiEmployeeAuthRepository implements AuthAccountRepository {
  async findByEmail(email: string): Promise<AccountRecord | null> {
    const target = normalizeEmail(email)
    if (!target) return null

    const [employeeResult, roleResult, links] = await Promise.all([
      Asdp_spi_pegawaisService.getAll({
        select: [PEGAWAI_ID, EMAIL, NAMA, AKTIF, PERAN_VALUE, JABATAN_VALUE, STATE],
        filter: `${STATE} eq 0`,
      }),
      Asdp_spi_peransService.getAll({
        select: ['asdp_spi_peranid', 'asdp_spi_nama_peran', STATE],
        filter: `${STATE} eq 0`,
      }),
      this.loadJabatanPeran(),
    ])

    if (!employeeResult.success) {
      throw new Error(employeeResult.error?.message || 'Gagal membaca data pegawai SPI.')
    }
    if (!roleResult.success) {
      throw new Error(roleResult.error?.message || 'Gagal membaca peran SPI.')
    }

    const roles = new Map<string, string>()
    for (const role of (roleResult.data ?? []) as Asdp_spi_perans[]) {
      roles.set(role.asdp_spi_peranid, role.asdp_spi_nama_peran ?? '')
    }

    const match = ((employeeResult.data ?? []) as Asdp_spi_pegawais[]).find(
      (row) => normalizeEmail(row[EMAIL]) === target,
    )
    if (!match) return null

    // Peran nonaktif/terhapus tidak ada di `roles`, jadi otomatis tidak dihitung.
    const roleNames = peranEfektifIds({
      jabatanId: match[JABATAN_VALUE],
      tambahanId: match[PERAN_VALUE],
      links,
    })
      .map((id) => roles.get(id))
      .filter((name): name is string => Boolean(name))

    const primary = pickPrimaryRole(roleNames)
    const knownCode = primary ? ROLE_VALUES[primary as KnownRole] : undefined

    return {
      id: match[PEGAWAI_ID],
      email: match[EMAIL] ?? '',
      role: knownCode ?? 0,
      roleNames,
      status: match[AKTIF] ? 1 : 2,
      employeeName: match[NAMA],
      employeeId: match[PEGAWAI_ID],
    }
  }

  /**
   * Pemetaan jabatan → peran. Bila tabel ini gagal dibaca (mis. hak baca belum
   * diberikan), login tetap bisa memakai peran tambahan; jabatan tidak dihitung.
   */
  private async loadJabatanPeran(): Promise<JabatanPeranLink[]> {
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
}
