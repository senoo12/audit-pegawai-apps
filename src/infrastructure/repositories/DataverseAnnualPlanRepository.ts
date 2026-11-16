import type { IOperationResult } from '@microsoft/power-apps/data'
import type {
  AnnualPlanRecord,
  AnnualPlanRepository,
  ChoiceOption,
} from '../../application/plan/AnnualPlanService'
import {
  Cr123_annualplanproyekscr123_residual,
  Cr123_annualplanproyekscr123_type,
  type Cr123_annualplanproyeks,
  type Cr123_annualplanproyeksBase,
  type Cr123_annualplanproyeksstatecode,
} from '../../generated/models/Cr123_annualplanproyeksModel'
import { Cr123_annualplanproyeksService } from '../../generated/services/Cr123_annualplanproyeksService'

/** Nama kolom diketik sebagai keyof model hasil generate. */
type Field = keyof Cr123_annualplanproyeks & string
const f = <K extends Field>(name: K): K => name

const COL_ID = f('cr123_annualplanproyekid')
const COL_NAMA = f('cr123_namaproyek')
const COL_RESIDUAL = f('cr123_residual')
const COL_TYPE = f('cr123_type')
const COL_TEAM = f('cr123_team')
const COL_START = f('cr123_startdate')
const COL_END = f('cr123_enddate')
const COL_HOURS = f('cr123_hours')
const COL_QUARTILE = f('cr123_quartile')
const COL_STATE = f('statecode')

const SELECT: Field[] = [COL_ID, COL_NAMA, COL_RESIDUAL, COL_TYPE, COL_TEAM, COL_START, COL_END, COL_HOURS, COL_QUARTILE]

type WritePayload = Omit<Cr123_annualplanproyeksBase, 'cr123_annualplanproyekid' | 'ownerid' | 'owneridtype'>

/** Label choice dari model ("ITAudit" → "IT Audit") agar enak dibaca. */
function prettyLabel(label: string): string {
  return label
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
}

function toOptions(choices: Record<number, string>): ChoiceOption[] {
  return Object.entries(choices).map(([value, label]) => ({ value: Number(value), label: prettyLabel(label) }))
}

function ensureSuccess<T>(result: IOperationResult<T>): T {
  if (!result.success) throw new Error(result.error?.message || 'Operasi Dataverse gagal.')
  return result.data
}

function toWrite(record: Omit<AnnualPlanRecord, 'id'>): WritePayload {
  return {
    [COL_NAMA]: record.namaProyek,
    [COL_RESIDUAL]: record.residual as Cr123_annualplanproyeksBase['cr123_residual'],
    [COL_TYPE]: record.type as Cr123_annualplanproyeksBase['cr123_type'],
    [COL_TEAM]: record.team,
    [COL_START]: record.startDate,
    [COL_END]: record.endDate,
    [COL_HOURS]: record.hours,
    [COL_QUARTILE]: record.quartile,
    [COL_STATE]: 0 as Cr123_annualplanproyeksstatecode,
  }
}

export class DataverseAnnualPlanRepository implements AnnualPlanRepository {
  async list(): Promise<AnnualPlanRecord[]> {
    const result = await Cr123_annualplanproyeksService.getAll({
      select: SELECT,
      filter: `${COL_STATE} eq 0`,
      orderBy: [`${COL_START} asc`],
    })
    return (ensureSuccess(result) ?? []).map((row) => ({
      id: row[COL_ID],
      namaProyek: row[COL_NAMA] ?? '',
      residual: Number(row[COL_RESIDUAL]),
      type: Number(row[COL_TYPE]),
      team: row[COL_TEAM] ?? '',
      startDate: row[COL_START],
      endDate: row[COL_END],
      hours: Number(row[COL_HOURS]),
      quartile: row[COL_QUARTILE] ?? '',
    }))
  }

  async create(record: Omit<AnnualPlanRecord, 'id'>): Promise<void> {
    // ownerid/owneridtype diisi otomatis oleh Dataverse (pengguna yang login).
    ensureSuccess(
      await Cr123_annualplanproyeksService.create(
        toWrite(record) as Omit<Cr123_annualplanproyeksBase, 'cr123_annualplanproyekid'>,
      ),
    )
  }

  async update(id: string, record: Omit<AnnualPlanRecord, 'id'>): Promise<void> {
    const { [COL_STATE]: _state, ...changes } = toWrite(record)
    void _state
    ensureSuccess(await Cr123_annualplanproyeksService.update(id, changes))
  }

  async remove(id: string): Promise<void> {
    // Versi generate saat ini mengembalikan void dan melempar error jika gagal.
    await Cr123_annualplanproyeksService.delete(id)
  }

  residualOptions(): ChoiceOption[] {
    return toOptions(Cr123_annualplanproyekscr123_residual)
  }

  typeOptions(): ChoiceOption[] {
    return toOptions(Cr123_annualplanproyekscr123_type)
  }
}
