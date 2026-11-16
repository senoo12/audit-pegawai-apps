import type { IOperationResult } from '@microsoft/power-apps/data'
import type { FileAccessRepository, FileAccessRow } from '../../application/access/FileAccessRepository'
import type {
  Cr123_pengaturanaksesberkases,
  Cr123_pengaturanaksesberkasesBase,
  Cr123_pengaturanaksesberkasesstatecode,
} from '../../generated/models/Cr123_pengaturanaksesberkasesModel'
import { Cr123_pengaturanaksesberkasesService } from '../../generated/services/Cr123_pengaturanaksesberkasesService'

/**
 * Adapter tabel Pengaturan Akses Berkas. Nama kolom diketik sebagai keyof
 * model hasil generate agar ketahuan saat regenerate mengubah skema.
 * Catatan: logical name kolom "Boleh Lihat" di Dataverse adalah cr123_bolehliat.
 */
type Field = keyof Cr123_pengaturanaksesberkases & string
const f = <K extends Field>(name: K): K => name

const COL_ID = f('cr123_pengaturanaksesberkasid')
const COL_ROLE = f('cr123_role')
const COL_SAVE = f('cr123_bolehsimpan')
const COL_VIEW = f('cr123_bolehliat')
const COL_CREATED = f('createdon')

function ensureSuccess<T>(result: IOperationResult<T>): T {
  if (!result.success) throw new Error(result.error?.message || 'Operasi Dataverse gagal.')
  return result.data
}

function toRow(row: Cr123_pengaturanaksesberkases): FileAccessRow {
  return {
    id: row[COL_ID],
    role: row[COL_ROLE] ?? '',
    canSave: row[COL_SAVE] === true,
    canView: row[COL_VIEW] === true,
    createdOn: row[COL_CREATED],
  }
}

export class DataverseFileAccessRepository implements FileAccessRepository {
  async list(): Promise<FileAccessRow[]> {
    const result = await Cr123_pengaturanaksesberkasesService.getAll({
      select: [COL_ID, COL_ROLE, COL_SAVE, COL_VIEW, COL_CREATED],
      filter: `${f('statecode')} eq 0`,
    })
    return (ensureSuccess(result) ?? []).map(toRow)
  }

  async create(input: Omit<FileAccessRow, 'id' | 'createdOn'>): Promise<FileAccessRow> {
    const record: Omit<Cr123_pengaturanaksesberkasesBase, 'cr123_pengaturanaksesberkasid'> = {
      [COL_ROLE]: input.role,
      [COL_SAVE]: input.canSave,
      [COL_VIEW]: input.canView,
      statecode: 0 as Cr123_pengaturanaksesberkasesstatecode,
    }
    const created = ensureSuccess(await Cr123_pengaturanaksesberkasesService.create(record))
    if (!created?.[COL_ID]) throw new Error('Dataverse tidak mengembalikan ID baris Pengaturan Akses Berkas.')
    return toRow({ ...created, [COL_ROLE]: created[COL_ROLE] ?? input.role, [COL_SAVE]: input.canSave, [COL_VIEW]: input.canView })
  }

  async update(id: string, changes: { canSave: boolean; canView: boolean }): Promise<void> {
    ensureSuccess(
      await Cr123_pengaturanaksesberkasesService.update(id, {
        [COL_SAVE]: changes.canSave,
        [COL_VIEW]: changes.canView,
      }),
    )
  }
}
