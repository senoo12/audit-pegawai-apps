import { useEffect, useMemo, useState } from 'react'
import {
  Asdp_spi_renstrasasdp_spi_status as STATUS_RENSTRA,
} from '../../generated/models/Asdp_spi_renstrasModel'
import {
  Asdp_spi_renstra_itemsasdp_spi_jenis_penugasan as JENIS_PENUGASAN,
  Asdp_spi_renstra_itemsasdp_spi_triwulan as TRIWULAN,
} from '../../generated/models/Asdp_spi_renstra_itemsModel'
import { hariIniJakarta } from '../../application/spi/berandaCalculator'
import {
  bacaBaselineRenstra,
  formatCatatanPerubahan,
  hapusBaselineRenstra,
  hitungDiffRenstra,
  ringkasanKosong,
  simpanBaselineRenstra,
} from '../../application/spi/perubahanTracker'
import { SPI_JENIS_DOKUMEN } from '../../application/spi/SpiApprovalService'
import { spiApprovalService, spiDataService } from '../../infrastructure/container'
import { paginateItems } from '../components/pagination'
import { TablePagination } from '../components/TablePagination'
import type {
  AuditUniverseRecord,
  PenugasanRecord,
  RenstraItemEdit,
  RenstraItemRecord,
  RenstraRecord,
  SpiApprovalStep,
} from '../../application/spi/spiTypes'

const STATUS_DRAF = 10
const STATUS_DISETUJUI = 30
const STATUS_DITOLAK = 40

const JENIS_GRUP: { jenis: number; judul: string; tile: string }[] = [
  { jenis: 10, judul: 'Audit asurans', tile: 'Audit asurans' },
  { jenis: 20, judul: 'Jasa advisori', tile: 'Jasa advisori' },
  { jenis: 30, judul: 'Audit investigatif', tile: 'Audit investigatif' },
]

const STATUS_BADGE: Record<number, string> = {
  10: 'renstra-badge--draf',
  20: 'renstra-badge--proses',
  30: 'renstra-badge--ok',
  40: 'renstra-badge--tolak',
}

const RISIKO_LABEL: Record<number, { label: string; cls: string }> = {
  10: { label: 'Tinggi', cls: 'renstra-risk--tinggi' },
  20: { label: 'Sedang', cls: 'renstra-risk--sedang' },
  30: { label: 'Rendah', cls: 'renstra-risk--rendah' },
}

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : String(error)
}

interface BarisUsulan {
  au: AuditUniverseRecord
  jenisPenugasan: number
  triwulan: number
  hari: string
}

interface FormState {
  id: string | null
  edit: RenstraItemEdit
}

interface RenstraDetailProps {
  renstra: RenstraRecord
  items: RenstraItemRecord[]
  auditUniverse: AuditUniverseRecord[]
  penugasan: PenugasanRecord[]
  flow: SpiApprovalStep[]
  canEdit: boolean
  namaPeran: string
  onBack: () => void
  onChanged: () => Promise<void>
}

export default function RenstraDetail({
  renstra,
  items,
  auditUniverse,
  penugasan,
  flow,
  canEdit,
  namaPeran,
  onBack,
  onChanged,
}: RenstraDetailProps) {
  const [form, setForm] = useState<FormState | null>(null)
  const [suggestOpen, setSuggestOpen] = useState(false)
  const [usulanForm, setUsulanForm] = useState<BarisUsulan[] | null>(null)
  const [usulanError, setUsulanError] = useState<string | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)

  const auById = useMemo(() => new Map(auditUniverse.map((au) => [au.id, au])), [auditUniverse])
  const penugasanByItem = useMemo(() => {
    const map = new Map<string, PenugasanRecord>()
    for (const p of penugasan) if (p.itemRenstraId) map.set(p.itemRenstraId, p)
    return map
  }, [penugasan])

  const bisaUbahDaftar = canEdit && (renstra.status === STATUS_DRAF || renstra.status === STATUS_DITOLAK)
  const statusLabel = STATUS_RENSTRA[renstra.status as keyof typeof STATUS_RENSTRA] ?? '—'

  useEffect(() => {
    if (renstra.status === STATUS_DISETUJUI) hapusBaselineRenstra(renstra.id)
  }, [renstra.id, renstra.status])
  const totalHari = items.reduce((sum, item) => sum + item.hariKerja, 0)
  const penyetuju = flow[0]?.peranPenyetuju ?? 'penyetuju'
  const bolehMengajukan = spiApprovalService.bolehMengajukan(SPI_JENIS_DOKUMEN.renstra)

  const orderedItems = useMemo(() => {
    const counts = new Map<number, number>()
    for (const grup of JENIS_GRUP) {
      counts.set(grup.jenis, items.filter((item) => item.jenisPenugasan === grup.jenis).length)
    }
    return JENIS_GRUP.flatMap((grup) =>
      items
        .filter((item) => item.jenisPenugasan === grup.jenis)
        .map((item) => ({ item, grupJudul: grup.judul, grupCount: counts.get(grup.jenis) ?? 0 })),
    )
  }, [items])
  const pagedItems = useMemo(() => paginateItems(orderedItems, page, pageSize), [orderedItems, page, pageSize])

  const usulan = useMemo(() => {
    const dipakai = new Set(items.map((item) => item.auditUniverseId))
    return auditUniverse
      .filter((au) => !dipakai.has(au.id))
      .sort((a, b) => (b.skorRisiko ?? 0) - (a.skorRisiko ?? 0))
  }, [auditUniverse, items])

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
      await onChanged()
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  const bukaTambah = () =>
    setForm({ id: null, edit: { judul: '', jenisPenugasan: 10, triwulan: 10, hariKerja: 30, auditUniverseId: null } })
  const bukaUbah = (item: RenstraItemRecord) =>
    setForm({
      id: item.id,
      edit: {
        judul: item.judul,
        jenisPenugasan: item.jenisPenugasan,
        triwulan: item.triwulan,
        hariKerja: item.hariKerja,
        auditUniverseId: item.auditUniverseId || null,
      },
    })

  const simpanForm = () => {
    if (!form) return
    const judul = form.edit.judul.trim()
    if (!judul) {
      setError('Judul rencana wajib diisi.')
      return
    }
    if (!Number.isFinite(form.edit.hariKerja) || form.edit.hariKerja < 1) {
      setError('Alokasi hari harus berupa angka minimal 1.')
      return
    }
    const edit = { ...form.edit, judul }
    void run(async () => {
      if (form.id) await spiDataService.updateRenstraItem(form.id, edit)
      else await spiDataService.createRenstraItem(renstra.id, edit)
      setForm(null)
    })
  }

  const hapus = (item: RenstraItemRecord) => {
    if (!window.confirm(`Hapus rencana "${item.judul}"?`)) return
    void run(() => spiDataService.deleteRenstraItem(item.id))
  }

  /** Tombol "Tambahkan terpilih" membuka form jenis, waktu, dan alokasi; belum ada yang disimpan di sini. */
  const bukaFormUsulan = () => {
    const terpilih = usulan.filter((au) => picked.has(au.id))
    if (terpilih.length === 0) return
    setUsulanError(null)
    setUsulanForm(terpilih.map((au) => ({ au, jenisPenugasan: 10, triwulan: 10, hari: '30' })))
  }

  const ubahBarisUsulan = (id: string, perubahan: Partial<Omit<BarisUsulan, 'au'>>) =>
    setUsulanForm((baris) => baris?.map((item) => (item.au.id === id ? { ...item, ...perubahan } : item)) ?? null)

  const tambahUsulan = () => {
    if (!usulanForm) return
    const tidakValid = usulanForm.find((item) => {
      const hari = Number(item.hari)
      return !Number.isInteger(hari) || hari < 1
    })
    if (tidakValid) {
      setUsulanError(`Alokasi hari untuk "${tidakValid.au.namaObjek}" harus angka bulat minimal 1.`)
      return
    }
    void run(async () => {
      for (const item of usulanForm) {
        const labelJenis = JENIS_PENUGASAN[item.jenisPenugasan as keyof typeof JENIS_PENUGASAN] ?? 'Assurance'
        await spiDataService.createRenstraItem(renstra.id, {
          judul: `${labelJenis} ${item.au.namaObjek.toLowerCase()}`,
          jenisPenugasan: item.jenisPenugasan,
          triwulan: item.triwulan,
          hariKerja: Number(item.hari),
          auditUniverseId: item.au.id,
        })
      }
      setUsulanForm(null)
      setPicked(new Set())
      setSuggestOpen(false)
    })
  }

  const ajukan = () => {
    if (!bolehMengajukan) {
      setError('Peran Anda tidak diizinkan mengajukan PKAIT (lihat Alur Persetujuan).')
      return
    }
    if (items.length === 0) {
      setError('Tambahkan minimal satu rencana sebelum diajukan.')
      return
    }
    const baseline = bacaBaselineRenstra(renstra.id)
    const diff = baseline ? hitungDiffRenstra(baseline, items) : ringkasanKosong()
    const catatan = diff.hasDiff ? formatCatatanPerubahan(diff) : undefined
    void run(async () => {
      await spiDataService.ajukanRenstra({
        renstraId: renstra.id,
        judul: `PKAIT ${renstra.tahun}`,
        tanggal: hariIniJakarta(),
        pembuat: namaPeran || 'Pengaju',
        catatan,
        tahap: flow.map((step) => ({ urutan: step.urutan, peranId: step.peranId, nama: step.peranPenyetuju })),
      })
      simpanBaselineRenstra(renstra.id, items)
    })
  }

  return (
    <div className="renstra-page">
      <div className="renstra-dhead">
        <button type="button" className="renstra-btn renstra-btn--lg" onClick={onBack}>← Daftar tahun</button>
        <h2>PKAIT {renstra.tahun}</h2>
        <span className={`renstra-badge ${STATUS_BADGE[renstra.status] ?? 'renstra-badge--draf'}`}>{statusLabel}</span>
        <div className="renstra-dhead__actions">
          {bisaUbahDaftar && (
            <>
              <button type="button" className="renstra-btn renstra-btn--lg" disabled={busy} onClick={() => setSuggestOpen((v) => !v)}>
                Usulkan dari Audit Universe
              </button>
              <button type="button" className="renstra-btn renstra-btn--lg" disabled={busy} onClick={bukaTambah}>
                Tambah rencana
              </button>
              <button
                type="button"
                className="renstra-new"
                disabled={busy || !bolehMengajukan}
                title={!bolehMengajukan ? 'Peran Anda tidak diizinkan mengajukan PKAIT' : undefined}
                onClick={ajukan}
              >
                Ajukan ke {penyetuju}
              </button>
            </>
          )}
        </div>
      </div>

      {error && <div className="renstra-alert" role="alert">{error}</div>}

      {suggestOpen && (
        <section className="renstra-form renstra-form--col">
          <strong>Usulan objek audit (urut skor risiko tertinggi)</strong>
          {usulan.length === 0 && <span className="renstra-muted">Semua objek Audit Universe sudah ada di PKAIT ini.</span>}
          <div className="renstra-suggest-list">
            {usulan.map((au) => (
              <label key={au.id} className="renstra-check">
                <input
                  type="checkbox"
                  checked={picked.has(au.id)}
                  onChange={(event) => {
                    const next = new Set(picked)
                    if (event.target.checked) next.add(au.id)
                    else next.delete(au.id)
                    setPicked(next)
                  }}
                />
                <span>{au.namaObjek} <small className="renstra-muted">{au.unitFungsi} · skor {au.skorRisiko ?? '-'}</small></span>
              </label>
            ))}
          </div>
          <div>
            <button type="button" className="renstra-btn" disabled={busy || picked.size === 0} onClick={bukaFormUsulan}>
              Tambahkan terpilih ({picked.size})
            </button>
          </div>
        </section>
      )}

      <div className="renstra-tiles">
        {JENIS_GRUP.map((grup) => {
          const rows = items.filter((item) => item.jenisPenugasan === grup.jenis)
          return (
            <div className="renstra-tile" key={grup.jenis}>
              <span>{grup.tile}</span>
              <strong>{rows.length} rencana</strong>
              <small>{rows.reduce((sum, item) => sum + item.hariKerja, 0)} hari-orang</small>
            </div>
          )
        })}
        <div className="renstra-tile">
          <span>Total alokasi</span>
          <strong>{totalHari} hari-orang</strong>
        </div>
      </div>

      <section className="renstra-table renstra-table--detail">
        <div className="spi-table-scroll">
        <table>
          <thead>
            <tr>
              <th>Rencana audit</th><th>Objek audit</th><th>Risiko</th><th>Waktu</th><th>Alokasi</th><th>Penugasan</th><th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {pagedItems.items.map(({ item, grupJudul, grupCount }, index) => {
              const showGroup = index === 0 || pagedItems.items[index - 1].item.jenisPenugasan !== item.jenisPenugasan
              const au = auById.get(item.auditUniverseId)
              const risiko = au?.tingkatRisiko ? RISIKO_LABEL[au.tingkatRisiko] : undefined
              const tugas = penugasanByItem.get(item.id)
              return [
                showGroup && (
                  <tr className="renstra-group" key={`g${item.jenisPenugasan}-${item.id}`}>
                    <td colSpan={7}>{grupJudul} ({grupCount})</td>
                  </tr>
                ),
                <tr key={item.id}>
                  <td className="renstra-plan">{item.judul}</td>
                  <td>
                    {au ? (
                      <>
                        <div>{au.namaObjek}</div>
                        <small className="renstra-muted">{au.unitFungsi}</small>
                      </>
                    ) : (
                      <small className="renstra-muted">Tanpa objek (cadangan)</small>
                    )}
                  </td>
                  <td>
                    {risiko ? (
                      <span className={`renstra-risk ${risiko.cls}`}>{risiko.label} · {au?.skorRisiko ?? '-'}</span>
                    ) : '-'}
                  </td>
                  <td>{TRIWULAN[item.triwulan as keyof typeof TRIWULAN] ?? '—'}</td>
                  <td>{item.hariKerja} hari</td>
                  <td className="renstra-muted">
                    {tugas
                      ? tugas.nama
                      : renstra.status === STATUS_DISETUJUI
                        ? 'Belum ada penugasan'
                        : 'Menunggu PKAIT disetujui'}
                  </td>
                  <td>
                    {bisaUbahDaftar && (
                      <div className="renstra-actions">
                        <button type="button" className="renstra-btn" disabled={busy} onClick={() => bukaUbah(item)}>Ubah</button>
                        {!tugas && (
                          <button type="button" className="renstra-btn renstra-btn--danger" disabled={busy} onClick={() => hapus(item)}>Hapus</button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>,
              ]
            })}
            {items.length === 0 && (
              <tr><td colSpan={7} className="renstra-empty">PKAIT ini belum memiliki rencana.</td></tr>
            )}
          </tbody>
        </table>
        </div>
        <TablePagination
          totalItems={orderedItems.length}
          page={pagedItems.safePage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="rencana audit"
        />
      </section>

      {usulanForm && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Jenis, waktu, dan alokasi rencana">
          <div className="modal renstra-modal renstra-modal--usulan">
            <h2>Jenis, waktu, dan alokasi</h2>
            <p className="renstra-muted">
              Atur jenis penugasan, triwulan, dan alokasi (hari-orang) tiap objek. Rencana baru ditambahkan ke PKAIT
              setelah Anda menyimpan.
            </p>
            {usulanForm.map((item) => (
              <div key={item.au.id} className="renstra-usulan-baris">
                <strong>{item.au.namaObjek}</strong>
                <small className="renstra-muted">{item.au.unitFungsi} · skor {item.au.skorRisiko ?? '-'}</small>
                <label>Jenis penugasan
                  <select value={item.jenisPenugasan} disabled={busy} onChange={(e) => ubahBarisUsulan(item.au.id, { jenisPenugasan: Number(e.target.value) })}>
                    {Object.entries(JENIS_PENUGASAN).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label>Triwulan
                  <select value={item.triwulan} disabled={busy} onChange={(e) => ubahBarisUsulan(item.au.id, { triwulan: Number(e.target.value) })}>
                    {Object.entries(TRIWULAN).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label>Alokasi (hari-orang)
                  <input type="number" min={1} value={item.hari} disabled={busy} onChange={(e) => ubahBarisUsulan(item.au.id, { hari: e.target.value })} />
                </label>
              </div>
            ))}
            {(usulanError || error) && <div className="renstra-alert" role="alert">{usulanError ?? error}</div>}
            <div className="renstra-modal__actions">
              <button type="button" className="renstra-btn" disabled={busy} onClick={() => { setUsulanForm(null); setUsulanError(null); setError(null) }}>Batal</button>
              <button type="button" className="renstra-new" disabled={busy} onClick={tambahUsulan}>
                {busy ? 'Menyimpan…' : `Tambahkan ${usulanForm.length} rencana`}
              </button>
            </div>
          </div>
        </div>
      )}

      {form && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={form.id ? 'Ubah rencana' : 'Tambah rencana'}>
          <div className="modal renstra-modal">
            <h2>{form.id ? 'Ubah rencana' : 'Tambah rencana'}</h2>
            <label>Judul rencana
              <input value={form.edit.judul} onChange={(e) => setForm({ ...form, edit: { ...form.edit, judul: e.target.value } })} />
            </label>
            <label>Jenis
              <select value={form.edit.jenisPenugasan} onChange={(e) => setForm({ ...form, edit: { ...form.edit, jenisPenugasan: Number(e.target.value) } })}>
                {Object.entries(JENIS_PENUGASAN).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label>Triwulan
              <select value={form.edit.triwulan} onChange={(e) => setForm({ ...form, edit: { ...form.edit, triwulan: Number(e.target.value) } })}>
                {Object.entries(TRIWULAN).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label>Alokasi (hari-orang)
              <input type="number" min={1} value={form.edit.hariKerja} onChange={(e) => setForm({ ...form, edit: { ...form.edit, hariKerja: Number(e.target.value) } })} />
            </label>
            <label>Objek audit
              <select
                value={form.edit.auditUniverseId ?? ''}
                onChange={(e) => setForm({ ...form, edit: { ...form.edit, auditUniverseId: e.target.value || null } })}
              >
                <option value="">Tanpa objek (cadangan)</option>
                {auditUniverse.map((au) => <option key={au.id} value={au.id}>{au.namaObjek}</option>)}
              </select>
            </label>
            {error && <div className="renstra-alert" role="alert">{error}</div>}
            <div className="renstra-modal__actions">
              <button type="button" className="renstra-btn" disabled={busy} onClick={() => { setForm(null); setError(null) }}>Batal</button>
              <button type="button" className="renstra-new" disabled={busy} onClick={simpanForm}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
