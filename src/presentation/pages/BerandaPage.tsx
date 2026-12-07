import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  formatTanggalIndonesia,
  hariIniJakarta,
  susunBeranda,
} from '../../application/spi/berandaCalculator'
import { WARNA_STATUS, type BerandaData, type StatusInfo } from '../../application/spi/berandaTypes'
import type { SpiRole } from '../../application/spi/spiTypes'
import { berandaService } from '../../infrastructure/container'
import './BerandaPage.css'

interface BerandaPageProps {
  peran: SpiRole | null
  roles: SpiRole[]
  aksesSiap: boolean
  aksesError: string | null
  bisaUbahPersetujuan: boolean
  onMuatUlangAkses: () => void
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

function Badge({ status }: { status: StatusInfo }) {
  const warna = WARNA_STATUS[status.tone]
  return (
    <span className="beranda-badge" style={{ background: warna.background, color: warna.color }}>
      {status.label}
    </span>
  )
}

function Skeleton() {
  return (
    <div className="beranda-skeleton" role="status" aria-busy="true" aria-label="Memuat Beranda">
      <div className="beranda-skeleton__garis" />
      <div className="beranda-skeleton__kotak" />
      <div className="beranda-skeleton__garis" />
      <div className="beranda-skeleton__baris" />
      <div className="beranda-skeleton__baris" />
      <div className="beranda-skeleton__baris" />
      <span className="beranda-skeleton__teks">Memuat data Beranda…</span>
    </div>
  )
}

export default function BerandaPage({
  peran,
  roles,
  aksesSiap,
  aksesError,
  bisaUbahPersetujuan,
  onMuatUlangAkses,
}: BerandaPageProps) {
  const [data, setData] = useState<BerandaData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const hariIni = useMemo(() => hariIniJakarta(), [])

  const muat = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await berandaService.load())
    } catch (err) {
      setError(errorMessage(err, 'Gagal memuat data Beranda. Silakan coba lagi.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void muat()
  }, [muat])

  const model = useMemo(() => {
    if (!data) return null
    return susunBeranda(
      { ...data, roles },
      { hariIni, peran, bisaUbahPersetujuan },
    )
  }, [data, roles, hariIni, peran, bisaUbahPersetujuan])

  if (error || aksesError) {
    return (
      <div className="beranda-page">
        <header className="page-header">
          <div><h1>Beranda</h1></div>
        </header>
        <div className="alert alert-error" role="alert">
          <span>{error ?? `Gagal memuat aturan SPI: ${aksesError}`}</span>
          <button className="btn btn-ghost" onClick={() => void muat()}>
            Coba Lagi
          </button>
          {aksesError && (
            <button className="btn btn-ghost" onClick={onMuatUlangAkses}>
              Muat Ulang Akses
            </button>
          )}
        </div>
        <Skeleton />
      </div>
    )
  }

  if (loading || !aksesSiap || !model) return <Skeleton />

  const temuanTerbuka = data?.temuan.filter((item) => item.status !== 40).length ?? 0
  const metrik = [
    { label: 'Penugasan berjalan', nilai: model.ringkasan.penugasanBerjalan },
    { label: 'Penugasan terlambat', nilai: model.ringkasan.penugasanTerlambat },
    { label: 'Temuan terbuka', nilai: temuanTerbuka },
    { label: 'Temuan lewat target', nilai: model.ringkasan.temuanLeWatTarget },
    { label: 'Menunggu keputusan Anda', nilai: model.ringkasan.persetujuanMenunggu },
  ]

  return (
    <div className="beranda-page">
      <header className="beranda-heading">
        <div>
          <h1>Beranda</h1>
          <p>Ringkasan kerja SPI: penugasan berjalan, temuan terbuka, dan dokumen yang menunggu keputusan.</p>
        </div>
      </header>

      <section className="beranda-metrik" aria-label="Ringkasan Beranda">
        {metrik.map((item) => (
          <article className="beranda-metrik__item" key={item.label}>
            <span className="beranda-metrik__label">{item.label}</span>
            <span className="beranda-metrik__nilai">{item.nilai}</span>
          </article>
        ))}
      </section>

      <div className="beranda-grid">
        <section className="spi-card beranda-panel beranda-panel--perhatian">
          <div className="beranda-panel__header">
            <h2>Perlu perhatian</h2>
            <span className="beranda-panel__count">{model.perluPerhatian.length} butir</span>
          </div>
          {model.perluPerhatian.length === 0 ? (
            <p className="spi-empty">Tidak ada butir yang perlu perhatian.</p>
          ) : (
            <ul className="beranda-daftar">
              {model.perluPerhatian.map((item) => (
                <li key={item.id}>
                  <div className="beranda-daftar__utama">
                    <div>
                      <strong>{item.judul}</strong>
                      <div className="beranda-daftar__keterangan">
                        {item.keterangan} · {formatTanggalIndonesia(item.tanggal)}
                      </div>
                    </div>
                    <button type="button" className="beranda-buka">Buka</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {model.perluPerhatianSembunyi > 0 && (
            <p className="spi-note">dan {model.perluPerhatianSembunyi} butir lainnya</p>
          )}

        </section>

        <div className="beranda-kanan">
          <section className="spi-card beranda-panel beranda-progres-panel">
            <h2>Progres penugasan</h2>
            {model.progres.length === 0 ? (
              <p className="spi-empty">Belum ada penugasan.</p>
            ) : (
              <div className="beranda-progres-daftar">
                {model.progres.slice(0, 5).map((item) => (
                  <article className="beranda-progres-item" key={item.id}>
                    <div className="beranda-progres-item__judul">
                      <strong>{item.nama}</strong>
                      <Badge status={item.status} />
                    </div>
                    <div className="beranda-progres-item__bar">
                      <div className="beranda-progres" role="img" aria-label={`Progres ${item.progres}%`}>
                        <div className="beranda-progres__isi" style={{ width: `${item.progres}%` }} />
                      </div>
                    </div>
                    <div className="beranda-progres-item__meta">
                      <span>{item.progres}% · s.d. {formatTanggalIndonesia(item.tanggalRencanaSelesai)}</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="spi-card beranda-panel beranda-aktivitas-panel">
            <h2>Aktivitas persetujuan terbaru</h2>
            {model.aktivitas.length === 0 ? (
              <p className="spi-empty">Belum ada aktivitas.</p>
            ) : (
              <ol className="beranda-aktivitas">
                {model.aktivitas.slice(0, 5).map((item) => (
                  <li key={item.id}>
                    <span className="beranda-aktivitas__teks"><strong>{item.pembuat}</strong> {item.aksi} {item.judul}</span>
                    <time dateTime={item.tanggal}>{item.jenisDokumen} · {formatTanggalIndonesia(item.tanggal)}</time>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>

      <div className="beranda-grid beranda-grid--dua">
        <section className="spi-card beranda-panel">
          <h2>Penugasan berjalan</h2>
          {model.berjalan.length === 0 ? (
            <p className="spi-empty">Tidak ada penugasan berjalan.</p>
          ) : (
            <ul className="beranda-daftar">
              {model.berjalan.map((item) => (
                <li key={item.id}>
                  <div className="beranda-daftar__utama">
                    <strong>{item.nama}</strong>
                    <Badge status={item.status} />
                  </div>
                  <div className="beranda-daftar__keterangan">
                    Rencana selesai {formatTanggalIndonesia(item.tanggalRencanaSelesai)} · progres {item.progres}%
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="spi-card beranda-panel">
          <h2>Penugasan terlambat</h2>
          {model.terlambat.length === 0 ? (
            <p className="spi-empty">Tidak ada penugasan terlambat.</p>
          ) : (
            <ul className="beranda-daftar">
              {model.terlambat.map((item) => (
                <li key={item.id}>
                  <div className="beranda-daftar__utama">
                    <strong>{item.nama}</strong>
                    <Badge status={item.status} />
                  </div>
                  <div className="beranda-daftar__keterangan">
                    Rencana selesai {formatTanggalIndonesia(item.tanggalRencanaSelesai)} · progres {item.progres}%
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="spi-card beranda-panel beranda-menunggu">
        <div className="beranda-panel__header">
          <h2>Menunggu keputusan Anda</h2>
          <span className="beranda-panel__count">{model.menungguKeputusan.length} persetujuan</span>
        </div>
        {model.menungguKeputusan.length === 0 ? (
          <p className="spi-empty">Tidak ada persetujuan yang menunggu peran Anda.</p>
        ) : (
          <ul className="beranda-daftar">
            {model.menungguKeputusan.map((item) => (
              <li key={item.id}>
                <div className="beranda-daftar__utama">
                  <div>
                    <strong>{item.judul}</strong>
                    <div className="beranda-daftar__keterangan">
                      {item.tahapAktif} · diajukan {formatTanggalIndonesia(item.tanggal)}
                    </div>
                  </div>
                  <Badge status={item.status} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
