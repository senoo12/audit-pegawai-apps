import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  formatTanggalIndonesia,
  hariIniJakarta,
  potongTanggal,
  susunMenungguKeputusan,
} from '../../application/spi/berandaCalculator'
import {
  NAMA_JENIS_DOKUMEN,
  type BerandaData,
  type LogPersetujuanBeranda,
  type PersetujuanBeranda,
  type TahapPersetujuanBeranda,
} from '../../application/spi/berandaTypes'
import type { SpiRole } from '../../application/spi/spiTypes'
import { berandaService, spiDataService } from '../../infrastructure/container'
import './RenstraTahunanPage.css'
import './PersetujuanPage.css'

interface PersetujuanPageProps {
  peran: SpiRole | null
  roles: SpiRole[]
  bisaUbahPersetujuan: boolean
}

type Tab = 'menunggu' | 'peran' | 'semua'

const STATUS_MENUNGGU = 10
const STATUS_DISETUJUI = 20
const STATUS_DITOLAK = 30
const KEPUTUSAN_DIAJUKAN = 10
const KEPUTUSAN_DISETUJUI = 20

const STATUS_LABEL: Record<number, { label: string; cls: string }> = {
  10: { label: 'Menunggu', cls: 'ps-status--menunggu' },
  20: { label: 'Disetujui', cls: 'ps-status--ok' },
  30: { label: 'Ditolak', cls: 'ps-status--tolak' },
}

const JENIS_UNIVERSE = 10
const JENIS_RENSTRA = 20

function errorMessage(err: unknown): string {
  return err instanceof Error && err.message ? err.message : String(err)
}

interface Baris {
  persetujuan: PersetujuanBeranda
  subjudul: string
  jenis: string
  pengaju: string
  tahapLabel: string
  log: LogPersetujuanBeranda[]
  tahap: { id: string; urutan: number; nama: string; selesai: boolean; aktif: boolean }[]
  tahapData: TahapPersetujuanBeranda[]
}

export default function PersetujuanPage({ peran, roles, bisaUbahPersetujuan }: PersetujuanPageProps) {
  const [data, setData] = useState<BerandaData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('semua')
  const [lihatId, setLihatId] = useState<string | null>(null)
  const [catatan, setCatatan] = useState('')
  const [memutuskan, setMemutuskan] = useState(false)
  const [galatKeputusan, setGalatKeputusan] = useState<string | null>(null)
  const hariIni = useMemo(() => hariIniJakarta(), [])

  const muat = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await berandaService.load())
    } catch (err) {
      setError(`Gagal memuat Persetujuan: ${errorMessage(err)}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void muat()
  }, [muat])

  const baris = useMemo<Baris[]>(() => {
    if (!data) return []
    const namaPeran = new Map(roles.map((role) => [role.id, role.nama]))
    const penugasanById = new Map(data.penugasan.map((item) => [item.id, item.nama]))
    return [...data.persetujuan]
      .sort((a, b) => potongTanggal(a.tanggalDiajukan).localeCompare(potongTanggal(b.tanggalDiajukan)))
      .map((persetujuan) => {
        const log = data.log
          .filter((entri) => entri.persetujuanId === persetujuan.id)
          .sort((a, b) => (potongTanggal(a.waktuAsli) || potongTanggal(a.tanggal)).localeCompare(
            potongTanggal(b.waktuAsli) || potongTanggal(b.tanggal),
          ) || a.id.localeCompare(b.id))
        const daftarTahap = data.tahap
          .filter((tahap) => tahap.persetujuanId === persetujuan.id)
          .sort((a, b) => a.urutan - b.urutan)
        const disetujui = log.filter((entri) => entri.keputusan === KEPUTUSAN_DISETUJUI).length
        const urutanAktif = persetujuan.status === STATUS_MENUNGGU ? disetujui + 1 : 0
        const tahap = daftarTahap.map((item) => ({
          id: item.id,
          urutan: item.urutan,
          nama: namaPeran.get(item.peranId) ?? item.namaTahap ?? '—',
          selesai: persetujuan.status === STATUS_DISETUJUI || item.urutan <= disetujui,
          aktif: item.urutan === urutanAktif,
        }))
        const aktif = tahap.find((item) => item.aktif)
        let tahapLabel = '—'
        if (persetujuan.status === STATUS_DISETUJUI) tahapLabel = 'Selesai'
        else if (persetujuan.status === STATUS_DITOLAK) tahapLabel = 'Ditolak'
        else if (aktif) tahapLabel = `Tahap ${aktif.urutan} dari ${tahap.length}: ${aktif.nama}`
        const diajukan = log.find((entri) => entri.keputusan === KEPUTUSAN_DIAJUKAN)
        return {
          persetujuan,
          subjudul: persetujuan.penugasanId ? (penugasanById.get(persetujuan.penugasanId) ?? '') : '',
          jenis: NAMA_JENIS_DOKUMEN[persetujuan.jenisDokumen] ?? '—',
          pengaju: diajukan?.pembuat ?? '',
          tahapLabel,
          log,
          tahap,
          tahapData: daftarTahap,
        }
      })
  }, [data, roles])

  const idMenunggu = useMemo(() => {
    if (!data) return new Set<string>()
    const items = susunMenungguKeputusan({ ...data, roles }, { hariIni, peran, bisaUbahPersetujuan })
    return new Set(items.map((item) => item.persetujuanId).filter((id): id is string => !!id))
  }, [data, roles, hariIni, peran, bisaUbahPersetujuan])

  const diajukanPeran = useMemo(
    () => baris.filter((item) => !!peran && item.pengaju === peran.nama),
    [baris, peran],
  )
  const menunggu = useMemo(() => baris.filter((item) => idMenunggu.has(item.persetujuan.id)), [baris, idMenunggu])

  const tampil = tab === 'menunggu' ? menunggu : tab === 'peran' ? diajukanPeran : baris
  const lihat = baris.find((item) => item.persetujuan.id === lihatId) ?? null

  /** Tahap aktif yang boleh diputuskan peran ini; hanya untuk Renstra Tahunan dan Audit Universe. */
  const tahapUntukSaya = useMemo(() => {
    if (!lihat || !peran || !bisaUbahPersetujuan) return null
    const jenis = lihat.persetujuan.jenisDokumen
    if ((jenis !== JENIS_RENSTRA && jenis !== JENIS_UNIVERSE) || lihat.persetujuan.status !== STATUS_MENUNGGU) return null
    const aktif = lihat.tahap.find((item) => item.aktif)
    const data = aktif ? lihat.tahapData.find((item) => item.id === aktif.id) : undefined
    if (!aktif || !data) return null
    const milikSaya = peran.bawaanSistem || (peran.gabunganIds ?? [peran.id]).includes(data.peranId)
    return milikSaya ? aktif : null
  }, [lihat, peran, bisaUbahPersetujuan])

  const putuskan = async (keputusan: 20 | 30) => {
    if (!lihat || !tahapUntukSaya) return
    if (keputusan === 30 && !catatan.trim()) {
      setGalatKeputusan('Isi catatan alasan penolakan.')
      return
    }
    setMemutuskan(true)
    setGalatKeputusan(null)
    try {
      await spiDataService.putuskanPersetujuan({
        persetujuanId: lihat.persetujuan.id,
        dokumen:
          lihat.persetujuan.jenisDokumen === JENIS_RENSTRA && lihat.persetujuan.renstraId
            ? { jenis: 'renstra', id: lihat.persetujuan.renstraId }
            : lihat.persetujuan.jenisDokumen === JENIS_UNIVERSE && lihat.persetujuan.universeVersiId
              ? { jenis: 'universe', id: lihat.persetujuan.universeVersiId }
              : null,
        keputusan,
        tahap: tahapUntukSaya.urutan,
        jumlahTahap: lihat.tahap.length,
        catatan: catatan.trim(),
        tanggal: hariIni,
        pembuat: tahapUntukSaya.nama,
      })
      setCatatan('')
      setLihatId(null)
      await muat()
    } catch (err) {
      setGalatKeputusan(`Gagal menyimpan keputusan: ${errorMessage(err)}`)
    } finally {
      setMemutuskan(false)
    }
  }

  const tabs: { key: Tab; label: string; jumlah: number }[] = [
    { key: 'menunggu', label: 'Menunggu keputusan saya', jumlah: menunggu.length },
    { key: 'peran', label: 'Diajukan peran saya', jumlah: diajukanPeran.length },
    { key: 'semua', label: 'Semua riwayat', jumlah: baris.length },
  ]

  return (
    <div className="renstra-page">
      <header className="renstra-head">
        <h1>Persetujuan</h1>
        <p>Dokumen yang menunggu keputusan Anda serta riwayat seluruh persetujuan.</p>
      </header>

      {error && (
        <div className="renstra-alert" role="alert">
          {error} <button type="button" className="renstra-btn" onClick={() => void muat()}>Coba lagi</button>
        </div>
      )}

      <div className="ps-tabs" role="tablist">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            className={`ps-tab${tab === item.key ? ' is-active' : ''}`}
            onClick={() => setTab(item.key)}
          >
            {item.label} <span className="ps-tab__count">{item.jumlah}</span>
          </button>
        ))}
      </div>

      <section className="renstra-table renstra-table--detail">
        <table>
          <thead>
            <tr><th>Dokumen</th><th>Jenis</th><th>Diajukan</th><th>Tahap</th><th>Status</th><th>Aksi</th></tr>
          </thead>
          <tbody>
            {tampil.map((item) => {
              const status = STATUS_LABEL[item.persetujuan.status] ?? { label: '—', cls: '' }
              return (
                <tr key={item.persetujuan.id}>
                  <td>
                    <div className="renstra-plan">{item.persetujuan.judul}</div>
                    {item.subjudul && <small className="renstra-muted">{item.subjudul}</small>}
                  </td>
                  <td>{item.jenis}</td>
                  <td>
                    <div>{formatTanggalIndonesia(item.persetujuan.tanggalDiajukan)}</div>
                    {item.pengaju && <small className="renstra-muted">{item.pengaju}</small>}
                  </td>
                  <td className="renstra-muted">{item.tahapLabel}</td>
                  <td><span className={`ps-status ${status.cls}`}>{status.label}</span></td>
                  <td>
                    <button type="button" className="renstra-btn" onClick={() => { setCatatan(''); setGalatKeputusan(null); setLihatId(item.persetujuan.id) }}>Lihat</button>
                  </td>
                </tr>
              )
            })}
            {tampil.length === 0 && (
              <tr><td colSpan={6} className="renstra-empty">{loading ? 'Memuat…' : 'Tidak ada persetujuan.'}</td></tr>
            )}
          </tbody>
        </table>
      </section>

      {lihat && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Detail persetujuan">
          <div className="modal ps-modal">
            <div className="ps-modal__head">
              <div>
                <h2>{lihat.persetujuan.judul}</h2>
                <p className="renstra-muted">
                  {lihat.jenis}{lihat.subjudul ? ` · ${lihat.subjudul}` : ''} · diajukan {formatTanggalIndonesia(lihat.persetujuan.tanggalDiajukan)}
                </p>
              </div>
              <button type="button" className="renstra-btn renstra-btn--lg" onClick={() => setLihatId(null)}>Tutup</button>
            </div>
            <h3>Tahap persetujuan</h3>
            {lihat.tahap.length === 0 ? (
              <p className="renstra-muted">Belum ada tahap tercatat.</p>
            ) : (
              <ol className="ps-tahap">
                {lihat.tahap.map((tahap) => (
                  <li key={tahap.id} className={tahap.selesai ? 'is-done' : tahap.aktif ? 'is-aktif' : ''}>
                    <span className="ps-tahap__no">{tahap.selesai ? '✓' : tahap.urutan}</span>
                    <span>{tahap.nama}{tahap.aktif ? ' · menunggu keputusan' : ''}</span>
                  </li>
                ))}
              </ol>
            )}
            {tahapUntukSaya && (
              <>
                <h3>Keputusan Anda</h3>
                <label className="au-field au-field--full">
                  Catatan {` (wajib bila menolak)`}
                  <textarea value={catatan} rows={3} onChange={(e) => setCatatan(e.target.value)} />
                </label>
                {galatKeputusan && <div className="renstra-alert" role="alert">{galatKeputusan}</div>}
                <div className="au-modal__actions">
                  <button type="button" className="renstra-btn renstra-btn--lg" disabled={memutuskan} onClick={() => void putuskan(30)}>
                    Tolak
                  </button>
                  <button type="button" className="renstra-new" disabled={memutuskan} onClick={() => void putuskan(20)}>
                    {memutuskan ? 'Menyimpan…' : 'Setujui'}
                  </button>
                </div>
              </>
            )}
            <h3>Riwayat</h3>
            {lihat.log.length === 0 ? (
              <p className="renstra-muted">Belum ada riwayat.</p>
            ) : (
              <ul className="ps-log">
                {lihat.log.map((entri) => (
                  <li key={entri.id}>
                    <strong>{entri.pembuat || 'Sistem'}</strong> {entri.keputusanLabel}
                    <small> · {formatTanggalIndonesia(potongTanggal(entri.waktuAsli) || potongTanggal(entri.tanggal))}</small>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
