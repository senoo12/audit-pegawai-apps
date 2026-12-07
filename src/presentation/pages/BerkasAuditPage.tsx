import { useEffect, useMemo, useState } from 'react'
import type { BerkasAudit } from '../../application/spi/spiTypes'
import { spiDataService } from '../../infrastructure/container'
import './RenstraTahunanPage.css'
import './AuditUniversePage.css'
import './PenugasanPage.css'
import './PenugasanDetail.css'
import './BerkasAuditPage.css'

interface BerkasAuditPageProps {
  /** Membuka detail penugasan yang memuat langkah berkas ini. */
  onBukaPenugasan?: (penugasanId: string) => void
  /** Membuka detail temuan asal bukti tindak lanjut. */
  onBukaTemuan?: (temuanId: string) => void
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

export default function BerkasAuditPage({ onBukaPenugasan, onBukaTemuan }: BerkasAuditPageProps) {
  const [berkas, setBerkas] = useState<BerkasAudit[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [filterJenis, setFilterJenis] = useState('')
  const [filterPenugasan, setFilterPenugasan] = useState('')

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

  const penugasanOpsi = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of berkas) if (item.penugasanId) map.set(item.penugasanId, item.penugasanNama)
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [berkas])

  const tampil = useMemo(() => {
    const q = query.trim().toLowerCase()
    return berkas.filter(
      (item) =>
        (!q || item.nama.toLowerCase().includes(q)) &&
        (!filterJenis || String(item.jenis) === filterJenis) &&
        (!filterPenugasan || item.penugasanId === filterPenugasan),
    )
  }, [berkas, query, filterJenis, filterPenugasan])

  const jumlah = (jenis: number) => berkas.filter((item) => item.jenis === jenis).length

  return (
    <div className="renstra-page">
      <header className="renstra-head">
        <h1>Berkas Audit</h1>
        <p>Semua lampiran, output langkah, dan bukti tindak lanjut dari seluruh penugasan di satu tempat.</p>
      </header>

      {error && <div className="renstra-alert" role="alert">{error}</div>}

      <div className="pd-tiles tm-tiles">
        <div className="renstra-tile"><span>Total berkas</span><strong>{berkas.length}</strong></div>
        <div className="renstra-tile"><span>Lampiran</span><strong>{jumlah(10)}</strong></div>
        <div className="renstra-tile"><span>Output langkah</span><strong>{jumlah(20)}</strong></div>
        <div className="renstra-tile"><span>Bukti tindak lanjut</span><strong>{jumlah(30)}</strong></div>
        <div className="renstra-tile"><span>Ukuran total</span><strong>—</strong></div>
      </div>

      <div className="au-toolbar">
        <input type="search" className="au-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari nama berkas" aria-label="Cari nama berkas" />
        <select className="pn-select" value={filterJenis} onChange={(e) => setFilterJenis(e.target.value)} aria-label="Filter jenis">
          <option value="">Semua jenis</option>
          {Object.entries(JENIS).map(([value, item]) => <option key={value} value={value}>{item.label}</option>)}
        </select>
        <select className="pn-select bk-penugasan" value={filterPenugasan} onChange={(e) => setFilterPenugasan(e.target.value)} aria-label="Filter penugasan">
          <option value="">Semua penugasan</option>
          {penugasanOpsi.map(([id, nama]) => <option key={id} value={id}>{nama}</option>)}
        </select>
      </div>

      <section className="renstra-table renstra-table--detail">
        <table>
          <thead>
            <tr><th>Berkas</th><th>Jenis</th><th>Penugasan</th><th>Asal</th><th>Aksi</th></tr>
          </thead>
          <tbody>
            {tampil.map((item) => {
              const jenis = JENIS[item.jenis]
              const dariTemuan = !!item.temuanId
              return (
                <tr key={item.id}>
                  <td className="pd-rincian"><strong>{item.nama}</strong></td>
                  <td>{jenis ? <span className={`bk-jenis ${jenis.cls}`}>{jenis.label}</span> : '-'}</td>
                  <td className="renstra-muted">{item.penugasanNama}</td>
                  <td className="renstra-muted">{item.temuanLabel || item.langkahLabel || '-'}</td>
                  <td>
                    <div className="bk-aksi">
                      <button type="button" className="renstra-btn" disabled title="Membuka isi berkas belum tersedia">Lihat</button>
                      {dariTemuan ? (
                        <button type="button" className="renstra-btn" disabled={!onBukaTemuan} onClick={() => item.temuanId && onBukaTemuan?.(item.temuanId)}>Buka temuan</button>
                      ) : (
                        <button type="button" className="renstra-btn" disabled={!onBukaPenugasan || !item.penugasanId} onClick={() => onBukaPenugasan?.(item.penugasanId)}>Buka langkah</button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
            {tampil.length === 0 && (
              <tr><td colSpan={5} className="renstra-empty">{loading ? 'Memuat…' : 'Tidak ada berkas.'}</td></tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  )
}
