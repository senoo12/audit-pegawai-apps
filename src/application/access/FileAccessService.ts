import type { UserRole } from '../../domain/auth/authTypes'
import type { FileAccessRepository, FileAccessRow } from './FileAccessRepository'

/**
 * Hak akses fitur simpan & riwayat berkas per role.
 *
 * PENTING: pembatasan ini HANYA di sisi UI (menyembunyikan/menonaktifkan
 * tombol). Ini BUKAN batas keamanan: pengguna tetap bisa memanggil API
 * Dataverse langsung. Batas keamanan sebenarnya adalah security role
 * Dataverse pada tabel Berkas Audit dan Pengaturan Akses Berkas.
 */
export interface FilePermissionFlags {
  canSave: boolean
  canView: boolean
}

export const DENY_ALL: FilePermissionFlags = { canSave: false, canView: false }
export const ALLOW_ALL: FilePermissionFlags = { canSave: true, canView: true }

/** Role yang aturannya disimpan di tabel. Admin selalu penuh, tidak disimpan. */
export const CONFIGURABLE_ROLES = ['Auditor Pelaksana Audit', 'Auditor Tata Kelola'] as const satisfies readonly UserRole[]
export type ConfigurableRole = (typeof CONFIGURABLE_ROLES)[number]

export const DEFAULT_PERMISSIONS: Record<ConfigurableRole, FilePermissionFlags> = {
  'Auditor Pelaksana Audit': { canView: true, canSave: false },
  'Auditor Tata Kelola': { canView: true, canSave: true },
}

export interface RoleSetting extends FilePermissionFlags {
  id: string
  role: ConfigurableRole
}

function sameRole(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase()
}

/** Baris tertua untuk role tertentu (jika ada duplikat, yang pertama dibuat dipakai). */
function findRow(rows: FileAccessRow[], role: string): FileAccessRow | undefined {
  return rows
    .filter((row) => sameRole(row.role, role))
    .sort((a, b) => (a.createdOn ?? '').localeCompare(b.createdOn ?? ''))[0]
}

export class FileAccessService {
  private readonly repo: FileAccessRepository

  constructor(repo: FileAccessRepository) {
    this.repo = repo
  }

  /**
   * Admin selalu penuh tanpa membaca tabel. Role lain: baris tidak ada,
   * nilai kosong, atau pembacaan gagal → ditolak (fail closed).
   */
  async getPermissions(role: UserRole): Promise<FilePermissionFlags> {
    if (role === 'Superuser') return ALLOW_ALL
    try {
      const row = findRow(await this.repo.list(), role)
      if (!row) return DENY_ALL
      return { canSave: row.canSave === true, canView: row.canView === true }
    } catch (error) {
      console.error('Gagal membaca Pengaturan Akses Berkas; akses ditolak:', error)
      return DENY_ALL
    }
  }

  /**
   * Untuk halaman pengaturan (Admin): pastikan baris Viewer & Operator ada,
   * buat dengan nilai awal jika belum ada.
   */
  async loadSettings(): Promise<RoleSetting[]> {
    const rows = await this.repo.list()
    const result: RoleSetting[] = []
    for (const role of CONFIGURABLE_ROLES) {
      let row = findRow(rows, role)
      if (!row) {
        row = await this.repo.create({ role, ...DEFAULT_PERMISSIONS[role] })
      }
      result.push({ id: row.id, role, canSave: row.canSave === true, canView: row.canView === true })
    }
    return result
  }

  async saveSettings(settings: RoleSetting[]): Promise<void> {
    for (const setting of settings) {
      await this.repo.update(setting.id, { canSave: setting.canSave, canView: setting.canView })
    }
  }
}
