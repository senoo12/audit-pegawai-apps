import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  computeHours,
  computeQuartile,
  validateAnnualPlan,
  type AnnualPlanErrors,
  type AnnualPlanInput,
  type AnnualPlanRecord,
} from '../../application/plan/AnnualPlanService'
import {
  buildAnnualPlanTemplate,
  exportAnnualPlan,
  parseAnnualPlanFile,
  type ImportRow,
} from '../../application/plan/AnnualPlanExcel'
import {
  barPosition,
  hoursByQuarter,
  planYears,
  recordsInYear,
} from '../../application/plan/AnnualPlanSchedule'
import { downloadBlob } from '../../application/documents/WordExportService'
import { annualPlanService, teamService } from '../../infrastructure/container'
import './AnnualPlanPage.css'

interface AnnualPlanPageProps {
  /**
   * true hanya untuk Admin: tombol tambah/edit/hapus. Pembatas UI saja;
   * batas keamanan sebenarnya adalah security role Dataverse.
   */
  canManage: boolean
}

interface FormState {
  namaProyek: string
  residual: string
  type: string
  team: string
  /** Nilai input datetime-local (waktu lokal, tanpa zona). */
  start: string
  end: string
}

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return String(error)
}

/** ISO (UTC) → "YYYY-MM-DDTHH:mm" waktu lokal untuk input datetime-local. */
function isoToLocalInput(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Nilai datetime-local (waktu lokal) → ISO UTC; kosong jika tidak valid. */
function localInputToIso(value: string): string {
  if (!value) return ''
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '' : d.toISOString()
}

function formatDateTime(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
}

function todayStamp(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

type ImportState =
  | { state: 'closed' }
  | { state: 'reading'; fileName: string }
  | { state: 'preview'; fileName: string; rows: ImportRow[] }
  | { state: 'importing'; fileName: string; rows: ImportRow[]; done: number; total: number }
  | { state: 'done'; fileName: string; succeeded: number; failed: { rowNumber: number; message: string }[] }
  | { state: 'error'; fileName: string; message: string }

const RESIDUAL_CLASS: Record<string, string> = { High: 'is-high', Medium: 'is-medium', Low: 'is-low' }

export default function AnnualPlanPage({ canManage }: AnnualPlanPageProps) {
  const residualOptions = useMemo(() => annualPlanService.residualOptions(), [])
  const typeOptions = useMemo(() => annualPlanService.typeOptions(), [])
  const labelOf = (options: { value: number; label: string }[], value: number) =>
    options.find((o) => o.value === value)?.label ?? '—'

  const emptyForm = useCallback(
    (): FormState => ({
      namaProyek: '',
      residual: '',
      // Type saat ini hanya punya satu opsi; pilih otomatis.
      type: typeOptions.length === 1 ? String(typeOptions[0].value) : '',
      team: '',
      start: '',
      end: '',
    }),
    [typeOptions],
  )

  const [records, setRecords] = useState<AnnualPlanRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [errors, setErrors] = useState<AnnualPlanErrors>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const [deleteTarget, setDeleteTarget] = useState<AnnualPlanRecord | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const [exporting, setExporting] = useState<'data' | 'template' | null>(null)
  const [importState, setImportState] = useState<ImportState>({ state: 'closed' })
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [selectedYear, setSelectedYear] = useState<number | null>(null)

  // Daftar tim (menu Tim Audit) untuk dropdown Team. Gagal memuat tim tidak
  // menghalangi tampilan Annual Plan; hanya form yang tidak bisa memilih tim.
  const [teamNames, setTeamNames] = useState<{ name: string; active: boolean }[]>([])
  const [teamError, setTeamError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    setTeamError(null)
    const [plan, teams] = await Promise.allSettled([annualPlanService.list(), teamService.listTeamNames()])
    if (plan.status === 'fulfilled') setRecords(plan.value)
    else setLoadError(`Gagal memuat Annual Plan: ${messageOf(plan.reason)}`)
    if (teams.status === 'fulfilled') setTeamNames(teams.value)
    else setTeamError(`Gagal memuat daftar tim: ${messageOf(teams.reason)}`)
    setLoading(false)
  }, [])

  /** Hanya tim berstatus Aktif yang bisa dipilih untuk engagement baru. */
  const activeTeamNames = teamNames.filter((t) => t.active).map((t) => t.name)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const toInput = (state: FormState): AnnualPlanInput => ({
    namaProyek: state.namaProyek,
    residual: state.residual === '' ? Number.NaN : Number(state.residual),
    type: state.type === '' ? Number.NaN : Number(state.type),
    team: state.team,
    startDate: localInputToIso(state.start),
    endDate: localInputToIso(state.end),
  })

  // Pratinjau otomatis Hours & Quartile di form.
  const startIso = localInputToIso(form.start)
  const endIso = localInputToIso(form.end)
  const previewHours = startIso && endIso ? computeHours(startIso, endIso) : null
  const previewQuartile = startIso && endIso ? computeQuartile(startIso, endIso) : null

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm())
    setErrors({})
    setSaveError(null)
    setFormOpen(true)
  }

  const openEdit = (record: AnnualPlanRecord) => {
    setEditingId(record.id)
    setForm({
      namaProyek: record.namaProyek,
      residual: Number.isFinite(record.residual) ? String(record.residual) : '',
      type: Number.isFinite(record.type) ? String(record.type) : '',
      team: record.team,
      start: isoToLocalInput(record.startDate),
      end: isoToLocalInput(record.endDate),
    })
    setErrors({})
    setSaveError(null)
    setFormOpen(true)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!canManage) return
    const input = toInput(form)
    const nextErrors = validateAnnualPlan(input)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSaving(true)
    setSaveError(null)
    try {
      await annualPlanService.save(editingId, input)
      setFormOpen(false)
      setNotice(editingId ? 'Proyek berhasil diperbarui.' : 'Proyek berhasil ditambahkan.')
      await load()
    } catch (error) {
      setSaveError(`Gagal menyimpan: ${messageOf(error)}`)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!canManage || !deleteTarget) return
    setDeleting(true)
    try {
      await annualPlanService.remove(deleteTarget.id)
      setDeleteTarget(null)
      setNotice('Proyek berhasil dihapus.')
      await load()
    } catch (error) {
      setDeleteTarget(null)
      setLoadError(`Gagal menghapus: ${messageOf(error)}`)
    } finally {
      setDeleting(false)
    }
  }

  const handleExport = async () => {
    setExporting('data')
    try {
      const blob = await exportAnnualPlan(records, residualOptions, typeOptions)
      downloadBlob(blob, `annual-plan_${todayStamp()}.xlsx`)
    } catch (error) {
      setLoadError(`Gagal export: ${messageOf(error)}`)
    } finally {
      setExporting(null)
    }
  }

  const handleTemplate = async () => {
    setExporting('template')
    try {
      downloadBlob(await buildAnnualPlanTemplate(residualOptions, typeOptions, activeTeamNames), 'template-annual-plan.xlsx')
    } catch (error) {
      setLoadError(`Gagal membuat template: ${messageOf(error)}`)
    } finally {
      setExporting(null)
    }
  }

  const handleFileChosen = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = '' // agar file yang sama bisa dipilih ulang
    if (!file || !canManage) return
    setImportState({ state: 'reading', fileName: file.name })
    try {
      const rows = await parseAnnualPlanFile(file, residualOptions, typeOptions, teamNames.map((t) => t.name))
      setImportState({ state: 'preview', fileName: file.name, rows })
    } catch (error) {
      setImportState({ state: 'error', fileName: file.name, message: messageOf(error) })
    }
  }

  const handleImportConfirm = async () => {
    if (importState.state !== 'preview' || !canManage) return
    const { fileName, rows } = importState
    const valid = rows.filter((r) => r.errors.length === 0)
    setImportState({ state: 'importing', fileName, rows, done: 0, total: valid.length })
    const result = await annualPlanService.importMany(valid, (done, total) =>
      setImportState({ state: 'importing', fileName, rows, done, total }),
    )
    setImportState({ state: 'done', fileName, ...result })
    await load()
  }

  const closeImport = () => {
    if (importState.state === 'importing') return
    setImportState({ state: 'closed' })
  }

  // ---------- Ringkasan & jadwal (dihitung dari data, tanpa angka karangan) ----------
  const years = planYears(records)
  const currentYear = new Date().getFullYear()
  const activeYear = selectedYear ?? (years.includes(currentYear) ? currentYear : years[years.length - 1] ?? currentYear)
  const yearRecords = recordsInYear(records, activeYear)
  const plannedHours = yearRecords.reduce((sum, r) => sum + (Number.isFinite(r.hours) ? r.hours : 0), 0)
  const highValue = residualOptions.find((o) => o.label === 'High')?.value
  const highCount = yearRecords.filter((r) => r.residual === highValue).length
  const avgHours = yearRecords.length ? Math.round(plannedHours / yearRecords.length) : 0
  const quarterHours = hoursByQuarter(yearRecords, activeYear)
  const maxQuarter = Math.max(...quarterHours, 1)
  const fmt = (n: number) => n.toLocaleString('id-ID')

  return (
    <div className="page annual-plan">
      <header className="annual-plan__head">
        <div>
          <h1>Annual Plan {activeYear}</h1>
          <p className="subtitle">
            {loading ? 'Memuat…' : `${yearRecords.length} engagement direncanakan`}
            {!canManage && ' · mode lihat saja'}
          </p>
        </div>
        <div className="annual-plan__actions">
          {years.length > 1 && (
            <select
              className="annual-plan__year"
              value={activeYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              aria-label="Tahun rencana"
            >
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          )}
          <button
            type="button"
            className="ap-btn"
            onClick={() => void handleExport()}
            disabled={loading || records.length === 0 || exporting !== null}
          >
            {exporting === 'data' ? 'Mengekspor…' : 'Export plan'}
          </button>
          {canManage && (
            <>
              <button type="button" className="ap-btn" onClick={() => void handleTemplate()} disabled={exporting !== null}>
                {exporting === 'template' ? 'Membuat…' : 'Unduh template'}
              </button>
              <button
                type="button"
                className="ap-btn"
                onClick={() => fileInputRef.current?.click()}
                disabled={importState.state !== 'closed'}
              >
                Import plan
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                hidden
                onChange={(e) => void handleFileChosen(e)}
              />
              <button type="button" className="ap-btn ap-btn--primary" onClick={openCreate}>
                + Tambah engagement
              </button>
            </>
          )}
        </div>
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
          <span className="ap-kpi__label">Planned hours</span>
          <strong className="ap-kpi__value is-accent">{fmt(plannedHours)}</strong>
          <span className="ap-kpi__sub">{yearRecords.length} engagements</span>
        </div>
        <div className="ap-card ap-kpi">
          <span className="ap-kpi__label">High residual</span>
          <strong className="ap-kpi__value">{highCount} of {yearRecords.length}</strong>
          <span className="ap-kpi__sub">engagement berisiko tinggi</span>
        </div>
        <div className="ap-card ap-kpi">
          <span className="ap-kpi__label">Rata-rata per engagement</span>
          <strong className="ap-kpi__value">{fmt(avgHours)}</strong>
          <span className="ap-kpi__sub">jam</span>
        </div>
        <div className="ap-card ap-kpi">
          <span className="ap-kpi__label">Triwulan terpadat</span>
          <strong className="ap-kpi__value">
            {plannedHours ? `Q${quarterHours.indexOf(Math.max(...quarterHours)) + 1}` : '—'}
          </strong>
          <span className="ap-kpi__sub">
            {plannedHours ? `${fmt(Math.max(...quarterHours))} h direncanakan` : 'belum ada jadwal'}
          </span>
        </div>
      </section>

      <div className="annual-plan__grid">
        <section className="ap-card ap-schedule" aria-label="Planned engagements & schedule">
          <h2 className="ap-card__title">Planned engagements &amp; schedule</h2>
          {loading ? (
            <div className="state" role="status">Memuat Annual Plan…</div>
          ) : yearRecords.length === 0 ? (
            <div className="state">Belum ada engagement di {activeYear}.</div>
          ) : (
            <div className="ap-table-wrap">
              <table className="ap-table">
                <thead>
                  <tr>
                    <th>Engagement</th>
                    <th>Residual</th>
                    <th>Type</th>
                    <th>Team</th>
                    <th className="is-num">Hours</th>
                    <th className="ap-timeline-head" colSpan={1}>
                      <div className="ap-quarters"><span>Q1</span><span>Q2</span><span>Q3</span><span>Q4</span></div>
                    </th>
                    {canManage && <th className="is-actions"><span className="sr-only">Aksi</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {yearRecords.map((record) => {
                    const residual = labelOf(residualOptions, record.residual)
                    const bar = barPosition(record, activeYear)
                    return (
                      <tr key={record.id}>
                        <td className="ap-name">
                          {record.namaProyek || '—'}
                          <span className="ap-dates">
                            {formatDateTime(record.startDate)} – {formatDateTime(record.endDate)} · {record.quartile || '—'}
                          </span>
                        </td>
                        <td>
                          <span className={`annual-plan__residual ${RESIDUAL_CLASS[residual] ?? ''}`}>{residual}</span>
                        </td>
                        <td>{labelOf(typeOptions, record.type)}</td>
                        <td>{record.team || '—'}</td>
                        <td className="is-num">{Number.isFinite(record.hours) ? fmt(record.hours) : '—'}</td>
                        <td className="ap-timeline">
                          <div className="ap-track">
                            {bar && (
                              <div
                                className={`ap-bar${bar.clippedStart ? ' is-clip-start' : ''}${bar.clippedEnd ? ' is-clip-end' : ''}`}
                                style={{ left: `${bar.left}%`, width: `${bar.width}%` }}
                                title={`${formatDateTime(record.startDate)} – ${formatDateTime(record.endDate)}`}
                              />
                            )}
                          </div>
                        </td>
                        {canManage && (
                          <td className="is-actions">
                            <button type="button" className="ap-link" onClick={() => openEdit(record)}>Edit</button>
                            <button
                              type="button"
                              className="ap-link is-danger"
                              onClick={() => setDeleteTarget(record)}
                              aria-label={`Hapus ${record.namaProyek}`}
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
          <p className="ap-foot">
            {yearRecords.length} engagement · {fmt(plannedHours)} h · Bar menunjukkan rentang Start–End Date dalam {activeYear}
            ; tepi bergaris = berlanjut dari/ke tahun lain.
          </p>
        </section>

        <aside className="ap-card ap-capacity" aria-label="Hours by quarter">
          <h2 className="ap-card__title">Hours by quarter</h2>
          {quarterHours.map((h, i) => {
            const share = plannedHours ? Math.round((h / plannedHours) * 100) : 0
            return (
              <div className="ap-cap" key={i}>
                <div className="ap-cap__row">
                  <span><strong>Q{i + 1}</strong> · {fmt(h)} h</span>
                  <span className="ap-cap__pct">{share}%</span>
                </div>
                <div className="ap-cap__track">
                  <div className={`ap-cap__fill${h === maxQuarter && h > 0 ? ' is-peak' : ''}`} style={{ width: `${(h / maxQuarter) * 100}%` }} />
                </div>
              </div>
            )
          })}
          <p className="ap-cap__note">
            Jam engagement yang melintasi beberapa triwulan dibagi menurut porsi waktunya. Persentase = bagian dari total
            jam {activeYear}. Kapasitas auditor belum tersedia, jadi beban terhadap kapasitas belum dihitung.
          </p>
        </aside>
      </div>

      {formOpen && canManage && (
        <div className="overlay" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={(e) => void handleSubmit(e)} noValidate>
            <h2>{editingId ? 'Edit Proyek' : 'Tambah Proyek'}</h2>
            {saveError && <div className="alert alert-error" role="alert">{saveError}</div>}

            <label>
              Nama Proyek <span className="required">*</span>
              <input
                type="text"
                value={form.namaProyek}
                maxLength={850}
                onChange={(e) => setForm({ ...form, namaProyek: e.target.value })}
                placeholder="Nama proyek audit"
              />
              {errors.namaProyek && <span className="field-error">{errors.namaProyek}</span>}
            </label>

            <div className="annual-plan__row">
              <label>
                Residual <span className="required">*</span>
                <select value={form.residual} onChange={(e) => setForm({ ...form, residual: e.target.value })}>
                  <option value="" disabled>Pilih residual</option>
                  {residualOptions.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
                {errors.residual && <span className="field-error">{errors.residual}</span>}
              </label>

              <label>
                Type <span className="required">*</span>
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                  <option value="" disabled>Pilih type</option>
                  {typeOptions.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
                {errors.type && <span className="field-error">{errors.type}</span>}
              </label>
            </div>

            <label>
              Team <span className="required">*</span>
              <select value={form.team} onChange={(e) => setForm({ ...form, team: e.target.value })}>
                <option value="" disabled>
                  {activeTeamNames.length ? 'Pilih tim' : 'Belum ada tim aktif'}
                </option>
                {activeTeamNames.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
                {/* Nilai lama yang tim-nya sudah tidak aktif/terhapus tetap terlihat saat edit. */}
                {form.team && !activeTeamNames.includes(form.team) && (
                  <option value={form.team}>{form.team} (tidak aktif / tidak terdaftar)</option>
                )}
              </select>
              {teamError && <span className="field-error">{teamError}</span>}
              {!teamError && activeTeamNames.length === 0 && (
                <span className="field-error">Buat tim berstatus Aktif dulu di menu Tim Audit.</span>
              )}
              {errors.team && <span className="field-error">{errors.team}</span>}
            </label>

            <div className="annual-plan__row">
              <label>
                Start Date <span className="required">*</span>
                <input type="datetime-local" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} />
                {errors.startDate && <span className="field-error">{errors.startDate}</span>}
              </label>

              <label>
                End Date <span className="required">*</span>
                <input
                  type="datetime-local"
                  value={form.end}
                  min={form.start || undefined}
                  onChange={(e) => setForm({ ...form, end: e.target.value })}
                />
                {errors.endDate && <span className="field-error">{errors.endDate}</span>}
              </label>
            </div>

            <div className="annual-plan__computed" aria-live="polite">
              <div>
                <span>Hours (otomatis)</span>
                <strong>{previewHours === null ? '—' : `${previewHours.toLocaleString('id-ID')} jam`}</strong>
              </div>
              <div>
                <span>Quartile (otomatis)</span>
                <strong>{previewQuartile ?? '—'}</strong>
              </div>
            </div>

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

      {importState.state !== 'closed' && canManage && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Import Annual Plan">
          <div className="modal annual-plan__import">
            <h2>Import Annual Plan</h2>
            <p className="modal-sub">Berkas: <strong>{importState.fileName}</strong></p>

            {importState.state === 'reading' && <div className="state" role="status">Membaca berkas…</div>}

            {importState.state === 'error' && (
              <div className="alert alert-error" role="alert">{importState.message}</div>
            )}

            {(importState.state === 'preview' || importState.state === 'importing') && (() => {
              const rows = importState.rows
              const validCount = rows.filter((r) => r.errors.length === 0).length
              return (
                <>
                  <p className="annual-plan__import-summary">
                    {rows.length} baris dibaca · <span className="is-ok">{validCount} valid</span>
                    {rows.length - validCount > 0 && (
                      <> · <span className="is-bad">{rows.length - validCount} bermasalah (dilewati)</span></>
                    )}
                    . Semua baris valid ditambahkan sebagai proyek baru; Hours & Quartile dihitung otomatis.
                  </p>
                  <div className="table-wrap annual-plan__import-table">
                    <table>
                      <thead>
                        <tr>
                          <th>Baris</th>
                          <th>Nama Proyek</th>
                          <th>Residual</th>
                          <th>Type</th>
                          <th>Team</th>
                          <th>Start</th>
                          <th>End</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.rowNumber} className={r.errors.length ? 'is-bad' : undefined}>
                            <td>{r.rowNumber}</td>
                            <td>{r.display.namaProyek || '—'}</td>
                            <td>{r.display.residual || '—'}</td>
                            <td>{r.display.type || '—'}</td>
                            <td>{r.display.team || '—'}</td>
                            <td>{r.input.startDate ? formatDateTime(r.input.startDate) : r.display.start || '—'}</td>
                            <td>{r.input.endDate ? formatDateTime(r.input.endDate) : r.display.end || '—'}</td>
                            <td>
                              {r.errors.length === 0 ? (
                                <span className="is-ok">✓ Valid</span>
                              ) : (
                                <ul className="annual-plan__errors">
                                  {r.errors.map((e) => <li key={e}>{e}</li>)}
                                </ul>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {importState.state === 'importing' && (
                    <div className="state" role="status">Mengimpor {importState.done} / {importState.total}…</div>
                  )}
                  <div className="modal-actions">
                    <button type="button" className="btn btn-ghost" onClick={closeImport} disabled={importState.state === 'importing'}>
                      Batal
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => void handleImportConfirm()}
                      disabled={validCount === 0 || importState.state === 'importing'}
                    >
                      {importState.state === 'importing' ? 'Mengimpor…' : `Import ${validCount} baris valid`}
                    </button>
                  </div>
                </>
              )
            })()}

            {importState.state === 'done' && (
              <>
                <div className={`alert ${importState.failed.length ? 'alert-error' : 'annual-plan__notice'}`} role="status">
                  {importState.succeeded} proyek berhasil diimpor
                  {importState.failed.length > 0 && `, ${importState.failed.length} gagal`}.
                </div>
                {importState.failed.length > 0 && (
                  <ul className="annual-plan__errors">
                    {importState.failed.map((f) => <li key={f.rowNumber}>Baris {f.rowNumber}: {f.message}</li>)}
                  </ul>
                )}
              </>
            )}

            {(importState.state === 'error' || importState.state === 'done') && (
              <div className="modal-actions">
                <button type="button" className="btn btn-primary" onClick={closeImport}>Tutup</button>
              </div>
            )}
          </div>
        </div>
      )}

      {deleteTarget && canManage && (
        <div className="overlay" role="dialog" aria-modal="true">
          <div className="modal">
            <h2>Hapus Proyek</h2>
            <p className="modal-sub">
              Yakin ingin menghapus <strong>{deleteTarget.namaProyek}</strong> dari Annual Plan? Tindakan ini tidak bisa dibatalkan.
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
