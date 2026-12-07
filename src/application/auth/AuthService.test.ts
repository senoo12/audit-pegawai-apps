import { describe, expect, it, vi } from 'vitest'
import type { AccountRecord, AuthAccountRepository } from './AccountRepository'
import { AuthService } from './AuthService'

const activeAccount: AccountRecord = {
  id: 'account-1',
  email: 'budi@example.com',
  role: 1,
  status: 1,
  employeeId: 'employee-1',
}

function makeRepository(account: AccountRecord | null): AuthAccountRepository {
  return {
    findByEmail: vi.fn(async () => account),
  }
}

function makeService(account: AccountRecord | null, email = 'budi@example.com') {
  const repository = makeRepository(account)
  const service = new AuthService(repository, async () => ({
    email,
    fullName: 'Budi Santoso',
  }))
  return { repository, service }
}

describe('AuthService.authorizeCurrentUser', () => {
  it('mengizinkan akun aktif dengan peran Superuser', async () => {
    const { service } = makeService(activeAccount)

    const result = await service.authorizeCurrentUser()

    expect(result).toEqual({
      status: 'allowed',
      user: {
        displayName: 'Budi Santoso',
        role: 'Superuser',
        employeeId: 'employee-1',
      },
    })
  })

  it('menolak akun dengan status Nonaktif', async () => {
    const { service } = makeService({ ...activeAccount, status: 2 })

    const result = await service.authorizeCurrentUser()

    expect(result).toEqual({ status: 'denied', reason: 'STATUS_NONAKTIF' })
  })

  it('menolak akun yang tidak terdaftar di tabel Akun', async () => {
    const { service } = makeService(null)

    const result = await service.authorizeCurrentUser()

    expect(result).toEqual({ status: 'denied', reason: 'TIDAK_TERDAFTAR' })
  })

  it('mencocokkan email tanpa membedakan huruf besar-kecil', async () => {
    const { repository, service } = makeService(
      { ...activeAccount, email: 'Budi.Santoso@Example.COM' },
      'BUDI.SANTOSO@example.com',
    )

    const result = await service.authorizeCurrentUser()

    expect(result.status).toBe('allowed')
    expect(repository.findByEmail).toHaveBeenCalledWith('budi.santoso@example.com')
  })

  it('menolak email dari domain yang tidak diizinkan tanpa mencari akun', async () => {
    const { repository, service } = makeService(
      { ...activeAccount, email: 'budi@other.test' },
      'budi@other.test',
    )

    const result = await service.authorizeCurrentUser()

    expect(result).toEqual({ status: 'denied', reason: 'DOMAIN_TIDAK_DIIZINKAN' })
    expect(repository.findByEmail).not.toHaveBeenCalled()
  })

  it('menghasilkan GAGAL_BACA_DATA saat repository melempar error', async () => {
    const failingRepo: AuthAccountRepository = {
      findByEmail: vi.fn(async () => {
        throw new Error('Network error')
      }),
    }
    const service = new AuthService(failingRepo, async () => ({
      email: 'budi@example.com',
      fullName: 'Budi Santoso',
    }))

    const result = await service.authorizeCurrentUser()

    expect(result.status).toBe('denied')
    expect((result as { reason: string }).reason).toBe('GAGAL_BACA_DATA')
    expect((result as { errorMessage?: string }).errorMessage).toContain('Network error')
  })

  it('menghasilkan GAGAL_BACA_DATA saat context reader melempar error', async () => {
    const service = new AuthService(
      { findByEmail: vi.fn() },
      async () => {
        throw new Error('Context unavailable')
      },
    )

    const result = await service.authorizeCurrentUser()

    expect(result.status).toBe('denied')
    expect((result as { reason: string }).reason).toBe('GAGAL_BACA_DATA')
    expect((result as { errorMessage?: string }).errorMessage).toContain('Context unavailable')
  })
})
