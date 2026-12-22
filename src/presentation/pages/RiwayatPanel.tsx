import { useEffect, useMemo, useState } from 'react'
import {
  formatWaktuIndonesia,
  riwayatKonfigurasiService,
  type RiwayatArea,
  type RiwayatKonfigurasiItem,
} from '../../application/spi/RiwayatKonfigurasiService'
import { paginateItems } from '../components/pagination'
import { TablePagination } from '../components/TablePagination'

export type RiwayatEntri = RiwayatKonfigurasiItem

interface RiwayatPanelProps {
  entri?: RiwayatEntri[]
  loading?: boolean
}

const AREA_OPTIONS: ('Semua' | RiwayatArea)[] = [
  'Semua',
  'Alur Persetujuan',
  'Peran & Akses',
  'Pegawai & Peran Tim',
  'Ekspor & Impor',
]

function kelasArea(area: RiwayatArea): string {
  switch (area) {
    case 'Alur Persetujuan': return 'riwayat-area--alur'
    case 'Peran & Akses': return 'riwayat-area--akses'
    case 'Pegawai & Peran Tim': return 'riwayat-area--tim'
    case 'Ekspor & Impor': return 'riwayat-area--impor'
    default: return 'riwayat-area--sistem'
  }
}

export default function RiwayatPanel({ entri, loading = false }: RiwayatPanelProps) {
  const [lokal, setLokal] = useState<RiwayatKonfigurasiItem[]>(() => riwayatKonfigurasiService.list())
  const [filterArea, setFilterArea] = useState<'Semua' | RiwayatArea>('Semua')
  const [cari, setCari] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(6)

  useEffect(() => {
    if (entri) return
    return riwayatKonfigurasiService.subscribe(() => {
      setLokal(riwayatKonfigurasiService.list())
    })
  }, [entri])

  const sumber = entri ?? lokal

  const tampil = useMemo(() => {
    const q = cari.trim().toLowerCase()
    return sumber.filter((item) => {
      if (filterArea !== 'Semua' && item.area !== filterArea) return false
      if (!q) return true
      const gabung = [
        item.ringkasan,
        item.aksi,
        item.oleh,
        item.area,
        ...item.detail.flatMap((d) => [d.label, d.sebelum ?? '', d.sesudah ?? '', d.keterangan ?? '']),
      ].join(' ').toLowerCase()
      return gabung.includes(q)
    })
  }, [sumber, filterArea, cari])
  const pagedTampil = useMemo(() => paginateItems(tampil, page, pageSize), [tampil, page, pageSize])

  return (
    <div className="riwayat-wrap">
      <div className="riwayat-toolbar">
        <input
          type="search"
          className="au-search riwayat-search"
          value={cari}
          onChange={(e) => { setCari(e.target.value); setPage(1) }}
          placeholder="Cari perubahan, pelaku, atau detail sebelum/sesudah…"
          aria-label="Cari riwayat perubahan"
        />
        <select
          className="pn-select"
          value={filterArea}
          onChange={(e) => { setFilterArea(e.target.value as 'Semua' | RiwayatArea); setPage(1) }}
          aria-label="Filter area perubahan"
        >
          {AREA_OPTIONS.map((area) => (
            <option key={area} value={area}>{area === 'Semua' ? 'Semua area' : area}</option>
          ))}
        </select>
        <span className="riwayat-count">{tampil.length} catatan</span>
      </div>

      <p className="renstra-muted riwayat-note">
        Setiap perubahan pada Alur Persetujuan, Peran &amp; Akses, Pegawai &amp; Peran Tim, dan Ekspor &amp; Impor
        tercatat otomatis beserta detail sebelum dan sesudah. Saat ini riwayat disimpan di browser perangkat ini
        sampai tabel Dataverse Riwayat Konfigurasi tersedia.
      </p>

      <section className="renstra-table riwayat-table">
        <div className="spi-table-scroll">
        <table>
          <thead>
            <tr>
              <th>Waktu</th>
              <th>Area &amp; Aksi</th>
              <th>Oleh</th>
              <th>Detail Perubahan</th>
            </tr>
          </thead>
          <tbody>
            {pagedTampil.items.map((item) => (
              <tr key={item.id}>
                <td className="riwayat-tanggal">{formatWaktuIndonesia(item.tanggal)}</td>
                <td className="riwayat-meta">
                  <span className={`riwayat-area ${kelasArea(item.area)}`}>{item.area}</span>
                  <div className="riwayat-aksi">{item.aksi}</div>
                </td>
                <td className="riwayat-oleh">{item.oleh}</td>
                <td className="riwayat-ubah">
                  <div className="riwayat-ringkasan">{item.ringkasan}</div>
                  {item.detail.length > 0 && (
                    <dl className="riwayat-detail">
                      {item.detail.map((baris, idx) => (
                        <div className="riwayat-detail__row" key={idx}>
                          <dt>{baris.label}</dt>
                          <dd>
                            {baris.sebelum !== undefined && baris.sesudah !== undefined ? (
                              <span className="riwayat-diff">
                                <span className="riwayat-val riwayat-val--before">{baris.sebelum}</span>
                                <span className="riwayat-diff__arrow" aria-hidden="true">→</span>
                                <span className="riwayat-val riwayat-val--after">{baris.sesudah}</span>
                              </span>
                            ) : baris.sebelum !== undefined ? (
                              <span className="riwayat-val riwayat-val--before">{baris.sebelum}</span>
                            ) : baris.sesudah !== undefined ? (
                              <span className="riwayat-val riwayat-val--after">{baris.sesudah}</span>
                            ) : (
                              <span>{baris.keterangan}</span>
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </td>
              </tr>
            ))}
            {tampil.length === 0 && (
              <tr>
                <td colSpan={4} className="renstra-empty">
                  {loading
                    ? 'Memuat…'
                    : sumber.length === 0
                      ? 'Belum ada riwayat perubahan yang tercatat.'
                      : 'Tidak ada riwayat yang cocok dengan filter atau pencarian.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
        <TablePagination
          totalItems={tampil.length}
          page={pagedTampil.safePage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          pageSizeOptions={[5, 6, 10, 20, 50]}
          itemLabel="catatan"
        />
      </section>
    </div>
  )
}
