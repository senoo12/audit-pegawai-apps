import type { AccountRecord } from '../auth/AccountRepository'
import type {
  AccountAdminRepository,
  AccountInput,
  AccountReferences,
} from './AccountAdminRepository'

/** Operasi kelola Akun untuk Admin. Tidak ada password di alur ini. */
export class AccountService {
  private readonly accounts: AccountAdminRepository

  constructor(accounts: AccountAdminRepository) {
    this.accounts = accounts
  }

  list(): Promise<AccountRecord[]> {
    return this.accounts.list()
  }

  references(): Promise<AccountReferences> {
    return this.accounts.references()
  }

  create(input: AccountInput): Promise<void> {
    return this.accounts.create(input)
  }

  update(id: string, input: AccountInput): Promise<void> {
    return this.accounts.update(id, input)
  }

  remove(id: string): Promise<void> {
    return this.accounts.remove(id)
  }
}
