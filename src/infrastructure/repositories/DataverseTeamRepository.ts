import type { IOperationResult } from '@microsoft/power-apps/data'
import { dataSourcesInfo } from '../../../.power/schemas/appschemas/dataSourcesInfo'
import type { ChoiceOption } from '../../application/plan/AnnualPlanService'
import type {
  PeopleDirectory,
  Team,
  TeamMemberLink,
  TeamPerson,
  TeamRepository,
} from '../../application/team/TeamService'
import { roleFromValue, ACCOUNT_STATUS_ACTIVE } from '../../domain/auth/authTypes'
import {
  Cr123_timscr123_status,
  type Cr123_tims,
  type Cr123_timsBase,
  type Cr123_timsstatecode,
} from '../../generated/models/Cr123_timsModel'
import type {
  Cr123_anggotatims,
  Cr123_anggotatimsBase,
  Cr123_anggotatimsstatecode,
} from '../../generated/models/Cr123_anggotatimsModel'
import { Cr123_timsService } from '../../generated/services/Cr123_timsService'
import { Cr123_anggotatimsService } from '../../generated/services/Cr123_anggotatimsService'
import type { DataverseAccountRepository } from './DataverseAccountRepository'

/* Nama kolom diketik sebagai keyof model hasil generate. */
type TimField = keyof Cr123_tims & string
type AnggotaField = keyof Cr123_anggotatims & string
const t = <K extends TimField>(n: K): K => n
const a = <K extends AnggotaField>(n: K): K => n

const TIM_ID = t('cr123_timid')
const TIM_NAMA = t('cr123_namatim')
const TIM_KETUA_VALUE = t('_cr123_namaketuatim_value')
const TIM_STATUS = t('cr123_status')
const TIM_DESKRIPSI = t('cr123_deskripsi')
const TIM_STATE = t('statecode')
// Tipe literal (bukan keyof umum) agar bisa dipakai sebagai key objek; tetap dicek terhadap model.
const TIM_KETUA_BIND = 'cr123_NamaKetuaTim@odata.bind' as const satisfies keyof Cr123_timsBase

const AG_ID = a('cr123_anggotatimid')
// Kolom primary (teks wajib) tabel Anggota Tim. Logical name-nya bawaan
// Dataverse ("New column"); hanya berisi label "Nama Tim - Nama Anggota".
const AG_NAMA = a('cr123_newcolumn')
const AG_ANGGOTA_VALUE = a('_cr123_namaanggota_value')
const AG_TIM_VALUE = a('_cr123_namatim_value')
const AG_STATE = a('statecode')
const AG_ANGGOTA_BIND = 'cr123_NamaAnggota@odata.bind' as const satisfies keyof Cr123_anggotatimsBase
const AG_TIM_BIND = 'cr123_NamaTim@odata.bind' as const satisfies keyof Cr123_anggotatimsBase

/** Entity set tujuan lookup, divalidasi terhadap dataSourcesInfo. */
const ACCOUNT_SET: keyof typeof dataSourcesInfo = 'cr123_employeeaccounts'
const TIM_SET: keyof typeof dataSourcesInfo = 'cr123_tims'

function ensureSuccess<T>(result: IOperationResult<T>): T {
  if (!result.success) throw new Error(result.error?.message || 'Operasi Dataverse gagal.')
  return result.data
}

function prettyLabel(label: string): string {
  return label.replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/([a-z\d])([A-Z])/g, '$1 $2')
}

type TimWrite = Omit<Cr123_timsBase, 'cr123_timid' | 'ownerid' | 'owneridtype'>

function toTimWrite(team: Omit<Team, 'id'>): TimWrite {
  return {
    [TIM_NAMA]: team.namaTim,
    [TIM_STATUS]: team.status as Cr123_timsBase['cr123_status'],
    // String kosong = kosongkan kolom saat edit (undefined tidak dikirim).
    [TIM_DESKRIPSI]: team.deskripsi,
    [TIM_KETUA_BIND]: `/${ACCOUNT_SET}(${team.ketuaAccountId})`,
    [TIM_STATE]: 0 as Cr123_timsstatecode,
  }
}

export class DataverseTeamRepository implements TeamRepository {
  async listTeams(): Promise<Team[]> {
    const result = await Cr123_timsService.getAll({
      select: [TIM_ID, TIM_NAMA, TIM_KETUA_VALUE, TIM_STATUS, TIM_DESKRIPSI],
      filter: `${TIM_STATE} eq 0`,
      orderBy: [`${TIM_NAMA} asc`],
    })
    return (ensureSuccess(result) ?? []).map((row) => ({
      id: row[TIM_ID],
      namaTim: row[TIM_NAMA] ?? '',
      ketuaAccountId: row[TIM_KETUA_VALUE] ?? '',
      status: Number(row[TIM_STATUS]),
      deskripsi: row[TIM_DESKRIPSI] ?? '',
    }))
  }

  async listMembers(): Promise<TeamMemberLink[]> {
    const result = await Cr123_anggotatimsService.getAll({
      select: [AG_ID, AG_ANGGOTA_VALUE, AG_TIM_VALUE],
      filter: `${AG_STATE} eq 0`,
    })
    return (ensureSuccess(result) ?? [])
      .filter((row) => row[AG_TIM_VALUE] && row[AG_ANGGOTA_VALUE])
      .map((row) => ({ id: row[AG_ID], teamId: row[AG_TIM_VALUE]!, accountId: row[AG_ANGGOTA_VALUE]! }))
  }

  async createTeam(team: Omit<Team, 'id'>): Promise<string> {
    const created = ensureSuccess(
      await Cr123_timsService.create(toTimWrite(team) as Omit<Cr123_timsBase, 'cr123_timid'>),
    )
    const id = created?.[TIM_ID]
    if (!id) throw new Error('Dataverse tidak mengembalikan ID tim.')
    return id
  }

  async updateTeam(id: string, team: Omit<Team, 'id'>): Promise<void> {
    const { [TIM_STATE]: _state, ...changes } = toTimWrite(team)
    void _state
    ensureSuccess(await Cr123_timsService.update(id, changes))
  }

  async removeTeam(id: string): Promise<void> {
    await Cr123_timsService.delete(id)
  }

  async addMember(teamId: string, accountId: string, nama: string): Promise<void> {
    const record = {
      [AG_NAMA]: nama,
      [AG_ANGGOTA_BIND]: `/${ACCOUNT_SET}(${accountId})`,
      [AG_TIM_BIND]: `/${TIM_SET}(${teamId})`,
      [AG_STATE]: 0 as Cr123_anggotatimsstatecode,
    }
    ensureSuccess(
      await Cr123_anggotatimsService.create(record as unknown as Omit<Cr123_anggotatimsBase, 'cr123_anggotatimid'>),
    )
  }

  async removeMember(linkId: string): Promise<void> {
    await Cr123_anggotatimsService.delete(linkId)
  }

  statusOptions(): ChoiceOption[] {
    return Object.entries(Cr123_timscr123_status).map(([value, label]) => ({
      value: Number(value),
      label: prettyLabel(label),
    }))
  }
}

/** Daftar orang dari Employee Account (repository lama; Password Hash tidak pernah diminta). */
export class AccountPeopleDirectory implements PeopleDirectory {
  private readonly accounts: DataverseAccountRepository

  constructor(accounts: DataverseAccountRepository) {
    this.accounts = accounts
  }

  async listPeople(): Promise<TeamPerson[]> {
    const rows = await this.accounts.list()
    return rows.map((r) => ({
      accountId: r.id,
      name: r.employeeName?.trim() || r.email,
      role: roleFromValue(r.role) ?? undefined,
      active: r.status === ACCOUNT_STATUS_ACTIVE,
    }))
  }
}
