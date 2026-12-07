import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { ErrorBoundary } from '../components/ErrorBoundary'
import type { AuthUser } from '../../domain/auth/authTypes'
import { SPI_PAGES } from '../../application/spi/spiTypes'
import type { SpiRole } from '../../application/spi/spiTypes'
import { spiAccessService } from '../../infrastructure/container'
import { currentUserEmail } from '../../infrastructure/auth/powerAppsUserContext'
import type { Cr123_employee1s } from '../../generated/models/Cr123_employee1sModel'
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
import BerandaPage from './BerandaPage'
import AuditUniversePage from './AuditUniversePage'
import RenstraTahunanPage from './RenstraTahunanPage'
import PenugasanPage from './PenugasanPage'
import SpiAlurPage from './SpiAlurPage'
import PersetujuanPage from './PersetujuanPage'
import TemuanPage from './TemuanPage'
import BerkasAuditPage from './BerkasAuditPage'
import PengaturanProsedurPage from './PengaturanProsedurPage'
import './SpiPages.css'

// Halaman uji kelayakan dimuat terpisah (React.lazy) agar bundel editor
// tidak masuk ke halaman utama. Hanya SuperDoc (Eigenpal dihapus: deprecated).
const SuperDocTrialPage = lazy(() => import('./SuperDocTrialPage'))
const XlsxTrialPage = lazy(() => import('./XlsxTrialPage'))

/**
 * 'office-embed' adalah halaman spike embed SharePoint. Sengaja tidak lagi
 * punya tombol menu, tetapi rute dan komponennya dipertahankan.
 * 'trial-superdoc' / 'trial-xlsx': halaman uji editor (semua role, mode pengembangan);
 *   tombol simpan & riwayat dibatasi tabel Pengaturan Akses Berkas.
 * 'file-access': pengaturan akses berkas (khusus Admin).
 */
type DashboardView =
  | 'accounts'
  | 'annual-plan'
  | 'team'
  | 'admin'
  | 'file-access'
  | 'documents'
  | 'office-embed'
  | 'trial-superdoc'
  | 'trial-xlsx'
  | 'spi-beranda'
  | 'spi-audit-universe'
  | 'spi-renstra'
  | 'spi-penugasan'
  | 'spi-temuan'
  | 'spi-berkas'
  | 'spi-persetujuan'
  | 'spi-alur'
  | 'spi-prosedur'

export default function EmployeeDashboard({ user }: { user: AuthUser }) {
  // Pengecekan peran di klien HANYA mengatur tampilan. Pembatas data
  // sebenarnya adalah security role Dataverse pada environment ini.
  const canManageAccounts = user.role === 'Superuser'
  const canUseDocuments = user.role === 'Superuser' || user.role === 'Auditor Tata Kelola'
  // Halaman uji editor terbuka untuk semua role yang lolos login (mode dev);
  // hak simpan/lihat riwayat ditentukan useFilePermissions (pembatas UI saja).
  const canOpenEditorTrial = import.meta.env.DEV
  // Pengaturan akses berkas: khusus Admin (pembatas UI; keamanan = security role Dataverse).
  const canManageFileAccess = user.role === 'Superuser'
  // Annual Plan: semua role boleh melihat; tambah/edit/hapus khusus Admin (pembatas UI saja).
  const canManageAnnualPlan = user.role === 'Superuser'
  // Tim Audit: semua role boleh melihat; kelola khusus Admin (pembatas UI saja).
  const canManageTeams = user.role === 'Superuser'

  const [view, setView] = useState<DashboardView>('spi-beranda')

  // Hak akses SPI dibaca dari asdp_spi_akses_peran. Peran awal diambil dari
  // email/UPN di asdp_spi_pegawai; pemilih di UI tetap jadi override sesi.
  const [spiReady, setSpiReady] = useState(false)
  const [spiError, setSpiError] = useState<string | null>(null)
  const [spiRole, setSpiRole] = useState<SpiRole | null>(null)
  const [spiRoleName, setSpiRoleName] = useState<string | null>(null)
  const [spiRoleOverride, setSpiRoleOverride] = useState<string | null>(null)

  const terapkanPeran = useCallback((override: string | null) => {
    const resolved = spiAccessService.resolveRole(user, override, currentUserEmail())
    setSpiRole(resolved)
    setSpiRoleName(resolved?.nama ?? null)
  }, [user])

  // Tombol "Muat Ulang Akses" di Beranda memakai jalur ini.
  const muatUlangAkses = useCallback(() => {
    setSpiReady(false)
    setSpiError(null)
    void spiAccessService
      .load(true)
      .then(() => {
        terapkanPeran(spiRoleOverride)
        setSpiReady(true)
      })
      .catch((err: unknown) => {
        setSpiError(err instanceof Error ? err.message : String(err))
        setSpiReady(true)
      })
  }, [spiRoleOverride, terapkanPeran])

  useEffect(() => {
    let active = true
    void spiAccessService.load(true).then(
      () => {
        if (!active) return
        terapkanPeran(spiRoleOverride)
        setSpiReady(true)
      },
      (err: unknown) => {
        if (!active) return
        setSpiError(err instanceof Error ? err.message : String(err))
        setSpiReady(true)
      },
    )
    return () => { active = false }
  }, [spiRoleOverride, terapkanPeran])

  const pilihSpiRole = (nama: string) => {
    setSpiRoleOverride(nama)
    terapkanPeran(nama)
  }

  const spiBisaLihat = (page: (typeof SPI_PAGES)[keyof typeof SPI_PAGES]) =>
    spiAccessService.canView(spiRole, page)
  const spiBisaUbah = (page: (typeof SPI_PAGES)[keyof typeof SPI_PAGES]) =>
    spiAccessService.canEdit(spiRole, page)
  const spiSuperuser = spiRole?.nama === 'Superuser'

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
    setView('spi-beranda')
  }

  const [records, setRecords] = useState<Cr123_employee1s[]>([])
  // Daftar pegawai lama hanya dipakai halaman Data Akun sebagai sumber pilihan.
  const fetchRecords = useCallback(async () => {
    try {
      const result = await Cr123_employee1sService.getAll()
      setRecords(result.data ?? [])
    } catch {
      setRecords([])
    }
  }, [])

  useEffect(() => {
    // ESLint: setState hanya dipanggil di callback setelah await, bukan sinkron
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchRecords()
  }, [fetchRecords])

  const inEditor = view === 'trial-superdoc' || view === 'trial-xlsx'

  // Editor melaporkan status "ada perubahan belum disimpan" agar navigasi
  // lewat sidebar bisa meminta konfirmasi seperti tombol Kembali di editor.
  const editorDirtyRef = useRef(false)
  const handleEditorDirtyChange = useCallback((dirty: boolean) => {
    editorDirtyRef.current = dirty
  }, [])

  /** Id yang langsung dibuka di halaman tujuan (penugasan atau temuan), dari halaman Berkas Audit. */
  const [fokusId, setFokusId] = useState<string | null>(null)

  const navigate = (next: DashboardView, fokus: string | null = null) => {
    if (next === view) {
      setFokusId(fokus)
      return
    }
    if (inEditor && editorDirtyRef.current && !window.confirm('Ada perubahan di editor yang belum disimpan. Yakin ingin pindah halaman?')) return
    editorDirtyRef.current = false
    if (window.location.hash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    }
    setFokusId(fokus)
    setView(next)
  }

  // Menu kiri; item hanya muncul untuk role yang boleh (pembatas UI saja).
  const sidebarSections: SidebarSection<DashboardView>[] = [
    {
      items: [
        ...(canManageAccounts
          ? [{ key: 'accounts' as const, label: 'Data Akun', icon: SidebarIcons.userCog }]
          : []),
      ],
    },
    {
      title: 'SPI',
      items: [
        ...(spiReady && spiBisaLihat(SPI_PAGES.beranda)
          ? [{ key: 'spi-beranda' as const, label: 'Beranda', icon: SidebarIcons.grid }]
          : []),
        ...(spiReady && spiBisaLihat(SPI_PAGES.auditUniverse)
          ? [{ key: 'spi-audit-universe' as const, label: 'Audit Universe', icon: SidebarIcons.grid }]
          : []),
        ...(spiReady && spiBisaLihat(SPI_PAGES.renstra)
          ? [{ key: 'spi-renstra' as const, label: 'Renstra Tahunan', icon: SidebarIcons.calendar }]
          : []),
        ...(spiReady && spiBisaLihat(SPI_PAGES.penugasan)
          ? [{ key: 'spi-penugasan' as const, label: 'Penugasan', icon: SidebarIcons.folder }]
          : []),
        ...(spiReady && spiBisaLihat(SPI_PAGES.temuan)
          ? [{ key: 'spi-temuan' as const, label: 'Temuan & Tindak Lanjut', icon: SidebarIcons.shield }]
          : []),
        ...(spiReady && spiBisaLihat(SPI_PAGES.berkas)
          ? [{ key: 'spi-berkas' as const, label: 'Berkas Audit', icon: SidebarIcons.folder }]
          : []),
        ...(spiReady && spiBisaLihat(SPI_PAGES.persetujuan)
          ? [{ key: 'spi-persetujuan' as const, label: 'Persetujuan', icon: SidebarIcons.shield }]
          : []),
        ...(spiReady && spiSuperuser && spiBisaLihat(SPI_PAGES.alur)
          ? [{ key: 'spi-alur' as const, label: 'Alur Persetujuan', icon: SidebarIcons.shield }]
          : []),
        ...(spiReady && spiSuperuser && spiBisaLihat(SPI_PAGES.prosedur)
          ? [{ key: 'spi-prosedur' as const, label: 'Pengaturan Prosedur', icon: SidebarIcons.shield }]
          : []),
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
  ]
  const activeSidebarKey: DashboardView = view === 'office-embed' ? 'documents' : view

  const content = (() => {
    if (view === 'spi-beranda') {
      return spiBisaLihat(SPI_PAGES.beranda)
        ? (
          <BerandaPage
            peran={spiRole}
            roles={spiAccessService.roles()}
            aksesSiap={spiReady}
            aksesError={spiError}
            bisaUbahPersetujuan={spiBisaUbah(SPI_PAGES.persetujuan)}
            onMuatUlangAkses={muatUlangAkses}
          />
        )
        : <div className="page"><div className="alert alert-error">Peran ini tidak memiliki akses ke Beranda.</div></div>
    }

    if (view === 'spi-audit-universe') {
      return spiBisaLihat(SPI_PAGES.auditUniverse)
        ? <AuditUniversePage canEdit={spiBisaUbah(SPI_PAGES.auditUniverse)} namaPeran={spiRoleName ?? ''} />
        : <div className="page"><div className="alert alert-error">Peran ini tidak memiliki akses ke Audit Universe.</div></div>
    }

    if (view === 'spi-renstra') {
      return spiBisaLihat(SPI_PAGES.renstra)
        ? <RenstraTahunanPage canEdit={spiBisaUbah(SPI_PAGES.renstra)} namaPeran={spiRoleName ?? ''} />
        : <div className="page"><div className="alert alert-error">Peran ini tidak memiliki akses ke Renstra Tahunan.</div></div>
    }

    if (view === 'spi-penugasan') {
      return spiBisaLihat(SPI_PAGES.penugasan)
        ? <PenugasanPage key={fokusId ?? 'daftar'} canEdit={spiBisaUbah(SPI_PAGES.penugasan)} onBukaRenstra={() => navigate('spi-renstra')} awalDetailId={fokusId} />
        : <div className="page"><div className="alert alert-error">Peran ini tidak memiliki akses ke Penugasan.</div></div>
    }

    if (view === 'spi-temuan') {
      return spiBisaLihat(SPI_PAGES.temuan)
        ? <TemuanPage key={fokusId ?? 'daftar'} canEdit={spiBisaUbah(SPI_PAGES.temuan)} onBukaPenugasan={() => navigate('spi-penugasan')} awalDetailId={fokusId} />
        : <div className="page"><div className="alert alert-error">Peran ini tidak memiliki akses ke Temuan &amp; Tindak Lanjut.</div></div>
    }

    if (view === 'spi-berkas') {
      return spiBisaLihat(SPI_PAGES.berkas)
        ? (
          <BerkasAuditPage
            onBukaPenugasan={(id) => navigate('spi-penugasan', id)}
            onBukaTemuan={(id) => navigate('spi-temuan', id)}
          />
        )
        : <div className="page"><div className="alert alert-error">Peran ini tidak memiliki akses ke Berkas Audit.</div></div>
    }

    if (view === 'spi-persetujuan') {
      return spiBisaLihat(SPI_PAGES.persetujuan)
        ? (
          <PersetujuanPage
            peran={spiRole}
            roles={spiAccessService.roles()}
            bisaUbahPersetujuan={spiBisaUbah(SPI_PAGES.persetujuan)}
          />
        )
        : <div className="page"><div className="alert alert-error">Peran ini tidak memiliki akses ke Persetujuan.</div></div>
    }

    if (view === 'spi-prosedur') {
      return spiSuperuser && spiBisaLihat(SPI_PAGES.prosedur)
        ? <PengaturanProsedurPage canEdit={spiBisaUbah(SPI_PAGES.prosedur)} onAksesBerubah={muatUlangAkses} />
        : <div className="page"><div className="alert alert-error">Pengaturan Prosedur hanya tersedia untuk peran Superuser.</div></div>
    }

    if (view === 'spi-alur') {
      return spiSuperuser && spiBisaLihat(SPI_PAGES.alur)
        ? <SpiAlurPage />
        : <div className="page"><div className="alert alert-error">Alur Persetujuan hanya tersedia untuk peran Superuser.</div></div>
    }

    if (view === 'team') {
      return <TeamPage canManage={canManageTeams} />
    }

    if (view === 'annual-plan') {
      return <AnnualPlanPage canManage={canManageAnnualPlan} />
    }

    if (view === 'accounts' && canManageAccounts) {
      return <EmployeeAccountsPage />
    }

    if (view === 'file-access' && canManageFileAccess) {
      return (
        <div className="page">
          <FileAccessSettingsPage onBack={() => setView('spi-beranda')} />
        </div>
      )
    }

    if (view === 'admin' && canManageAccounts) {
      return (
        <div className="page">
          <AdminAccountsPage
            user={user}
            employees={records}
            onBack={() => setView('spi-beranda')}
          />
        </div>
      )
    }

    if (view === 'documents' && canUseDocuments) {
      return (
        <div className="page">
          <DocumentsPage user={user} onBack={() => setView('spi-beranda')} />
        </div>
      )
    }

    // Rute spike lama: tidak terjangkau dari menu, dipertahankan tanpa dihapus.
    if (view === 'office-embed' && canUseDocuments) {
      return (
        <div className="page">
          <OfficeDocumentsPage user={user} onBack={() => setView('spi-beranda')} />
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

    return null
  })()

  return (
    <div className="app-shell">
      <AppHeader
        roleOptions={spiReady ? spiAccessService.roles().map((role) => role.nama) : undefined}
        roleValue={spiRoleName ?? ''}
        onRoleChange={(value) => pilihSpiRole(value)}
      />
      <div className="app-body">
        <AppSidebar sections={sidebarSections} active={activeSidebarKey} onSelect={navigate} />
        <main className="app-main">
          {spiError && (
            <div className="spi-role-bar spi-role-bar--error" role="alert">
              Gagal memuat aturan SPI: {spiError}
            </div>
          )}
          {content}
        </main>
      </div>
    </div>
  )
}
