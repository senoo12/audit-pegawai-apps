import { useEffect, useState } from 'react'
import { DENY_ALL, type FilePermissionFlags } from '../../application/access/FileAccessService'
import type { UserRole } from '../../domain/auth/authTypes'
import { fileAccessService } from '../../infrastructure/container'

export interface FilePermissions extends FilePermissionFlags {
  /**
   * Boleh mengunduh berkas tersimpan dari pratinjau. Tidak ada kolom
   * tersendiri di Pengaturan Akses Berkas: diturunkan dari Boleh Lihat DAN
   * Boleh Simpan (Viewer default: lihat saja, tanpa unduh).
   */
  canDownload: boolean
  loading: boolean
}

/**
 * Hak simpan & lihat riwayat berkas untuk role pengguna yang sedang login
 * (role berasal dari alur login AuthService → EmployeeDashboard).
 *
 * HANYA pembatas UI, bukan batas keamanan. Batas keamanan sebenarnya adalah
 * security role Dataverse. Selama memuat, semua akses dianggap false.
 */
export function useFilePermissions(role: UserRole): FilePermissions {
  const [state, setState] = useState<{ role: UserRole; flags: FilePermissionFlags } | null>(null)

  useEffect(() => {
    let active = true
    void fileAccessService.getPermissions(role).then((flags) => {
      if (active) setState({ role, flags })
    })
    return () => {
      active = false
    }
  }, [role])

  // Hasil untuk role lain (mis. sebelum efek berjalan ulang) tidak dipakai.
  if (!state || state.role !== role) return { ...DENY_ALL, canDownload: false, loading: true }
  const { canSave, canView } = state.flags
  return { canSave, canView, canDownload: canView && canSave, loading: false }
}
