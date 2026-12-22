import { useState } from 'react'
import type { BerandaChartsModel } from '../../application/spi/berandaCharts'
import './BerandaCharts.css'

interface BerandaChartsProps {
  charts: BerandaChartsModel
}

/** 1. Donut Chart: Distribusi status penugasan. */
function DonutStatusChart({ charts }: { charts: BerandaChartsModel }) {
  const [aktif, setAktif] = useState<string | null>(null)
  const radius = 64
  const keliling = 2 * Math.PI * radius
  const segmenAktif = charts.statusPenugasan.find((s) => s.key === aktif) ?? null

  const irisan = charts.statusPenugasan.reduce<{
    offset: number
    list: { key: string; label: string; nilai: number; warna: string; panjang: number; offset: number }[]
  }>((acc, seg) => {
    const panjang = charts.totalPenugasan === 0 ? 0 : (seg.nilai / charts.totalPenugasan) * keliling
    acc.list.push({ ...seg, panjang, offset: acc.offset })
    acc.offset += panjang
    return acc
  }, { offset: 0, list: [] }).list

  return (
    <article className="bchart-card">
      <div className="bchart-card__head">
        <div>
          <h3>Distribusi status penugasan</h3>
          <p>Proporsi penugasan aktif, terlambat, selesai, dan draf</p>
        </div>
        <span className="bchart-pill">{charts.totalPenugasan} total</span>
      </div>

      <div className="bchart-donut-wrap">
        <svg
          className="bchart-donut"
          viewBox="0 0 180 180"
          role="img"
          aria-label={`Distribusi ${charts.totalPenugasan} penugasan`}
        >
          <circle
            cx="90"
            cy="90"
            r={radius}
            fill="none"
            className="bchart-donut__track"
            strokeWidth="22"
          />
          {irisan.map((seg) => {
            if (seg.nilai === 0) return null
            const disorot = aktif === seg.key
            const redup = aktif !== null && !disorot
            return (
              <circle
                key={seg.key}
                cx="90"
                cy="90"
                r={radius}
                fill="none"
                stroke={seg.warna}
                strokeWidth={disorot ? 26 : 22}
                strokeDasharray={`${Math.max(0, seg.panjang - 2)} ${keliling}`}
                strokeDashoffset={-seg.offset}
                transform="rotate(-90 90 90)"
                className="bchart-donut__slice"
                style={{ opacity: redup ? 0.35 : 1 }}
                onMouseEnter={() => setAktif(seg.key)}
                onMouseLeave={() => setAktif(null)}
              />
            )
          })}
          <text x="90" y="84" textAnchor="middle" className="bchart-donut__num">
            {segmenAktif ? segmenAktif.nilai : charts.totalPenugasan}
          </text>
          <text x="90" y="104" textAnchor="middle" className="bchart-donut__lbl">
            {segmenAktif ? `${segmenAktif.label} (${segmenAktif.persen}%)` : 'Penugasan'}
          </text>
        </svg>

        <ul className="bchart-legend">
          {charts.statusPenugasan.map((seg) => (
            <li
              key={seg.key}
              className={`bchart-legend__item${aktif === seg.key ? ' is-active' : ''}`}
              onMouseEnter={() => setAktif(seg.key)}
              onMouseLeave={() => setAktif(null)}
            >
              <span className="bchart-dot" style={{ background: seg.warna }} />
              <span className="bchart-legend__label">{seg.label}</span>
              <strong className="bchart-legend__val">{seg.nilai}</strong>
              <span className="bchart-legend__pct">{seg.persen}%</span>
            </li>
          ))}
        </ul>
      </div>
    </article>
  )
}

/** 2. Grafik Temuan: Tingkat Risiko + Stacked Bar Status Penyelesaian. */
function TemuanAnalitikChart({ charts }: { charts: BerandaChartsModel }) {
  const maxRisiko = Math.max(1, ...charts.risikoTemuan.map((r) => r.nilai))
  return (
    <article className="bchart-card">
      <div className="bchart-card__head">
        <div>
          <h3>Kategori umum &amp; penyelesaian temuan</h3>
          <p>Sebaran kategori umum dan progres penutupan tindak lanjut</p>
        </div>
        <span className="bchart-pill bchart-pill--ok">{charts.persenTemuanClosed}% Closed</span>
      </div>

      <div className="bchart-section">
        <div className="bchart-section__label">Kategori umum ({charts.totalTemuan} temuan)</div>
        <div className="bchart-hbars">
          {charts.risikoTemuan.map((item) => (
            <div className="bchart-hbar" key={item.key}>
              <div className="bchart-hbar__meta">
                <span>{item.label}</span>
                <strong>{item.nilai} <small>({item.persen}%)</small></strong>
              </div>
              <div className="bchart-hbar__track">
                <div
                  className="bchart-hbar__fill"
                  style={{
                    width: item.nilai === 0 ? '0%' : `${Math.max(6, Math.round((item.nilai / maxRisiko) * 100))}%`,
                    background: item.warna,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bchart-section">
        <div className="bchart-section__label">Status tindak lanjut</div>
        <div className="bchart-stacked" role="img" aria-label={`Status temuan: ${charts.persenTemuanClosed}% closed`}>
          {charts.totalTemuan === 0 ? (
            <div className="bchart-stacked__empty" />
          ) : (
            charts.statusTemuan.map((st) => (
              st.nilai > 0 ? (
                <div
                  key={st.key}
                  className="bchart-stacked__seg"
                  style={{ width: `${(st.nilai / charts.totalTemuan) * 100}%`, background: st.warna }}
                  title={`${st.label}: ${st.nilai} (${st.persen}%)`}
                />
              ) : null
            ))
          )}
        </div>
        <div className="bchart-inline-legend">
          {charts.statusTemuan.map((st) => (
            <span className="bchart-inline-legend__item" key={st.key}>
              <span className="bchart-dot" style={{ background: st.warna }} />
              {st.label}: <strong>{st.nilai}</strong>
            </span>
          ))}
        </div>
      </div>
    </article>
  )
}

/** 3. Grafik Tren Aktivitas Persetujuan (6 Bulan Terakhir). */
function TrenPersetujuanChart({ charts }: { charts: BerandaChartsModel }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const items = charts.trenAktivitas
  const maxBar = Math.max(
    4,
    ...items.flatMap((m) => [m.diajukan, m.disetujui, m.ditolak]),
  )
  const chartW = 540
  const chartH = 136
  const padL = 28
  const padR = 12
  const padT = 10
  const padB = 24
  const plotW = chartW - padL - padR
  const plotH = chartH - padT - padB
  const stepX = plotW / Math.max(1, items.length)
  const barW = Math.min(16, (stepX - 18) / 3)

  const yPos = (val: number) => padT + plotH - (val / maxBar) * plotH
  const ticks = [0, Math.ceil(maxBar / 2), maxBar]

  const disorot = hoverIdx !== null ? items[hoverIdx] : null

  return (
    <article className="bchart-card">
      <div className="bchart-card__head">
        <div>
          <h3>Tren aktivitas persetujuan</h3>
          <p>Pengajuan, persetujuan, dan penolakan selama 6 bulan</p>
        </div>
        <div className="bchart-inline-legend">
          <span className="bchart-inline-legend__item"><span className="bchart-dot" style={{ background: '#60a5fa' }} />Diajukan</span>
          <span className="bchart-inline-legend__item"><span className="bchart-dot" style={{ background: '#34d399' }} />Disetujui</span>
          <span className="bchart-inline-legend__item"><span className="bchart-dot" style={{ background: '#ff5c82' }} />Ditolak</span>
        </div>
      </div>

      <div className="bchart-svg-wrap">
        <svg viewBox={`0 0 ${chartW} ${chartH}`} className="bchart-svg" role="img" aria-label="Grafik tren aktivitas persetujuan 6 bulan">
          {ticks.map((tick) => {
            const y = yPos(tick)
            return (
              <g key={tick}>
                <line x1={padL} y1={y} x2={chartW - padR} y2={y} className="bchart-gridline" />
                <text x={padL - 8} y={y + 4} textAnchor="end" className="bchart-axis-text">{tick}</text>
              </g>
            )
          })}

          {items.map((m, idx) => {
            const cx = padL + idx * stepX + stepX / 2
            const groupW = barW * 3 + 6
            const startX = cx - groupW / 2
            const bars = [
              { key: 'diajukan', val: m.diajukan, color: '#60a5fa' },
              { key: 'disetujui', val: m.disetujui, color: '#34d399' },
              { key: 'ditolak', val: m.ditolak, color: '#ff5c82' },
            ]
            const isHover = hoverIdx === idx
            return (
              <g
                key={m.bulanKey}
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                className="bchart-col-group"
              >
                <rect
                  x={padL + idx * stepX + 2}
                  y={padT}
                  width={stepX - 4}
                  height={plotH}
                  rx="6"
                  fill={isHover ? 'rgba(77, 198, 240, 0.08)' : 'transparent'}
                />
                {bars.map((b, bIdx) => {
                  const h = b.val === 0 ? 0 : Math.max(4, (b.val / maxBar) * plotH)
                  const x = startX + bIdx * (barW + 3)
                  const y = padT + plotH - h
                  return (
                    <rect
                      key={b.key}
                      x={x}
                      y={y}
                      width={barW}
                      height={h}
                      rx="4"
                      fill={b.color}
                      opacity={hoverIdx === null || isHover ? 0.95 : 0.45}
                    />
                  )
                })}
                <text x={cx} y={chartH - 8} textAnchor="middle" className="bchart-axis-text">
                  {m.label}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      <div className="bchart-footer-bar">
        {disorot ? (
          <span>
            <strong>{disorot.label}</strong>: {disorot.diajukan} diajukan · {disorot.disetujui} disetujui · {disorot.ditolak} ditolak
          </span>
        ) : (
          <span>Arahkan kursor ke salah satu bulan untuk melihat rincian jumlah aktivitas.</span>
        )}
      </div>
    </article>
  )
}

/** 4. Grafik Perbandingan Progres Penugasan & Persetujuan per Jenis Dokumen. */
function ProgresDokumenChart({ charts }: { charts: BerandaChartsModel }) {
  const [mode, setMode] = useState<'progres' | 'dokumen'>('progres')
  const maxDok = Math.max(1, ...charts.persetujuanPerDokumen.map((d) => d.total))

  return (
    <article className="bchart-card">
      <div className="bchart-card__head">
        <div>
          <h3>{mode === 'progres' ? 'Capaian progres penugasan' : 'Persetujuan per jenis dokumen'}</h3>
          <p>
            {mode === 'progres'
              ? 'Persentase penyelesaian langkah pada penugasan aktif'
              : 'Sebaran status disetujui, menunggu, dan ditolak per dokumen'}
          </p>
        </div>
        <div className="bchart-switch" role="tablist" aria-label="Pilih tampilan grafik">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'progres'}
            className={`bchart-switch__btn${mode === 'progres' ? ' is-active' : ''}`}
            onClick={() => setMode('progres')}
          >
            Progres
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'dokumen'}
            className={`bchart-switch__btn${mode === 'dokumen' ? ' is-active' : ''}`}
            onClick={() => setMode('dokumen')}
          >
            Dokumen
          </button>
        </div>
      </div>

      {mode === 'progres' ? (
        charts.progresPenugasan.length === 0 ? (
          <p className="bchart-empty">Belum ada penugasan untuk ditampilkan.</p>
        ) : (
          <div className="bchart-hbars">
            {charts.progresPenugasan.slice(0, 5).map((item) => (
              <div className="bchart-hbar" key={item.id}>
                <div className="bchart-hbar__meta">
                  <span className="bchart-hbar__title" title={item.nama}>{item.nama}</span>
                  <strong>
                    {item.progres}% <small>({item.selesai}/{item.total})</small>
                  </strong>
                </div>
                <div className="bchart-hbar__track">
                  <div
                    className="bchart-hbar__fill"
                    style={{
                      width: item.progres === 0 ? '0%' : `${Math.max(4, item.progres)}%`,
                      background: item.warna,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="bchart-hbars">
          {charts.persetujuanPerDokumen.map((dok) => (
            <div className="bchart-hbar" key={dok.jenis}>
              <div className="bchart-hbar__meta">
                <span>{dok.label}</span>
                <strong>
                  {dok.total} <small>({dok.disetujui} disetujui · {dok.menunggu} menunggu{dok.ditolak > 0 ? ` · ${dok.ditolak} ditolak` : ''})</small>
                </strong>
              </div>
              <div className="bchart-hbar__track bchart-hbar__track--stack">
                {dok.disetujui > 0 && (
                  <div
                    className="bchart-hbar__seg"
                    style={{ width: `${(dok.disetujui / maxDok) * 100}%`, background: '#34d399' }}
                    title={`Disetujui: ${dok.disetujui}`}
                  />
                )}
                {dok.menunggu > 0 && (
                  <div
                    className="bchart-hbar__seg"
                    style={{ width: `${(dok.menunggu / maxDok) * 100}%`, background: '#fbbf24' }}
                    title={`Menunggu: ${dok.menunggu}`}
                  />
                )}
                {dok.ditolak > 0 && (
                  <div
                    className="bchart-hbar__seg"
                    style={{ width: `${(dok.ditolak / maxDok) * 100}%`, background: '#ff5c82' }}
                    title={`Ditolak: ${dok.ditolak}`}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </article>
  )
}

export function BerandaCharts({ charts }: BerandaChartsProps) {
  return (
    <section className="bchart-grid" aria-label="Grafik ringkasan dashboard">
      <DonutStatusChart charts={charts} />
      <TemuanAnalitikChart charts={charts} />
      <TrenPersetujuanChart charts={charts} />
      <ProgresDokumenChart charts={charts} />
    </section>
  )
}
