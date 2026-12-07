import type {
  AccountAdminRepository,
  AccountInput,
  AccountReferences,
} from '../../application/accounts/AccountAdminRepository'
import { peranEfektifIds, type JabatanPeranLink } from '../../application/accounts/effectiveRoles'
import type { AccountRecord } from '../../application/auth/AccountRepository'
import { normalizeEmail } from '../../config/authConfig'
import type { Asdp_spi_divisis } from '../../generated/models/Asdp_spi_divisisModel'
import type { Asdp_spi_jabatan_perans } from '../../generated/models/Asdp_spi_jabatan_peransModel'
import type { Asdp_spi_jabatans } from '../../generated/models/Asdp_spi_jabatansModel'
import type { Asdp_spi_pegawais } from '../../generated/models/Asdp_spi_pegawaisModel'
import type { Asdp_spi_perans } from '../../generated/models/Asdp_spi_peransModel'
import { Asdp_spi_divisisService } from '../../generated/services/Asdp_spi_divisisService'
import { Asdp_spi_jabatan_peransService } from '../../generated/services/Asdp_spi_jabatan_peransService'
import { Asdp_spi_jabatansService } from '../../generated/services/Asdp_spi_jabatansService'
import { Asdp_spi_pegawaisService } from '../../generated/services/Asdp_spi_pegawaisService'
import { Asdp_spi_peransService } from '../../generated/services/Asdp_spi_peransService'

/** Kode peran lama (dipakai halaman Admin lama) → nama peran di tabel. */
const ACCOUNT_ROLE: Record<string, number> = {
  Superuser: 1,
  'Auditor Tata Kelola': 2,
  'Auditor Pelaksana Audit': 3,
}
const SPI_ROLE: Record<number, string> = {
  1: 'Superuser',
  2: 'Auditor Tata Kelola',
  3: 'Auditor Pelaksana Audit',
}

const ACTIVE = 'statecode eq 0'

/** Dataverse menghapus lookup dengan mengirim null pada properti bind-nya. */
const CLEAR = null as unknown as string

function bind(table: string, id: string | null): string {
  return id ? `/${table}(${id})` : CLEAR
}

/** Kelola akun login dari tabel pegawai SPI (divisi, jabatan, peran tambahan). */
export class DataverseSpiEmployeeAccountRepository implements AccountAdminRepository {
  private async loadRoles(): Promise<Map<string, string>> {
    const result = await Asdp_spi_peransService.getAll({
      select: ['asdp_spi_peranid', 'asdp_spi_nama_peran', 'statecode'],
      filter: ACTIVE,
      orderBy: ['asdp_spi_nama_peran asc'],
    })
    if (!result.success) throw new Error(result.error?.message || 'Gagal membaca peran SPI.')

    return new Map(
      ((result.data ?? []) as Asdp_spi_perans[]).map((role) => [
        role.asdp_spi_peranid,
        role.asdp_spi_nama_peran ?? '',
      ]),
    )
  }

  private async loadDivisi(): Promise<Map<string, string>> {
    const result = await Asdp_spi_divisisService.getAll({
      select: ['asdp_spi_divisiid', 'asdp_spi_nama_divisi', 'statecode'],
      filter: ACTIVE,
      orderBy: ['asdp_spi_nama_divisi asc'],
    })
    if (!result.success) throw new Error(result.error?.message || 'Gagal membaca divisi.')
    return new Map(
      ((result.data ?? []) as Asdp_spi_divisis[]).map((row) => [
        row.asdp_spi_divisiid,
        row.asdp_spi_nama_divisi ?? '',
      ]),
    )
  }

  private async loadJabatan(): Promise<{ id: string; nama: string; divisiId: string }[]> {
    const result = await Asdp_spi_jabatansService.getAll({
      select: ['asdp_spi_jabatanid', 'asdp_spi_nama_jabatan', '_asdp_spi_divisi_value', 'statecode'],
      filter: ACTIVE,
      orderBy: ['asdp_spi_nama_jabatan asc'],
    })
    if (!result.success) throw new Error(result.error?.message || 'Gagal membaca jabatan.')
    return ((result.data ?? []) as Asdp_spi_jabatans[]).map((row) => ({
      id: row.asdp_spi_jabatanid,
      nama: row.asdp_spi_nama_jabatan ?? '',
      divisiId: row._asdp_spi_divisi_value ?? '',
    }))
  }

  private async loadJabatanPeran(): Promise<JabatanPeranLink[]> {
    const result = await Asdp_spi_jabatan_peransService.getAll({
      select: ['_asdp_spi_jabatan_value', '_asdp_spi_peran_value', 'statecode'],
      filter: ACTIVE,
    })
    if (!result.success) throw new Error(result.error?.message || 'Gagal membaca peran jabatan.')
    return ((result.data ?? []) as Asdp_spi_jabatan_perans[])
      .filter((row) => row._asdp_spi_jabatan_value && row._asdp_spi_peran_value)
      .map((row) => ({
        jabatanId: row._asdp_spi_jabatan_value ?? '',
        peranId: row._asdp_spi_peran_value ?? '',
      }))
  }

  async references(): Promise<AccountReferences> {
    const [roles, divisi, jabatan, jabatanPeran] = await Promise.all([
      this.loadRoles(),
      this.loadDivisi(),
      this.loadJabatan(),
      this.loadJabatanPeran(),
    ])
    return {
      divisi: [...divisi].map(([id, nama]) => ({ id, nama })),
      jabatan,
      peran: [...roles].map(([id, nama]) => ({ id, nama })),
      jabatanPeran,
    }
  }

  async list(): Promise<AccountRecord[]> {
    const [result, roles, divisi, jabatan, links] = await Promise.all([
      Asdp_spi_pegawaisService.getAll({
        select: [
          'asdp_spi_pegawaiid',
          'asdp_spi_email_login',
          'asdp_spi_nama_pegawai',
          'asdp_spi_aktif',
          '_asdp_spi_peran_aplikasi_value',
          '_asdp_spi_divisi_value',
          '_asdp_spi_jabatan_value',
          'statecode',
        ],
        filter: ACTIVE,
        orderBy: ['asdp_spi_nama_pegawai asc'],
      }),
      this.loadRoles(),
      this.loadDivisi(),
      this.loadJabatan(),
      this.loadJabatanPeran(),
    ])
    if (!result.success) throw new Error(result.error?.message || 'Gagal membaca akun SPI.')

    const jabatanNama = new Map(jabatan.map((item) => [item.id, item.nama]))

    return ((result.data ?? []) as Asdp_spi_pegawais[]).map((row) => {
      const tambahanId = row._asdp_spi_peran_aplikasi_value || undefined
      const divisiId = row._asdp_spi_divisi_value || undefined
      const jabatanId = row._asdp_spi_jabatan_value || undefined
      const tambahanNama = tambahanId ? roles.get(tambahanId) ?? '' : ''
      const roleNames = peranEfektifIds({ jabatanId, tambahanId, links })
        .map((id) => roles.get(id))
        .filter((name): name is string => Boolean(name))
      return {
        id: row.asdp_spi_pegawaiid,
        email: row.asdp_spi_email_login ?? '',
        role: ACCOUNT_ROLE[tambahanNama] ?? 0,
        roleNames,
        status: row.asdp_spi_aktif ? 1 : 2,
        employeeName: row.asdp_spi_nama_pegawai,
        employeeId: row.asdp_spi_pegawaiid,
        divisiId,
        divisiNama: divisiId ? divisi.get(divisiId) ?? '' : undefined,
        jabatanId,
        jabatanNama: jabatanId ? jabatanNama.get(jabatanId) ?? '' : undefined,
        peranTambahanId: tambahanId,
        peranTambahanNama: tambahanNama || undefined,
      }
    })
  }

  async create(input: AccountInput): Promise<void> {
    const result = await Asdp_spi_pegawaisService.create({
      asdp_spi_nama_pegawai: input.employeeName.trim() || normalizeEmail(input.email),
      asdp_spi_email_login: normalizeEmail(input.email),
      asdp_spi_aktif: input.status === 1,
      // Model Pegawai hasil generate bertipe string; Dataverse tetap butuh angka 0 (Active).
      statecode: 0 as unknown as string,
      ...(await this.lookupPayload(input, true)),
    })
    if (!result.success) throw new Error(result.error?.message || 'Gagal menambah akun SPI.')
  }

  async update(id: string, input: AccountInput): Promise<void> {
    const result = await Asdp_spi_pegawaisService.update(id, {
      asdp_spi_nama_pegawai: input.employeeName.trim() || normalizeEmail(input.email),
      asdp_spi_email_login: normalizeEmail(input.email),
      asdp_spi_aktif: input.status === 1,
      ...(await this.lookupPayload(input, false)),
    })
    if (!result.success) throw new Error(result.error?.message || 'Gagal memperbarui akun SPI.')
  }

  async remove(id: string): Promise<void> {
    const result = await Asdp_spi_pegawaisService.delete(id)
    if (!result.success) throw new Error(result.error?.message || 'Gagal menghapus akun SPI.')
  }

  /**
   * Hanya kolom yang dikirim `input` yang ditulis; yang `undefined` dibiarkan
   * (mis. toggle status tidak boleh menghapus jabatan). Saat tambah, `null`
   * berarti tidak ada lookup sehingga tidak perlu dikirim.
   */
  private async lookupPayload(input: AccountInput, creating: boolean) {
    const payload: Record<string, string> = {}
    const set = (key: string, table: string, id: string | null | undefined) => {
      if (id === undefined) return
      if (id === null && creating) return
      payload[key] = bind(table, id)
    }

    const divisiNama = input.divisiNama?.trim() ?? (input.divisiNama === null ? '' : undefined)
    const jabatanNama = input.jabatanNama?.trim() ?? (input.jabatanNama === null ? '' : undefined)
    let divisiId: string | null | undefined
    if (divisiNama !== undefined) {
      divisiId = divisiNama ? await this.findOrCreateDivisi(divisiNama) : null
      set('asdp_spi_divisi@odata.bind', 'asdp_spi_divisis', divisiId)
    }
    if (jabatanNama !== undefined) {
      let jabatanId: string | null = null
      if (jabatanNama) {
        if (!divisiId) throw new Error('Isi divisi terlebih dahulu sebelum mengisi jabatan.')
        jabatanId = await this.findOrCreateJabatan(jabatanNama, divisiId)
      }
      set('asdp_spi_jabatan@odata.bind', 'asdp_spi_jabatans', jabatanId)
    }

    if (input.peranTambahanId !== undefined) {
      set('asdp_spi_Peran_Aplikasi@odata.bind', 'asdp_spi_perans', input.peranTambahanId)
    } else if (input.role !== undefined) {
      // Halaman Admin lama: kode 1/2/3 dipetakan ke baris peran.
      payload['asdp_spi_Peran_Aplikasi@odata.bind'] = `/asdp_spi_perans(${await this.findRoleId(input.role)})`
    }
    return payload
  }

  /** Cari divisi menurut nama; buat barisnya bila belum ada. */
  private async findOrCreateDivisi(nama: string): Promise<string> {
    const key = nama.toLowerCase()
    const existing = [...(await this.loadDivisi())].find(([, name]) => name.trim().toLowerCase() === key)
    if (existing) return existing[0]

    const result = await Asdp_spi_divisisService.create({
      asdp_spi_nama_divisi: nama,
      statecode: 0 as unknown as Asdp_spi_divisis['statecode'],
    })
    if (!result.success) throw new Error(result.error?.message || 'Gagal membuat divisi baru.')
    return result.data.asdp_spi_divisiid
  }

  /** Jabatan unik per divisi: nama yang sama di divisi lain dihitung jabatan berbeda. */
  private async findOrCreateJabatan(nama: string, divisiId: string): Promise<string> {
    const key = nama.toLowerCase()
    const existing = (await this.loadJabatan()).find(
      (item) => item.divisiId === divisiId && item.nama.trim().toLowerCase() === key,
    )
    if (existing) return existing.id

    const record = {
      asdp_spi_nama_jabatan: nama,
      'asdp_spi_divisi@odata.bind': `/asdp_spi_divisis(${divisiId})`,
      statecode: 0,
    }
    const result = await Asdp_spi_jabatansService.create(
      record as unknown as Parameters<typeof Asdp_spi_jabatansService.create>[0],
    )
    if (!result.success) throw new Error(result.error?.message || 'Gagal membuat jabatan baru.')
    return result.data.asdp_spi_jabatanid
  }

  private async findRoleId(accountRole: number): Promise<string> {
    const roleName = SPI_ROLE[accountRole]
    if (!roleName) throw new Error('Peran akun tidak dikenali.')

    const roles = await this.loadRoles()
    const found = [...roles].find(([, nama]) => nama === roleName)
    if (!found) throw new Error(`Peran SPI "${roleName}" tidak ditemukan.`)
    return found[0]
  }
}
