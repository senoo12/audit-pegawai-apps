import { useCallback, useEffect, useMemo, useState } from 'react'
import { ErrorBoundary } from '../components/ErrorBoundary'
import type { AccountRecord } from '../../application/auth/AccountRepository'
import { buildSimulatedAuthUser } from '../../application/auth/devImpersonation'
import type { AuthUser } from '../../domain/auth/authTypes'
import { SPI_PAGES } from '../../application/spi/spiTypes'
import type { SpiRole } from '../../application/spi/spiTypes'
import { spiAccessService, spiApprovalService } from '../../infrastructure/container'
import {
  currentUserEmail,
  currentUserName,
  setDevUserContextOverride,
} from '../../infrastructure/auth/powerAppsUserContext'
import type { Cr123_employee1s } from '../../generated/models/Cr123_employee1sModel'
import { Cr123_employee1sService } from '../../generated/services/Cr123_employee1sService'
import { AppHeader } from '../components/AppHeader'
import { DevEmployeeSimulator } from '../components/DevEmployeeSimulator'
import { NotificationBell } from '../components/NotificationBell'
import { AppSidebar, SidebarIcons, type SidebarSection } from '../components/AppSidebar'
import AdminAccountsPage from './AdminAccountsPage'
import EmployeeAccountsPage from './EmployeeAccountsPage'
import FileAccessSettingsPage from './FileAccessSettingsPage'
import AnnualPlanPage from './AnnualPlanPage'
import TeamPage from './TeamPage'
import OfficeDocumentsPage from './OfficeDocumentsPage'
import BerandaPage from './BerandaPage'
import AuditUniversePage from './AuditUniversePage'
import RenstraTahunanPage from './RenstraTahunanPage'
import PenugasanPage from './PenugasanPage'
import TimelinePenugasanPage from './TimelinePenugasanPage'
import SpiAlurPage from './SpiAlurPage'
import PersetujuanPage from './PersetujuanPage'
import BerkasAuditPage from './BerkasAuditPage'
import PengaturanProsedurPage from './PengaturanProsedurPage'
import './SpiPages.css'

/**
 * 'office-embed' adalah halaman spike embed SharePoint. Sengaja tidak lagi
 * punya tombol menu, tetapi rute dan komponennya dipertahankan.
 * 'file-access': pengaturan akses berkas (khusus Admin).
 */
type DashboardView =
  | 'accounts'
  | 'annual-plan'
  | 'team'
  | 'admin'
  | 'file-access'
  | 'office-embed'
  | 'spi-beranda'
  | 'spi-audit-universe'
  | 'spi-renstra'
  | 'spi-penugasan'
  | 'spi-timeline-penugasan'
  | 'spi-berkas'
  | 'spi-persetujuan'
  | 'spi-alur'
  | 'spi-prosedur'

export default function EmployeeDashboard({ user }: { user: AuthUser }) {
  // Simulasi pegawai khusus DEV (tidak pernah aktif pada build produksi).
  const [simulasiPegawai, setSimulasiPegawai] = useState<AccountRecord | null>(null)
  const effectiveUser = useMemo(
    () => (import.meta.env.DEV && simulasiPegawai ? buildSimulatedAuthUser(simulasiPegawai, user) : user),
    [simulasiPegawai, user],
  )

  useEffect(() => () => setDevUserContextOverride(null), [])

  // Pengecekan peran di klien HANYA mengatur tampilan. Pembatas data
  // sebenarnya adalah security role Dataverse pada environment ini.
  const canManageAccounts = effectiveUser.role === 'Superuser'
  const canUseDocuments = effectiveUser.role === 'Superuser' || effectiveUser.role === 'Auditor Tata Kelola'
  // Pengaturan akses berkas: khusus Admin (pembatas UI; keamanan = security role Dataverse).
  const canManageFileAccess = effectiveUser.role === 'Superuser'
  // Annual Plan: semua role boleh melihat; tambah/edit/hapus khusus Admin (pembatas UI saja).
  const canManageAnnualPlan = effectiveUser.role === 'Superuser'
  // Tim Audit: semua role boleh melihat; kelola khusus Admin (pembatas UI saja).
  const canManageTeams = effectiveUser.role === 'Superuser'

  const [view, setView] = useState<DashboardView>('spi-beranda')

  // Hak akses SPI dibaca dari asdp_spi_akses_peran dan selalu mengikuti akun
  // login aktif (atau pegawai yang sedang disimulasikan di mode DEV).
  const [spiReady, setSpiReady] = useState(false)
  const [spiError, setSpiError] = useState<string | null>(null)
  const [spiRole, setSpiRole] = useState<SpiRole | null>(null)
  const [spiRoleName, setSpiRoleName] = useState<string | null>(null)

  const terapkanPeranUntuk = useCallback((targetUser: AuthUser) => {
    const resolved = spiAccessService.resolveRole(targetUser, null, currentUserEmail())
    setSpiRole(resolved)
    setSpiRoleName(resolved?.nama ?? null)
    spiApprovalService.setPeranSaatIni(resolved)
    return resolved
  }, [])

  const terapkanPeran = useCallback(() => {
    return terapkanPeranUntuk(effectiveUser)
  }, [effectiveUser, terapkanPeranUntuk])

  const pilihSimulasiPegawai = useCallback((account: AccountRecord | null) => {
    if (!import.meta.env.DEV) return
    setDevUserContextOverride(
      account
        ? {
          email: account.email || null,
          fullName: account.employeeName?.trim() || account.email || null,
        }
        : null,
    )
    const nextUser = account ? buildSimulatedAuthUser(account, user) : user
    setSimulasiPegawai(account)
    const nextRole = spiReady ? terapkanPeranUntuk(nextUser) : null
    const nextIsSuperuser = nextUser.role === 'Superuser' || nextRole?.nama === 'Superuser'
    const nextCanAccounts = spiReady ? spiAccessService.canView(nextRole, SPI_PAGES.dataAkun) : nextIsSuperuser
    const nextCanDocs = nextUser.role === 'Superuser' || nextUser.role === 'Auditor Tata Kelola'
    setView((prev) => {
      if (prev === 'accounts' && !nextCanAccounts) return 'spi-beranda'
      if (!nextIsSuperuser && (prev === 'file-access' || prev === 'admin' || prev === 'spi-prosedur' || prev === 'spi-alur')) {
        return 'spi-beranda'
      }
      if (!nextCanDocs && prev === 'office-embed') {
        return 'spi-beranda'
      }
      return prev
    })
  }, [spiReady, terapkanPeranUntuk, user])

  // Tombol "Muat Ulang Akses" di Beranda memakai jalur ini.
  const muatUlangAkses = useCallback(() => {
    setSpiReady(false)
    setSpiError(null)
    void spiAccessService
      .load(true)
      .then(() => {
        terapkanPeran()
        setSpiReady(true)
      })
      .catch((err: unknown) => {
        setSpiError(err instanceof Error ? err.message : String(err))
        setSpiReady(true)
      })
  }, [terapkanPeran])

  useEffect(() => {
    let active = true
    void spiAccessService.load(true).then(
      () => {
        if (!active) return
        terapkanPeran()
        setSpiReady(true)
      },
      (err: unknown) => {
        if (!active) return
        setSpiError(err instanceof Error ? err.message : String(err))
        setSpiReady(true)
      },
    )
    return () => { active = false }
  }, [terapkanPeran])

  const spiBisaLihat = (page: (typeof SPI_PAGES)[keyof typeof SPI_PAGES]) =>
    spiAccessService.canView(spiRole, page)
  const spiBisaUbah = (page: (typeof SPI_PAGES)[keyof typeof SPI_PAGES]) =>
    spiAccessService.canEdit(spiRole, page)
  const spiSuperuser = spiRole?.nama === 'Superuser'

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

  /** Id penugasan atau persetujuan yang langsung dibuka saat berpindah halaman. */
  const [fokusId, setFokusId] = useState<string | null>(null)
  /** Tab awal pada Detail Penugasan bila dibuka dari Beranda (mis. tab temuan). */
  const [fokusPenugasanTab, setFokusPenugasanTab] = useState<'penugasan' | 'temuan' | null>(null)

  const navigate = (
    next: DashboardView,
    fokus: string | null = null,
    penugasanTab: 'penugasan' | 'temuan' | null = null,
  ) => {
    setFokusPenugasanTab(next === 'spi-penugasan' ? penugasanTab : null)
    if (next === view) {
      setFokusId(fokus)
      return
    }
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
        ...(spiReady && spiBisaLihat(SPI_PAGES.dataAkun)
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
          ? [{ key: 'spi-renstra' as const, label: 'PKAIT (Program Kerja Audit Internal Tahunan)', icon: SidebarIcons.calendar }]
          : []),
        ...(spiReady && spiBisaLihat(SPI_PAGES.penugasan)
          ? [
            { key: 'spi-penugasan' as const, label: 'Penugasan', icon: SidebarIcons.folder },
            { key: 'spi-timeline-penugasan' as const, label: 'Timeline Penugasan', icon: SidebarIcons.calendar },
          ]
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
  ]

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
            pegawaiId={effectiveUser.employeeId ?? null}
            employeeName={effectiveUser.employeeName ?? ''}
            onMuatUlangAkses={muatUlangAkses}
            onBukaPersetujuan={
              spiBisaLihat(SPI_PAGES.persetujuan)
                ? (persetujuanId) => navigate('spi-persetujuan', persetujuanId)
                : undefined
            }
            onBukaPenugasan={
              spiBisaLihat(SPI_PAGES.penugasan)
                ? (penugasanId, tab) => navigate('spi-penugasan', penugasanId, tab ?? 'penugasan')
                : undefined
            }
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
        : <div className="page"><div className="alert alert-error">Peran ini tidak memiliki akses ke PKAIT (Program Kerja Audit Internal Tahunan).</div></div>
    }

    if (view === 'spi-penugasan') {
      return spiBisaLihat(SPI_PAGES.penugasan)
        ? (
          <PenugasanPage
            key={`${fokusId ?? 'daftar'}-${fokusPenugasanTab ?? 'default'}`}
            canEdit={spiBisaUbah(SPI_PAGES.penugasan)}
            namaPeran={spiRoleName ?? ''}
            employeeName={effectiveUser.employeeName ?? ''}
            onBukaRenstra={() => navigate('spi-renstra')}
            awalDetailId={fokusId}
            awalDetailTab={fokusPenugasanTab}
          />
        )
        : <div className="page"><div className="alert alert-error">Peran ini tidak memiliki akses ke Penugasan.</div></div>
    }

    if (view === 'spi-timeline-penugasan') {
      return spiBisaLihat(SPI_PAGES.penugasan)
        ? <TimelinePenugasanPage onBukaPenugasan={(id) => navigate('spi-penugasan', id)} />
        : <div className="page"><div className="alert alert-error">Peran ini tidak memiliki akses ke Timeline Penugasan.</div></div>
    }

    if (view === 'spi-berkas') {
      return spiBisaLihat(SPI_PAGES.berkas)
        ? (
          <BerkasAuditPage
            onBukaPenugasan={(id) => navigate('spi-penugasan', id)}
          />
        )
        : <div className="page"><div className="alert alert-error">Peran ini tidak memiliki akses ke Berkas Audit.</div></div>
    }

    if (view === 'spi-persetujuan') {
      return spiBisaLihat(SPI_PAGES.persetujuan)
        ? (
          <PersetujuanPage
            key={fokusId ?? 'daftar'}
            peran={spiRole}
            roles={spiAccessService.roles()}
            bisaUbahPersetujuan={spiBisaUbah(SPI_PAGES.persetujuan)}
            pegawaiId={effectiveUser.employeeId ?? null}
            employeeName={effectiveUser.employeeName ?? ''}
            awalPersetujuanId={fokusId}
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

    if (view === 'accounts') {
      return spiBisaLihat(SPI_PAGES.dataAkun)
        ? <EmployeeAccountsPage canEdit={spiBisaUbah(SPI_PAGES.dataAkun)} />
        : <div className="page"><div className="alert alert-error">Peran ini tidak memiliki akses ke Data Akun.</div></div>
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
            user={effectiveUser}
            employees={records}
            onBack={() => setView('spi-beranda')}
          />
        </div>
      )
    }

    // Rute spike lama: tidak terjangkau dari menu, dipertahankan tanpa dihapus.
    if (view === 'office-embed' && canUseDocuments) {
      return (
        <div className="page">
          <OfficeDocumentsPage user={effectiveUser} onBack={() => setView('spi-beranda')} />
        </div>
      )
    }

    return null
  })()

  return (
    <div className="app-shell">
      <AppHeader
        notifications={(
          <NotificationBell
            enabled={spiReady}
            userEmployeeId={effectiveUser.employeeId}
            userEmployeeName={effectiveUser.employeeName}
            userEmail={currentUserEmail()}
            userDisplayName={effectiveUser.displayName}
            userFullName={currentUserName()}
            canOpenPenugasan={spiReady && spiBisaLihat(SPI_PAGES.penugasan)}
            onOpenPenugasan={(id) => navigate('spi-penugasan', id)}
          />
        )}
        devTools={import.meta.env.DEV ? (
          <DevEmployeeSimulator
            activeAccount={simulasiPegawai}
            realUserLabel={user.employeeName?.trim() || user.displayName}
            onSelect={pilihSimulasiPegawai}
          />
        ) : undefined}
        activeUserLabel={effectiveUser.employeeName?.trim() || effectiveUser.displayName}
        activeRoleLabel={spiReady ? (spiRoleName ?? 'Tanpa peran') : undefined}
      />
      <div className="app-body">
        <AppSidebar sections={sidebarSections} active={view} onSelect={navigate} />
        <main className="app-main">
          {import.meta.env.DEV && simulasiPegawai && (
            <div className="dev-sim-banner" role="status">
              <span>
                <strong>Mode Simulasi Pegawai (DEV):</strong>{' '}
                {effectiveUser.employeeName || effectiveUser.displayName}
                {simulasiPegawai.jabatanNama ? ` · ${simulasiPegawai.jabatanNama}` : ''}
                {spiRoleName ? ` · Peran aktif: ${spiRoleName}` : ' · Tanpa peran SPI'}
              </span>
              <button
                type="button"
                className="dev-sim-banner__reset"
                onClick={() => pilihSimulasiPegawai(null)}
              >
                Kembali ke akun asli
              </button>
            </div>
          )}
          {spiError && (
            <div className="spi-role-bar spi-role-bar--error" role="alert">
              Gagal memuat aturan SPI: {spiError}
            </div>
          )}
          <ErrorBoundary
            key={view}
            fallback={(err, reset) => (
              <div className="page">
                <div className="alert alert-error" role="alert">
                  <span>Terjadi kesalahan saat menampilkan halaman: {err.message}</span>{' '}
                  <button type="button" className="btn btn-ghost" onClick={reset}>
                    Coba lagi
                  </button>
                </div>
              </div>
            )}
          >
            {content}
          </ErrorBoundary>
        </main>
      </div>
    </div>
  )
}
