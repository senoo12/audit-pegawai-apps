import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ErrorBoundary } from '../components/ErrorBoundary'
import type { AuthUser } from '../../domain/auth/authTypes'
import {
  type Cr123_employee1s,
  Cr123_employee1scr123_employmentstatus,
  Cr123_employee1sstatecode,
} from '../../generated/models/Cr123_employee1sModel'
import { Cr123_employee1sService } from '../../generated/services/Cr123_employee1sService'
import { AppHeader } from '../components/AppHeader'
import { AppSidebar, SidebarIcons, type SidebarSection } from '../components/AppSidebar'
import AdminAccountsPage from './AdminAccountsPage'
import EmployeeAccountsPage from './EmployeeAccountsPage'
import FileAccessSettingsPage from './FileAccessSettingsPage'
import AnnualPlanPage from './AnnualPlanPage'
import TeamPage from './TeamPage'
import DocumentsPage from './DocumentsPage'
import OfficeDocumentsPage from './OfficeDocumentsPage'
import LoadingScreen from './LoadingScreen'

// Halaman uji kelayakan dimuat terpisah (React.lazy) agar bundel editor
// tidak masuk ke halaman utama. Hanya SuperDoc (Eigenpal dihapus: deprecated).
const SuperDocTrialPage = lazy(() => import('./SuperDocTrialPage'))
const XlsxTrialPage = lazy(() => import('./XlsxTrialPage'))

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const STATUS_LABELS: Record<string, string> = {
  '1': 'Aktif',
  '2': 'Nonaktif',
  '0': 'Status',
}

interface FormState {
  cr123_fullname: string
  cr123_emailaddress: string
  cr123_department: string
  cr123_jobtitle: string
  cr123_employmentstatus: string
}

const EMPTY_FORM: FormState = {
  cr123_fullname: '',
  cr123_emailaddress: '',
  cr123_department: '',
  cr123_jobtitle: '',
  cr123_employmentstatus: '1',
}

function isFormError(err: unknown): err is { message: string } {
  return typeof err === 'object' && err !== null && 'message' in err
}

function errorMessage(err: unknown, fallback: string): string {
  if (isFormError(err) && err.message) return err.message
  return fallback
}

/**
 * 'office-embed' adalah halaman spike embed SharePoint. Sengaja tidak lagi
 * punya tombol menu, tetapi rute dan komponennya dipertahankan.
 * 'trial-superdoc' / 'trial-xlsx': halaman uji editor (semua role, mode pengembangan);
 *   tombol simpan & riwayat dibatasi tabel Pengaturan Akses Berkas.
 * 'file-access': pengaturan akses berkas (khusus Admin).
 */
type DashboardView = 'crud' | 'accounts' | 'annual-plan' | 'team' | 'admin' | 'file-access' | 'documents' | 'office-embed' | 'trial-superdoc' | 'trial-xlsx'

export default function EmployeeDashboard({ user }: { user: AuthUser }) {
  // Pengecekan peran di klien HANYA mengatur tampilan. Pembatas data
  // sebenarnya adalah security role Dataverse pada environment ini.
  const canManageAccounts = user.role === 'Admin'
  const canEdit = user.role === 'Admin' || user.role === 'Operator'
  const canDelete = user.role === 'Admin'
  const canUseDocuments = user.role === 'Admin' || user.role === 'Operator'
  // Halaman uji editor terbuka untuk semua role yang lolos login (mode dev);
  // hak simpan/lihat riwayat ditentukan useFilePermissions (pembatas UI saja).
  const canOpenEditorTrial = import.meta.env.DEV
  // Pengaturan akses berkas: khusus Admin (pembatas UI; keamanan = security role Dataverse).
  const canManageFileAccess = user.role === 'Admin'
  // Annual Plan: semua role boleh melihat; tambah/edit/hapus khusus Admin (pembatas UI saja).
  const canManageAnnualPlan = user.role === 'Admin'
  // Tim Audit: semua role boleh melihat; kelola khusus Admin (pembatas UI saja).
  const canManageTeams = user.role === 'Admin'

  const [view, setView] = useState<DashboardView>('crud')

  // Rute evaluasi bisa dibuka lewat hash; menu dev-only tersedia untuk semua role.
  useEffect(() => {
    const applyHash = () => {
      const hash = window.location.hash.replace(/^#/, '')
      if (hash === 'trial-superdoc' || hash === 'trial-xlsx') setView(hash)
    }
    applyHash()
    window.addEventListener('hashchange', applyHash)
    return () => window.removeEventListener('hashchange', applyHash)
  }, [])

  const closeTrial = () => {
    if (window.location.hash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    }
    setView('crud')
  }

  const [records, setRecords] = useState<Cr123_employee1s[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [formErrors, setFormErrors] = useState<Partial<Record<keyof FormState, string>>>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const [deleteTarget, setDeleteTarget] = useState<Cr123_employee1s | null>(null)
  const [deleting, setDeleting] = useState(false)

  const fetchRecords = useCallback(async () => {
    try {
      const result = await Cr123_employee1sService.getAll()
      setRecords(result.data ?? [])
      setError(null)
    } catch (err) {
      setError(errorMessage(err, 'Gagal memuat data pegawai. Silakan coba lagi.'))
    } finally {
      setLoading(false)
    }
  }, [])

  const reload = useCallback(() => {
    setLoading(true)
    setError(null)
    void fetchRecords()
  }, [fetchRecords])

  useEffect(() => {
    // ESLint: setState hanya dipanggil di callback setelah await, bukan sinkron
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchRecords()
  }, [fetchRecords])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return records
    return records.filter((record) =>
      [record.cr123_fullname, record.cr123_emailaddress, record.cr123_department, record.cr123_jobtitle]
        .some((value) => value?.toLowerCase().includes(q)),
    )
  }, [records, query])

  const validate = (values: FormState): Partial<Record<keyof FormState, string>> => {
    const errs: Partial<Record<keyof FormState, string>> = {}
    if (!values.cr123_fullname.trim()) errs.cr123_fullname = 'Nama wajib diisi.'
    if (!values.cr123_emailaddress.trim()) {
      errs.cr123_emailaddress = 'Email wajib diisi.'
    } else if (!EMAIL_RE.test(values.cr123_emailaddress.trim())) {
      errs.cr123_emailaddress = 'Format email tidak valid.'
    }
    return errs
  }

  const openCreate = () => {
    if (!canEdit) return
    setEditingId(null)
    setForm(EMPTY_FORM)
    setFormErrors({})
    setSaveError(null)
    setFormOpen(true)
  }

  const openEdit = (record: Cr123_employee1s) => {
    if (!canEdit) return
    setEditingId(record.cr123_employee1id)
    setForm({
      cr123_fullname: record.cr123_fullname ?? '',
      cr123_emailaddress: record.cr123_emailaddress ?? '',
      cr123_department: record.cr123_department ?? '',
      cr123_jobtitle: record.cr123_jobtitle ?? '',
      cr123_employmentstatus: String(record.cr123_employmentstatus ?? '1'),
    })
    setFormErrors({})
    setSaveError(null)
    setFormOpen(true)
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!canEdit) return

    const errs = validate(form)
    setFormErrors(errs)
    if (Object.keys(errs).length > 0) return

    setSaving(true)
    setSaveError(null)
    try {
      const payload = {
        cr123_fullname: form.cr123_fullname.trim(),
        cr123_emailaddress: form.cr123_emailaddress.trim(),
        cr123_department: form.cr123_department.trim(),
        cr123_jobtitle: form.cr123_jobtitle.trim(),
        cr123_employmentstatus: (form.cr123_employmentstatus ||
          '1') as unknown as Cr123_employee1scr123_employmentstatus,
        statecode: 0 as const as Cr123_employee1sstatecode,
      }
      let updated: Cr123_employee1s | undefined
      if (editingId) {
        const result = await Cr123_employee1sService.update(editingId, payload)
        updated = result.data
      } else {
        const result = await Cr123_employee1sService.create(payload)
        updated = result.data
      }

      if (updated) {
        const saved = updated
        setRecords((prev) => {
          if (editingId) {
            return prev.map((record) =>
              record.cr123_employee1id === editingId ? { ...record, ...saved } : record,
            )
          }
          return [...prev, saved]
        })
      } else {
        await fetchRecords()
      }
      setFormOpen(false)
    } catch (err) {
      setSaveError(errorMessage(err, 'Gagal menyimpan data pegawai.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!canDelete || !deleteTarget) return
    setDeleting(true)
    try {
      await Cr123_employee1sService.delete(deleteTarget.cr123_employee1id)
      setRecords((prev) =>
        prev.filter((record) => record.cr123_employee1id !== deleteTarget.cr123_employee1id),
      )
      setDeleteTarget(null)
    } catch (err) {
      setError(errorMessage(err, 'Gagal menghapus data pegawai.'))
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  /** Breadcrumb header per view (teks saja, agar tidak melewati konfirmasi "perubahan belum disimpan"). */
  const BREADCRUMBS: Record<DashboardView, string[]> = {
    crud: ['Beranda', 'Data Pegawai'],
    accounts: ['Beranda', 'Data Pegawai', 'Data Akun'],
    'annual-plan': ['Beranda', 'Plan', 'Annual Plan'],
    team: ['Beranda', 'Plan', 'Tim Audit'],
    admin: ['Beranda', 'Admin', 'Kelola Akun'],
    'file-access': ['Beranda', 'Admin', 'Akses Berkas'],
    documents: ['Beranda', 'Dokumen'],
    'office-embed': ['Beranda', 'Dokumen', 'Office Embed'],
    'trial-superdoc': ['Beranda', 'Uji Editor', 'DOCX'],
    'trial-xlsx': ['Beranda', 'Uji Editor', 'XLSX'],
  }
  const inEditor = view === 'trial-superdoc' || view === 'trial-xlsx'

  // Editor melaporkan status "ada perubahan belum disimpan" agar navigasi
  // lewat sidebar bisa meminta konfirmasi seperti tombol Kembali di editor.
  const editorDirtyRef = useRef(false)
  const handleEditorDirtyChange = useCallback((dirty: boolean) => {
    editorDirtyRef.current = dirty
  }, [])

  const navigate = (next: DashboardView) => {
    if (next === view) return
    if (inEditor && editorDirtyRef.current && !window.confirm('Ada perubahan di editor yang belum disimpan. Yakin ingin pindah halaman?')) return
    editorDirtyRef.current = false
    if (window.location.hash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    }
    setView(next)
  }

  // Menu kiri; item hanya muncul untuk role yang boleh (pembatas UI saja).
  const sidebarSections: SidebarSection<DashboardView>[] = [
    {
      items: [
        { key: 'crud', label: 'Data Pegawai', icon: SidebarIcons.users },
        ...(canManageAccounts
          ? [{ key: 'accounts' as const, label: 'Data Akun', icon: SidebarIcons.userCog }]
          : []),
      ],
    },
    {
      title: 'Plan',
      items: [
        { key: 'team', label: 'Tim Audit', icon: SidebarIcons.team },
        { key: 'annual-plan', label: 'Annual Plan', icon: SidebarIcons.calendar },
      ],
    },
    {
      title: 'Dokumen',
      items: [
        ...(canUseDocuments ? [{ key: 'documents' as const, label: 'Dokumen', icon: SidebarIcons.folder }] : []),
        ...(canOpenEditorTrial
          ? [
            { key: 'trial-superdoc' as const, label: 'Editor Word', icon: SidebarIcons.fileText },
            { key: 'trial-xlsx' as const, label: 'Editor Excel', icon: SidebarIcons.grid },
          ]
          : []),
      ],
    },
    {
      title: 'Admin',
      items: [
        ...(canManageAccounts ? [{ key: 'admin' as const, label: 'Kelola Akun', icon: SidebarIcons.userCog }] : []),
        ...(canManageFileAccess ? [{ key: 'file-access' as const, label: 'Akses Berkas', icon: SidebarIcons.shield }] : []),
      ],
    },
  ]
  const activeSidebarKey: DashboardView = view === 'office-embed' ? 'documents' : view

  // Pencarian header memfilter Data Pegawai. Dari halaman lain (kecuali
  // editor, yang punya konfirmasi perubahan sendiri) langsung pindah ke daftar.
  const handleHeaderSearch = (value: string) => {
    setQuery(value)
    if (view !== 'crud' && !inEditor) setView('crud')
  }

  const content = (() => {
    if (view === 'team') {
      return <TeamPage canManage={canManageTeams} />
    }

    if (view === 'annual-plan') {
      return <AnnualPlanPage canManage={canManageAnnualPlan} />
    }

    if (view === 'accounts' && canManageAccounts) {
      return <EmployeeAccountsPage employees={records} />
    }

    if (view === 'file-access' && canManageFileAccess) {
      return (
        <div className="page">
          <FileAccessSettingsPage onBack={() => setView('crud')} />
        </div>
      )
    }

    if (view === 'admin' && canManageAccounts) {
      return (
        <div className="page">
          <AdminAccountsPage
            user={user}
            employees={records}
            onBack={() => setView('crud')}
          />
        </div>
      )
    }

    if (view === 'documents' && canUseDocuments) {
      return (
        <div className="page">
          <DocumentsPage user={user} onBack={() => setView('crud')} />
        </div>
      )
    }

    // Rute spike lama: tidak terjangkau dari menu, dipertahankan tanpa dihapus.
    if (view === 'office-embed' && canUseDocuments) {
      return (
        <div className="page">
          <OfficeDocumentsPage user={user} onBack={() => setView('crud')} />
        </div>
      )
    }

    // Halaman uji editor DOCX (SuperDoc). Semua role, mode pengembangan.
    if (view === 'trial-superdoc' && canOpenEditorTrial) {
      return (
        <div className="page">
          <ErrorBoundary
            fallback={(error, reset) => (
              <div className="docx-trial documents-page">
                <header className="page-header">
                  <div><h1>Uji Editor DOCX (SuperDoc)</h1></div>
                  <div className="header-actions"><button className="btn btn-ghost" onClick={closeTrial}>Kembali</button></div>
                </header>
                <div className="docx-trial-card">
                  <div className="docx-trial-error" role="alert" style={{ whiteSpace: 'pre-wrap' }}>
                    <strong>Gagal memuat modul/chunk</strong>
                    <div>Modul: <code>./SuperDocTrialPage (lazy) / @superdoc-dev/react, superdoc</code></div>
                    <div>Pesan: {error.message}</div>
                    <div style={{ marginTop: 8 }}>
                      <button className="btn btn-ghost" onClick={reset}>Coba lagi</button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          >
            <Suspense fallback={<LoadingScreen />}>
              <SuperDocTrialPage onBack={closeTrial} userRole={user.role} onDirtyChange={handleEditorDirtyChange} />
            </Suspense>
          </ErrorBoundary>
        </div>
      )
    }

    // Halaman uji editor XLSX (Fortune Sheet). Semua role, mode pengembangan.
    if (view === 'trial-xlsx' && canOpenEditorTrial) {
      return (
        <div className="page">
          <ErrorBoundary
            fallback={(error, reset) => (
              <div className="docx-trial documents-page">
                <header className="page-header">
                  <div><h1>Uji Editor XLSX (Fortune Sheet)</h1></div>
                  <div className="header-actions"><button className="btn btn-ghost" onClick={closeTrial}>Kembali</button></div>
                </header>
                <div className="docx-trial-card">
                  <div className="docx-trial-error" role="alert" style={{ whiteSpace: 'pre-wrap' }}>
                    <strong>Gagal memuat modul/chunk</strong>
                    <div>Modul: <code>./XlsxTrialPage (lazy) / @fortune-sheet/react, @corbe30/fortune-excel</code></div>
                    <div>Pesan: {error.message}</div>
                    <div style={{ marginTop: 8 }}>
                      <button className="btn btn-ghost" onClick={reset}>Coba lagi</button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          >
            <Suspense fallback={<LoadingScreen />}>
              <XlsxTrialPage onBack={closeTrial} userRole={user.role} onDirtyChange={handleEditorDirtyChange} />
            </Suspense>
          </ErrorBoundary>
        </div>
      )
    }

    return (
      <div className="page">
        <header className="page-header">
          <div>
            <h1>Data Pegawai</h1>
            <p className="subtitle">
              {loading ? 'Memuat…' : `${filtered.length} dari ${records.length} pegawai`}
            </p>
          </div>
          {canEdit && (
            <button className="btn btn-primary" onClick={openCreate}>
              + Tambah Pegawai
            </button>
          )}
        </header>


        {error && (
          <div className="alert alert-error" role="alert">
            <span>{error}</span>
            <button className="btn btn-ghost" onClick={reload}>
              Coba Lagi
            </button>
          </div>
        )}

        <div className="table-card">
          {loading ? (
            <div className="state" role="status">Memuat data pegawai…</div>
          ) : filtered.length === 0 ? (
            <div className="state">
              {query ? 'Tidak ada pegawai yang cocok dengan pencarian.' : 'Belum ada data pegawai.'}
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>Email</th>
                    <th>Unit</th>
                    <th>Jabatan</th>
                    <th>Status</th>
                    {(canEdit || canDelete) && <th className="col-actions">Aksi</th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((record) => (
                    <tr key={record.cr123_employee1id}>
                      <td className="col-name">{record.cr123_fullname || '—'}</td>
                      <td>{record.cr123_emailaddress || '—'}</td>
                      <td>{record.cr123_department || '—'}</td>
                      <td>{record.cr123_jobtitle || '—'}</td>
                      <td>
                        <span className={`badge status-${record.cr123_employmentstatus ?? '0'}`}>
                          {STATUS_LABELS[String(record.cr123_employmentstatus ?? '0')]}
                        </span>
                      </td>
                      {(canEdit || canDelete) && (
                        <td className="col-actions">
                          {canEdit && (
                            <button className="btn btn-ghost" onClick={() => openEdit(record)}>
                              Edit
                            </button>
                          )}
                          {canDelete && (
                            <button
                              className="btn btn-ghost btn-danger"
                              onClick={() => setDeleteTarget(record)}
                            >
                              Hapus
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {canEdit && formOpen && (
          <div className="overlay" role="dialog" aria-modal="true">
            <form className="modal" onSubmit={handleSubmit} noValidate>
              <h2>{editingId ? 'Edit Pegawai' : 'Tambah Pegawai'}</h2>
              {saveError && (
                <div className="alert alert-error" role="alert">{saveError}</div>
              )}

              <label>
                Nama <span className="required">*</span>
                <input
                  type="text"
                  value={form.cr123_fullname}
                  onChange={(event) => setForm({ ...form, cr123_fullname: event.target.value })}
                  placeholder="Nama lengkap"
                />
                {formErrors.cr123_fullname && (
                  <span className="field-error">{formErrors.cr123_fullname}</span>
                )}
              </label>

              <label>
                Email <span className="required">*</span>
                <input
                  type="email"
                  value={form.cr123_emailaddress}
                  onChange={(event) => setForm({ ...form, cr123_emailaddress: event.target.value })}
                  placeholder="nama@perusahaan.com"
                />
                {formErrors.cr123_emailaddress && (
                  <span className="field-error">{formErrors.cr123_emailaddress}</span>
                )}
              </label>

              <label>
                Unit
                <input
                  type="text"
                  value={form.cr123_department}
                  onChange={(event) => setForm({ ...form, cr123_department: event.target.value })}
                  placeholder="Unit / departemen"
                />
              </label>

              <label>
                Jabatan
                <input
                  type="text"
                  value={form.cr123_jobtitle}
                  onChange={(event) => setForm({ ...form, cr123_jobtitle: event.target.value })}
                  placeholder="Jabatan"
                />
              </label>

              <label>
                Status
                <select
                  value={form.cr123_employmentstatus}
                  onChange={(event) =>
                    setForm({ ...form, cr123_employmentstatus: event.target.value })
                  }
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

        {canDelete && deleteTarget && (
          <div className="overlay" role="dialog" aria-modal="true">
            <div className="modal modal-small">
              <h2>Hapus Pegawai</h2>
              <p>
                Yakin ingin menghapus <strong>{deleteTarget.cr123_fullname || 'pegawai ini'}</strong>?
                Tindakan ini tidak dapat dibatalkan.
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
      </div>
    )
  })()

  return (
    <div className="app-shell">
      <AppHeader
        user={user}
        breadcrumbs={BREADCRUMBS[view] ?? BREADCRUMBS.crud}
        searchValue={inEditor ? '' : query}
        onSearchChange={handleHeaderSearch}
        searchPlaceholder={inEditor ? 'Pencarian tidak tersedia di editor' : 'Cari nama, email, unit, atau jabatan…'}
        searchDisabled={inEditor}
      />
      <div className="app-body">
        <AppSidebar sections={sidebarSections} active={activeSidebarKey} onSelect={navigate} />
        <main className="app-main">{content}</main>
      </div>
    </div>
  )
}
