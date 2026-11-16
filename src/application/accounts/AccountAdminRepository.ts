import type { AccountRecord } from '../auth/AccountRepository'

export interface AccountInput {
  email: string
  employeeName: string
  role: number
  status: number
  employeeId?: string
}

export interface AccountAdminRepository {
  list(): Promise<AccountRecord[]>
  create(input: AccountInput): Promise<void>
  update(id: string, input: AccountInput): Promise<void>
  remove(id: string): Promise<void>
}
