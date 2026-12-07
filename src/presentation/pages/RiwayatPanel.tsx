import { formatTanggalIndonesia } from '../../application/spi/berandaCalculator'

/** Satu baris riwayat konfigurasi (akan diisi dari tabel Riwayat Konfigurasi). */
export interface RiwayatEntri {
  id: string
  /** Tanggal `YYYY-MM-DD` atau ISO. */
  tanggal: string
  oleh: string
  ringkasan: string
}

interface RiwayatPanelProps {
  entri: RiwayatEntri[]
  loading?: boolean
}

export default function RiwayatPanel({ entri, loading = false }: RiwayatPanelProps) {
  return (
    <section className="renstra-table riwayat-table">
      <table>
        <thead>
          <tr><th>Tanggal</th><th>Oleh</th><th>Perubahan</th></tr>
        </thead>
        <tbody>
          {entri.map((item) => (
            <tr key={item.id}>
              <td className="riwayat-tanggal">{formatTanggalIndonesia(item.tanggal)}</td>
              <td className="renstra-muted">{item.oleh}</td>
              <td className="riwayat-ubah">{item.ringkasan}</td>
            </tr>
          ))}
          {entri.length === 0 && (
            <tr>
              <td colSpan={3} className="renstra-empty">
                {loading ? 'Memuat…' : 'Belum ada riwayat perubahan.'}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  )
}
