import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import type { AccountRecord } from '../../application/auth/AccountRepository'
import { isAllowedEmailDomain } from '../../config/authConfig'
import {
  ROLE_VALUES,
  USER_ROLES,
  roleFromValue,
  type UserRole,
} from '../../domain/auth/authTypes'
import type { Cr123_employee1s } from '../../generated/models/Cr123_employee1sModel'
import { accountService } from '../../infrastructure/container'
import './EmployeeAccountsPage.css'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const STATUS_ACTIVE = 1
const STATUS_INACTIVE = 2

const ROLE_LABELS: Record<UserRole, string> = {
  Admin: 'Admin',
  Operator: 'Operator',
  Viewer: 'Viewer',
}

interface AccountForm {
  employeeId: string
  employeeName: string
  email: string
  role: string
  status: string
}

const EMPTY_FORM: AccountForm = {
  employeeId: '',
  employeeName: '',
  email: '',
  role: String(ROLE_VALUES.Operator),
  status: String(STATUS_ACTIVE),
}

interface FormErrors {
  employeeId?: string
  email?: string
}

function accountLabel(account: AccountRecord): string {
  return account.employeeName?.trim() || account.email || 'akun ini'
}

interface EmployeeAccountsPageProps {
  /** Daftar pegawai dari tabel Employee (dipakai untuk pilihan nama & email). */
  employees: Cr123_employee1s[]
}

/**
 * Halaman Data Akun: kelola akun login pegawai (tanpa password/hash).
 * Identitas pengguna berasal dari SSO host Power Apps, bukan kredensial lokal.
 */
export default function EmployeeAccountsPage({ employees }: EmployeeAccountsPageProps) {
  const [accounts, setAccounts] = useState<AccountRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<AccountForm>(EMPTY_FORM)
  const [formErrors, setFormErrors] = useState<FormErrors>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<AccountRecord | null>(null)
  const [deleting, setDeleting] = useState(false)

  /** Id akun yang statusnya sedang diubah lewat toggle. */
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setAccounts(await accountService.list())
    } catch {
      setError('Gagal memuat data akun. Silakan coba lagi.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const sortedEmployees = useMemo(
    () =>
      [...employees].sort((x, y) =>
        (x.cr123_fullname || '').localeCompare(y.cr123_fullname || '', 'id'),
      ),
    [employees],
  )

  // Pegawai yang sudah punya akun (berdasarkan lookup pegawai atau email) tidak
  // ditawarkan lagi di form Tambah Akun.
  const takenEmployeeIds = useMemo(
    () =>
      new Set(
        accounts
          .map((account) => account.employeeId?.toLowerCase())
          .filter((id): id is string => Boolean(id)),
      ),
    [accounts],
  )
  const takenEmails = useMemo(
    () =>
      new Set(
        accounts
          .map((account) => account.email.trim().toLowerCase())
          .filter(Boolean),
      ),
    [accounts],
  )
  const employeesWithoutAccount = useMemo(
    () =>
      sortedEmployees.filter((employee) => {
        if (takenEmployeeIds.has(employee.cr123_employee1id.toLowerCase())) return false
        const email = employee.cr123_emailaddress?.trim().toLowerCase()
        return !email || !takenEmails.has(email)
      }),
    [sortedEmployees, takenEmployeeIds, takenEmails],
  )

  /** Saat edit, pegawai yang sedang tertaut tetap ditampilkan walau sudah punya akun. */
  const formEmployees = useMemo(() => {
    if (!form.employeeId) return employeesWithoutAccount
    if (employeesWithoutAccount.some((employee) => employee.cr123_employee1id === form.employeeId)) {
      return employeesWithoutAccount
    }
    const current = sortedEmployees.find((employee) => employee.cr123_employee1id === form.employeeId)
    return current ? [current, ...employeesWithoutAccount] : employeesWithoutAccount
  }, [employeesWithoutAccount, sortedEmployees, form.employeeId])

  const noAvailableEmployee =
    sortedEmployees.length > 0 && employeesWithoutAccount.length === 0

  const activeCount = accounts.filter((account) => account.status === STATUS_ACTIVE).length
  /** Form Tambah: email akun read-only dan selalu berasal dari pegawai terpilih. */
  const creating = !editingId

  const openCreate = () => {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setFormErrors({})
    setSaveError(null)
    setFormOpen(true)
  }

  const openEdit = (account: AccountRecord) => {
    const role = roleFromValue(account.role) ?? 'Viewer'
    setEditingId(account.id)
    setForm({
      employeeId: account.employeeId ?? '',
      employeeName: account.employeeName ?? '',
      email: account.email,
      role: String(ROLE_VALUES[role]),
      status: String(account.status || STATUS_ACTIVE),
    })
    setFormErrors({})
    setSaveError(null)
    setFormOpen(true)
  }

  const handleEmployeeChange = (employeeId: string) => {
    const employee = sortedEmployees.find((item) => item.cr123_employee1id === employeeId)
    if (!employee) {
      setForm((prev) => ({
        ...prev,
        employeeId: '',
        employeeName: '',
        ...(creating ? { email: '' } : {}),
      }))
      return
    }
    // Email terisi otomatis dari data Employee.
    setForm((prev) => ({
      ...prev,
      employeeId,
      employeeName: employee.cr123_fullname?.trim() ?? '',
      email: employee.cr123_emailaddress?.trim() ?? '',
    }))
    setFormErrors((prev) => ({ ...prev, email: undefined }))
  }

  const validate = (): boolean => {
    const nextErrors: FormErrors = {}
    const email = form.email.trim()

    const employeeMissing = creating && !form.employeeId
    if (employeeMissing) {
      nextErrors.employeeId = 'Pilih pegawai terlebih dahulu.'
    }

    if (form.employeeId) {
      const owner = accounts.find(
        (account) => account.employeeId?.toLowerCase() === form.employeeId.toLowerCase(),
      )
      if (owner && owner.id !== editingId) {
        nextErrors.employeeId = 'Pegawai ini sudah memiliki akun.'
      }
    }

    if (!employeeMissing) {
      if (!email) {
        nextErrors.email = creating
          ? 'Email pegawai belum tersedia. Lengkapi email di Data Pegawai.'
          : 'Email wajib diisi.'
      } else if (!EMAIL_RE.test(email)) {
        nextErrors.email = 'Format email tidak valid.'
      } else if (!isAllowedEmailDomain(email)) {
        nextErrors.email = 'Domain email tidak diizinkan.'
      } else {
        const duplicate = accounts.some(
          (account) =>
            account.id !== editingId && account.email.trim().toLowerCase() === email.toLowerCase(),
        )
        if (duplicate) nextErrors.email = 'Email ini sudah dipakai akun lain.'
      }
    }

    setFormErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!validate()) return

    setSaving(true)
    setSaveError(null)
    try {
      const email = form.email.trim()
      const input = {
        email,
        employeeName: form.employeeName.trim() || email,
        role: Number(form.role),
        status: Number(form.status),
        employeeId: form.employeeId || undefined,
      }

      if (editingId) {
        await accountService.update(editingId, input)
      } else {
        await accountService.create(input)
      }

      setFormOpen(false)
      setNotice(editingId ? 'Akun pegawai berhasil diperbarui.' : 'Akun pegawai berhasil ditambahkan.')
      await load()
    } catch {
      setSaveError('Gagal menyimpan akun. Silakan coba lagi.')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleStatus = async (account: AccountRecord) => {
    if (togglingId) return
    const next = account.status === STATUS_ACTIVE ? STATUS_INACTIVE : STATUS_ACTIVE
    setTogglingId(account.id)
    setError(null)
    try {
      await accountService.update(account.id, {
        email: account.email,
        employeeName: account.employeeName ?? '',
        role: account.role,
        status: next,
        employeeId: account.employeeId,
      })
      setAccounts((prev) =>
        prev.map((item) => (item.id === account.id ? { ...item, status: next } : item)),
      )
      setNotice(
        next === STATUS_ACTIVE
          ? `${accountLabel(account)} diaktifkan.`
          : `${accountLabel(account)} dinonaktifkan.`,
      )
    } catch {
      setError(`Gagal mengubah status ${accountLabel(account)}. Silakan coba lagi.`)
    } finally {
      setTogglingId(null)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await accountService.remove(deleteTarget.id)
      setAccounts((prev) => prev.filter((item) => item.id !== deleteTarget.id))
      setNotice(`${accountLabel(deleteTarget)} dihapus.`)
      setDeleteTarget(null)
    } catch {
      setError('Gagal menghapus akun. Silakan coba lagi.')
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Data Akun</h1>
          <p className="subtitle">
            {loading
              ? 'Memuat…'
              : `${accounts.length} akun · ${activeCount} aktif · ${accounts.length - activeCount} nonaktif`}
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={openCreate}
            disabled={loading || noAvailableEmployee}
            title={noAvailableEmployee ? 'Semua pegawai sudah memiliki akun' : undefined}
          >
            + Tambah Akun Pegawai
          </button>
        </div>
      </header>

      {notice && (
        <div className="alert accounts-notice" role="status">
          <span>{notice}</span>
          <button type="button" className="btn btn-ghost" onClick={() => setNotice(null)}>
            Tutup
          </button>
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-ghost" onClick={() => void load()}>
            Coba Lagi
          </button>
        </div>
      )}

      <div className="table-card">
        {loading ? (
          <div className="state" role="status">Memuat data akun…</div>
        ) : accounts.length === 0 ? (
          <div className="state">
            Belum ada akun pegawai. Klik “+ Tambah Akun Pegawai” untuk memulai.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="accounts-table">
              <thead>
                <tr>
                  <th>Employee Name</th>
                  <th>Email Address</th>
                  <th>User Role</th>
                  <th>Account Status</th>
                  <th className="col-actions">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((account) => {
                  const role = roleFromValue(account.role)
                  const active = account.status === STATUS_ACTIVE
                  const busy = togglingId === account.id
                  return (
                    <tr key={account.id}>
                      <td className="col-name">{account.employeeName?.trim() || '—'}</td>
                      <td>{account.email || '—'}</td>
                      <td>
                        <span className="badge role-badge">
                          {role ? ROLE_LABELS[role] : 'Tidak dikenal'}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="acc-toggle"
                          role="switch"
                          aria-checked={active}
                          aria-label={`${active ? 'Nonaktifkan' : 'Aktifkan'} akun ${accountLabel(account)}`}
                          title={active ? 'Nonaktifkan akun' : 'Aktifkan akun'}
                          onClick={() => void handleToggleStatus(account)}
                          disabled={togglingId !== null}
                        >
                          <span className="acc-toggle__track" aria-hidden="true">
                            <span className="acc-toggle__thumb" />
                          </span>
                          <span className={`acc-toggle__label ${active ? 'is-active' : 'is-inactive'}`}>
                            {busy ? 'Menyimpan…' : active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </button>
                      </td>
                      <td className="col-actions">
                        <button type="button" className="btn btn-ghost" onClick={() => openEdit(account)}>
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-danger"
                          onClick={() => setDeleteTarget(account)}
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {formOpen && (
        <div className="overlay" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={(event) => void handleSubmit(event)} noValidate>
            <h2>{editingId ? 'Edit Akun Pegawai' : 'Tambah Akun Pegawai'}</h2>
            <p className="modal-sub">
              {creating
                ? 'Pilih pegawai; email akun terisi otomatis dan read-only. Tidak ada password yang disimpan.'
                : 'Email dapat disesuaikan. Tidak ada password yang disimpan.'}
            </p>
            {saveError && <div className="alert alert-error" role="alert">{saveError}</div>}

            <label>
              Nama Pegawai {creating && <span className="required">*</span>}
              <select
                value={form.employeeId}
                onChange={(event) => handleEmployeeChange(event.target.value)}
              >
                <option value="">— Pilih pegawai —</option>
                {form.employeeId &&
                  !sortedEmployees.some((employee) => employee.cr123_employee1id === form.employeeId) && (
                    <option value={form.employeeId}>
                      {form.employeeName || 'Pegawai tidak ditemukan'}
                    </option>
                  )}
                {formEmployees.map((employee) => (
                  <option key={employee.cr123_employee1id} value={employee.cr123_employee1id}>
                    {employee.cr123_fullname || 'Tanpa nama'}
                  </option>
                ))}
              </select>
              {sortedEmployees.length === 0 ? (
                <span className="hint">Belum ada data pegawai. Tambahkan pegawai terlebih dahulu.</span>
              ) : noAvailableEmployee && !form.employeeId ? (
                <span className="hint">Semua pegawai sudah memiliki akun.</span>
              ) : null}
              {formErrors.employeeId && <span className="field-error">{formErrors.employeeId}</span>}
            </label>

            <label>
              Email <span className="required">*</span>
              <input
                type="email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                readOnly={creating}
                placeholder={creating ? 'Pilih pegawai untuk mengisi email' : 'nama@perusahaan.com'}
              />
              <span className="hint">
                {creating
                  ? 'Email read-only dan terisi otomatis dari pegawai yang dipilih. Perbaiki di Data Pegawai bila perlu.'
                  : form.employeeId
                    ? 'Email dari data pegawai, masih bisa diubah.'
                    : 'Akun tanpa pegawai: isi email manual.'}
              </span>
              {formErrors.email && <span className="field-error">{formErrors.email}</span>}
            </label>

            <div className="accounts-form__row">
              <label>
                Role <span className="required">*</span>
                <select
                  value={form.role}
                  onChange={(event) => setForm({ ...form, role: event.target.value })}
                >
                  {USER_ROLES.map((role) => (
                    <option key={role} value={String(ROLE_VALUES[role])}>
                      {ROLE_LABELS[role]}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Account Status <span className="required">*</span>
                <select
                  value={form.status}
                  onChange={(event) => setForm({ ...form, status: event.target.value })}
                >
                  <option value={String(STATUS_ACTIVE)}>Aktif</option>
                  <option value={String(STATUS_INACTIVE)}>Nonaktif</option>
                </select>
              </label>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setFormOpen(false)}
                disabled={saving}
              >
                Batal
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Menyimpan…' : editingId ? 'Simpan Perubahan' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div className="overlay" role="dialog" aria-modal="true">
          <div className="modal modal-small">
            <h2>Hapus Akun Pegawai</h2>
            <p>
              Yakin ingin menghapus akun <strong>{accountLabel(deleteTarget)}</strong>? Pengguna
              tersebut tidak akan bisa masuk lagi.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn btn-danger-solid"
                onClick={() => void handleDelete()}
                disabled={deleting}
              >
                {deleting ? 'Menghapus…' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
