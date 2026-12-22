import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import type { AccountRecord } from '../../application/auth/AccountRepository'
import { isAllowedEmailDomain } from '../../config/authConfig'
import type { AccountReferences } from '../../application/accounts/AccountAdminRepository'
import { peranEfektifIds } from '../../application/accounts/effectiveRoles'
import { accountService } from '../../infrastructure/container'
import { paginateItems } from '../components/pagination'
import { TablePagination } from '../components/TablePagination'
import './EmployeeAccountsPage.css'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const STATUS_ACTIVE = 1
const STATUS_INACTIVE = 2

const NO_REFERENCES: AccountReferences = { divisi: [], jabatan: [], peran: [], jabatanPeran: [] }

interface AccountForm {
  employeeId: string
  employeeName: string
  email: string
  divisiNama: string
  jabatanNama: string
  peranTambahanId: string
  status: string
}

const EMPTY_FORM: AccountForm = {
  employeeId: '',
  employeeName: '',
  email: '',
  divisiNama: '',
  jabatanNama: '',
  peranTambahanId: '',
  status: String(STATUS_ACTIVE),
}

interface FormErrors {
  jabatanNama?: string
  employeeName?: string
  email?: string
}

function accountLabel(account: AccountRecord): string {
  return account.employeeName?.trim() || account.email || 'akun ini'
}

/**
 * Halaman Data Akun: kelola akun login pegawai (tanpa password/hash).
 * Identitas pengguna berasal dari SSO host Power Apps, bukan kredensial lokal.
 */
export default function EmployeeAccountsPage({ canEdit = true }: { canEdit?: boolean }) {
  const [accounts, setAccounts] = useState<AccountRecord[]>([])
  const [refs, setRefs] = useState<AccountReferences>(NO_REFERENCES)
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
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [list, references] = await Promise.all([
        accountService.list(),
        accountService.references(),
      ])
      setAccounts(list)
      setRefs(references)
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

  const lower = (value: string) => value.trim().toLowerCase()
  const peranNama = useMemo(() => new Map(refs.peran.map((item) => [item.id, item.nama])), [refs.peran])
  const jabatanSaran = useMemo(() => {
    const divisi = refs.divisi.find((item) => lower(item.nama) === lower(form.divisiNama))
    return refs.jabatan.filter((item) => !divisi || item.divisiId === divisi.id)
  }, [refs.divisi, refs.jabatan, form.divisiNama])
  /** Peran dari jabatan yang diketik, bila jabatan itu sudah ada dan dipetakan. */
  const peranDariJabatan = useMemo(() => {
    const divisi = refs.divisi.find((item) => lower(item.nama) === lower(form.divisiNama))
    const jabatan = divisi
      ? refs.jabatan.find(
          (item) => item.divisiId === divisi.id && lower(item.nama) === lower(form.jabatanNama),
        )
      : undefined
    return peranEfektifIds({ jabatanId: jabatan?.id, links: refs.jabatanPeran })
      .map((id) => peranNama.get(id))
      .filter((nama): nama is string => Boolean(nama))
  }, [form.divisiNama, form.jabatanNama, refs, peranNama])

  const activeCount = accounts.filter((account) => account.status === STATUS_ACTIVE).length

  const openCreate = () => {
    if (!canEdit) return
    setEditingId(null)
    setForm(EMPTY_FORM)
    setFormErrors({})
    setSaveError(null)
    setFormOpen(true)
  }

  const openEdit = (account: AccountRecord) => {
    if (!canEdit) return
    setEditingId(account.id)
    setForm({
      employeeId: account.employeeId ?? '',
      employeeName: account.employeeName ?? '',
      email: account.email,
      divisiNama: account.divisiNama ?? '',
      jabatanNama: account.jabatanNama ?? '',
      peranTambahanId: account.peranTambahanId ?? '',
      status: String(account.status || STATUS_ACTIVE),
    })
    setFormErrors({})
    setSaveError(null)
    setFormOpen(true)
  }

  const validate = (): boolean => {
    const nextErrors: FormErrors = {}
    const email = form.email.trim()

    if (!form.employeeName.trim()) nextErrors.employeeName = 'Nama pegawai wajib diisi.'

    if (form.jabatanNama.trim() && !form.divisiNama.trim()) {
      nextErrors.jabatanNama = 'Isi divisi terlebih dahulu.'
    }

    if (!email) {
      nextErrors.email = 'Email wajib diisi.'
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

    setFormErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!canEdit) return
    if (!validate()) return

    setSaving(true)
    setSaveError(null)
    try {
      const email = form.email.trim()
      const input = {
        email,
        employeeName: form.employeeName.trim() || email,
        status: Number(form.status),
        divisiNama: form.divisiNama.trim() || null,
        jabatanNama: form.jabatanNama.trim() || null,
        peranTambahanId: form.peranTambahanId || null,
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
    if (!canEdit || togglingId) return
    const next = account.status === STATUS_ACTIVE ? STATUS_INACTIVE : STATUS_ACTIVE
    setTogglingId(account.id)
    setError(null)
    try {
      await accountService.update(account.id, {
        email: account.email,
        employeeName: account.employeeName ?? '',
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
    if (!canEdit || !deleteTarget) return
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
          {canEdit && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={openCreate}
              disabled={loading}
            >
              + Tambah Akun Pegawai
            </button>
          )}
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
            {canEdit
              ? 'Belum ada akun pegawai. Klik “+ Tambah Akun Pegawai” untuk memulai.'
              : 'Belum ada akun pegawai.'}
          </div>
        ) : (
          <>
          <div className="table-wrap">
            <table className="accounts-table">
              <thead>
                <tr>
                  <th>Employee Name</th>
                  <th>Email Address</th>
                  <th>Divisi</th>
                  <th>Jabatan</th>
                  <th>Peran</th>
                  <th>Account Status</th>
                  {canEdit && <th className="col-actions">Aksi</th>}
                </tr>
              </thead>
              <tbody>
                {paginateItems(accounts, page, pageSize).items.map((account) => {
                  const names = account.roleNames ?? []
                  const active = account.status === STATUS_ACTIVE
                  const busy = togglingId === account.id
                  return (
                    <tr key={account.id}>
                      <td className="col-name">{account.employeeName?.trim() || '—'}</td>
                      <td>{account.email || '—'}</td>
                      <td>{account.divisiNama || '—'}</td>
                      <td>{account.jabatanNama || '—'}</td>
                      <td>
                        {names.length === 0 ? (
                          <span className="badge role-badge">Belum ada peran</span>
                        ) : (
                          names.map((nama) => (
                            <span key={nama} className="badge role-badge">
                              {nama}
                            </span>
                          ))
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="acc-toggle"
                          role="switch"
                          aria-checked={active}
                          aria-label={`${active ? 'Nonaktifkan' : 'Aktifkan'} akun ${accountLabel(account)}`}
                          title={canEdit ? (active ? 'Nonaktifkan akun' : 'Aktifkan akun') : (active ? 'Aktif' : 'Nonaktif')}
                          onClick={() => void handleToggleStatus(account)}
                          disabled={!canEdit || togglingId !== null}
                        >
                          <span className="acc-toggle__track" aria-hidden="true">
                            <span className="acc-toggle__thumb" />
                          </span>
                          <span className={`acc-toggle__label ${active ? 'is-active' : 'is-inactive'}`}>
                            {busy ? 'Menyimpan…' : active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </button>
                      </td>
                      {canEdit && (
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
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <TablePagination
            totalItems={accounts.length}
            page={paginateItems(accounts, page, pageSize).safePage}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="akun"
          />
          </>
        )}
      </div>

      {formOpen && (
        <div className="overlay" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={(event) => void handleSubmit(event)} noValidate>
            <h2>{editingId ? 'Edit Akun Pegawai' : 'Tambah Akun Pegawai'}</h2>
            <p className="modal-sub">
              Isi nama dan email pegawai. Tidak ada password yang disimpan.
            </p>
            {saveError && <div className="alert alert-error" role="alert">{saveError}</div>}

            <label>
              Nama Pegawai <span className="required">*</span>
              <input
                type="text"
                value={form.employeeName}
                onChange={(event) => setForm({ ...form, employeeName: event.target.value })}
                placeholder="Nama lengkap"
              />
              {formErrors.employeeName && <span className="field-error">{formErrors.employeeName}</span>}
            </label>

            <label>
              Email <span className="required">*</span>
              <input
                type="email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                placeholder="nama@asdp.id"
              />
              <span className="hint">Email yang dipakai pegawai untuk login.</span>
              {formErrors.email && <span className="field-error">{formErrors.email}</span>}
            </label>

            <div className="accounts-form__row">
              <label>
                Divisi
                <input
                  type="text"
                  list="accounts-divisi-list"
                  value={form.divisiNama}
                  onChange={(event) => setForm({ ...form, divisiNama: event.target.value })}
                  placeholder="Ketik atau pilih divisi"
                />
                <datalist id="accounts-divisi-list">
                  {refs.divisi.map((item) => (
                    <option key={item.id} value={item.nama} />
                  ))}
                </datalist>
              </label>

              <label>
                Jabatan
                <input
                  type="text"
                  list="accounts-jabatan-list"
                  value={form.jabatanNama}
                  onChange={(event) => setForm({ ...form, jabatanNama: event.target.value })}
                  placeholder="Ketik atau pilih jabatan"
                />
                <datalist id="accounts-jabatan-list">
                  {jabatanSaran.map((item) => (
                    <option key={item.id} value={item.nama} />
                  ))}
                </datalist>
                {formErrors.jabatanNama && <span className="field-error">{formErrors.jabatanNama}</span>}
              </label>
            </div>

            <p className="hint">
              Divisi atau jabatan yang belum ada akan dibuat otomatis saat disimpan. Peran dari jabatan:{' '}
              {peranDariJabatan.length > 0
                ? peranDariJabatan.join(', ')
                : 'belum ada (jabatan baru atau belum dipetakan ke peran)'}
            </p>

            <div className="accounts-form__row">
              <label>
                Peran tambahan
                <select
                  value={form.peranTambahanId}
                  onChange={(event) => setForm({ ...form, peranTambahanId: event.target.value })}
                >
                  <option value="">— Tidak ada —</option>
                  {refs.peran.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nama}
                    </option>
                  ))}
                </select>
                <span className="hint">Opsional. Contoh: Superuser.</span>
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
