import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Asdp_spi_audit_universesasdp_spi_kategori as KATEGORI,
} from '../../generated/models/Asdp_spi_audit_universesModel'
import {
  Asdp_spi_universe_versisasdp_spi_status as STATUS_VERSI,
} from '../../generated/models/Asdp_spi_universe_versisModel'
import { currentUserEmail, currentUserName } from '../../infrastructure/auth/powerAppsUserContext'
import { hariIniJakarta } from '../../application/spi/berandaCalculator'
import { SPI_JENIS_DOKUMEN } from '../../application/spi/SpiApprovalService'
import { spiApprovalService, spiDataService } from '../../infrastructure/container'
import {
  SPI_KUNCI_UMUM,
  type AuditUniverseEdit,
  type AuditUniverseRecord,
  type RenstraItemRecord,
  type RenstraRecord,
  type UniverseVersiRecord,
} from '../../application/spi/spiTypes'
import './SpiPages.css'
import './RenstraTahunanPage.css'
import './AuditUniversePage.css'

interface AuditUniversePageProps {
  canEdit: boolean
  /** Nama peran aktif; dicatat sebagai pengaju di riwayat persetujuan. */
  namaPeran: string
}

const STATUS_DRAF = 10
const STATUS_PROSES = 20
const STATUS_DISETUJUI = 30
const STATUS_DITOLAK = 40
const JENIS_UNIVERSE = 10
const STATUS_PERSETUJUAN_DISETUJUI = 20
const SKALA = [1, 2, 3, 4, 5]

const STATUS_BADGE: Record<number, string> = {
  10: 'renstra-badge--draf',
  20: 'renstra-badge--proses',
  30: 'renstra-badge--ok',
  40: 'renstra-badge--tolak',
}

type Tingkat = 'tinggi' | 'sedang' | 'rendah'

/** Aturan tingkat risiko (sama dengan yang ditulis ke Dataverse): >=15 Tinggi, 8-14 Sedang, <8 Rendah. */
function tingkatDariSkor(skor: number): Tingkat {
  if (skor >= 15) return 'tinggi'
  if (skor >= 8) return 'sedang'
  return 'rendah'
}

const TINGKAT_LABEL: Record<Tingkat, string> = { tinggi: 'Tinggi', sedang: 'Sedang', rendah: 'Rendah' }

function RisikoBadge({ skor }: { skor: number }) {
  const tingkat = tingkatDariSkor(skor)
  return <span className={`renstra-risk renstra-risk--${tingkat}`}>{TINGKAT_LABEL[tingkat]} · {skor}</span>
}

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : String(error)
}

interface FormState {
  id: string | null
  nama: string
  unit: string
  kategori: number
  kemungkinan: number
  dampak: number
}

interface FormErrors {
  nama?: string
  unit?: string
}

const FORM_KOSONG: FormState = {
  id: null,
  nama: '',
  unit: '',
  kategori: 10,
  kemungkinan: 3,
  dampak: 3,
}

export default function AuditUniversePage({ canEdit, namaPeran }: AuditUniversePageProps) {
  const [records, setRecords] = useState<AuditUniverseRecord[]>([])
  const [versiList, setVersiList] = useState<UniverseVersiRecord[]>([])
  const [renstra, setRenstra] = useState<RenstraRecord[]>([])
  const [renstraItems, setRenstraItems] = useState<RenstraItemRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [form, setForm] = useState<FormState | null>(null)
  const [formErrors, setFormErrors] = useState<FormErrors>({})
  const [busy, setBusy] = useState(false)
  const [, setFlowVersion] = useState(0)
  const [pernahDisetujui, setPernahDisetujui] = useState(false)
  const [konfirmasiPerubahan, setKonfirmasiPerubahan] = useState(false)
  /** Alasan sebuah tombol tidak bisa dipakai; tampil tepat di bawah toolbar. */
  const [peringatan, setPeringatan] = useState<string | null>(null)
  const peringatanRef = useRef<HTMLDivElement | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [au, versi, listRenstra, listItems, persetujuan] = await Promise.all([
        spiDataService.listAuditUniverse(),
        spiDataService.listUniverseVersi(),
        spiDataService.listRenstra(),
        spiDataService.listRenstraItems(),
        spiDataService.listPersetujuan(),
      ])
      setRecords(au)
      setVersiList(versi)
      setRenstra(listRenstra)
      setRenstraItems(listItems)
      setPernahDisetujui(
        persetujuan.some((item) => item.jenisDokumen === JENIS_UNIVERSE && item.status === STATUS_PERSETUJUAN_DISETUJUI),
      )
    } catch (err) {
      setError(`Gagal memuat Audit Universe: ${messageOf(err)}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
    void spiApprovalService
      .load(true)
      .then(() => setFlowVersion((v) => v + 1))
      .catch(() => undefined)
  }, [load])

  // Daftar yang dipakai = versi terbaru (nama terurut menurun).
  const versi = useMemo(
    () => [...versiList].sort((a, b) => b.nama.localeCompare(a.nama))[0] ?? null,
    [versiList],
  )
  const daftar = useMemo(
    () => records.filter((item) => !versi || item.versiId === versi.id),
    [records, versi],
  )
  const status = versi?.status ?? STATUS_DRAF
  const statusLabel = STATUS_VERSI[status as keyof typeof STATUS_VERSI] ?? '—'

  // Aturan penguncian: hanya Draf dan Ditolak yang boleh diubah.
  const terkunci = status === STATUS_PROSES || status === STATUS_DISETUJUI
  const bisaUbah = canEdit && !terkunci
  const bisaAjukan = bisaUbah && daftar.length > 0
  const ulang = status === STATUS_DITOLAK
  /** Daftar yang pernah disetujui lalu dibuka lagi untuk diubah: pengajuannya disebut perubahan. */
  const revisi = pernahDisetujui && (status === STATUS_DRAF || status === STATUS_DITOLAK)
  const bisaAjukanPerubahan = canEdit && status === STATUS_DISETUJUI

  /** Null = boleh mengubah daftar; selain itu alasan yang ditampilkan saat tombol diklik. */
  const alasanTerkunci = !canEdit
    ? 'Peran Anda hanya boleh melihat Audit Universe (akses Lihat). Untuk menambah, mengubah, atau menghapus objek, perlu akses Ubah di Pengaturan Prosedur > Peran & Akses.'
    : status === STATUS_PROSES
      ? 'Daftar sedang diproses penyetuju sehingga dikunci. Tunggu keputusan persetujuan di halaman Persetujuan.'
      : status === STATUS_DISETUJUI
        ? 'Daftar sudah disetujui sehingga dikunci. Klik "Ajukan perubahan" untuk membukanya kembali.'
        : null

  const flow = spiApprovalService.stepsInScope({
    jenisDokumen: SPI_JENIS_DOKUMEN.auditUniverse,
    jenisPenugasan: null,
    kunciBlok: SPI_KUNCI_UMUM,
  })
  const penyetuju = flow[0]?.peranPenyetuju ?? 'Kepala SPI'

  const tahunRenstraByAu = useMemo(() => {
    const tahunById = new Map(renstra.map((item) => [item.id, item.tahun]))
    const map = new Map<string, number[]>()
    for (const item of renstraItems) {
      const tahun = tahunById.get(item.renstraId)
      if (!item.auditUniverseId || tahun === undefined) continue
      const list = map.get(item.auditUniverseId) ?? []
      if (!list.includes(tahun)) list.push(tahun)
      map.set(item.auditUniverseId, list.sort((a, b) => a - b))
    }
    return map
  }, [renstra, renstraItems])

  const hitung = useMemo(() => {
    const skor = (item: AuditUniverseRecord) => item.skorRisiko ?? item.kemungkinan * item.dampak
    const tingkat = daftar.map((item) => tingkatDariSkor(skor(item)))
    return {
      total: daftar.length,
      tinggi: tingkat.filter((t) => t === 'tinggi').length,
      sedang: tingkat.filter((t) => t === 'sedang').length,
      rendah: tingkat.filter((t) => t === 'rendah').length,
    }
  }, [daftar])

  const tampil = useMemo(() => {
    const q = query.trim().toLowerCase()
    return daftar
      .filter(
        (item) =>
          !q ||
          [item.namaObjek, item.unitFungsi, KATEGORI[item.kategori as keyof typeof KATEGORI] ?? ''].some((v) =>
            v.toLowerCase().includes(q),
          ),
      )
      .sort((a, b) => (b.skorRisiko ?? b.kemungkinan * b.dampak) - (a.skorRisiko ?? a.kemungkinan * a.dampak))
  }, [daftar, query])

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

  const tampilkanAlasan = (pesan: string) => {
    setPeringatan(pesan)
    // Geser ke alasan supaya terlihat walau tombol yang diklik ada jauh di bawah.
    requestAnimationFrame(() => peringatanRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
  }

  const bukaTambah = () => {
    if (alasanTerkunci) return tampilkanAlasan(alasanTerkunci)
    setPeringatan(null)
    setFormErrors({})
    setForm({ ...FORM_KOSONG })
  }
  const bukaUbah = (item: AuditUniverseRecord) => {
    if (alasanTerkunci) return tampilkanAlasan(alasanTerkunci)
    setPeringatan(null)
    setFormErrors({})
    setForm({
      id: item.id,
      nama: item.namaObjek,
      unit: item.unitFungsi,
      kategori: item.kategori,
      kemungkinan: item.kemungkinan >= 1 && item.kemungkinan <= 5 ? item.kemungkinan : 3,
      dampak: item.dampak >= 1 && item.dampak <= 5 ? item.dampak : 3,
    })
  }

  const validasi = (state: FormState): FormErrors => {
    const errors: FormErrors = {}
    const nama = state.nama.trim()
    if (!nama) errors.nama = 'Nama objek audit wajib diisi.'
    else if (
      daftar.some((item) => item.id !== state.id && item.namaObjek.trim().toLowerCase() === nama.toLowerCase())
    ) {
      errors.nama = 'Objek audit dengan nama ini sudah ada di daftar.'
    }
    if (!state.unit.trim()) errors.unit = 'Unit pemilik wajib diisi.'
    return errors
  }

  const simpan = async () => {
    if (!form || !bisaUbah) return
    const errors = validasi(form)
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return
    const edit: AuditUniverseEdit = {
      namaObjek: form.nama.trim(),
      unitFungsi: form.unit.trim(),
      kategori: form.kategori,
      kemungkinan: form.kemungkinan,
      dampak: form.dampak,
    }
    const ok = await run(async () => {
      if (form.id) {
        await spiDataService.updateAuditUniverse(form.id, edit)
      } else {
        // Daftar pertama: buat versi Draf dulu karena objek wajib punya versi.
        const versiId = versi?.id ?? (await spiDataService.createUniverseVersi(`Daftar ${new Date().getFullYear()}`))
        await spiDataService.createAuditUniverse(versiId, edit, {
          email: currentUserEmail(),
          namaAkun: currentUserName(),
        })
      }
    })
    if (ok) setForm(null)
  }

  const hapus = (item: AuditUniverseRecord) => {
    if (alasanTerkunci) return tampilkanAlasan(alasanTerkunci)
    const dipakai = tahunRenstraByAu.get(item.id)
    if (dipakai && dipakai.length > 0) {
      return tampilkanAlasan(
        `"${item.namaObjek}" tidak bisa dihapus karena masih dipakai di Renstra ${dipakai.join(', ')}. Hapus dulu dari Renstra tersebut.`,
      )
    }
    setPeringatan(null)
    if (!window.confirm(`Hapus objek audit "${item.namaObjek}"?`)) return
    void run(() => spiDataService.deleteAuditUniverse(item.id))
  }

  const ajukan = () => {
    if (!versi || !bisaAjukan) return
    void run(() =>
      spiDataService.ajukanUniverse({
        versiId: versi.id,
        judul: `${revisi ? 'Perubahan Audit Universe' : 'Audit Universe'} ${versi.nama}`.trim(),
        tanggal: hariIniJakarta(),
        pembuat: namaPeran || 'Pengaju',
        tahap: flow.map((step) => ({ urutan: step.urutan, peranId: step.peranId, nama: step.peranPenyetuju })),
      }),
    )
  }

  /** Buka daftar yang sudah disetujui kembali sebagai Draf; setelah diubah, pengajuannya melewati alur persetujuan lagi. */
  const mulaiPerubahan = () => {
    if (!versi || !bisaAjukanPerubahan) return
    setKonfirmasiPerubahan(false)
    void run(() => spiDataService.updateUniverseVersiStatus(versi.id, STATUS_DRAF))
  }

  const skorForm = form ? form.kemungkinan * form.dampak : 0

  return (
    <div className="renstra-page">
      <header className="renstra-head">
        <h1>Audit Universe</h1>
        <p>Objek audit dan skor risikonya (kemungkinan x dampak) sebagai dasar prioritas Renstra.</p>
      </header>

      {error && <div className="renstra-alert" role="alert">{error}</div>}

      <section className="renstra-proc">
        <h2>Prosedur persetujuan Audit Universe</h2>
        <p>
          Diajukan dan disetujui bertahap sesuai urutan di bawah. Diagram ini mengikuti Alur Persetujuan dan akses
          peran, sehingga ikut berubah bila prosedur diubah.
        </p>
        <div className="renstra-flow">
          <div className="renstra-step renstra-step--draf">
            <strong>1. Susun daftar objek</strong>
            <span>Status Draf · Auditor Tata Kelola</span>
          </div>
          <span className="renstra-arrow">→</span>
          <div className="renstra-step renstra-step--ajukan">
            <strong>2. Ajukan</strong>
            <span>Status Proses pengajuan</span>
          </div>
          {flow.map((step, index) => (
            <span key={step.id} style={{ display: 'contents' }}>
              <span className="renstra-arrow">→</span>
              <div className="renstra-step renstra-step--tahap">
                <strong>Tahap {index + 1}: {step.peranPenyetuju}</strong>
                <span>Meninjau dan memutuskan</span>
              </div>
            </span>
          ))}
          <span className="renstra-arrow">→</span>
          <div className="renstra-step renstra-step--ok">
            <strong>Disetujui</strong>
            <span>Daftar menjadi dasar usulan Renstra</span>
          </div>
        </div>
        <div className="renstra-reject">
          <div className="renstra-reject__box"><strong>Ditolak</strong> di tahap mana pun</div>
          <span className="renstra-arrow">→</span>
          <span className="renstra-reject__text">
            Status menjadi Ditolak dan daftar dikembalikan ke penyusun untuk diperbaiki, lalu diajukan ulang dari
            tahap 1.
          </span>
        </div>
        <p className="renstra-after">
          Selama Proses pengajuan dan setelah Disetujui, daftar dikunci: tambah, ubah, dan hapus objek dinonaktifkan.
          Saat Ditolak, daftar bisa diperbaiki dan diajukan ulang.
        </p>
      </section>

      <div className="renstra-tiles au-tiles">
        <div className="renstra-tile"><span>Objek audit</span><strong>{hitung.total}</strong></div>
        <div className="renstra-tile"><span>Risiko tinggi</span><strong>{hitung.tinggi}</strong></div>
        <div className="renstra-tile"><span>Risiko sedang</span><strong>{hitung.sedang}</strong></div>
        <div className="renstra-tile"><span>Risiko rendah</span><strong>{hitung.rendah}</strong></div>
      </div>

      <div className="au-toolbar">
        <input
          type="search"
          className="au-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Cari objek, unit, atau kategori"
          aria-label="Cari objek audit"
        />
        <span className={`renstra-badge ${STATUS_BADGE[status] ?? 'renstra-badge--draf'}`}>{statusLabel}</span>
        <div className="au-toolbar__actions">
          <button type="button" className={`renstra-new${alasanTerkunci ? ' is-locked' : ''}`} aria-disabled={!!alasanTerkunci} disabled={busy} onClick={bukaTambah}>
            Tambah objek audit
          </button>
          <button type="button" className="renstra-new" disabled={!bisaAjukan || busy} onClick={ajukan}>
            {revisi
              ? `${ulang ? 'Ajukan ulang perubahan' : 'Ajukan perubahan'} ke ${penyetuju}`
              : ulang
                ? `Ajukan ulang ke ${penyetuju}`
                : `Ajukan ke ${penyetuju}`}
          </button>
          {bisaAjukanPerubahan && (
            <button type="button" className="renstra-new" disabled={busy} onClick={() => setKonfirmasiPerubahan(true)}>
              Ajukan perubahan
            </button>
          )}
        </div>
      </div>

      {peringatan && (
        <div className="renstra-alert" role="alert" ref={peringatanRef}>
          {peringatan}{' '}
          <button type="button" className="renstra-btn" onClick={() => setPeringatan(null)}>Tutup</button>
        </div>
      )}

      {ulang && (
        <div className="renstra-alert" role="status">
          Daftar ditolak. Perbaiki objek yang perlu, lalu klik "Ajukan ulang ke {penyetuju}".
        </div>
      )}
      {status === STATUS_PROSES && <p className="renstra-muted">Daftar sedang diproses penyetuju dan dikunci.</p>}
      {status === STATUS_DISETUJUI && (
        <p className="renstra-muted">
          Daftar sudah disetujui dan dikunci. Untuk mengubahnya, klik "Ajukan perubahan"; perubahan harus disetujui lagi
          sesuai Alur Persetujuan.
        </p>
      )}
      {konfirmasiPerubahan && (
        <div className="renstra-alert" role="alertdialog" aria-label="Konfirmasi ajukan perubahan">
          Daftar akan dibuka kembali sebagai Draf agar bisa diubah. Selama belum diajukan dan disetujui {penyetuju},
          daftar tidak berstatus Disetujui. Lanjutkan?{' '}
          <button type="button" className="renstra-new" disabled={busy} onClick={mulaiPerubahan}>Ya, buka untuk diubah</button>{' '}
          <button type="button" className="renstra-btn" onClick={() => setKonfirmasiPerubahan(false)}>Batal</button>
        </div>
      )}
      {revisi && status === STATUS_DRAF && (
        <p className="renstra-muted">Daftar sedang diubah. Klik "Ajukan perubahan ke {penyetuju}" setelah selesai.</p>
      )}
      {!canEdit && <p className="renstra-muted">Hak ubah tidak tersedia untuk peran ini.</p>}

      <section className="renstra-table renstra-table--detail au-scroll">
        <table>
          <thead>
            <tr>
              <th>Objek audit</th><th>Kategori</th><th>Kemungkinan</th><th>Dampak</th>
              <th>Skor risiko</th><th>Ditambahkan oleh</th><th>Masuk Renstra</th><th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {tampil.map((item) => {
              const skor = item.skorRisiko ?? item.kemungkinan * item.dampak
              const tingkat = tingkatDariSkor(skor)
              const tahunRenstra = tahunRenstraByAu.get(item.id)
              return (
                <tr key={item.id}>
                  <td>
                    <div className="renstra-plan">{item.namaObjek}</div>
                    <small className="renstra-muted">{item.unitFungsi}</small>
                  </td>
                  <td>{KATEGORI[item.kategori as keyof typeof KATEGORI] ?? '—'}</td>
                  <td>{item.kemungkinan} / 5</td>
                  <td>{item.dampak} / 5</td>
                  <td>
                    <div className="au-skor">
                      <span className="au-bar" aria-hidden="true">
                        <span className={`au-bar__isi au-bar__isi--${tingkat}`} style={{ width: `${Math.min(100, (skor / 25) * 100)}%` }} />
                      </span>
                      <RisikoBadge skor={skor} />
                    </div>
                  </td>
                  <td>
                    {item.ditambahkanOleh ? (
                      <>
                        <div>{item.ditambahkanOleh}</div>
                        {item.jabatanPembuat && <small className="renstra-muted">{item.jabatanPembuat}</small>}
                      </>
                    ) : '—'}
                  </td>
                  <td>{tahunRenstra && tahunRenstra.length > 0 ? tahunRenstra.join(', ') : '—'}</td>
                  <td>
                    <div className="au-aksi">
                      <button type="button" className={`renstra-btn${alasanTerkunci ? ' is-locked' : ''}`} aria-disabled={!!alasanTerkunci} disabled={busy} onClick={() => bukaUbah(item)}>Ubah</button>
                      <button type="button" className={`renstra-btn renstra-btn--danger${alasanTerkunci ? ' is-locked' : ''}`} aria-disabled={!!alasanTerkunci} disabled={busy} onClick={() => hapus(item)}>Hapus</button>
                    </div>
                  </td>
                </tr>
              )
            })}
            {tampil.length === 0 && (
              <tr><td colSpan={8} className="renstra-empty">{loading ? 'Memuat…' : 'Tidak ada objek audit.'}</td></tr>
            )}
          </tbody>
        </table>
      </section>

      {form && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={form.id ? 'Ubah objek audit' : 'Tambah objek audit'}>
          <div className="modal au-modal">
            <div className="au-modal__head">
              <h2>{form.id ? 'Ubah objek audit' : 'Tambah objek audit'}</h2>
              <button type="button" className="renstra-btn renstra-btn--lg" onClick={() => setForm(null)} disabled={busy}>Tutup</button>
            </div>
            <label className="au-field au-field--full">Nama objek audit
              <input value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} aria-invalid={!!formErrors.nama} />
              {formErrors.nama && <span className="au-error" role="alert">{formErrors.nama}</span>}
            </label>
            <label className="au-field">Unit pemilik
              <input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} aria-invalid={!!formErrors.unit} />
              {formErrors.unit && <span className="au-error" role="alert">{formErrors.unit}</span>}
            </label>
            <label className="au-field">Kategori
              <select value={form.kategori} onChange={(e) => setForm({ ...form, kategori: Number(e.target.value) })}>
                {Object.entries(KATEGORI).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="au-field">Kemungkinan (1-5)
              <select value={form.kemungkinan} onChange={(e) => setForm({ ...form, kemungkinan: Number(e.target.value) })}>
                {SKALA.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label className="au-field">Dampak (1-5)
              <select value={form.dampak} onChange={(e) => setForm({ ...form, dampak: Number(e.target.value) })}>
                {SKALA.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <div className="au-field">
              <span>Skor risiko</span>
              <div><RisikoBadge skor={skorForm} /></div>
            </div>
            <div className="au-modal__actions">
              <button type="button" className="renstra-btn renstra-btn--lg" onClick={() => setForm(null)} disabled={busy}>Batal</button>
              <button type="button" className="renstra-new" onClick={() => void simpan()} disabled={busy}>
                {busy ? 'Menyimpan…' : 'Simpan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
