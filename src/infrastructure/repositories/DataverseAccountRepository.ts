import type {
  AccountInput,
  AccountAdminRepository,
  AccountReferences,
} from '../../application/accounts/AccountAdminRepository'
import type { AccountRecord, AuthAccountRepository } from '../../application/auth/AccountRepository'
import { normalizeEmail } from '../../config/authConfig'
import type {
  Cr123_employeeaccounts,
  Cr123_employeeaccountscr123_accountstatus,
  Cr123_employeeaccountscr123_userrole,
  Cr123_employeeaccountsstatecode,
} from '../../generated/models/Cr123_employeeaccountsModel'
import { Cr123_employeeaccountsService } from '../../generated/services/Cr123_employeeaccountsService'

/**
 * Kolom yang boleh dibaca aplikasi. PasswordHash sengaja tidak pernah diminta
 * maupun dikirim.
 */
const ACCOUNT_SELECT = [
  'cr123_employeeaccountid',
  'cr123_emailaddress',
  'cr123_userrole',
  'cr123_accountstatus',
  'cr123_employeename',
  '_cr123_employee1_value',
]

function toRecord(row: Cr123_employeeaccounts): AccountRecord {
  return {
    id: row.cr123_employeeaccountid,
    email: row.cr123_emailaddress ?? '',
    role: Number(row.cr123_userrole),
    status: Number(row.cr123_accountstatus),
    employeeName: row.cr123_employeename,
    employeeId: row._cr123_employee1_value,
  }
}

function toWritePayload(input: AccountInput) {
  return {
    cr123_emailaddress: normalizeEmail(input.email),
    cr123_employeename: input.employeeName.trim() || normalizeEmail(input.email),
    cr123_userrole: String(input.role ?? 0) as unknown as Cr123_employeeaccountscr123_userrole,
    cr123_accountstatus: String(
      input.status,
    ) as unknown as Cr123_employeeaccountscr123_accountstatus,
    statecode: 0 as Cr123_employeeaccountsstatecode,
  }
}

function toEmployeeLookup(employeeId: string) {
  return {
    'cr123_employee1@odata.bind': `/cr123_employee1s(${employeeId})`,
  }
}

function toClearedEmployeeLookup() {
  return {
    // Dataverse menghapus lookup dengan mengirim null.
    'cr123_employee1@odata.bind': null as unknown as string,
  }
}

export class DataverseAccountRepository
  implements AuthAccountRepository, AccountAdminRepository
{
  async findByEmail(email: string): Promise<AccountRecord | null> {
    const target = normalizeEmail(email)
    if (!target) return null

    const result = await Cr123_employeeaccountsService.getAll({
      select: ACCOUNT_SELECT,
    })
    const rows = result.data ?? []
    const match = rows.find(
      (row) => normalizeEmail(row.cr123_emailaddress) === target,
    )

    return match ? toRecord(match) : null
  }

  async list(): Promise<AccountRecord[]> {
    const result = await Cr123_employeeaccountsService.getAll({
      select: ACCOUNT_SELECT,
      orderBy: ['cr123_employeename asc'],
    })
    return (result.data ?? []).map(toRecord)
  }

  /** Repository lama tidak punya divisi/jabatan; daftar pilihan kosong. */
  async references(): Promise<AccountReferences> {
    return { divisi: [], jabatan: [], peran: [], jabatanPeran: [] }
  }

  async create(input: AccountInput): Promise<void> {
    await Cr123_employeeaccountsService.create({
      ...toWritePayload(input),
      ...(input.employeeId ? toEmployeeLookup(input.employeeId) : {}),
    })
  }

  async update(id: string, input: AccountInput): Promise<void> {
    await Cr123_employeeaccountsService.update(id, {
      ...toWritePayload(input),
      ...(input.employeeId
        ? toEmployeeLookup(input.employeeId)
        : toClearedEmployeeLookup()),
    })
  }

  async remove(id: string): Promise<void> {
    await Cr123_employeeaccountsService.delete(id)
  }
}
