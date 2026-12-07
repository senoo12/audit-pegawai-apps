import { useCallback, useEffect, useState } from 'react'
import type { AccountRecord } from '../../application/auth/AccountRepository'
import { isAllowedEmailDomain } from '../../config/authConfig'
import {
  ROLE_VALUES,
  USER_ROLES,
  roleFromValue,
  type AuthUser,
  type UserRole,
} from '../../domain/auth/authTypes'
import type { Cr123_employee1s } from '../../generated/models/Cr123_employee1sModel'
import { accountService } from '../../infrastructure/container'
import UserBadge from '../components/UserBadge'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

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
  role: String(ROLE_VALUES['Auditor Tata Kelola']),
  status: '1',
}

const ROLE_LABELS: Record<UserRole, string> = {
  Superuser: 'Superuser',
  'Auditor Tata Kelola': 'Auditor Tata Kelola',
  'Auditor Pelaksana Audit': 'Auditor Pelaksana Audit',
}

function statusLabel(status: number): string {
  return status === 1 ? 'Aktif' : 'Nonaktif'
}

interface AdminAccountsPageProps {
  user: AuthUser
  employees: Cr123_employee1s[]
  onBack: () => void
}

/**
 * Halaman kelola Akun (Admin). Tidak ada password/hash di form maupun payload:
 * identitas pengguna datang dari SSO host Power Apps, bukan dari kredensial
 * lokal.
 */
export default function AdminAccountsPage({
  user,
  employees,
  onBack,
}: AdminAccountsPageProps) {
  const [accounts, setAccounts] = useState<AccountRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<AccountForm>(EMPTY_FORM)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<AccountRecord | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadAccounts = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setAccounts(await accountService.list())
    } catch {
      setError('Gagal memuat akun. Silakan coba lagi.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAccounts()
  }, [loadAccounts])

  const openCreate = () => {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setEmailError(null)
    setSaveError(null)
    setFormOpen(true)
  }

  const openEdit = (account: AccountRecord) => {
    const role = roleFromValue(account.role) ?? 'Auditor Tata Kelola'
    setEditingId(account.id)
    setForm({
      employeeId: account.employeeId ?? '',
      employeeName: account.employeeName ?? '',
      email: account.email,
      role: String(ROLE_VALUES[role]),
      status: String(account.status || 1),
    })
    setEmailError(null)
    setSaveError(null)
    setFormOpen(true)
  }

  const handleEmployeeChange = (employeeId: string) => {
    const employee = employees.find((item) => item.cr123_employee1id === employeeId)
    if (!employee) {
      setForm((prev) => ({ ...prev, employeeId: '' }))
      return
    }

    setForm((prev) => ({
      ...prev,
      employeeId,
      employeeName: employee.cr123_fullname?.trim() ?? '',
      email: employee.cr123_emailaddress?.trim() ?? '',
    }))
  }

  const validate = (): boolean => {
    const email = form.email.trim()
    if (!email) {
      setEmailError('Email wajib diisi.')
      return false
    }
    if (!EMAIL_RE.test(email)) {
      setEmailError('Format email tidak valid.')
      return false
    }
    if (!isAllowedEmailDomain(email)) {
      setEmailError('Domain email tidak diizinkan.')
      return false
    }
    setEmailError(null)
    return true
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!validate()) return

    setSaveError(null)
    setSaving(true)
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
      await loadAccounts()
    } catch {
      setSaveError('Gagal menyimpan akun. Silakan coba lagi.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return

    setDeleting(true)
    try {
      await accountService.remove(deleteTarget.id)
      setAccounts((prev) => prev.filter((item) => item.id !== deleteTarget.id))
      setDeleteTarget(null)
    } catch {
      setError('Gagal menghapus akun. Silakan coba lagi.')
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <header className="page-header">
        <div>
          <button className="btn btn-ghost" onClick={onBack}>
            ← Kembali
          </button>
          <h1>Kelola Akun</h1>
          <p className="subtitle">
            Atur email, peran, dan status akun. Tidak ada password yang disimpan.
          </p>
        </div>
        <div className="header-actions">
          <UserBadge user={user} />
          <button className="btn btn-primary" onClick={openCreate}>
            + Tambah Akun
          </button>
        </div>
      </header>

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button className="btn btn-ghost" onClick={() => void loadAccounts()}>
            Coba Lagi
          </button>
        </div>
      )}

      <div className="table-card">
        {loading ? (
          <div className="state" role="status">Memuat akun…</div>
        ) : accounts.length === 0 ? (
          <div className="state">Belum ada akun. Tambahkan akun pertama.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>Email</th>
                  <th>Pegawai</th>
                  <th>Peran</th>
                  <th>Status</th>
                  <th className="col-actions">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((account) => {
                  const role = roleFromValue(account.role)
                  const linkedEmployee = employees.find(
                    (employee) => employee.cr123_employee1id === account.employeeId,
                  )
                  return (
                    <tr key={account.id}>
                      <td className="col-name">{account.employeeName || '—'}</td>
                      <td>{account.email || '—'}</td>
                      <td>
                        {linkedEmployee?.cr123_fullname || (account.employeeId ? '—' : 'Tidak tertaut')}
                      </td>
                      <td>
                        <span className="badge role-badge">
                          {role ? ROLE_LABELS[role] : 'Tidak dikenal'}
                        </span>
                      </td>
                      <td>
                        <span className={`badge status-${account.status}`}>
                          {statusLabel(account.status)}
                        </span>
                      </td>
                      <td className="col-actions">
                        <button className="btn btn-ghost" onClick={() => openEdit(account)}>
                          Edit
                        </button>
                        <button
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
          <form className="modal" onSubmit={handleSubmit} noValidate>
            <h2>{editingId ? 'Edit Akun' : 'Tambah Akun'}</h2>
            <p className="modal-sub">
              Email dapat dipilih dari data Pegawai atau diisi manual.
            </p>
            {saveError && (
              <div className="alert alert-error" role="alert">{saveError}</div>
            )}

            <label>
              Pegawai
              <select
                value={form.employeeId}
                onChange={(event) => handleEmployeeChange(event.target.value)}
              >
                <option value="">— Isi email manual —</option>
                {employees.map((employee) => (
                  <option key={employee.cr123_employee1id} value={employee.cr123_employee1id}>
                    {employee.cr123_fullname || 'Tanpa nama'}
                    {employee.cr123_emailaddress ? ` — ${employee.cr123_emailaddress}` : ''}
                  </option>
                ))}
              </select>
              <span className="hint">
                Memilih pegawai akan mengisi email dan lookup Pegawai.
              </span>
            </label>

            <label>
              Email <span className="required">*</span>
              <input
                type="email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                placeholder="nama@example.com"
              />
              {emailError && <span className="field-error">{emailError}</span>}
            </label>

            <label>
              Peran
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
              Status
              <select
                value={form.status}
                onChange={(event) => setForm({ ...form, status: event.target.value })}
              >
                <option value="1">Aktif</option>
                <option value="2">Nonaktif</option>
              </select>
            </label>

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
            <h2>Hapus Akun</h2>
            <p>
              Yakin ingin menghapus akun <strong>{deleteTarget.email || 'ini'}</strong>?
              Pengguna tersebut tidak akan bisa masuk lagi.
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
                className="btn btn-danger-solid"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? 'Menghapus…' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
