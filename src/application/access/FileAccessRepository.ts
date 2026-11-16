/** Satu baris tabel Pengaturan Akses Berkas dalam bentuk domain. */
export interface FileAccessRow {
  id: string
  role: string
  canSave: boolean
  canView: boolean
  createdOn?: string
}

export interface FileAccessRepository {
  list(): Promise<FileAccessRow[]>
  create(input: Omit<FileAccessRow, 'id' | 'createdOn'>): Promise<FileAccessRow>
  update(id: string, changes: { canSave: boolean; canView: boolean }): Promise<void>
}
