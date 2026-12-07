import { useCallback, useEffect, useMemo, useState } from 'react'
import { Asdp_spi_temuansasdp_spi_status as STATUS_TEMUAN } from '../../generated/models/Asdp_spi_temuansModel'
import { formatTanggalIndonesia, hariIniJakarta, potongTanggal } from '../../application/spi/berandaCalculator'
import type { PenugasanRecord, TemuanBaruEdit, TemuanRecord } from '../../application/spi/spiTypes'
import { spiDataService } from '../../infrastructure/container'
import './RenstraTahunanPage.css'
import './AuditUniversePage.css'
import './PenugasanPage.css'
import './PenugasanDetail.css'
import './TemuanPage.css'

interface TemuanPageProps {
  canEdit: boolean
  /** Membuka halaman Penugasan (tautan "Buka penugasan"). */
  onBukaPenugasan?: () => void
  /** Langsung membuka detail temuan ini (mis. dari halaman Berkas Audit). */
  awalDetailId?: string | null
}

const STATUS_OPEN = 10
const STATUS_PROSES = 20
const STATUS_VERIFIKASI = 30
const STATUS_CLOSED = 40

const RISIKO: Record<number, { label: string; cls: string }> = {
  10: { label: 'Tinggi', cls: 'pd-pill--merah' },
  20: { label: 'Sedang', cls: 'pd-pill--kuning' },
  30: { label: 'Rendah', cls: 'pd-pill--hijau' },
}

const STATUS_CLS: Record<number, string> = {
  10: 'pd-pill--abu',
  20: 'pd-pill--biru',
  30: 'pd-pill--kuning',
  40: 'pd-pill--hijau',
}

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : String(error)
}

function kodeBerikut(temuan: TemuanRecord[], penugasanId: string): string {
  const terakhir = temuan.filter((t) => t.penugasanId === penugasanId).map((t) => t.kode).sort().pop() ?? ''
  const cocok = /^(.*?)(\d+)$/.exec(terakhir)
  if (!cocok) return 'T-01'
  return `${cocok[1]}${String(Number(cocok[2]) + 1).padStart(cocok[2].length, '0')}`
}

interface FormBaru {
  penugasanId: string
  edit: TemuanBaruEdit
}

export default function TemuanPage({ canEdit, onBukaPenugasan, awalDetailId = null }: TemuanPageProps) {
  const [temuan, setTemuan] = useState<TemuanRecord[]>([])
  const [penugasan, setPenugasan] = useState<PenugasanRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [filterPenugasan, setFilterPenugasan] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [filterRisiko, setFilterRisiko] = useState('')
  const [detailId, setDetailId] = useState<string | null>(awalDetailId)
  const [catatan, setCatatan] = useState('')
  const [formBaru, setFormBaru] = useState<FormBaru | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const hariIni = useMemo(() => hariIniJakarta(), [])

  const muat = useCallback(async () => {
    const [listTemuan, listPenugasan] = await Promise.all([spiDataService.listTemuan(), spiDataService.listPenugasan()])
    setTemuan(listTemuan)
    setPenugasan(listPenugasan)
  }, [])

  useEffect(() => {
    let active = true
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void muat()
      .catch((err: unknown) => {
        if (active) setError(`Gagal memuat Temuan: ${messageOf(err)}`)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [muat])

  const run = async (action: () => Promise<void>): Promise<boolean> => {
    setBusy(true)
    setError(null)
    try {
      await action()
      await muat()
      return true
    } catch (err) {
      setError(messageOf(err))
      return false
    } finally {
      setBusy(false)
    }
  }

  const lewatTarget = (item: TemuanRecord) =>
    !!potongTanggal(item.target) && potongTanggal(item.target) < hariIni && item.status !== STATUS_CLOSED

  const hitung = {
    open: temuan.filter((t) => t.status === STATUS_OPEN).length,
    proses: temuan.filter((t) => t.status === STATUS_PROSES).length,
    verifikasi: temuan.filter((t) => t.status === STATUS_VERIFIKASI).length,
    closed: temuan.filter((t) => t.status === STATUS_CLOSED).length,
    lewat: temuan.filter(lewatTarget).length,
  }

  const tampil = useMemo(() => {
    const q = query.trim().toLowerCase()
    return temuan.filter(
      (t) =>
        (!q || [t.kode, t.judul, t.picAuditee].some((v) => v.toLowerCase().includes(q))) &&
        (!filterPenugasan || t.penugasanId === filterPenugasan) &&
        (!filterStatus || String(t.status) === filterStatus) &&
        (!filterRisiko || String(t.tingkatRisiko) === filterRisiko),
    )
  }, [temuan, query, filterPenugasan, filterStatus, filterRisiko])

  const detail = temuan.find((t) => t.id === detailId) ?? null

  const bukaBaru = () => {
    setFormError(null)
    const awal = penugasan[0]
    setFormBaru({
      penugasanId: awal?.id ?? '',
      edit: {
        kode: awal ? kodeBerikut(temuan, awal.id) : 'T-01',
        judul: '', kondisi: '', kriteria: '', rekomendasi: '',
        picAuditee: awal?.picAuditee ?? '', target: '', tingkatRisiko: 20,
      },
    })
  }

  const ubahPenugasanForm = (penugasanId: string) => {
    if (!formBaru) return
    const p = penugasan.find((x) => x.id === penugasanId)
    setFormBaru({
      penugasanId,
      edit: { ...formBaru.edit, kode: kodeBerikut(temuan, penugasanId), picAuditee: formBaru.edit.picAuditee || p?.picAuditee || '' },
    })
  }

  const simpanBaru = async () => {
    if (!formBaru) return
    const e = formBaru.edit
    const edit = { ...e, kode: e.kode.trim(), judul: e.judul.trim(), kondisi: e.kondisi.trim(), kriteria: e.kriteria.trim(), rekomendasi: e.rekomendasi.trim(), picAuditee: e.picAuditee.trim() }
    if (!formBaru.penugasanId) return setFormError('Pilih penugasan.')
    if (!edit.kode || !edit.judul) return setFormError('Kode dan judul temuan wajib diisi.')
    if (!edit.kondisi || !edit.kriteria || !edit.rekomendasi) return setFormError('Kondisi, kriteria, dan rekomendasi wajib diisi.')
    if (!edit.picAuditee) return setFormError('PIC auditee wajib diisi.')
    if (!edit.target) return setFormError('Target penyelesaian wajib diisi.')
    if (temuan.some((t) => t.penugasanId === formBaru.penugasanId && t.kode.toLowerCase() === edit.kode.toLowerCase())) {
      return setFormError(`Kode ${edit.kode} sudah dipakai temuan lain di penugasan ini.`)
    }
    if (await run(() => spiDataService.createTemuan(formBaru.penugasanId, edit))) setFormBaru(null)
  }

  const bukaDetail = (id: string) => {
    setFormError(null)
    setCatatan('')
    setDetailId(id)
  }

  const catatTindakLanjut = async (item: TemuanRecord) => {
    const teks = catatan.trim()
    if (!teks) return setFormError('Isi catatan tindak lanjut terlebih dulu.')
    const ok = await run(async () => {
      await spiDataService.createTindakLanjut(item.id, teks, hariIni)
      // Tindak lanjut pertama menandai temuan mulai ditangani.
      if (item.status === STATUS_OPEN) await spiDataService.updateTemuanStatus(item.id, STATUS_PROSES, null)
    })
    if (ok) {
      setCatatan('')
      setFormError(null)
    }
  }

  const ubahStatus = (item: TemuanRecord, status: number) => {
    setFormError(null)
    if (status === STATUS_VERIFIKASI && item.tindakLanjut.length === 0) {
      setFormError('Catat minimal satu tindak lanjut sebelum diajukan verifikasi.')
      return
    }
    void run(() => spiDataService.updateTemuanStatus(item.id, status, status === STATUS_CLOSED ? hariIni : null))
  }

  return (
    <div className="renstra-page">
      <header className="renstra-head">
        <h1>Temuan &amp; Tindak Lanjut</h1>
        <p>Temuan dari penugasan, rekomendasi, dan bukti tindak lanjut auditee sampai diverifikasi dan ditutup.</p>
      </header>

      {error && <div className="renstra-alert" role="alert">{error}</div>}

      <div className="pd-tiles tm-tiles">
        <div className="renstra-tile"><span>Open</span><strong>{hitung.open}</strong></div>
        <div className="renstra-tile"><span>Dalam proses</span><strong>{hitung.proses}</strong></div>
        <div className="renstra-tile"><span>Menunggu verifikasi</span><strong>{hitung.verifikasi}</strong></div>
        <div className="renstra-tile"><span>Closed</span><strong>{hitung.closed}</strong></div>
        <div className="renstra-tile tm-lewat"><span>Lewat target</span><strong>{hitung.lewat}</strong></div>
      </div>

      <div className="au-toolbar">
        <input type="search" className="au-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari kode, judul, atau PIC" aria-label="Cari temuan" />
        <select className="pn-select" value={filterPenugasan} onChange={(e) => setFilterPenugasan(e.target.value)} aria-label="Filter penugasan">
          <option value="">Semua penugasan</option>
          {penugasan.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
        </select>
        <select className="pn-select" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} aria-label="Filter status">
          <option value="">Semua status</option>
          {Object.entries(STATUS_TEMUAN).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select className="pn-select" value={filterRisiko} onChange={(e) => setFilterRisiko(e.target.value)} aria-label="Filter risiko">
          <option value="">Semua risiko</option>
          {Object.entries(RISIKO).map(([v, r]) => <option key={v} value={v}>{r.label}</option>)}
        </select>
        {canEdit && (
          <div className="au-toolbar__actions">
            <button type="button" className="renstra-new" disabled={busy || penugasan.length === 0} onClick={bukaBaru}>Catat temuan</button>
          </div>
        )}
      </div>

      <section className="renstra-table renstra-table--detail">
        <table>
          <thead>
            <tr><th>Temuan</th><th>Penugasan</th><th>Risiko</th><th>PIC auditee</th><th>Target</th><th>Status</th><th>Tindak lanjut</th><th>Aksi</th></tr>
          </thead>
          <tbody>
            {tampil.map((item) => {
              const risiko = RISIKO[item.tingkatRisiko]
              return (
                <tr key={item.id}>
                  <td className="pd-rincian"><strong>{item.kode}</strong> {item.judul}</td>
                  <td className="renstra-muted">{item.penugasanNama}</td>
                  <td>{risiko ? <span className={`pd-pill ${risiko.cls}`}>{risiko.label}</span> : '-'}</td>
                  <td className="renstra-muted">{item.picAuditee}</td>
                  <td>
                    <div className="pd-tgl">{formatTanggalIndonesia(item.target)}</div>
                    {lewatTarget(item) && <span className="pd-pill pd-pill--merah">Lewat target</span>}
                  </td>
                  <td><span className={`pd-pill ${STATUS_CLS[item.status] ?? 'pd-pill--abu'}`}>{STATUS_TEMUAN[item.status as keyof typeof STATUS_TEMUAN] ?? '—'}</span></td>
                  <td className="pd-tgl">{item.tindakLanjut.length} catatan</td>
                  <td><button type="button" className="renstra-btn" onClick={() => bukaDetail(item.id)}>Detail</button></td>
                </tr>
              )
            })}
            {tampil.length === 0 && (
              <tr><td colSpan={8} className="renstra-empty">{loading ? 'Memuat…' : 'Tidak ada temuan.'}</td></tr>
            )}
          </tbody>
        </table>
      </section>

      {detail && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Detail temuan">
          <div className="modal au-modal pd-modal po-modal tm-modal">
            <div className="po-head">
              <div>
                <div className="renstra-muted">Temuan {detail.kode} · {detail.penugasanNama}</div>
                <h2>{detail.judul}</h2>
              </div>
              <button type="button" className="renstra-btn renstra-btn--lg" onClick={() => setDetailId(null)} disabled={busy}>Tutup</button>
            </div>

            <div className="au-field--full tm-pills">
              <span className={`pd-pill ${STATUS_CLS[detail.status] ?? 'pd-pill--abu'}`}>{STATUS_TEMUAN[detail.status as keyof typeof STATUS_TEMUAN] ?? '—'}</span>
              {RISIKO[detail.tingkatRisiko] && <span className={`pd-pill ${RISIKO[detail.tingkatRisiko].cls}`}>Risiko {RISIKO[detail.tingkatRisiko].label.toLowerCase()}</span>}
              {lewatTarget(detail) && <span className="pd-pill pd-pill--merah">Lewat target</span>}
            </div>

            <div className="au-field--full tm-info">
              <div><span>PIC auditee</span><strong>{detail.picAuditee || '-'}</strong></div>
              <div><span>Target</span><strong>{formatTanggalIndonesia(detail.target)}</strong></div>
              <div><span>Ditutup</span><strong>{detail.tanggalClosed ? formatTanggalIndonesia(detail.tanggalClosed) : '-'}</strong></div>
              <div><span>Penugasan</span>{onBukaPenugasan ? <button type="button" className="pd-link tm-buka" onClick={onBukaPenugasan}>Buka penugasan</button> : <strong>{detail.penugasanNama}</strong>}</div>
            </div>

            <section className="au-field--full tm-bagian"><h3>Kondisi</h3><p>{detail.kondisi || '-'}</p></section>
            <section className="au-field--full tm-bagian"><h3>Kriteria</h3><p>{detail.kriteria || '-'}</p></section>
            <section className="au-field--full tm-bagian"><h3>Rekomendasi</h3><p>{detail.rekomendasi || '-'}</p></section>

            <section className="au-field--full tm-bagian">
              <h3>Riwayat tindak lanjut ({detail.tindakLanjut.length})</h3>
              {detail.tindakLanjut.length === 0 && <p className="renstra-muted">Belum ada catatan tindak lanjut.</p>}
              <div className="tm-riwayat">
                {detail.tindakLanjut.map((t) => (
                  <div key={t.id} className="tm-riwayat__item">
                    <div className="renstra-muted">{formatTanggalIndonesia(t.tanggal)}</div>
                    <p>{t.catatan}</p>
                    {(t.berkas ?? []).map((b) => (
                      <div key={b.id} className="po-berkas">
                        <span>{b.nama}</span>
                        <button type="button" className="renstra-btn" disabled title="Membuka isi berkas belum tersedia">Lihat</button>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </section>

            {canEdit && detail.status !== STATUS_CLOSED && (
              <section className="au-field--full tm-bagian">
                <h3>Catat tindak lanjut baru</h3>
                <textarea className="po-area" rows={3} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Apa yang sudah dilakukan auditee?" aria-label="Catatan tindak lanjut" />
                <div className="tm-unggah renstra-muted">Unggah bukti tindak lanjut belum tersedia di halaman ini.</div>
              </section>
            )}

            {formError && <span className="au-error au-field--full" role="alert">{formError}</span>}

            {canEdit && detail.status !== STATUS_CLOSED && (
              <div className="au-modal__actions tm-aksi">
                {detail.status === STATUS_VERIFIKASI && (
                  <button type="button" className="renstra-btn renstra-btn--lg renstra-btn--danger" disabled={busy} onClick={() => ubahStatus(detail, STATUS_PROSES)}>Kembalikan ke auditee</button>
                )}
                {detail.status === STATUS_PROSES && (
                  <button type="button" className="renstra-btn renstra-btn--lg" disabled={busy} onClick={() => ubahStatus(detail, STATUS_VERIFIKASI)}>Ajukan verifikasi</button>
                )}
                {detail.status === STATUS_VERIFIKASI && (
                  <button type="button" className="renstra-btn renstra-btn--lg" disabled={busy} onClick={() => ubahStatus(detail, STATUS_CLOSED)}>Verifikasi &amp; tutup temuan</button>
                )}
                <button type="button" className="renstra-new" disabled={busy || !catatan.trim()} onClick={() => void catatTindakLanjut(detail)}>
                  {busy ? 'Menyimpan…' : 'Catat tindak lanjut'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {formBaru && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Catat temuan">
          <div className="modal au-modal pd-modal">
            <div className="au-modal__head"><h2>Catat temuan</h2><button type="button" className="renstra-btn renstra-btn--lg" onClick={() => setFormBaru(null)} disabled={busy}>Tutup</button></div>
            <label className="au-field au-field--full">Penugasan
              <select value={formBaru.penugasanId} onChange={(e) => ubahPenugasanForm(e.target.value)}>
                {penugasan.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
              </select>
            </label>
            <label className="au-field">Kode<input value={formBaru.edit.kode} onChange={(e) => setFormBaru({ ...formBaru, edit: { ...formBaru.edit, kode: e.target.value } })} /></label>
            <label className="au-field">Tingkat risiko
              <select value={formBaru.edit.tingkatRisiko} onChange={(e) => setFormBaru({ ...formBaru, edit: { ...formBaru.edit, tingkatRisiko: Number(e.target.value) } })}>
                <option value={10}>Tinggi</option><option value={20}>Sedang</option><option value={30}>Rendah</option>
              </select>
            </label>
            <label className="au-field au-field--full">Judul<input value={formBaru.edit.judul} onChange={(e) => setFormBaru({ ...formBaru, edit: { ...formBaru.edit, judul: e.target.value } })} /></label>
            <label className="au-field au-field--full">Kondisi<input value={formBaru.edit.kondisi} onChange={(e) => setFormBaru({ ...formBaru, edit: { ...formBaru.edit, kondisi: e.target.value } })} /></label>
            <label className="au-field au-field--full">Kriteria<input value={formBaru.edit.kriteria} onChange={(e) => setFormBaru({ ...formBaru, edit: { ...formBaru.edit, kriteria: e.target.value } })} /></label>
            <label className="au-field au-field--full">Rekomendasi<input value={formBaru.edit.rekomendasi} onChange={(e) => setFormBaru({ ...formBaru, edit: { ...formBaru.edit, rekomendasi: e.target.value } })} /></label>
            <label className="au-field">PIC auditee<input value={formBaru.edit.picAuditee} onChange={(e) => setFormBaru({ ...formBaru, edit: { ...formBaru.edit, picAuditee: e.target.value } })} /></label>
            <label className="au-field">Target penyelesaian<input type="date" value={formBaru.edit.target} onChange={(e) => setFormBaru({ ...formBaru, edit: { ...formBaru.edit, target: e.target.value } })} /></label>
            {formError && <span className="au-error au-field--full" role="alert">{formError}</span>}
            <div className="au-modal__actions"><button type="button" className="renstra-btn renstra-btn--lg" onClick={() => setFormBaru(null)} disabled={busy}>Batal</button><button type="button" className="renstra-new" onClick={() => void simpanBaru()} disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button></div>
          </div>
        </div>
      )}
    </div>
  )
}
