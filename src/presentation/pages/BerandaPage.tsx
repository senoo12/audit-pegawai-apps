import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  formatTanggalIndonesia,
  hariIniJakarta,
  susunBeranda,
} from '../../application/spi/berandaCalculator'
import { susunDataGrafikBeranda } from '../../application/spi/berandaCharts'
import { WARNA_STATUS, type BerandaData, type PerluPerhatianItem, type StatusInfo } from '../../application/spi/berandaTypes'
import type { SpiRole } from '../../application/spi/spiTypes'
import { berandaService } from '../../infrastructure/container'
import { BerandaCharts } from '../components/BerandaCharts'
import './BerandaPage.css'

interface BerandaPageProps {
  peran: SpiRole | null
  roles: SpiRole[]
  aksesSiap: boolean
  aksesError: string | null
  bisaUbahPersetujuan: boolean
  pegawaiId?: string | null
  employeeName?: string
  onMuatUlangAkses: () => void
  onBukaPersetujuan?: (persetujuanId: string) => void
  onBukaPenugasan?: (penugasanId: string, tab?: 'penugasan' | 'temuan') => void
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

function Badge({ status }: { status: StatusInfo }) {
  const warna = WARNA_STATUS[status.tone]
  return (
    <span className={`beranda-badge beranda-badge--${status.tone}`} style={{ background: warna.background, color: warna.color }}>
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

type BerandaTab = 'grafik' | 'perhatian' | 'penugasan'

export default function BerandaPage({
  peran,
  roles,
  aksesSiap,
  aksesError,
  bisaUbahPersetujuan,
  pegawaiId,
  employeeName,
  onMuatUlangAkses,
  onBukaPersetujuan,
  onBukaPenugasan,
}: BerandaPageProps) {
  const [data, setData] = useState<BerandaData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<BerandaTab>('grafik')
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
      { hariIni, peran, bisaUbahPersetujuan, pegawaiId, employeeName },
    )
  }, [data, roles, hariIni, peran, bisaUbahPersetujuan, pegawaiId, employeeName])

  const charts = useMemo(() => {
    if (!data) return null
    return susunDataGrafikBeranda(data, hariIni)
  }, [data, hariIni])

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

  if (loading || !aksesSiap || !model || !charts) return <Skeleton />

  const temuanTerbuka = data?.temuan.filter((item) => item.status !== 40).length ?? 0
  const temuanTinggiTerbuka = data?.temuan.filter((item) => item.status !== 40 && item.tingkatRisiko === 10).length ?? 0
  const metrik: { label: string; nilai: number; sub: string; tone: string; targetTab: BerandaTab }[] = [
    {
      label: 'Penugasan berjalan',
      nilai: model.ringkasan.penugasanBerjalan,
      sub: `dari ${charts.totalPenugasan} total penugasan`,
      tone: 'cyan',
      targetTab: 'penugasan',
    },
    {
      label: 'Penugasan terlambat',
      nilai: model.ringkasan.penugasanTerlambat,
      sub: model.ringkasan.penugasanTerlambat > 0 ? 'perlu tindak lanjut segera' : 'semua sesuai jadwal',
      tone: model.ringkasan.penugasanTerlambat > 0 ? 'rose' : 'emerald',
      targetTab: 'penugasan',
    },
    {
      label: 'Temuan terbuka',
      nilai: temuanTerbuka,
      sub: temuanTinggiTerbuka > 0 ? `${temuanTinggiTerbuka} kategori mayor` : `${charts.persenTemuanClosed}% sudah closed`,
      tone: 'amber',
      targetTab: 'grafik',
    },
    {
      label: 'Temuan lewat target',
      nilai: model.ringkasan.temuanLeWatTarget,
      sub: model.ringkasan.temuanLeWatTarget > 0 ? 'melewati tanggal target' : 'tidak ada yang lewat',
      tone: model.ringkasan.temuanLeWatTarget > 0 ? 'rose' : 'emerald',
      targetTab: 'perhatian',
    },
    {
      label: 'Menunggu keputusan Anda',
      nilai: model.ringkasan.persetujuanMenunggu,
      sub: `peran ${model.namaPeran}`,
      tone: 'violet',
      targetTab: 'perhatian',
    },
  ]

  const jumlahPerhatian = model.perluPerhatian.length + model.menungguKeputusan.length
  const jumlahPenugasan = model.berjalan.length + model.terlambat.length

  const temuanPenugasanById = new Map(
    (data?.temuan ?? []).filter((t) => t.penugasanId).map((t) => [t.id, t.penugasanId as string]),
  )

  const targetItemPerhatian = (
    item: Pick<PerluPerhatianItem, 'persetujuanId' | 'penugasanId' | 'temuanId'>,
  ): { aksi: () => void; judul: string } | null => {
    if (item.persetujuanId) {
      if (!onBukaPersetujuan) return null
      return {
        aksi: () => onBukaPersetujuan(item.persetujuanId as string),
        judul: 'Buka pengajuan di halaman Persetujuan',
      }
    }
    if (item.temuanId) {
      if (!onBukaPenugasan) return null
      const penugasanId = item.penugasanId ?? temuanPenugasanById.get(item.temuanId) ?? null
      if (!penugasanId) return null
      return {
        aksi: () => onBukaPenugasan(penugasanId, 'temuan'),
        judul: 'Buka tab Temuan pada detail penugasan',
      }
    }
    if (item.penugasanId) {
      if (!onBukaPenugasan) return null
      return {
        aksi: () => onBukaPenugasan(item.penugasanId as string, 'penugasan'),
        judul: 'Buka detail penugasan',
      }
    }
    return null
  }

  return (
    <div className="beranda-page">
      <header className="beranda-heading">
        <div>
          <h1>Dashboard SPI</h1>
          <p>Ringkasan analitik penugasan, temuan audit, tren persetujuan, dan tindak lanjut prioritas.</p>
        </div>
        <div className="beranda-heading__meta">
          <span className="beranda-chip">{model.namaPeran}</span>
          <span className="beranda-chip beranda-chip--muted">{formatTanggalIndonesia(model.hariIni)}</span>
          <button type="button" className="beranda-buka" onClick={() => void muat()}>
            Muat ulang
          </button>
        </div>
      </header>

      <section className="beranda-metrik" aria-label="Ringkasan Beranda">
        {metrik.map((item) => (
          <button
            type="button"
            className={`beranda-metrik__item beranda-metrik__item--${item.tone}${tab === item.targetTab ? ' is-linked' : ''}`}
            key={item.label}
            onClick={() => setTab(item.targetTab)}
            title={`Lihat bagian ${item.targetTab === 'grafik' ? 'Analitik & Grafik' : item.targetTab === 'perhatian' ? 'Perhatian & Persetujuan' : 'Penugasan & Progres'}`}
          >
            <span className="beranda-metrik__label">{item.label}</span>
            <span className="beranda-metrik__nilai">{item.nilai}</span>
            <span className="beranda-metrik__sub">{item.sub}</span>
          </button>
        ))}
      </section>

      <div className="beranda-tabs" role="tablist" aria-label="Tampilan Beranda">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'grafik'}
          className={`beranda-tab${tab === 'grafik' ? ' is-active' : ''}`}
          onClick={() => setTab('grafik')}
        >
          Analitik &amp; Grafik
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'perhatian'}
          className={`beranda-tab${tab === 'perhatian' ? ' is-active' : ''}`}
          onClick={() => setTab('perhatian')}
        >
          Perhatian &amp; Persetujuan
          <span className="beranda-tab__count">{jumlahPerhatian}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'penugasan'}
          className={`beranda-tab${tab === 'penugasan' ? ' is-active' : ''}`}
          onClick={() => setTab('penugasan')}
        >
          Penugasan &amp; Progres
          <span className="beranda-tab__count">{jumlahPenugasan}</span>
        </button>
      </div>

      {tab === 'grafik' && <BerandaCharts charts={charts} />}

      {tab === 'perhatian' && (
        <div className="beranda-grid beranda-grid--dua">
          <div className="beranda-kanan">
            <section className="spi-card beranda-panel beranda-panel--perhatian">
              <div className="beranda-panel__header">
                <h2>Perlu perhatian</h2>
                <span className="beranda-panel__count">{model.perluPerhatian.length} butir</span>
              </div>
              {model.perluPerhatian.length === 0 ? (
                <p className="spi-empty">Tidak ada butir yang perlu perhatian.</p>
              ) : (
                <ul className="beranda-daftar beranda-scroll">
                  {model.perluPerhatian.map((item) => {
                    const target = targetItemPerhatian(item)
                    return (
                      <li key={item.id}>
                        <div className="beranda-daftar__utama">
                          <div>
                            <strong>{item.judul}</strong>
                            <div className="beranda-daftar__keterangan">
                              {item.keterangan} · {formatTanggalIndonesia(item.tanggal)}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="beranda-buka"
                            disabled={!target}
                            title={target ? target.judul : 'Tujuan tidak tersedia atau peran Anda tidak memiliki akses'}
                            onClick={() => target?.aksi()}
                          >
                            Buka
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
              {model.perluPerhatianSembunyi > 0 && (
                <p className="spi-note">dan {model.perluPerhatianSembunyi} butir lainnya</p>
              )}
            </section>

            <section className="spi-card beranda-panel beranda-menunggu">
              <div className="beranda-panel__header">
                <h2>Menunggu keputusan Anda</h2>
                <span className="beranda-panel__count">{model.menungguKeputusan.length} persetujuan</span>
              </div>
              {model.menungguKeputusan.length === 0 ? (
                <p className="spi-empty">Tidak ada persetujuan yang menunggu peran Anda.</p>
              ) : (
                <ul className="beranda-daftar beranda-scroll">
                  {model.menungguKeputusan.map((item) => {
                    const target = targetItemPerhatian(item)
                    return (
                      <li key={item.id}>
                        <div className="beranda-daftar__utama">
                          <div>
                            <strong>{item.judul}</strong>
                            <div className="beranda-daftar__keterangan">
                              {item.tahapAktif} · diajukan {formatTanggalIndonesia(item.tanggal)}
                            </div>
                          </div>
                          <div className="beranda-daftar__aksi">
                            <Badge status={item.status} />
                            {target && (
                              <button
                                type="button"
                                className="beranda-buka"
                                title={target.judul}
                                onClick={target.aksi}
                              >
                                Buka
                              </button>
                            )}
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          </div>

          <section className="spi-card beranda-panel beranda-aktivitas-panel">
            <div className="beranda-panel__header">
              <h2>Aktivitas persetujuan terbaru</h2>
              <span className="beranda-panel__count">{model.aktivitas.length} catatan</span>
            </div>
            {model.aktivitas.length === 0 ? (
              <p className="spi-empty">Belum ada aktivitas.</p>
            ) : (
              <ol className="beranda-aktivitas beranda-scroll beranda-scroll--tall">
                {model.aktivitas.slice(0, 8).map((item) => (
                  <li key={item.id}>
                    <span className="beranda-aktivitas__teks">
                      <strong>{item.pembuat}</strong> {item.aksi} {item.judul}
                      {item.tahap ? ` (Tahap ${item.tahap})` : ''}
                    </span>
                    {item.catatan && (
                      <div className="beranda-daftar__keterangan">Catatan: &ldquo;{item.catatan}&rdquo;</div>
                    )}
                    <time dateTime={item.tanggal}>{item.jenisDokumen} · {formatTanggalIndonesia(item.tanggal)}</time>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      )}

      {tab === 'penugasan' && (
        <div className="beranda-grid beranda-grid--tiga">
          <section className="spi-card beranda-panel beranda-progres-panel">
            <div className="beranda-panel__header">
              <h2>Progres penugasan</h2>
              <span className="beranda-panel__count">{model.progres.length}</span>
            </div>
            {model.progres.length === 0 ? (
              <p className="spi-empty">Belum ada penugasan.</p>
            ) : (
              <div className="beranda-progres-daftar beranda-scroll beranda-scroll--tall">
                {model.progres.slice(0, 8).map((item) => (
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

          <section className="spi-card beranda-panel">
            <div className="beranda-panel__header">
              <h2>Penugasan berjalan</h2>
              <span className="beranda-panel__count">{model.berjalan.length}</span>
            </div>
            {model.berjalan.length === 0 ? (
              <p className="spi-empty">Tidak ada penugasan berjalan.</p>
            ) : (
              <ul className="beranda-daftar beranda-scroll beranda-scroll--tall">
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
            <div className="beranda-panel__header">
              <h2>Penugasan terlambat</h2>
              <span className="beranda-panel__count">{model.terlambat.length}</span>
            </div>
            {model.terlambat.length === 0 ? (
              <p className="spi-empty">Tidak ada penugasan terlambat.</p>
            ) : (
              <ul className="beranda-daftar beranda-scroll beranda-scroll--tall">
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
      )}
    </div>
  )
}
