import { useCallback, useEffect, useState } from 'react'
import { SPI_JENIS_PENUGASAN } from '../../application/spi/SpiApprovalService'
import {
  SPI_KUNCI_UMUM,
  type SpiTemplateFase,
  type SpiTemplateLangkah,
  type SpiTemplateLangkahEdit,
} from '../../application/spi/spiTypes'
import { spiApprovalService } from '../../infrastructure/container'
import PeranAksesPanel from './PeranAksesPanel'
import PegawaiPeranTimPanel from './PegawaiPeranTimPanel'
import EksporImporPanel from './EksporImporPanel'
import RiwayatPanel from './RiwayatPanel'
import './RenstraTahunanPage.css'
import './AuditUniversePage.css'
import './PersetujuanPage.css'
import './PengaturanProsedurPage.css'

interface PengaturanProsedurPageProps {
  canEdit: boolean
  onAksesBerubah?: () => void
}

const JENIS_OPTIONS = [
  { value: SPI_JENIS_PENUGASAN.assurance, label: 'Assurance' },
  { value: SPI_JENIS_PENUGASAN.advisory, label: 'Advisory' },
  { value: SPI_JENIS_PENUGASAN.investigatif, label: 'Investigatif' },
]

const TABS = ['Templat langkah', 'Peran & akses', 'Pegawai & peran tim', 'Ekspor & impor', 'Riwayat perubahan']

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : String(error)
}

function teksPersetujuan(langkah: SpiTemplateLangkah): string {
  if (!langkah.perluPersetujuan) return 'Tidak perlu'
  if (langkah.kelompok && langkah.kelompok !== SPI_KUNCI_UMUM) return `Kelompok: ${langkah.kelompok}`
  return 'Sendiri'
}

interface LangkahForm {
  faseId: string
  id: string | null
  edit: SpiTemplateLangkahEdit
}

interface FaseForm {
  id: string | null
  nama: string
}

export default function PengaturanProsedurPage({ canEdit, onAksesBerubah }: PengaturanProsedurPageProps) {
  const [tab, setTab] = useState(0)
  const [jenis, setJenis] = useState<number>(SPI_JENIS_PENUGASAN.assurance)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [, setVersion] = useState(0)
  const [langkahForm, setLangkahForm] = useState<LangkahForm | null>(null)
  const [faseForm, setFaseForm] = useState<FaseForm | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const refresh = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let active = true
    void spiApprovalService
      .loadAll()
      .then(() => {
        if (active) refresh()
      })
      .catch((err: unknown) => {
        if (active) setError(`Gagal memuat templat: ${messageOf(err)}`)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [refresh])

  const fases = spiApprovalService.templateFor(jenis)
  const semuaLangkah = fases.flatMap(({ langkahs }) => langkahs)
  const laporanAkhir = semuaLangkah.find((l) => l.laporanAkhir)

  const run = async (action: () => Promise<void>): Promise<boolean> => {
    setBusy(true)
    setError(null)
    try {
      await action()
      refresh()
      return true
    } catch (err) {
      setError(messageOf(err))
      try {
        await spiApprovalService.loadAll()
      } catch {
        /* galat muat ulang diabaikan; galat utama sudah tampil */
      }
      refresh()
      return false
    } finally {
      setBusy(false)
    }
  }

  const bukaFaseBaru = () => {
    setFormError(null)
    setFaseForm({ id: null, nama: '' })
  }
  const simpanFase = async () => {
    if (!faseForm) return
    const nama = faseForm.nama.trim()
    if (!nama) {
      setFormError('Nama fase wajib diisi.')
      return
    }
    if (fases.some(({ fase }) => fase.id !== faseForm.id && fase.nama.trim().toLowerCase() === nama.toLowerCase())) {
      setFormError('Sudah ada fase dengan nama ini pada jenis penugasan ini.')
      return
    }
    const ok = await run(() =>
      faseForm.id ? spiApprovalService.ubahNamaFase(faseForm.id, nama) : spiApprovalService.tambahFase(jenis, nama),
    )
    if (ok) setFaseForm(null)
  }

  const hapusFase = (fase: SpiTemplateFase, jumlah: number) => {
    const pesan = jumlah > 0
      ? `Hapus fase "${fase.nama}" beserta ${jumlah} langkahnya? Penugasan yang sudah ada tidak berubah.`
      : `Hapus fase "${fase.nama}"?`
    if (!window.confirm(pesan)) return
    void run(() => spiApprovalService.hapusFase(fase.id))
  }

  const bukaLangkah = (faseId: string, langkah?: SpiTemplateLangkah) => {
    setFormError(null)
    setLangkahForm({
      faseId,
      id: langkah?.id ?? null,
      edit: {
        kode: langkah?.kode ?? '',
        rincian: langkah?.rincian ?? '',
        deliverable: langkah?.deliverable ?? '',
        subKegiatanDari: langkah?.subKegiatanDari ?? '',
        kelompok: langkah && langkah.kelompok !== SPI_KUNCI_UMUM ? langkah.kelompok : '',
        perluPersetujuan: langkah?.perluPersetujuan ?? true,
      },
    })
  }

  const simpanLangkah = async () => {
    if (!langkahForm) return
    const edit: SpiTemplateLangkahEdit = {
      kode: langkahForm.edit.kode.trim(),
      rincian: langkahForm.edit.rincian.trim(),
      deliverable: langkahForm.edit.deliverable.trim(),
      subKegiatanDari: langkahForm.edit.subKegiatanDari.trim(),
      kelompok: langkahForm.edit.kelompok.trim(),
      perluPersetujuan: langkahForm.edit.perluPersetujuan,
    }
    if (!edit.kode) return setFormError('Kode wajib diisi.')
    if (!edit.rincian) return setFormError('Rincian prosedur wajib diisi.')
    if (semuaLangkah.some((l) => l.id !== langkahForm.id && l.kode.toLowerCase() === edit.kode.toLowerCase())) {
      return setFormError(`Kode ${edit.kode} sudah dipakai langkah lain pada jenis penugasan ini.`)
    }
    const ok = await run(() =>
      langkahForm.id
        ? spiApprovalService.ubahLangkah(langkahForm.id, edit)
        : spiApprovalService.tambahLangkah(langkahForm.faseId, edit),
    )
    if (ok) setLangkahForm(null)
  }

  const hapusLangkah = (langkah: SpiTemplateLangkah) => {
    const peringatan = langkah.laporanAkhir ? ' Langkah ini adalah langkah laporan akhir; pilih penggantinya setelah dihapus.' : ''
    if (!window.confirm(`Hapus langkah ${langkah.kode} "${langkah.rincian}"?${peringatan} Penugasan yang sudah ada tidak berubah.`)) return
    void run(() => spiApprovalService.hapusLangkah(langkah.id))
  }

  return (
    <div className="renstra-page">
      <header className="renstra-head">
        <h1>Pengaturan Prosedur</h1>
        <p>Atur templat langkah, peran, akses, dan pegawai. Perubahan prosedur cukup dilakukan di sini, tanpa membangun ulang aplikasi.</p>
      </header>
      <p className="renstra-muted">
        Perubahan langsung berlaku tanpa membangun ulang aplikasi. Urutan penyetuju tiap dokumen diatur di halaman Alur Persetujuan.
      </p>

      {error && <div className="renstra-alert" role="alert">{error}</div>}

      <div className="ps-tabs" role="tablist">
        {TABS.map((label, index) => {
          const tersedia = index <= 4
          return (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={tab === index}
              className={`ps-tab${tab === index ? ' is-active' : ''}`}
              disabled={!tersedia}
              title={tersedia ? undefined : 'Belum tersedia'}
              onClick={() => setTab(index)}
            >
              {label}
            </button>
          )
        })}
      </div>

      {tab === 1 && <PeranAksesPanel canEdit={canEdit} onAksesBerubah={onAksesBerubah ?? (() => undefined)} />}

      {tab === 2 && <PegawaiPeranTimPanel canEdit={canEdit} />}

      {/* Riwayat diisi dari tabel Riwayat Konfigurasi setelah tabel itu dibuat (lihat out/spesifikasi_riwayat_konfigurasi.md). */}
      {tab === 4 && <RiwayatPanel entri={[]} />}

      {tab === 3 && <EksporImporPanel canEdit={canEdit} onAksesBerubah={onAksesBerubah ?? (() => undefined)} />}

      {tab === 0 && (
        <>
      <div className="au-toolbar">
        <select className="pn-select" value={jenis} onChange={(e) => setJenis(Number(e.target.value))} aria-label="Jenis penugasan">
          {JENIS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <span className="renstra-muted">Berlaku untuk penugasan baru. Penugasan yang sudah ada tidak berubah kecuali Anda menerapkannya.</span>
        <div className="au-toolbar__actions">
          <button type="button" className="renstra-btn renstra-btn--lg" disabled={!canEdit || busy} onClick={bukaFaseBaru}>Tambah fase</button>
          <button type="button" className="renstra-new" disabled title="Belum tersedia">Terapkan ke penugasan berjalan</button>
        </div>
      </div>

      <section className="pp-card">
        <label className="pp-laporan">
          Langkah laporan akhir (dasar keterlambatan dan waktu audit)
          <select
            className="pn-select"
            value={laporanAkhir?.id ?? ''}
            disabled={!canEdit || busy || semuaLangkah.length === 0}
            onChange={(e) => e.target.value && void run(() => spiApprovalService.aturLaporanAkhir(e.target.value, jenis))}
          >
            {!laporanAkhir && <option value="">Pilih langkah</option>}
            {semuaLangkah.map((l) => <option key={l.id} value={l.id}>Langkah {l.kode}</option>)}
          </select>
        </label>
      </section>

      {loading && <p className="renstra-muted">Memuat…</p>}
      {!loading && fases.length === 0 && <p className="renstra-muted">Belum ada fase untuk jenis penugasan ini.</p>}

      {fases.map(({ fase, langkahs }, faseIndex) => (
        <section className="pp-card" key={fase.id}>
          <div className="pp-fase__head">
            <h2>{fase.nama} <small>({langkahs.length} langkah)</small></h2>
            {canEdit && (
              <div className="pp-fase__actions">
                <button type="button" className="renstra-btn" disabled={busy} onClick={() => bukaLangkah(fase.id)}>Tambah langkah</button>
                <button type="button" className="renstra-btn" disabled={busy} onClick={() => { setFormError(null); setFaseForm({ id: fase.id, nama: fase.nama }) }}>Ubah nama</button>
                <button type="button" className="renstra-btn pp-icon" aria-label="Naikkan fase" disabled={busy || faseIndex === 0} onClick={() => void run(() => spiApprovalService.geserFase(fase.id, jenis, -1))}>↑</button>
                <button type="button" className="renstra-btn pp-icon" aria-label="Turunkan fase" disabled={busy || faseIndex === fases.length - 1} onClick={() => void run(() => spiApprovalService.geserFase(fase.id, jenis, 1))}>↓</button>
                <button type="button" className="renstra-btn renstra-btn--danger" disabled={busy} onClick={() => hapusFase(fase, langkahs.length)}>Hapus fase</button>
              </div>
            )}
          </div>
          <table className="pp-table">
            <thead>
              <tr><th>Kode</th><th>Rincian prosedur</th><th>Deliverable</th><th>Sub-kegiatan dari</th><th>Persetujuan</th><th>Aksi</th></tr>
            </thead>
            <tbody>
              {langkahs.map((langkah, index) => (
                <tr key={langkah.id}>
                  <td className="pp-kode">{langkah.kode}</td>
                  <td>{langkah.rincian}</td>
                  <td className="renstra-muted">{langkah.deliverable || '-'}</td>
                  <td className="renstra-muted">{langkah.subKegiatanDari || '-'}</td>
                  <td className="renstra-muted">{teksPersetujuan(langkah)}</td>
                  <td>
                    {canEdit && (
                      <div className="pp-aksi">
                        <button type="button" className="renstra-btn" disabled={busy} onClick={() => bukaLangkah(fase.id, langkah)}>Ubah</button>
                        <button type="button" className="renstra-btn pp-icon" aria-label="Naikkan langkah" disabled={busy || index === 0} onClick={() => void run(() => spiApprovalService.geserLangkah(langkah.id, fase.id, -1))}>↑</button>
                        <button type="button" className="renstra-btn pp-icon" aria-label="Turunkan langkah" disabled={busy || index === langkahs.length - 1} onClick={() => void run(() => spiApprovalService.geserLangkah(langkah.id, fase.id, 1))}>↓</button>
                        <button type="button" className="renstra-btn renstra-btn--danger" disabled={busy} onClick={() => hapusLangkah(langkah)}>Hapus</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {langkahs.length === 0 && (
                <tr><td colSpan={6} className="renstra-empty">Fase ini belum memiliki langkah.</td></tr>
              )}
            </tbody>
          </table>
        </section>
      ))}

        </>
      )}

      {faseForm && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={faseForm.id ? 'Ubah nama fase' : 'Tambah fase'}>
          <div className="modal au-modal">
            <div className="au-modal__head">
              <h2>{faseForm.id ? 'Ubah nama fase' : 'Tambah fase'}</h2>
              <button type="button" className="renstra-btn renstra-btn--lg" disabled={busy} onClick={() => setFaseForm(null)}>Tutup</button>
            </div>
            <label className="au-field au-field--full">Nama fase
              <input value={faseForm.nama} onChange={(e) => setFaseForm({ ...faseForm, nama: e.target.value })} />
            </label>
            {formError && <span className="au-error au-field--full" role="alert">{formError}</span>}
            <div className="au-modal__actions">
              <button type="button" className="renstra-btn renstra-btn--lg" disabled={busy} onClick={() => setFaseForm(null)}>Batal</button>
              <button type="button" className="renstra-new" disabled={busy} onClick={() => void simpanFase()}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
            </div>
          </div>
        </div>
      )}

      {langkahForm && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={langkahForm.id ? 'Ubah langkah' : 'Tambah langkah'}>
          <div className="modal au-modal">
            <div className="au-modal__head">
              <h2>{langkahForm.id ? 'Ubah langkah' : 'Tambah langkah'}</h2>
              <button type="button" className="renstra-btn renstra-btn--lg" disabled={busy} onClick={() => setLangkahForm(null)}>Tutup</button>
            </div>
            <label className="au-field">Kode
              <input value={langkahForm.edit.kode} onChange={(e) => setLangkahForm({ ...langkahForm, edit: { ...langkahForm.edit, kode: e.target.value } })} />
            </label>
            <label className="au-field">Deliverable
              <input value={langkahForm.edit.deliverable} onChange={(e) => setLangkahForm({ ...langkahForm, edit: { ...langkahForm.edit, deliverable: e.target.value } })} />
            </label>
            <label className="au-field au-field--full">Rincian prosedur
              <input value={langkahForm.edit.rincian} onChange={(e) => setLangkahForm({ ...langkahForm, edit: { ...langkahForm.edit, rincian: e.target.value } })} />
            </label>
            <label className="au-field">Sub-kegiatan dari (kode)
              <input value={langkahForm.edit.subKegiatanDari} onChange={(e) => setLangkahForm({ ...langkahForm, edit: { ...langkahForm.edit, subKegiatanDari: e.target.value } })} />
            </label>
            <label className="au-field">Kelompok persetujuan
              <input
                value={langkahForm.edit.kelompok}
                placeholder="Kosongkan bila diajukan sendiri"
                disabled={!langkahForm.edit.perluPersetujuan}
                onChange={(e) => setLangkahForm({ ...langkahForm, edit: { ...langkahForm.edit, kelompok: e.target.value } })}
              />
            </label>
            <label className="au-field au-field--full pp-check">
              <input
                type="checkbox"
                checked={langkahForm.edit.perluPersetujuan}
                onChange={(e) => setLangkahForm({ ...langkahForm, edit: { ...langkahForm.edit, perluPersetujuan: e.target.checked } })}
              />
              <span>Perlu persetujuan</span>
            </label>
            {formError && <span className="au-error au-field--full" role="alert">{formError}</span>}
            <div className="au-modal__actions">
              <button type="button" className="renstra-btn renstra-btn--lg" disabled={busy} onClick={() => setLangkahForm(null)}>Batal</button>
              <button type="button" className="renstra-new" disabled={busy} onClick={() => void simpanLangkah()}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
