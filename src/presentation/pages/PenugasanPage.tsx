import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Asdp_spi_penugasansasdp_spi_jenis as JENIS_PENUGASAN,
  Asdp_spi_penugasansasdp_spi_status_persetujuan as STATUS_PERSETUJUAN,
} from '../../generated/models/Asdp_spi_penugasansModel'
import {
  formatTanggalIndonesia,
  hariIniJakarta,
  statusPenugasan,
} from '../../application/spi/berandaCalculator'
import { WARNA_STATUS, type BerandaData, type StatusInfo } from '../../application/spi/berandaTypes'
import { buildFaseItems } from '../../application/spi/spiApprovalBlocks'
import { SPI_JENIS_DOKUMEN } from '../../application/spi/SpiApprovalService'
import {
  SPI_KUNCI_UMUM,
  type AuditUniverseRecord,
  type PegawaiOption,
  type PenugasanEdit,
  type PenugasanRecord,
  type PeranTimOption,
  type PersetujuanRingkas,
  type RenstraItemRecord,
  type RenstraRecord,
  type SpiApprovalStep,
} from '../../application/spi/spiTypes'
import { berandaService, spiApprovalService, spiDataService } from '../../infrastructure/container'
import PenugasanDetail from './PenugasanDetail'
import './SpiPages.css'
import './RenstraTahunanPage.css'
import './AuditUniversePage.css'
import './PenugasanPage.css'
import './PenugasanDetail.css'

interface PenugasanPageProps {
  canEdit: boolean
  /** Membuka halaman Renstra Tahunan (tautan "Lihat Renstra" di detail). */
  onBukaRenstra?: () => void
  /** Langsung membuka detail penugasan ini (mis. dari halaman Berkas Audit). */
  awalDetailId?: string | null
}

const STATUS_PROSES = 20
const STATUS_DISETUJUI = 30
const STATUS_DITOLAK = 40
const STATUS_RENSTRA_DISETUJUI = 30

const FASE_WARNA = [
  { bg: '#1f4f98', border: '#4d94ff' },
  { bg: '#74059a', border: '#c14dff' },
  { bg: '#007a74', border: '#14e0d4' },
  { bg: '#c8441c', border: '#ff8a3d' },
  { bg: '#b0002a', border: '#ff3d5f' },
  { bg: '#7a6f18', border: '#ffd84d' },
]

const JENIS_BADGE: Record<number, string> = {
  10: 'pn-jenis--assurance',
  20: 'pn-jenis--advisory',
  30: 'pn-jenis--investigatif',
}

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : String(error)
}

function Badge({ status }: { status: StatusInfo }) {
  const warna = WARNA_STATUS[status.tone]
  return (
    <span className="beranda-badge" style={{ background: warna.background, color: warna.color }}>
      {status.label}
    </span>
  )
}

function tanggalInput(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : ''
}

interface AnggotaForm {
  pegawaiId: string
  peranTimId: string
}

interface FormState {
  id: string | null
  jenis: number
  nama: string
  pic: string
  itemRenstraId: string
  auditee: string
  mulai: string
  selesai: string
  anggota: AnggotaForm[]
}

interface FormErrors {
  nama?: string
  auditee?: string
  mulai?: string
  selesai?: string
  anggota?: string
}

export default function PenugasanPage({ canEdit, onBukaRenstra, awalDetailId = null }: PenugasanPageProps) {
  const [records, setRecords] = useState<PenugasanRecord[]>([])
  const [persetujuan, setPersetujuan] = useState<PersetujuanRingkas[]>([])
  const [beranda, setBeranda] = useState<BerandaData | null>(null)
  const [pegawai, setPegawai] = useState<PegawaiOption[]>([])
  const [peranTim, setPeranTim] = useState<PeranTimOption[]>([])
  const [renstra, setRenstra] = useState<RenstraRecord[]>([])
  const [renstraItems, setRenstraItems] = useState<RenstraItemRecord[]>([])
  const [universe, setUniverse] = useState<AuditUniverseRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [filterJenis, setFilterJenis] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [diagramJenis, setDiagramJenis] = useState(10)
  const [detailId, setDetailId] = useState<string | null>(awalDetailId)
  const [form, setForm] = useState<FormState | null>(null)
  const [formErrors, setFormErrors] = useState<FormErrors>({})
  const [, setFlowVersion] = useState(0)
  const hariIni = useMemo(() => hariIniJakarta(), [])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [list, setuju, berandaData, listPegawai, listPeran, listRenstra, listItems, listAu] = await Promise.all([
        spiDataService.listPenugasan(),
        spiDataService.listPersetujuan(),
        berandaService.load(),
        spiDataService.listPegawaiOptions(),
        spiDataService.listPeranTimOptions(),
        spiDataService.listRenstra(),
        spiDataService.listRenstraItems(),
        spiDataService.listAuditUniverse(),
      ])
      setRecords(list)
      setPersetujuan(setuju)
      setBeranda(berandaData)
      setPegawai(listPegawai)
      setPeranTim(listPeran)
      setRenstra(listRenstra)
      setRenstraItems(listItems)
      setUniverse(listAu)
    } catch (err) {
      setError(`Gagal memuat Penugasan: ${messageOf(err)}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
    void spiApprovalService
      .loadAll()
      .then(() => setFlowVersion((v) => v + 1))
      .catch(() => undefined)
  }, [load])

  const umumPenugasan = spiApprovalService.stepsInScope({
    jenisDokumen: SPI_JENIS_DOKUMEN.penugasan,
    jenisPenugasan: null,
    kunciBlok: SPI_KUNCI_UMUM,
  })
  const umumOutput = spiApprovalService.stepsInScope({
    jenisDokumen: SPI_JENIS_DOKUMEN.outputLangkah,
    jenisPenugasan: null,
    kunciBlok: SPI_KUNCI_UMUM,
  })

  /** Alur Penugasan untuk satu jenis: aturan khusus jenis bila ada, kalau tidak yang umum. */
  const alurPenugasan = (jenis: number): SpiApprovalStep[] => {
    const khusus = spiApprovalService.stepsInScope({
      jenisDokumen: SPI_JENIS_DOKUMEN.penugasan,
      jenisPenugasan: jenis,
      kunciBlok: SPI_KUNCI_UMUM,
    })
    return khusus.length > 0 ? khusus : umumPenugasan
  }

  // ---- statistik per penugasan ----
  const stat = useMemo(() => {
    const map = new Map<string, { status: StatusInfo; progres: number; langkah: number; temuan: number; terbuka: number }>()
    if (!beranda) return map
    for (const item of beranda.penugasan) {
      const total = item.langkah.length
      const selesai = item.langkah.filter((l) => l.realisasiSelesai).length
      const temuan = beranda.temuan.filter((t) => t.penugasanId === item.id)
      map.set(item.id, {
        status: statusPenugasan(item, hariIni),
        progres: total === 0 ? 0 : Math.round((selesai / total) * 100),
        langkah: total,
        temuan: temuan.length,
        terbuka: temuan.filter((t) => t.status !== 40).length,
      })
    }
    return map
  }, [beranda, hariIni])

  const statusOf = (item: PenugasanRecord): StatusInfo =>
    stat.get(item.id)?.status ?? {
      kind: 'belumDisetujui',
      label: STATUS_PERSETUJUAN[item.statusPersetujuan as keyof typeof STATUS_PERSETUJUAN] ?? '—',
      tone: 'abu',
    }

  const statusOptions = useMemo(() => [...new Set(records.map((item) => statusOf(item).label))].sort(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [records, stat])

  const tampil = useMemo(() => {
    const q = query.trim().toLowerCase()
    return records.filter(
      (item) =>
        (!q || item.nama.toLowerCase().includes(q) || item.auditee.toLowerCase().includes(q)) &&
        (!filterJenis || String(item.jenis) === filterJenis) &&
        (!filterStatus || statusOf(item).label === filterStatus),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, query, filterJenis, filterStatus, stat])

  // ---- diagram prosedur (dari templat + Alur Persetujuan) ----
  const diagram = useMemo(() => {
    const fases = spiApprovalService.templateFor(diagramJenis)
    const grup = buildFaseItems(fases)
    const kunciRoles = (kunci: string): string[] => {
      const khusus = spiApprovalService.stepsInScope({
        jenisDokumen: SPI_JENIS_DOKUMEN.outputLangkah,
        jenisPenugasan: diagramJenis,
        kunciBlok: kunci,
      })
      return (khusus.length > 0 ? khusus : umumOutput).map((step) => step.peranPenyetuju)
    }
    const boxes = grup.map(({ fase, items }) => {
      const blocks = items.filter((item) => item.type === 'block')
      const bebas = items.filter((item) => item.type === 'free').length
      const jumlahLangkah = items.reduce((sum, item) => sum + (item.type === 'free' ? 1 : item.block.langkahs.length), 0)
      const roles = [
        ...new Set(blocks.flatMap((item) => (item.type === 'block' ? kunciRoles(item.block.key) : []))),
      ]
      return { id: fase.id, nama: fase.nama, jumlahLangkah, pengajuan: blocks.length, bebas, roles }
    })
    const laporan = fases.flatMap(({ langkahs }) => langkahs).find((l) => l.laporanAkhir)
    return { boxes, laporan: laporan?.kode ?? '' }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diagramJenis, loading, records.length])

  // ---- rantai persetujuan di baris tabel ----
  const rantai = (item: PenugasanRecord) => {
    const flow = alurPenugasan(item.jenis)
    const pengajuan = persetujuan.find((p) => p.penugasanId === item.id)
    const status = item.statusPersetujuan
    const labels = ['Draf', 'Diajukan', ...flow.map((step) => step.peranPenyetuju), 'Disetujui']
    let selesai = 0
    if (status === STATUS_PROSES) selesai = 2 + Math.max(0, (pengajuan?.tahapSaatIni ?? 1) - 1)
    else if (status === STATUS_DISETUJUI) selesai = labels.length
    else if (status === STATUS_DITOLAK) selesai = 2
    return labels.map((label, index) => ({ label, done: index < selesai }))
  }

  // ---- form ----
  const peranDefault = (nama: string) => peranTim.find((p) => p.nama === nama)?.id ?? peranTim[0]?.id ?? ''

  const itemTersedia = (editingId: string | null, currentItemId: string) => {
    const tahunById = new Map(renstra.filter((r) => r.status === STATUS_RENSTRA_DISETUJUI).map((r) => [r.id, r.tahun]))
    const terpakai = new Set(
      records.filter((r) => r.id !== editingId && r.itemRenstraId).map((r) => r.itemRenstraId as string),
    )
    return renstraItems
      .filter((item) => tahunById.has(item.renstraId) && (!terpakai.has(item.id) || item.id === currentItemId))
      .map((item) => ({ item, tahun: tahunById.get(item.renstraId) as number }))
  }

  const bukaBaru = () => {
    setFormErrors({})
    setForm({
      id: null,
      jenis: 10,
      nama: '',
      pic: '',
      itemRenstraId: '',
      auditee: '',
      mulai: '',
      selesai: '',
      anggota: ['Ketua Tim Audit', 'Tim Audit', 'Inspektur Operasional Audit'].map((nama) => ({
        pegawaiId: '',
        peranTimId: peranDefault(nama),
      })),
    })
  }

  const bukaUbah = (item: PenugasanRecord) => {
    setFormErrors({})
    setForm({
      id: item.id,
      jenis: item.jenis,
      nama: item.nama,
      pic: item.picAuditee,
      itemRenstraId: item.itemRenstraId ?? '',
      auditee: item.auditee,
      mulai: tanggalInput(item.mulai),
      selesai: tanggalInput(item.rencanaSelesai),
      anggota: item.anggota.map((a) => ({ pegawaiId: a.pegawaiId, peranTimId: a.peranTimId })),
    })
  }

  const pilihRelasi = (itemId: string) => {
    if (!form) return
    const item = renstraItems.find((i) => i.id === itemId)
    if (!item) {
      setForm({ ...form, itemRenstraId: '' })
      return
    }
    const unit = universe.find((au) => au.id === item.auditUniverseId)?.unitFungsi ?? ''
    setForm({
      ...form,
      itemRenstraId: itemId,
      jenis: item.jenisPenugasan,
      nama: form.nama.trim() ? form.nama : item.judul,
      auditee: form.auditee.trim() ? form.auditee : unit,
    })
  }

  const validasi = (state: FormState): FormErrors => {
    const errors: FormErrors = {}
    if (!state.nama.trim()) errors.nama = 'Nama penugasan wajib diisi.'
    if (!state.auditee.trim()) errors.auditee = 'Unit atau fungsi yang diaudit wajib diisi.'
    if (!state.mulai) errors.mulai = 'Tanggal mulai wajib diisi.'
    if (!state.selesai) errors.selesai = 'Rencana selesai wajib diisi.'
    else if (state.mulai && state.selesai < state.mulai) errors.selesai = 'Rencana selesai tidak boleh sebelum tanggal mulai.'
    if (state.anggota.length === 0) errors.anggota = 'Tambahkan minimal satu anggota tim.'
    else if (state.anggota.some((a) => !a.pegawaiId || !a.peranTimId)) errors.anggota = 'Pilih pegawai dan peran untuk setiap anggota.'
    else {
      const kunci = state.anggota.map((a) => `${a.pegawaiId}|${a.peranTimId}`)
      if (new Set(kunci).size !== kunci.length) errors.anggota = 'Ada anggota dengan pegawai dan peran yang sama.'
    }
    return errors
  }

  const run = async (action: () => Promise<void>): Promise<boolean> => {
    setBusy(true)
    setError(null)
    try {
      await action()
      await load()
      return true
    } catch (err) {
      setError(messageOf(err))
      return false
    } finally {
      setBusy(false)
    }
  }

  const simpan = async () => {
    if (!form || !canEdit) return
    const errors = validasi(form)
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return
    const edit: PenugasanEdit = {
      jenis: form.jenis,
      nama: form.nama.trim(),
      auditee: form.auditee.trim(),
      picAuditee: form.pic.trim(),
      mulai: form.mulai,
      rencanaSelesai: form.selesai,
      itemRenstraId: form.itemRenstraId || null,
      anggota: form.anggota.map((a) => ({
        pegawaiId: a.pegawaiId,
        peranTimId: a.peranTimId,
        pegawaiNama: pegawai.find((p) => p.id === a.pegawaiId)?.nama ?? '',
      })),
    }
    const ok = await run(async () => {
      if (form.id) {
        const lama = records.find((r) => r.id === form.id)
        await spiDataService.updatePenugasan(form.id, edit, lama?.anggota ?? [])
      } else {
        await spiDataService.createPenugasan(edit, { fases: spiApprovalService.templateFor(form.jenis) })
      }
    })
    if (ok) setForm(null)
  }

  const hapus = (item: PenugasanRecord, setelah?: () => void) => {
    if (!canEdit) return
    const s = stat.get(item.id)
    const rincian = s ? ` Ikut terhapus: ${s.langkah} langkah.` : ''
    const peringatan = s && s.temuan > 0 ? ` Penugasan ini punya ${s.temuan} temuan.` : ''
    if (!window.confirm(`Hapus penugasan "${item.nama}"?${rincian}${peringatan}`)) return
    void run(() => spiDataService.deletePenugasan(item.id)).then((ok) => {
      if (ok) setelah?.()
    })
  }

  const detail = records.find((item) => item.id === detailId) ?? null

  const relasiOpsi = form ? itemTersedia(form.id, form.itemRenstraId) : []
  const jenisTerkunci = !!form && (!!form.id || !!form.itemRenstraId)
  const formModal = form && (

        <div className="overlay" role="dialog" aria-modal="true" aria-label={form.id ? 'Ubah penugasan' : 'Penugasan baru'}>
          <div className="modal au-modal pn-modal">
            <div className="au-modal__head">
              <h2>{form.id ? 'Ubah penugasan' : 'Penugasan baru'}</h2>
              <button type="button" className="renstra-btn renstra-btn--lg" onClick={() => setForm(null)} disabled={busy}>Tutup</button>
            </div>
            <label className="au-field">Jenis penugasan
              <select value={form.jenis} disabled={jenisTerkunci} onChange={(e) => setForm({ ...form, jenis: Number(e.target.value) })}>
                {Object.entries(JENIS_PENUGASAN).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="au-field">PIC dari auditee
              <input value={form.pic} onChange={(e) => setForm({ ...form, pic: e.target.value })} />
            </label>
            <label className="au-field au-field--full">Nama penugasan
              <input value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} aria-invalid={!!formErrors.nama} />
              {formErrors.nama && <span className="au-error" role="alert">{formErrors.nama}</span>}
            </label>
            <label className="au-field au-field--full">Relasi ke Renstra Tahunan (opsional)
              <select value={form.itemRenstraId} onChange={(e) => pilihRelasi(e.target.value)}>
                <option value="">Tanpa relasi ke Renstra</option>
                {relasiOpsi.map(({ item, tahun }) => (
                  <option key={item.id} value={item.id}>{item.judul} ({tahun})</option>
                ))}
              </select>
              <small className="renstra-muted">
                Hanya rencana dari Renstra yang sudah disetujui dan belum punya penugasan. Kosongkan untuk penugasan di luar Renstra.
              </small>
            </label>
            <label className="au-field au-field--full">Unit atau fungsi yang diaudit (auditee)
              <input value={form.auditee} onChange={(e) => setForm({ ...form, auditee: e.target.value })} aria-invalid={!!formErrors.auditee} />
              {formErrors.auditee && <span className="au-error" role="alert">{formErrors.auditee}</span>}
            </label>
            <label className="au-field">Mulai (penerbitan SPRINT)
              <input type="date" value={form.mulai} onChange={(e) => setForm({ ...form, mulai: e.target.value })} aria-invalid={!!formErrors.mulai} />
              {formErrors.mulai && <span className="au-error" role="alert">{formErrors.mulai}</span>}
            </label>
            <label className="au-field">Rencana selesai (laporan akhir)
              <input type="date" value={form.selesai} onChange={(e) => setForm({ ...form, selesai: e.target.value })} aria-invalid={!!formErrors.selesai} />
              {formErrors.selesai && <span className="au-error" role="alert">{formErrors.selesai}</span>}
            </label>

            <div className="pn-tim">
              <div className="pn-tim__head">
                <strong>Tim penugasan</strong>
                <button
                  type="button"
                  className="renstra-btn"
                  onClick={() => setForm({ ...form, anggota: [...form.anggota, { pegawaiId: '', peranTimId: peranDefault('Tim Audit') }] })}
                >
                  Tambah anggota
                </button>
              </div>
              {form.anggota.map((anggota, index) => (
                <div className="pn-tim__row" key={index}>
                  <select
                    value={anggota.pegawaiId}
                    aria-label={`Pegawai anggota ${index + 1}`}
                    onChange={(e) => {
                      const next = [...form.anggota]
                      next[index] = { ...anggota, pegawaiId: e.target.value }
                      setForm({ ...form, anggota: next })
                    }}
                  >
                    <option value="">Pilih pegawai</option>
                    {pegawai.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
                  </select>
                  <select
                    value={anggota.peranTimId}
                    aria-label={`Peran anggota ${index + 1}`}
                    onChange={(e) => {
                      const next = [...form.anggota]
                      next[index] = { ...anggota, peranTimId: e.target.value }
                      setForm({ ...form, anggota: next })
                    }}
                  >
                    {peranTim.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
                  </select>
                  <button
                    type="button"
                    className="renstra-btn renstra-btn--danger"
                    onClick={() => setForm({ ...form, anggota: form.anggota.filter((_, i) => i !== index) })}
                  >
                    Hapus
                  </button>
                </div>
              ))}
              {formErrors.anggota && <span className="au-error" role="alert">{formErrors.anggota}</span>}
              {!form.id && (
                <small className="renstra-muted">Langkah kerja dibuat otomatis dari templat jenis penugasan dan dapat diubah setelahnya.</small>
              )}
            </div>

            <div className="au-modal__actions">
              <button type="button" className="renstra-btn renstra-btn--lg" onClick={() => setForm(null)} disabled={busy}>Batal</button>
              <button type="button" className="renstra-new" onClick={() => void simpan()} disabled={busy}>
                {busy ? 'Menyimpan…' : form.id ? 'Simpan perubahan' : 'Buat penugasan'}
              </button>
            </div>
          </div>
        </div>
  )

  // ================= DETAIL =================
  if (detail) {
    const tahunById = new Map(renstra.map((r) => [r.id, r.tahun]))
    const itemRenstra = renstraItems.find((i) => i.id === detail.itemRenstraId)
    return (
      <>
        <PenugasanDetail
          key={detail.id}
          penugasan={detail}
          pengajuan={persetujuan.find((p) => p.penugasanId === detail.id) ?? null}
          flow={alurPenugasan(detail.jenis)}
          statusInfo={stat.get(detail.id)?.status ?? null}
          tahunRenstra={itemRenstra ? (tahunById.get(itemRenstra.renstraId) ?? null) : null}
          pegawai={pegawai}
          canEdit={canEdit}
          hariIni={hariIni}
          onBack={() => setDetailId(null)}
          onUbah={() => bukaUbah(detail)}
          onHapus={() => hapus(detail, () => setDetailId(null))}
          onBukaRenstra={onBukaRenstra}
          onChanged={load}
        />
        {formModal}
      </>
    )
  }

  // ================= DAFTAR =================

  return (
    <div className="renstra-page">
      <header className="renstra-head">
        <h1>Penugasan</h1>
        <p>Kelola penugasan, langkah kerja, lampiran, dan output dari tiap langkah.</p>
      </header>

      {error && <div className="renstra-alert" role="alert">{error}</div>}

      <section className="renstra-proc">
        <h2>Prosedur penugasan</h2>
        <p>
          Alur dari Renstra sampai laporan akhir. Penugasan baru berstatus Draf dan baru aktif setelah disetujui. Fase,
          langkah, kelompok, dan penyetuju mengikuti templat di Pengaturan Prosedur dan Alur Persetujuan, sehingga ikut
          berubah bila prosedur diubah.
        </p>
        <select
          className="pn-select pn-select--diagram"
          value={diagramJenis}
          onChange={(event) => setDiagramJenis(Number(event.target.value))}
          aria-label="Jenis penugasan untuk diagram"
        >
          {Object.entries(JENIS_PENUGASAN).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <div className="renstra-flow pn-flow">
          <div className="renstra-step renstra-step--ok pn-step">
            <strong>1. Renstra disetujui</strong>
            <span>Rencana audit tahunan</span>
          </div>
          <span className="renstra-arrow">→</span>
          <div className="renstra-step renstra-step--draf pn-step">
            <strong>2. Buat penugasan (Draf)</strong>
            <span>Tim, periode, auditee</span>
          </div>
          <span className="renstra-arrow">→</span>
          <div className="renstra-step renstra-step--ajukan pn-step">
            <strong>3. Persetujuan penugasan</strong>
            <span>{alurPenugasan(diagramJenis).map((s) => s.peranPenyetuju).join(' → ') || 'Belum ada alur'}</span>
          </div>
          {diagram.boxes.map((box, index) => {
            const warna = FASE_WARNA[index % FASE_WARNA.length]
            return (
              <span key={box.id} style={{ display: 'contents' }}>
                <span className="renstra-arrow">→</span>
                <div className="renstra-step pn-step" style={{ background: warna.bg, borderColor: warna.border }}>
                  <strong>Fase: {box.nama}</strong>
                  <span>
                    {box.jumlahLangkah} langkah · {box.pengajuan} pengajuan
                    {box.bebas > 0 ? ` · ${box.bebas} tanpa persetujuan` : ''}
                  </span>
                  {box.roles.length > 0 && <span>Penyetuju: {box.roles.join(', ')}</span>}
                </div>
              </span>
            )
          })}
          <span className="renstra-arrow">→</span>
          <div className="renstra-step renstra-step--ajukan pn-step">
            <strong>Laporan akhir</strong>
            <span>{diagram.laporan ? `Langkah ${diagram.laporan} menentukan keterlambatan` : 'Langkah laporan akhir menentukan keterlambatan'}</span>
          </div>
          <span className="renstra-arrow">→</span>
          <div className="renstra-step renstra-step--ok pn-step">
            <strong>Selesai</strong>
            <span>Status selesai tepat waktu atau terlambat</span>
          </div>
        </div>
        <p className="renstra-after">
          Setiap pengajuan output yang ditolak dikembalikan ke pelaksana untuk diperbaiki dan diajukan ulang. Rincian
          blok persetujuan ada di halaman Alur Persetujuan.
        </p>
      </section>

      <div className="au-toolbar">
        <input
          type="search"
          className="au-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Cari penugasan atau auditee"
          aria-label="Cari penugasan"
        />
        <select className="pn-select" value={filterJenis} onChange={(e) => setFilterJenis(e.target.value)} aria-label="Filter jenis">
          <option value="">Semua jenis</option>
          {Object.entries(JENIS_PENUGASAN).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select className="pn-select" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} aria-label="Filter status">
          <option value="">Semua status</option>
          {statusOptions.map((label) => <option key={label} value={label}>{label}</option>)}
        </select>
        {canEdit && (
          <div className="au-toolbar__actions">
            <button type="button" className="renstra-new" disabled={busy} onClick={bukaBaru}>Penugasan baru</button>
          </div>
        )}
      </div>

      <section className="renstra-table renstra-table--detail">
        <table>
          <thead>
            <tr>
              <th>Penugasan</th><th>Jenis</th><th>Persetujuan</th><th>Status</th><th>Periode</th>
              <th>Progres</th><th>Temuan</th><th>Tim</th><th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {tampil.map((item) => {
              const s = stat.get(item.id)
              return (
                <tr key={item.id}>
                  <td>
                    <div className="pn-nama">{item.nama}</div>
                    <small className="renstra-muted">Auditee: {item.auditee}</small>
                  </td>
                  <td>
                    <span className={`pn-jenis ${JENIS_BADGE[item.jenis] ?? ''}`}>
                      {JENIS_PENUGASAN[item.jenis as keyof typeof JENIS_PENUGASAN] ?? '—'}
                    </span>
                  </td>
                  <td>
                    <div className="pn-rantai">
                      {rantai(item).map((chip, index, all) => (
                        <span key={index} className="pn-rantai__item">
                          <span className={`pn-chip${chip.done ? ' pn-chip--done' : ''}`}>{chip.done ? '✓ ' : ''}{chip.label}</span>
                          {index < all.length - 1 && <span className="pn-rantai__sep">›</span>}
                        </span>
                      ))}
                    </div>
                    <span className={`renstra-badge ${item.statusPersetujuan === STATUS_DISETUJUI ? 'renstra-badge--ok' : item.statusPersetujuan === STATUS_DITOLAK ? 'renstra-badge--tolak' : item.statusPersetujuan === STATUS_PROSES ? 'renstra-badge--proses' : 'renstra-badge--draf'}`}>
                      {STATUS_PERSETUJUAN[item.statusPersetujuan as keyof typeof STATUS_PERSETUJUAN] ?? '—'}
                    </span>
                  </td>
                  <td><Badge status={statusOf(item)} /></td>
                  <td>
                    <div>{formatTanggalIndonesia(item.mulai)}</div>
                    <small className="renstra-muted">s.d. {formatTanggalIndonesia(item.rencanaSelesai)}</small>
                  </td>
                  <td>
                    <div className="pn-angka">{s ? `${s.progres}%` : '—'}</div>
                    <small className="renstra-muted">{s ? `${s.langkah} langkah` : ''}</small>
                  </td>
                  <td>
                    <div className="pn-angka">{s ? s.temuan : '—'}</div>
                    <small className="renstra-muted">{s ? `${s.terbuka} terbuka` : ''}</small>
                  </td>
                  <td><div className="pn-angka">{item.anggota.length} orang</div></td>
                  <td>
                    <div className="renstra-actions">
                      <button type="button" className="renstra-btn" onClick={() => setDetailId(item.id)}>Detail</button>
                      {canEdit && (
                        <>
                          <button type="button" className="renstra-btn" disabled={busy} onClick={() => bukaUbah(item)}>Ubah</button>
                          <button type="button" className="renstra-btn renstra-btn--danger" disabled={busy} onClick={() => hapus(item)}>Hapus</button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
            {tampil.length === 0 && (
              <tr><td colSpan={9} className="renstra-empty">{loading ? 'Memuat…' : 'Belum ada penugasan.'}</td></tr>
            )}
          </tbody>
        </table>
      </section>

      {formModal}
    </div>
  )
}
