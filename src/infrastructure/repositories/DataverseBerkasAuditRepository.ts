import { dataSourcesInfo } from '../../../.power/schemas/appschemas/dataSourcesInfo'
import {
  DuplicateVersionError,
  type BerkasAuditCreateInput,
  type BerkasAuditRepository,
  type BerkasAuditRow,
  type JenisBerkas,
  type TipeSimpanan,
} from '../../application/documents/BerkasAuditRepository'
import {
  Cr123_berkasauditscr123_jenisberkas,
  Cr123_berkasauditscr123_tipesimpanan,
  type Cr123_berkasaudits,
  type Cr123_berkasauditsBase,
  type Cr123_berkasauditsUploadColumnName,
  type Cr123_berkasauditsstatecode,
} from '../../generated/models/Cr123_berkasauditsModel'
import { Cr123_berkasauditsService } from '../../generated/services/Cr123_berkasauditsService'
import { getClient, type IOperationResult } from '@microsoft/power-apps/data'

/**
 * Nama kolom diketik sebagai keyof model hasil generate: jika model berubah
 * setelah regenerate, TypeScript langsung menandai kolom yang tidak cocok.
 */
type Field = keyof Cr123_berkasaudits & string
const f = <K extends Field>(name: K): K => name

const COL_ID = f('cr123_berkasauditid')
const COL_NAMA = f('cr123_namaberkas')
const COL_NAMA_ASLI = f('cr123_namaberkasasli')
const COL_VERSI = f('cr123_versi')
const COL_JENIS = f('cr123_jenisberkas')
const COL_TIPE = f('cr123_tipesimpanan')
const COL_CREATED = f('createdon')
const COL_PENGUNGGAH_VALUE = f('_cr123_pengunggah_value')
const BIND_PENGUNGGAH: keyof Cr123_berkasauditsBase = 'cr123_Pengunggah@odata.bind'
const FILE_COLUMN: Cr123_berkasauditsUploadColumnName = 'cr123_berkas'
/** Entity set tujuan lookup Pengunggah, divalidasi terhadap dataSourcesInfo. */
const ACCOUNT_ENTITY_SET: keyof typeof dataSourcesInfo = 'cr123_employeeaccounts'
/** Data source Berkas Audit, divalidasi terhadap dataSourcesInfo. */
const BERKAS_ENTITY_SET: keyof typeof dataSourcesInfo = 'cr123_berkasaudits'

/**
 * Service hasil generate saat ini tidak menyediakan downloadFile(), jadi
 * unduhan memakai client SDK yang sama dengan yang dipakai service generate.
 * Jika regenerate menambahkan downloadFile(), ganti ke method tersebut.
 */
const client = getClient(dataSourcesInfo)

const HISTORY_SELECT: Field[] = [
  COL_ID, COL_NAMA, COL_NAMA_ASLI, COL_VERSI, COL_JENIS, COL_TIPE, COL_CREATED, COL_PENGUNGGAH_VALUE,
]

/** Cari angka choice berdasarkan label di enum hasil generate. */
function choiceValue<T extends Record<number, string>>(choices: T, label: string): keyof T {
  const entry = Object.entries(choices).find(([, l]) => l === label)
  if (!entry) throw new Error(`Nilai choice "${label}" tidak ada di model hasil generate.`)
  return Number(entry[0]) as keyof T
}

function choiceLabel<T extends Record<number, string>>(choices: T, value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined
  return (choices as Record<number, string>)[Number(value)]
}

function escapeODataString(value: string): string {
  return value.replace(/'/g, "''")
}

function errorMessage(error: IOperationResult<unknown>['error']): string {
  return error?.message || 'Operasi Dataverse gagal.'
}

/** Alternate key bentrok: HTTP 412 / kode 0x80040237 / pesan "matching key". */
function isDuplicateKeyError(error: IOperationResult<unknown>['error']): boolean {
  if (!error) return false
  const status = (error as { status?: number }).status
  const msg = error.message ?? ''
  return status === 412 || /0x80040237|matching key|duplicate key|already exists/i.test(msg)
}

function ensureSuccess<T>(result: IOperationResult<T>): T {
  if (!result.success) throw new Error(errorMessage(result.error))
  return result.data
}

export class DataverseBerkasAuditRepository implements BerkasAuditRepository {
  async countByNamaBerkasAsli(namaBerkasAsli: string): Promise<number> {
    const result = await Cr123_berkasauditsService.getAll({
      select: [COL_ID],
      filter: `${COL_NAMA_ASLI} eq '${escapeODataString(namaBerkasAsli)}'`,
      count: true,
    })
    const rows = ensureSuccess(result) ?? []
    return typeof result.count === 'number' ? result.count : rows.length
  }

  async create(input: BerkasAuditCreateInput): Promise<string> {
    const record = {
      [COL_NAMA]: input.namaBerkas,
      [COL_NAMA_ASLI]: input.namaBerkasAsli,
      [COL_VERSI]: input.versi,
      [COL_JENIS]: choiceValue(Cr123_berkasauditscr123_jenisberkas, input.jenis),
      [COL_TIPE]: choiceValue(Cr123_berkasauditscr123_tipesimpanan, input.tipe),
      [BIND_PENGUNGGAH]: `/${ACCOUNT_ENTITY_SET}(${input.pengunggahAccountId})`,
      statecode: 0 as Cr123_berkasauditsstatecode,
    } as Omit<Cr123_berkasauditsBase, 'cr123_berkasauditid'>

    const result = await Cr123_berkasauditsService.create(record)
    if (!result.success) {
      if (isDuplicateKeyError(result.error)) throw new DuplicateVersionError()
      throw new Error(errorMessage(result.error))
    }
    const id = result.data?.[COL_ID]
    if (!id) throw new Error('Dataverse tidak mengembalikan ID baris Berkas Audit.')
    return id
  }

  async uploadFile(id: string, file: File): Promise<void> {
    ensureSuccess(await Cr123_berkasauditsService.upload(id, FILE_COLUMN, file, file.name))
  }

  async remove(id: string): Promise<void> {
    await Cr123_berkasauditsService.delete(id)
  }

  async downloadFile(id: string): Promise<Uint8Array> {
    return ensureSuccess(await client.downloadFileFromRecord(BERKAS_ENTITY_SET, id, FILE_COLUMN))
  }

  async listByJenis(jenis: JenisBerkas): Promise<BerkasAuditRow[]> {
    const jenisValue = choiceValue(Cr123_berkasauditscr123_jenisberkas, jenis)
    const result = await Cr123_berkasauditsService.getAll({
      select: HISTORY_SELECT,
      filter: `${COL_JENIS} eq ${jenisValue}`,
      orderBy: [`${COL_CREATED} desc`],
    })
    return (ensureSuccess(result) ?? []).map((row) => ({
      id: row.cr123_berkasauditid,
      namaBerkas: row.cr123_namaberkas,
      namaBerkasAsli: row.cr123_namaberkasasli,
      versi: Number(row.cr123_versi),
      jenis: choiceLabel(Cr123_berkasauditscr123_jenisberkas, row.cr123_jenisberkas) as JenisBerkas | undefined,
      tipe: choiceLabel(Cr123_berkasauditscr123_tipesimpanan, row.cr123_tipesimpanan) as TipeSimpanan | undefined,
      createdOn: row.createdon,
      pengunggahAccountId: row._cr123_pengunggah_value,
    }))
  }
}
