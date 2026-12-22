import { useEffect, useMemo, useState } from 'react'
import {
  bisaLihatBerkas,
  labelStatusHapusBerkas,
  pisahkanBerkasAudit,
  statusHapusBerkas,
} from '../../application/spi/berkasAudit'
import { formatWaktuIndonesia } from '../../application/spi/RiwayatKonfigurasiService'
import type { BerkasAudit } from '../../application/spi/spiTypes'
import { spiDataService } from '../../infrastructure/container'
import { BerkasPratinjau } from '../components/BerkasPratinjau'
import { paginateItems } from '../components/pagination'
import { TablePagination } from '../components/TablePagination'
import './RenstraTahunanPage.css'
import './AuditUniversePage.css'
import './PersetujuanPage.css'
import './PenugasanPage.css'
import './PenugasanDetail.css'
import './BerkasAuditPage.css'

interface BerkasAuditPageProps {
  /** Membuka detail penugasan yang memuat berkas ini. */
  onBukaPenugasan?: (penugasanId: string) => void
}

const JENIS: Record<number, { label: string; cls: string }> = {
  10: { label: 'Lampiran', cls: 'bk-jenis--lampiran' },
  20: { label: 'Output', cls: 'bk-jenis--output' },
  30: { label: 'Bukti tindak lanjut', cls: 'bk-jenis--bukti' },
  40: { label: 'Draf AI', cls: 'bk-jenis--ai' },
}

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : String(error)
}

function triggerDownload(nama: string, bytes: Uint8Array): void {
  const copy = new Uint8Array(bytes.length)
  copy.set(bytes)
  const blob = new Blob([copy.buffer], { type: 'application/octet-stream' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = nama
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export default function BerkasAuditPage({ onBukaPenugasan }: BerkasAuditPageProps) {
  const [berkas, setBerkas] = useState<BerkasAudit[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [filterJenis, setFilterJenis] = useState('')
  const [filterPenugasan, setFilterPenugasan] = useState('')
  const [riwayatQuery, setRiwayatQuery] = useState('')
  const [riwayatJenis, setRiwayatJenis] = useState('')
  const [riwayatStatus, setRiwayatStatus] = useState('')
  const [riwayatPenugasan, setRiwayatPenugasan] = useState('')
  const [berkasTab, setBerkasTab] = useState<'aktif' | 'riwayat'>('aktif')
  const [pageAktif, setPageAktif] = useState(1)
  const [pageSizeAktif, setPageSizeAktif] = useState(8)
  const [pageRiwayat, setPageRiwayat] = useState(1)
  const [pageSizeRiwayat, setPageSizeRiwayat] = useState(8)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [pratinjau, setPratinjau] = useState<{ nama: string; data: Uint8Array } | null>(null)

  useEffect(() => {
    let active = true
    void spiDataService
      .listBerkasAudit()
      .then((list) => {
        if (active) setBerkas(list)
      })
      .catch((err: unknown) => {
        if (active) setError(`Gagal memuat Berkas Audit: ${messageOf(err)}`)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const { aktif, riwayat } = useMemo(() => pisahkanBerkasAudit(berkas), [berkas])

  const penugasanOpsi = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of aktif) if (item.penugasanId) map.set(item.penugasanId, item.penugasanNama)
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1], 'id'))
  }, [aktif])

  const riwayatPenugasanOpsi = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of riwayat) {
      if (item.penugasanId) map.set(item.penugasanId, item.penugasanNama)
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1], 'id'))
  }, [riwayat])

  const tampil = useMemo(() => {
    const q = query.trim().toLowerCase()
    return aktif.filter(
      (item) =>
        (!q
          || item.nama.toLowerCase().includes(q)
          || item.penugasanNama.toLowerCase().includes(q)
          || item.langkahLabel.toLowerCase().includes(q)
          || item.temuanLabel.toLowerCase().includes(q)) &&
        (!filterJenis || String(item.jenis) === filterJenis) &&
        (!filterPenugasan || item.penugasanId === filterPenugasan),
    )
  }, [aktif, query, filterJenis, filterPenugasan])

  const riwayatTampil = useMemo(() => {
    const q = riwayatQuery.trim().toLowerCase()
    return riwayat.filter((item) => {
      const status = statusHapusBerkas(item)
      const penghapus = (item.namaPenghapus ?? 'Tidak tercatat').toLowerCase()
      if (riwayatJenis && String(item.jenis) !== riwayatJenis) return false
      if (riwayatStatus && status !== riwayatStatus) return false
      if (riwayatPenugasan && item.penugasanId !== riwayatPenugasan) return false
      if (!q) return true
      return (
        item.nama.toLowerCase().includes(q)
        || item.penugasanNama.toLowerCase().includes(q)
        || item.langkahLabel.toLowerCase().includes(q)
        || item.temuanLabel.toLowerCase().includes(q)
        || penghapus.includes(q)
      )
    })
  }, [riwayat, riwayatQuery, riwayatJenis, riwayatStatus, riwayatPenugasan])

  const riwayatAdaFilter = Boolean(
    riwayatQuery.trim() || riwayatJenis || riwayatStatus || riwayatPenugasan,
  )
  const pagedTampil = useMemo(() => paginateItems(tampil, pageAktif, pageSizeAktif), [tampil, pageAktif, pageSizeAktif])
  const pagedRiwayat = useMemo(() => paginateItems(riwayatTampil, pageRiwayat, pageSizeRiwayat), [riwayatTampil, pageRiwayat, pageSizeRiwayat])

  const jumlahAktif = (jenis: number) => aktif.filter((item) => item.jenis === jenis).length

  const lihatBerkas = async (item: BerkasAudit) => {
    if (!bisaLihatBerkas(item)) return
    setBusyId(item.id)
    setError(null)
    try {
      const bytes = await spiDataService.downloadLampiran(item.id)
      if (bytes.length === 0) {
        setError(`Isi berkas "${item.nama}" tidak ditemukan di penyimpanan.`)
        return
      }
      setPratinjau({ nama: item.nama, data: bytes })
    } catch (err) {
      setError(`Gagal membuka berkas "${item.nama}": ${messageOf(err)}`)
    } finally {
      setBusyId(null)
    }
  }

  const unduhBerkas = async (item: BerkasAudit) => {
    if (!bisaLihatBerkas(item)) return
    setBusyId(item.id)
    setError(null)
    try {
      const bytes = await spiDataService.downloadLampiran(item.id)
      if (bytes.length === 0) {
        setError(`Isi berkas "${item.nama}" tidak ditemukan di penyimpanan.`)
        return
      }
      triggerDownload(item.nama, bytes)
    } catch (err) {
      setError(`Gagal mengunduh berkas "${item.nama}": ${messageOf(err)}`)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="renstra-page">
      <header className="renstra-head">
        <h1>Berkas Audit</h1>
        <p>Semua lampiran, output langkah, dan bukti tindak lanjut dari seluruh penugasan beserta riwayat berkas yang dihapus.</p>
      </header>

      {error && <div className="renstra-alert" role="alert">{error}</div>}

      <div className="pd-tiles bk-tiles">
        <div className="renstra-tile"><span>Total berkas aktif</span><strong>{aktif.length}</strong></div>
        <div className="renstra-tile"><span>Lampiran</span><strong>{jumlahAktif(10)}</strong></div>
        <div className="renstra-tile"><span>Output langkah</span><strong>{jumlahAktif(20)}</strong></div>
        <div className="renstra-tile"><span>Bukti tindak lanjut</span><strong>{jumlahAktif(30)}</strong></div>
        <div className="renstra-tile"><span>Riwayat dihapus</span><strong>{riwayat.length}</strong></div>
      </div>

      <div className="ps-tabs" role="tablist" aria-label="Kategori berkas audit">
        <button
          type="button"
          role="tab"
          aria-selected={berkasTab === 'aktif'}
          className={`ps-tab${berkasTab === 'aktif' ? ' is-active' : ''}`}
          onClick={() => setBerkasTab('aktif')}
        >
          Berkas aktif <span className="ps-tab__count">{aktif.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={berkasTab === 'riwayat'}
          className={`ps-tab${berkasTab === 'riwayat' ? ' is-active' : ''}`}
          onClick={() => setBerkasTab('riwayat')}
        >
          Riwayat berkas dihapus <span className="ps-tab__count">{riwayat.length}</span>
        </button>
      </div>

      {berkasTab === 'aktif' && (
        <>
          <div className="au-toolbar">
            <input
              type="search"
              className="au-search"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPageAktif(1) }}
              placeholder="Cari nama berkas, penugasan, atau asal"
              aria-label="Cari nama berkas"
            />
            <select className="pn-select" value={filterJenis} onChange={(e) => { setFilterJenis(e.target.value); setPageAktif(1) }} aria-label="Filter jenis">
              <option value="">Semua jenis</option>
              {Object.entries(JENIS).map(([value, item]) => <option key={value} value={value}>{item.label}</option>)}
            </select>
            <select className="pn-select bk-penugasan" value={filterPenugasan} onChange={(e) => { setFilterPenugasan(e.target.value); setPageAktif(1) }} aria-label="Filter penugasan">
              <option value="">Semua penugasan</option>
              {penugasanOpsi.map(([id, nama]) => <option key={id} value={id}>{nama}</option>)}
            </select>
          </div>

          <section className="renstra-table renstra-table--detail">
            <div className="spi-table-scroll">
            <table>
          <thead>
            <tr><th>Berkas</th><th>Jenis</th><th>Penugasan</th><th>Asal</th><th>Aksi</th></tr>
          </thead>
          <tbody>
            {pagedTampil.items.map((item) => {
              const jenis = JENIS[item.jenis]
              const dapatDilihat = bisaLihatBerkas(item)
              const sedangMuat = busyId === item.id
              return (
                <tr key={item.id}>
                  <td className="pd-rincian">
                    <strong>{item.nama}</strong>
                    {item.tanggalUpload && (
                      <div className="bk-meta-sub">Diunggah {formatWaktuIndonesia(item.tanggalUpload)}</div>
                    )}
                  </td>
                  <td>{jenis ? <span className={`bk-jenis ${jenis.cls}`}>{jenis.label}</span> : '-'}</td>
                  <td className="renstra-muted">{item.penugasanNama}</td>
                  <td className="renstra-muted">{item.temuanLabel || item.langkahLabel || '-'}</td>
                  <td>
                    <div className="bk-aksi">
                      <button
                        type="button"
                        className="renstra-btn"
                        disabled={!dapatDilihat || busyId !== null}
                        title={!dapatDilihat ? 'Berkas tidak terhubung ke data penugasan' : `Lihat isi berkas ${item.nama}`}
                        onClick={() => void lihatBerkas(item)}
                      >
                        {sedangMuat ? 'Memuat…' : 'Lihat'}
                      </button>
                      <button
                        type="button"
                        className="renstra-btn"
                        disabled={!dapatDilihat || busyId !== null}
                        title={!dapatDilihat ? 'Berkas tidak terhubung ke data penugasan' : `Unduh berkas ${item.nama}`}
                        onClick={() => void unduhBerkas(item)}
                      >
                        Unduh
                      </button>
                      {onBukaPenugasan && item.penugasanId && (
                        <button
                          type="button"
                          className="renstra-btn"
                          disabled={busyId !== null}
                          onClick={() => onBukaPenugasan(item.penugasanId)}
                        >
                          Buka penugasan
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
            {tampil.length === 0 && (
              <tr><td colSpan={5} className="renstra-empty">{loading ? 'Memuat…' : 'Tidak ada berkas aktif.'}</td></tr>
            )}
          </tbody>
        </table>
            </div>
            <TablePagination
              totalItems={tampil.length}
              page={pagedTampil.safePage}
              pageSize={pageSizeAktif}
              onPageChange={setPageAktif}
              onPageSizeChange={setPageSizeAktif}
              itemLabel="berkas"
            />
          </section>
        </>
      )}

      {berkasTab === 'riwayat' && (
      <section className="renstra-table renstra-table--detail">
        <div className="pn-riwayat-head">
          <div className="pn-riwayat-head__title">
            <h2>Riwayat Berkas Dihapus</h2>
            <small className="renstra-muted">
              Menampilkan {riwayatTampil.length} dari {riwayat.length} berkas yang dihapus atau penugasannya dihapus (dokumen tetap dapat dilihat)
            </small>
          </div>
          {riwayat.length > 0 && (
            <div className="pn-riwayat-filters" aria-label="Filter riwayat berkas dihapus">
              <input
                type="search"
                className="au-search"
                value={riwayatQuery}
                onChange={(e) => setRiwayatQuery(e.target.value)}
                placeholder="Cari berkas, nama penugasan, asal, atau penghapus…"
                aria-label="Cari riwayat berkas dihapus"
              />
              <select
                className="pn-select"
                value={riwayatJenis}
                onChange={(e) => setRiwayatJenis(e.target.value)}
                aria-label="Filter jenis riwayat berkas"
              >
                <option value="">Semua jenis</option>
                {Object.entries(JENIS).map(([value, item]) => (
                  <option key={value} value={value}>{item.label}</option>
                ))}
              </select>
              <select
                className="pn-select"
                value={riwayatStatus}
                onChange={(e) => setRiwayatStatus(e.target.value)}
                aria-label="Filter status hapus berkas"
              >
                <option value="">Semua status hapus</option>
                <option value="berkas">Berkas dihapus</option>
                <option value="penugasan">Penugasan dihapus</option>
                <option value="berkas_dan_penugasan">Berkas &amp; penugasan dihapus</option>
              </select>
              {riwayatPenugasanOpsi.length > 0 && (
                <select
                  className="pn-select bk-penugasan"
                  value={riwayatPenugasan}
                  onChange={(e) => setRiwayatPenugasan(e.target.value)}
                  aria-label="Filter penugasan riwayat berkas"
                >
                  <option value="">Semua penugasan</option>
                  {riwayatPenugasanOpsi.map(([id, nama]) => (
                    <option key={id} value={id}>{nama}</option>
                  ))}
                </select>
              )}
              {riwayatAdaFilter && (
                <button
                  type="button"
                  className="renstra-btn"
                  onClick={() => {
                    setRiwayatQuery('')
                    setRiwayatJenis('')
                    setRiwayatStatus('')
                    setRiwayatPenugasan('')
                  }}
                >
                  Reset filter
                </button>
              )}
            </div>
          )}
        </div>
        <div className="spi-table-scroll">
        <table>
          <thead>
            <tr>
              <th>Berkas</th>
              <th>Jenis</th>
              <th>Penugasan</th>
              <th>Asal</th>
              <th>Status hapus</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {pagedRiwayat.items.map((item) => {
              const jenis = JENIS[item.jenis]
              const status = statusHapusBerkas(item)
              const dapatDilihat = bisaLihatBerkas(item)
              const sedangMuat = busyId === item.id
              return (
                <tr key={item.id}>
                  <td className="pd-rincian">
                    <strong>{item.nama}</strong>
                    {item.tanggalUpload && (
                      <div className="bk-meta-sub">Diunggah {formatWaktuIndonesia(item.tanggalUpload)}</div>
                    )}
                  </td>
                  <td>{jenis ? <span className={`bk-jenis ${jenis.cls}`}>{jenis.label}</span> : '-'}</td>
                  <td>
                    <div className="bk-penugasan-nama">{item.penugasanNama}</div>
                    {item.penugasanDihapus && (
                      <div className="bk-meta-sub">Penugasan diarsipkan / dihapus</div>
                    )}
                  </td>
                  <td className="renstra-muted">{item.temuanLabel || item.langkahLabel || '-'}</td>
                  <td>
                    <span className="renstra-badge renstra-badge--tolak">
                      {labelStatusHapusBerkas(status)}
                    </span>
                    <div className="bk-meta-sub">
                      {item.tanggalDihapus ? formatWaktuIndonesia(item.tanggalDihapus) : '—'}
                      {item.namaPenghapus ? ` · ${item.namaPenghapus}` : ''}
                    </div>
                  </td>
                  <td>
                    <div className="bk-aksi">
                      <button
                        type="button"
                        className="renstra-btn"
                        disabled={!dapatDilihat || busyId !== null}
                        title={!dapatDilihat ? 'Berkas tidak terhubung ke data penugasan' : `Lihat dokumen ${item.nama}`}
                        onClick={() => void lihatBerkas(item)}
                      >
                        {sedangMuat ? 'Memuat…' : 'Lihat'}
                      </button>
                      <button
                        type="button"
                        className="renstra-btn"
                        disabled={!dapatDilihat || busyId !== null}
                        title={!dapatDilihat ? 'Berkas tidak terhubung ke data penugasan' : `Unduh dokumen ${item.nama}`}
                        onClick={() => void unduhBerkas(item)}
                      >
                        Unduh
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
            {riwayatTampil.length === 0 && (
              <tr>
                <td colSpan={6} className="renstra-empty">
                  {loading
                    ? 'Memuat…'
                    : riwayat.length === 0
                      ? 'Belum ada riwayat berkas dihapus.'
                      : 'Tidak ada riwayat berkas yang sesuai dengan filter.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
        <TablePagination
          totalItems={riwayatTampil.length}
          page={pagedRiwayat.safePage}
          pageSize={pageSizeRiwayat}
          onPageChange={setPageRiwayat}
          onPageSizeChange={setPageSizeRiwayat}
          itemLabel="riwayat berkas"
        />
      </section>
      )}

      {pratinjau && (
        <BerkasPratinjau
          nama={pratinjau.nama}
          data={pratinjau.data}
          onClose={() => setPratinjau(null)}
        />
      )}
    </div>
  )
}
