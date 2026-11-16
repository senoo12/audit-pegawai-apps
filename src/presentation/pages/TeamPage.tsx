import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  validateTeam,
  type TeamErrors,
  type TeamInput,
  type TeamPerson,
  type TeamView,
} from '../../application/team/TeamService'
import { getInitials } from '../../domain/auth/authTypes'
import { teamService } from '../../infrastructure/container'
import './AnnualPlanPage.css'
import './TeamPage.css'

interface TeamPageProps {
  /**
   * true hanya untuk Admin: tambah/edit/hapus. Pembatas UI saja; batas
   * keamanan sebenarnya adalah security role Dataverse.
   */
  canManage: boolean
}

interface FormState {
  namaTim: string
  ketuaAccountId: string
  status: string
  deskripsi: string
  members: Set<string>
}

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return String(error)
}

const STATUS_CLASS: Record<string, string> = { Aktif: 'is-low', Arsip: 'is-medium', 'Tidak Aktif': 'is-high' }
const MAX_CHIPS = 5

export default function TeamPage({ canManage }: TeamPageProps) {
  const statusOptions = useMemo(() => teamService.statusOptions(), [])
  const statusLabel = (value: number) => statusOptions.find((o) => o.value === value)?.label ?? '—'
  const defaultStatus = statusOptions.find((o) => o.label === 'Aktif')?.value

  const [teams, setTeams] = useState<TeamView[]>([])
  const [people, setPeople] = useState<TeamPerson[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<TeamView | null>(null)
  const [form, setForm] = useState<FormState>({ namaTim: '', ketuaAccountId: '', status: '', deskripsi: '', members: new Set() })
  const [errors, setErrors] = useState<TeamErrors>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [memberQuery, setMemberQuery] = useState('')

  const [deleteTarget, setDeleteTarget] = useState<TeamView | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [showUnassigned, setShowUnassigned] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const result = await teamService.list()
      setTeams(result.teams)
      setPeople(result.people)
    } catch (error) {
      setLoadError(`Gagal memuat tim: ${messageOf(error)}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  // ---------- Ringkasan ----------
  const activeStatus = defaultStatus
  const activeTeams = teams.filter((tm) => tm.status === activeStatus).length
  const assigned = new Set<string>()
  for (const tm of teams) {
    if (tm.ketuaAccountId) assigned.add(tm.ketuaAccountId.toLowerCase())
    for (const m of tm.members) assigned.add(m.accountId.toLowerCase())
  }
  const activePeople = people.filter((p) => p.active)
  const unassignedPeople = activePeople
    .filter((p) => !assigned.has(p.accountId.toLowerCase()))
    .sort((x, y) => x.name.localeCompare(y.name, 'id'))
  const unassigned = unassignedPeople.length

  // ---------- Form ----------
  const openCreate = () => {
    setEditing(null)
    setForm({
      namaTim: '',
      ketuaAccountId: '',
      status: defaultStatus !== undefined ? String(defaultStatus) : '',
      deskripsi: '',
      members: new Set(),
    })
    setErrors({})
    setSaveError(null)
    setMemberQuery('')
    setFormOpen(true)
  }

  const openEdit = (team: TeamView) => {
    setEditing(team)
    setForm({
      namaTim: team.namaTim,
      ketuaAccountId: team.ketuaAccountId,
      status: Number.isFinite(team.status) ? String(team.status) : '',
      deskripsi: team.deskripsi,
      members: new Set(team.members.map((m) => m.accountId.toLowerCase())),
    })
    setErrors({})
    setSaveError(null)
    setMemberQuery('')
    setFormOpen(true)
  }

  /** Orang yang tampil di checklist: akun aktif + anggota lama walau nonaktif. */
  const selectable = useMemo(() => {
    return people
      .filter((p) => p.active || form.members.has(p.accountId.toLowerCase()))
      .sort((x, y) => x.name.localeCompare(y.name, 'id'))
  }, [people, form.members])

  const ketuaKey = form.ketuaAccountId.toLowerCase()
  const visible = selectable.filter((p) => p.name.toLowerCase().includes(memberQuery.trim().toLowerCase()))
  const selectedCount = [...form.members].filter((id) => id !== ketuaKey).length

  const toggleMember = (accountId: string) => {
    const key = accountId.toLowerCase()
    setForm((prev) => {
      const next = new Set(prev.members)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return { ...prev, members: next }
    })
  }

  const selectAllVisible = (checked: boolean) => {
    setForm((prev) => {
      const next = new Set(prev.members)
      for (const p of visible) {
        const key = p.accountId.toLowerCase()
        if (key === ketuaKey) continue
        if (checked) next.add(key)
        else next.delete(key)
      }
      return { ...prev, members: next }
    })
  }

  const toInput = (state: FormState): TeamInput => ({
    namaTim: state.namaTim,
    ketuaAccountId: state.ketuaAccountId,
    status: state.status === '' ? Number.NaN : Number(state.status),
    deskripsi: state.deskripsi,
    // Kembalikan ke ID asli (kapitalisasi dari daftar akun).
    memberAccountIds: people
      .filter((p) => state.members.has(p.accountId.toLowerCase()) && p.accountId.toLowerCase() !== state.ketuaAccountId.toLowerCase())
      .map((p) => p.accountId),
  })

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!canManage) return
    const input = toInput(form)
    const nextErrors = validateTeam(input)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    setSaving(true)
    setSaveError(null)
    try {
      await teamService.save(editing, input, people)
      setFormOpen(false)
      setNotice(editing ? 'Tim berhasil diperbarui.' : 'Tim berhasil dibuat.')
      await load()
    } catch (error) {
      setSaveError(messageOf(error))
      await load() // tim mungkin sudah tersimpan sebagian
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!canManage || !deleteTarget) return
    setDeleting(true)
    try {
      await teamService.remove(deleteTarget)
      setDeleteTarget(null)
      setNotice('Tim berhasil dihapus.')
    } catch (error) {
      setDeleteTarget(null)
      setLoadError(`Gagal menghapus tim: ${messageOf(error)}`)
    } finally {
      setDeleting(false)
      await load()
    }
  }

  const allVisibleChecked =
    visible.filter((p) => p.accountId.toLowerCase() !== ketuaKey).length > 0 &&
    visible.every((p) => p.accountId.toLowerCase() === ketuaKey || form.members.has(p.accountId.toLowerCase()))

  return (
    <div className="page annual-plan team-page">
      <header className="annual-plan__head">
        <div>
          <h1>Tim Audit</h1>
          <p className="subtitle">
            {loading ? 'Memuat…' : `${teams.length} tim · ${assigned.size} orang tergabung`}
            {!canManage && ' · mode lihat saja'}
          </p>
        </div>
        {canManage && (
          <div className="annual-plan__actions">
            <button type="button" className="ap-btn ap-btn--primary" onClick={openCreate} disabled={loading}>
              + Buat tim
            </button>
          </div>
        )}
      </header>

      {notice && (
        <div className="alert annual-plan__notice" role="status">
          <span>{notice}</span>
          <button type="button" className="btn btn-ghost" onClick={() => setNotice(null)}>Tutup</button>
        </div>
      )}

      {loadError && (
        <div className="alert alert-error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn btn-ghost" onClick={() => void load()}>Coba Lagi</button>
        </div>
      )}

      <section className="annual-plan__kpis" aria-label="Ringkasan">
        <div className="ap-card ap-kpi">
          <span className="ap-kpi__label">Total tim</span>
          <strong className="ap-kpi__value is-accent">{teams.length}</strong>
          <span className="ap-kpi__sub">{activeTeams} berstatus aktif</span>
        </div>
        <div className="ap-card ap-kpi">
          <span className="ap-kpi__label">Orang tergabung</span>
          <strong className="ap-kpi__value">{assigned.size}</strong>
          <span className="ap-kpi__sub">ketua + anggota, tanpa duplikat</span>
        </div>
        <div className="ap-card ap-kpi">
          <span className="ap-kpi__label">Rata-rata ukuran tim</span>
          <strong className="ap-kpi__value">
            {teams.length ? (teams.reduce((s, tm) => s + tm.members.length + (tm.ketuaAccountId ? 1 : 0), 0) / teams.length).toLocaleString('id-ID', { maximumFractionDigits: 1 }) : '0'}
          </strong>
          <span className="ap-kpi__sub">orang per tim</span>
        </div>
        <div className="ap-card ap-kpi">
          <span className="ap-kpi__label">Belum punya tim</span>
          <div className="ap-kpi__valuerow">
            <strong className="ap-kpi__value">{unassigned}</strong>
            <button
              type="button"
              className="ap-toggle"
              role="switch"
              aria-checked={showUnassigned}
              aria-controls="team-unassigned-list"
              aria-label={showUnassigned ? 'Sembunyikan daftar orang yang belum punya tim' : 'Lihat daftar orang yang belum punya tim'}
              title={showUnassigned ? 'Sembunyikan daftar' : 'Lihat daftar orang'}
              onClick={() => setShowUnassigned((v) => !v)}
              disabled={unassigned === 0}
            >
              <span className="ap-toggle__track" aria-hidden="true">
                <span className="ap-toggle__thumb" />
              </span>
              <span className="ap-toggle__text">{showUnassigned ? 'Sembunyikan' : 'Lihat'}</span>
            </button>
          </div>
          <span className="ap-kpi__sub">dari {activePeople.length} akun aktif</span>
        </div>
      </section>

      {showUnassigned && (
        <section className="ap-card team-unassigned" id="team-unassigned-list" aria-label="Orang yang belum punya tim">
          <div className="team-unassigned__head">
            <h2 className="ap-card__title">
              Belum punya tim <span className="team-count">{unassigned}</span>
            </h2>
            <button type="button" className="btn btn-ghost" onClick={() => setShowUnassigned(false)}>
              Tutup
            </button>
          </div>
          {unassignedPeople.length === 0 ? (
            <p className="team-unassigned__empty">Semua akun aktif sudah tergabung dalam tim.</p>
          ) : (
            <ul className="team-unassigned__list">
              {unassignedPeople.map((p) => (
                <li key={p.accountId} className="team-unassigned__item">
                  <span className="team-avatar" aria-hidden="true">{getInitials(p.name)}</span>
                  <span className="team-check__name">
                    {p.name}
                    {p.role && <small>{p.role}</small>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="ap-foot team-unassigned__foot">
            Dihitung dari akun aktif yang bukan ketua maupun anggota tim mana pun.
          </p>
        </section>
      )}

      <section className="ap-card" aria-label="Daftar tim">
        <h2 className="ap-card__title">Daftar tim</h2>
        {loading ? (
          <div className="state" role="status">Memuat tim…</div>
        ) : teams.length === 0 ? (
          <div className="state">Belum ada tim.{canManage && ' Klik “+ Buat tim” untuk memulai.'}</div>
        ) : (
          <div className="ap-table-wrap">
            <table className="ap-table">
              <thead>
                <tr>
                  <th>Tim</th>
                  <th>Ketua</th>
                  <th>Anggota</th>
                  <th className="is-num">Jumlah</th>
                  <th>Status</th>
                  {canManage && <th className="is-actions"><span className="sr-only">Aksi</span></th>}
                </tr>
              </thead>
              <tbody>
                {teams.map((team) => {
                  const status = statusLabel(team.status)
                  const extra = team.members.length - MAX_CHIPS
                  return (
                    <tr key={team.id}>
                      <td className="ap-name">
                        {team.namaTim}
                        {team.deskripsi && <span className="ap-dates">{team.deskripsi}</span>}
                      </td>
                      <td>
                        <span className="team-person">
                          <span className="team-avatar is-lead" aria-hidden="true">{getInitials(team.ketuaName)}</span>
                          {team.ketuaName}
                        </span>
                      </td>
                      <td>
                        {team.members.length === 0 ? (
                          <span className="team-muted">Belum ada anggota</span>
                        ) : (
                          <span className="team-chips" title={team.members.map((m) => m.name).join(', ')}>
                            {team.members.slice(0, MAX_CHIPS).map((m) => (
                              <span key={m.linkId} className="team-avatar" aria-label={m.name}>{getInitials(m.name)}</span>
                            ))}
                            {extra > 0 && <span className="team-avatar is-more">+{extra}</span>}
                          </span>
                        )}
                      </td>
                      <td className="is-num">{team.members.length + (team.ketuaAccountId ? 1 : 0)}</td>
                      <td>
                        <span className={`annual-plan__residual ${STATUS_CLASS[status] ?? ''}`}>{status}</span>
                      </td>
                      {canManage && (
                        <td className="is-actions">
                          <button type="button" className="ap-link" onClick={() => openEdit(team)}>Edit</button>
                          <button
                            type="button"
                            className="ap-link is-danger"
                            onClick={() => setDeleteTarget(team)}
                            aria-label={`Hapus ${team.namaTim}`}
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
        )}
        <p className="ap-foot">Ketua dihitung sebagai bagian tim. Arahkan kursor ke inisial untuk melihat nama anggota.</p>
      </section>

      {formOpen && canManage && (
        <div className="overlay" role="dialog" aria-modal="true">
          <form className="modal team-modal" onSubmit={(e) => void handleSubmit(e)} noValidate>
            <h2>{editing ? 'Edit Tim' : 'Buat Tim'}</h2>
            {saveError && <div className="alert alert-error" role="alert">{saveError}</div>}

            <label>
              Nama Tim <span className="required">*</span>
              <input
                type="text"
                value={form.namaTim}
                maxLength={850}
                onChange={(e) => setForm({ ...form, namaTim: e.target.value })}
                placeholder="Mis. Tim IT Audit 1"
              />
              {errors.namaTim && <span className="field-error">{errors.namaTim}</span>}
            </label>

            <div className="annual-plan__row">
              <label>
                Ketua Tim <span className="required">*</span>
                <select
                  value={form.ketuaAccountId}
                  onChange={(e) => {
                    const value = e.target.value
                    setForm((prev) => {
                      // Ketua tidak dicatat dua kali sebagai anggota.
                      const members = new Set(prev.members)
                      members.delete(value.toLowerCase())
                      return { ...prev, ketuaAccountId: value, members }
                    })
                  }}
                >
                  <option value="" disabled>Pilih ketua</option>
                  {selectable
                    .filter((p) => p.active || p.accountId.toLowerCase() === ketuaKey)
                    .map((p) => (
                      <option key={p.accountId} value={p.accountId}>{p.name}</option>
                    ))}
                </select>
                {errors.ketuaAccountId && <span className="field-error">{errors.ketuaAccountId}</span>}
              </label>

              <label>
                Status <span className="required">*</span>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="" disabled>Pilih status</option>
                  {statusOptions.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
                {errors.status && <span className="field-error">{errors.status}</span>}
              </label>
            </div>

            <label>
              Deskripsi
              <input
                type="text"
                value={form.deskripsi}
                maxLength={100}
                onChange={(e) => setForm({ ...form, deskripsi: e.target.value })}
                placeholder="Opsional, maks 100 karakter"
              />
              {errors.deskripsi && <span className="field-error">{errors.deskripsi}</span>}
            </label>

            <fieldset className="team-checklist">
              <legend>
                Anggota Tim <span className="team-count">{selectedCount} dipilih</span>
              </legend>
              <div className="team-checklist__tools">
                <input
                  type="search"
                  value={memberQuery}
                  onChange={(e) => setMemberQuery(e.target.value)}
                  placeholder="Cari nama…"
                  aria-label="Cari anggota"
                />
                <label className="team-checklist__all">
                  <input
                    type="checkbox"
                    checked={allVisibleChecked}
                    onChange={(e) => selectAllVisible(e.target.checked)}
                    disabled={visible.length === 0}
                  />
                  Pilih semua{memberQuery ? ' (hasil cari)' : ''}
                </label>
              </div>
              <ul className="team-checklist__list">
                {visible.length === 0 && <li className="team-muted">Tidak ada akun yang cocok.</li>}
                {visible.map((p) => {
                  const key = p.accountId.toLowerCase()
                  const isKetua = key === ketuaKey
                  const checked = isKetua || form.members.has(key)
                  return (
                    <li key={p.accountId}>
                      <label className={`team-check${checked ? ' is-checked' : ''}${isKetua ? ' is-disabled' : ''}`}>
                        <input type="checkbox" checked={checked} disabled={isKetua} onChange={() => toggleMember(p.accountId)} />
                        <span className="team-avatar" aria-hidden="true">{getInitials(p.name)}</span>
                        <span className="team-check__name">
                          {p.name}
                          <small>
                            {isKetua ? 'Ketua tim' : p.role ?? ''}
                            {!p.active && ' · akun nonaktif'}
                          </small>
                        </span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            </fieldset>

            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setFormOpen(false)} disabled={saving}>
                Batal
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && canManage && (
        <div className="overlay" role="dialog" aria-modal="true">
          <div className="modal">
            <h2>Hapus Tim</h2>
            <p className="modal-sub">
              Yakin ingin menghapus <strong>{deleteTarget.namaTim}</strong> beserta {deleteTarget.members.length} data
              anggotanya? Akun pegawai tidak ikut terhapus.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setDeleteTarget(null)} disabled={deleting}>
                Batal
              </button>
              <button type="button" className="btn btn-danger-solid" onClick={() => void handleDelete()} disabled={deleting}>
                {deleting ? 'Menghapus…' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
