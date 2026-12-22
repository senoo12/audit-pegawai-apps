import { normalizeEmail } from '../../config/authConfig'
import type { AuthUser } from '../../domain/auth/authTypes'
import { peranEfektifIds } from '../accounts/effectiveRoles'
import {
  SPI_LEVEL,
  type SpiAccessRepository,
  type SpiAccessRule,
  type SpiPage,
  type SpiRole,
} from './spiTypes'

/**
 * Jembatan identitas untuk akun lama yang belum punya baris Pegawai berisi
 * email/UPN. Nilai di sini HANYA memilih baris Peran; level aksesnya tetap
 * dibaca dari `asdp_spi_akses_peran`.
 */
const ROLE_BRIDGE: Record<string, string> = {
  Superuser: 'Superuser',
  'Auditor Tata Kelola': 'Auditor Tata Kelola',
  'Auditor Pelaksana Audit': 'Auditor Pelaksana Audit',
}

export class SpiAccessService {
  private readonly repo: SpiAccessRepository
  private cached: {
    roles: SpiRole[]
    rules: SpiAccessRule[]
    identitasPeran: { pegawaiId?: string; email: string; peranId: string; jabatanId?: string }[]
    jabatanPeran: { jabatanId: string; peranId: string }[]
  } | null = null

  constructor(repo: SpiAccessRepository) {
    this.repo = repo
  }

  /** Muat ulang Peran + Akses Peran + identitas Pegawai dari Dataverse. */
  async load(force = false): Promise<void> {
    if (this.cached && !force) return
    const snapshot = await this.repo.load()
    this.cached = {
      roles: snapshot.roles,
      rules: snapshot.rules,
      identitasPeran: snapshot.identitasPeran ?? [],
      jabatanPeran: snapshot.jabatanPeran ?? [],
    }
  }

  roles(): SpiRole[] {
    return this.cached?.roles ?? []
  }

  /**
   * Peran SPI aktif. Urutan:
   * 1) `preferredName` (bila diberikan pemanggil secara eksplisit),
   * 2) pencocokan `user.employeeId` di `asdp_spi_pegawai` (peran dari jabatan + peran tambahan),
   * 3) daftar peran efektif pada `user.roles` (sama dengan kolom Peran di Data Akun),
   * 4) email/UPN di `asdp_spi_pegawai`,
   * 5) jembatan peran lama (`ROLE_BRIDGE`).
   *
   * Bila pegawai punya banyak peran: Superuser/peran bawaan sistem menang;
   * selain itu dikembalikan peran gabungan dengan level tertinggi per halaman.
   */
  resolveRole(user: AuthUser, preferredName?: string | null, email?: string | null): SpiRole | null {
    const roles = this.roles()
    if (preferredName) {
      const chosen = roles.find((role) => role.nama === preferredName)
      if (chosen) return chosen
    }

    const resolveFromIdentitas = (
      cocok: { pegawaiId?: string; email: string; peranId: string; jabatanId?: string } | undefined,
    ): SpiRole | null => {
      if (!cocok) return null
      const ids = peranEfektifIds({
        jabatanId: cocok.jabatanId,
        tambahanId: cocok.peranId,
        links: this.cached?.jabatanPeran ?? [],
      })
      const dimiliki = ids
        .map((id) => roles.find((role) => role.id === id))
        .filter((role): role is SpiRole => Boolean(role))
      return this.gabungkan(dimiliki)
    }

    const targetId = user.employeeId?.trim().toLowerCase()
    if (targetId) {
      const cocokById = this.cached?.identitasPeran.find(
        (item) => item.pegawaiId?.trim().toLowerCase() === targetId,
      )
      const byId = resolveFromIdentitas(cocokById)
      if (byId) return byId
    }

    if (user.roles && user.roles.length > 0) {
      const dimiliki = user.roles
        .map((nama) => roles.find((role) => role.nama === nama))
        .filter((role): role is SpiRole => Boolean(role))
      const gabungan = this.gabungkan(dimiliki)
      if (gabungan) return gabungan
    }

    const targetEmail = normalizeEmail(email)
    if (targetEmail) {
      const cocokByEmail = this.cached?.identitasPeran.find(
        (item) => normalizeEmail(item.email) === targetEmail,
      )
      const byEmail = resolveFromIdentitas(cocokByEmail)
      if (byEmail) return byEmail
    }

    const fallback = ROLE_BRIDGE[user.role] ?? user.role
    return roles.find((role) => role.nama === fallback) ?? null
  }

  private gabungkan(dimiliki: SpiRole[]): SpiRole | null {
    if (dimiliki.length === 0) return null
    if (dimiliki.length === 1) return dimiliki[0]
    const sistem = dimiliki.find((role) => role.nama === 'Superuser') ?? dimiliki.find((role) => role.bawaanSistem)
    if (sistem) return sistem
    return {
      id: dimiliki[0].id,
      nama: dimiliki.map((role) => role.nama).join(' + '),
      bawaanSistem: false,
      gabunganIds: dimiliki.map((role) => role.id),
    }
  }

  private levelFor(role: SpiRole | null, page: SpiPage): number {
    if (!role) return SPI_LEVEL.tidakAda
    if (role.bawaanSistem) return SPI_LEVEL.ubah
    const ids = role.gabunganIds ?? [role.id]
    return (this.cached?.rules ?? [])
      .filter((item) => ids.includes(item.peranId) && item.halaman === page)
      .reduce((tertinggi, item) => Math.max(tertinggi, item.level), SPI_LEVEL.tidakAda as number)
  }

  canView(role: SpiRole | null, page: SpiPage): boolean {
    return this.levelFor(role, page) >= SPI_LEVEL.lihat
  }

  canEdit(role: SpiRole | null, page: SpiPage): boolean {
    return this.levelFor(role, page) >= SPI_LEVEL.ubah
  }

  level(role: SpiRole | null, page: SpiPage): number {
    return this.levelFor(role, page)
  }

  /** Dipakai UI untuk menerangkan asal level (nama aturan dari tabel). */
  ruleFor(role: SpiRole | null, page: SpiPage): SpiAccessRule | undefined {
    if (!role) return undefined
    const ids = role.gabunganIds ?? [role.id]
    return this.cached?.rules.find(
      (item) => ids.includes(item.peranId) && item.halaman === page,
    )
  }

  allRules(): SpiAccessRule[] {
    return this.cached?.rules ?? []
  }

  /** Jumlah pegawai aktif yang memakai peran ini sebagai peran aplikasi. */
  jumlahPegawai(peranId: string): number {
    const links = this.cached?.jabatanPeran ?? []
    return (this.cached?.identitasPeran ?? []).filter((item) =>
      peranEfektifIds({ jabatanId: item.jabatanId, tambahanId: item.peranId, links }).includes(peranId),
    ).length
  }

  /** Jumlah jabatan yang memberi peran ini (tabel `asdp_spi_jabatan_peran`). */
  jumlahJabatan(peranId: string): number {
    return (this.cached?.jabatanPeran ?? []).filter((item) => item.peranId === peranId).length
  }

  async aturLevel(role: SpiRole, halaman: string, level: number): Promise<void> {
    if (role.bawaanSistem) throw new Error('Peran bawaan sistem tidak dapat diubah.')
    const aturan = this.allRules().find((item) => item.peranId === role.id && item.halaman === halaman)
    await this.repo.aturLevel(role, halaman, level, aturan?.id ?? null)
    await this.load(true)
  }

  /** Beberapa perubahan level sekaligus; data dimuat ulang sekali di akhir. */
  async aturLevelBanyak(perubahan: { role: SpiRole; halaman: string; level: number }[]): Promise<void> {
    for (const { role, halaman, level } of perubahan) {
      if (role.bawaanSistem) throw new Error('Peran bawaan sistem tidak dapat diubah.')
      const aturan = this.allRules().find((item) => item.peranId === role.id && item.halaman === halaman)
      await this.repo.aturLevel(role, halaman, level, aturan?.id ?? null)
    }
    await this.load(true)
  }

  async buatPeran(nama: string): Promise<void> {
    await this.repo.buatPeran(nama)
    await this.load(true)
  }

  async ubahNamaPeran(role: SpiRole, nama: string): Promise<void> {
    if (role.bawaanSistem) throw new Error('Peran bawaan sistem tidak dapat diubah.')
    await this.repo.ubahNamaPeran(role.id, nama)
    await this.load(true)
  }

  async hapusPeran(role: SpiRole): Promise<void> {
    if (role.bawaanSistem) throw new Error('Peran bawaan sistem tidak dapat dihapus.')
    const aturanIds = this.allRules().filter((item) => item.peranId === role.id).map((item) => item.id)
    await this.repo.hapusPeran(role.id, aturanIds)
    await this.load(true)
  }
}
