import { useEffect, useMemo, useState } from 'react'
import {
  Asdp_spi_audit_universesasdp_spi_kategori as KATEGORI_AU,
} from '../../generated/models/Asdp_spi_audit_universesModel'
import {
  Asdp_spi_langkahsasdp_spi_status_persetujuan as STATUS_LANGKAH,
} from '../../generated/models/Asdp_spi_langkahsModel'
import {
  Asdp_spi_penugasansasdp_spi_jenis as JENIS_PENUGASAN,
  Asdp_spi_penugasansasdp_spi_status_persetujuan as STATUS_PENUGASAN,
} from '../../generated/models/Asdp_spi_penugasansModel'
import {
  Asdp_spi_renstra_itemsasdp_spi_triwulan as TRIWULAN,
} from '../../generated/models/Asdp_spi_renstra_itemsModel'
import {
  Asdp_spi_renstrasasdp_spi_status as STATUS_RENSTRA,
} from '../../generated/models/Asdp_spi_renstrasModel'
import {
  Asdp_spi_temuansasdp_spi_status as STATUS_TEMUAN,
} from '../../generated/models/Asdp_spi_temuansModel'
import { infoKategoriUmum } from '../../application/spi/penugasanDetailTabs'
import {
  Asdp_spi_universe_versisasdp_spi_status as STATUS_VERSI,
} from '../../generated/models/Asdp_spi_universe_versisModel'
import { formatTanggalIndonesia } from '../../application/spi/berandaCalculator'
import type { PersetujuanBeranda } from '../../application/spi/berandaTypes'
import {
  AWALAN_BUKTI_BIAYA,
  adalahExtendLangkah,
  adalahExtendPenugasan,
  adalahHapusPenugasan,
  adalahRealisasiBiaya,
  namaTampilPersetujuan,
  type DetailPengajuanPreview,
} from '../../application/spi/persetujuanPreview'
import { bersihkanCatatanExtend } from '../../application/spi/penugasanExtend'
import { parsePerubahanPenugasan, type RingkasanPerubahan } from '../../application/spi/perubahanTracker'
import { formatWaktuIndonesia } from '../../application/spi/RiwayatKonfigurasiService'
import type { AuditUniverseRecord, LangkahDetail } from '../../application/spi/spiTypes'

export interface PersetujuanPreviewModalProps {
  persetujuan: PersetujuanBeranda
  jenisLabel: string
  subjudul: string
  pengaju: string
  statusBadge: { label: string; cls: string }
  detail: DetailPengajuanPreview | null
  loading: boolean
  error: string | null
  dokumenBusy: boolean
  dokumenError: string | null
  /** True bila pratinjau file (Word/Excel/PDF) sedang terbuka di atas modal ini. */
  adaPratinjauBerkas: boolean
  /** Tampilkan tombol untuk langsung membuka modal Detail & Keputusan (bila dibuka dari tabel). */
  onBukaKeputusan?: () => void
  menungguSaya?: boolean
  onRetry: () => void
  onLihatBerkas: (berkas: { id: string; nama: string }) => void
  onUnduhBerkas: (berkas: { id: string; nama: string }) => void
  onClose: () => void
}

const JENIS_RENSTRA_GRUP: { jenis: number; judul: string }[] = [
  { jenis: 10, judul: 'Audit asurans' },
  { jenis: 20, judul: 'Jasa advisori' },
  { jenis: 30, judul: 'Audit investigatif' },
]

const RISIKO_BADGE: Record<number, { label: string; cls: string }> = {
  10: { label: 'Tinggi', cls: 'renstra-risk--tinggi' },
  20: { label: 'Sedang', cls: 'renstra-risk--sedang' },
  30: { label: 'Rendah', cls: 'renstra-risk--rendah' },
}

function tingkatDariSkor(skor: number): { key: 'tinggi' | 'sedang' | 'rendah'; label: string } {
  if (skor >= 15) return { key: 'tinggi', label: 'Tinggi' }
  if (skor >= 8) return { key: 'sedang', label: 'Sedang' }
  return { key: 'rendah', label: 'Rendah' }
}

function grupLangkahPerFase(langkah: LangkahDetail[]): { fase: string; items: LangkahDetail[] }[] {
  const map = new Map<string, LangkahDetail[]>()
  for (const item of langkah) {
    const key = item.fase || 'Tanpa fase'
    const list = map.get(key) ?? []
    list.push(item)
    map.set(key, list)
  }
  return [...map.entries()].map(([fase, items]) => ({ fase, items }))
}

function DiffSummaryBar({
  perubahan,
  hanyaBerubah,
  onToggle,
}: {
  perubahan: RingkasanPerubahan
  hanyaBerubah: boolean
  onToggle: () => void
}) {
  if (!perubahan.hasDiff) return null
  return (
    <div className="ps-diff-bar" role="status">
      <div className="ps-diff-bar__badges">
        <strong>Perubahan yang diajukan:</strong>
        {perubahan.ditambah.length > 0 && (
          <span className="ps-diff-badge ps-diff-badge--added">+{perubahan.ditambah.length} Ditambah</span>
        )}
        {perubahan.diubah.length > 0 && (
          <span className="ps-diff-badge ps-diff-badge--changed">~{perubahan.diubah.length} Diubah</span>
        )}
        {perubahan.dihapus.length > 0 && (
          <span className="ps-diff-badge ps-diff-badge--removed">-{perubahan.dihapus.length} Dihapus</span>
        )}
      </div>
      <button type="button" className="renstra-btn" onClick={onToggle}>
        {hanyaBerubah ? 'Tampilkan semua item' : `Hanya yang berubah (${perubahan.totalPerubahan})`}
      </button>
    </div>
  )
}

export function PersetujuanPreviewModal({
  persetujuan,
  jenisLabel,
  subjudul,
  pengaju,
  statusBadge,
  detail,
  loading,
  error,
  dokumenBusy,
  dokumenError,
  adaPratinjauBerkas,
  onBukaKeputusan,
  menungguSaya = false,
  onRetry,
  onLihatBerkas,
  onUnduhBerkas,
  onClose,
}: PersetujuanPreviewModalProps) {
  const [hanyaBerubah, setHanyaBerubah] = useState(false)

  useEffect(() => {
    if (adaPratinjauBerkas) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [adaPratinjauBerkas, onClose])

  const labelJenis = adalahRealisasiBiaya(persetujuan)
    ? 'Realisasi Biaya'
    : adalahHapusPenugasan(persetujuan)
      ? 'Hapus Penugasan'
      : adalahExtendPenugasan(persetujuan)
        ? 'Extend Deadline'
        : adalahExtendLangkah(persetujuan)
          ? 'Extend Deadline Langkah'
          : jenisLabel

  const auById = useMemo(() => {
    if (detail?.kind !== 'renstra') return new Map<string, AuditUniverseRecord>()
    return new Map(detail.auditUniverse.map((au) => [au.id, au]))
  }, [detail])

  const perubahanPenugasan = useMemo(
    () => (detail?.kind === 'penugasan' ? parsePerubahanPenugasan(detail.catatanPengajuan) : null),
    [detail],
  )

  const isCompactPreview =
    loading ||
    !!error ||
    !detail ||
    detail.kind === 'realisasiBiaya' ||
    detail.kind === 'extendDeadline' ||
    detail.kind === 'outputLangkah' ||
    detail.kind === 'temuan' ||
    detail.kind === 'tidakTersedia'

  return (
    <div
      className="overlay ps-preview-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview pengajuan ${namaTampilPersetujuan(persetujuan.judul)}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className={`modal ps-preview-modal${isCompactPreview ? ' ps-preview-modal--compact' : ''}`}>
        <div className="ps-modal__head ps-preview__head">
          <div className="ps-preview__title-wrap">
            <div className="ps-preview__badges">
              <span className="ps-preview__jenis">{labelJenis}</span>
              <span className={`ps-status ps-status--sm ${statusBadge.cls}`}>{statusBadge.label}</span>
            </div>
            <h2>{namaTampilPersetujuan(persetujuan.judul)}</h2>
            <p className="renstra-muted">
              {subjudul ? `${subjudul} · ` : ''}
              Diajukan {formatTanggalIndonesia(persetujuan.tanggalDiajukan)}
              {pengaju ? ` oleh ${pengaju}` : ''}
            </p>
          </div>
          <div className="ps-modal__head-actions">
            {onBukaKeputusan && (
              <button
                type="button"
                className={menungguSaya ? 'renstra-new' : 'renstra-btn renstra-btn--lg'}
                onClick={onBukaKeputusan}
              >
                {menungguSaya ? 'Beri keputusan' : 'Lihat alur'}
              </button>
            )}
            <button type="button" className="renstra-btn renstra-btn--lg" onClick={onClose}>
              Tutup
            </button>
          </div>
        </div>

        <div className="ps-preview__body">
          {loading && <div className="ps-preview__state">Memuat detail yang diajukan…</div>}

          {!loading && error && (
            <div className="renstra-alert" role="alert">
              {error}{' '}
              <button type="button" className="renstra-btn" onClick={onRetry}>
                Coba lagi
              </button>
            </div>
          )}

          {!loading && !error && detail?.kind === 'tidakTersedia' && (
            <div className="ps-preview__empty">{detail.pesan}</div>
          )}

          {!loading && !error && detail?.kind === 'universe' && (() => {
            const diff = detail.perubahan
            const urutanTampil = diff.hasDiff
              ? [...detail.items].sort((a, b) => {
                  const bobot = (id: string) => (diff.ditambahIds.has(id) ? 0 : diff.diubahById.has(id) ? 1 : 2)
                  return bobot(a.id) - bobot(b.id)
                })
              : detail.items
            const barisTampil = hanyaBerubah && diff.hasDiff
              ? urutanTampil.filter((item) => diff.ditambahIds.has(item.id) || diff.diubahById.has(item.id))
              : urutanTampil
            return (
              <div className="ps-preview__section">
                <div className="ps-preview__meta-bar">
                  <span>
                    Versi daftar: <strong>{detail.versi?.nama ?? '—'}</strong>
                  </span>
                  {detail.versi && (
                    <span>
                      Status daftar:{' '}
                      <strong>{STATUS_VERSI[detail.versi.status as keyof typeof STATUS_VERSI] ?? '—'}</strong>
                    </span>
                  )}
                </div>

                <DiffSummaryBar
                  perubahan={diff}
                  hanyaBerubah={hanyaBerubah}
                  onToggle={() => setHanyaBerubah((v) => !v)}
                />

                <div className="ps-preview__tiles">
                  <div className="renstra-tile">
                    <span>Total objek</span>
                    <strong>{detail.ringkasan.total}</strong>
                  </div>
                  <div className="renstra-tile">
                    <span>Risiko tinggi</span>
                    <strong>{detail.ringkasan.tinggi}</strong>
                  </div>
                  <div className="renstra-tile">
                    <span>Risiko sedang</span>
                    <strong>{detail.ringkasan.sedang}</strong>
                  </div>
                  <div className="renstra-tile">
                    <span>Risiko rendah</span>
                    <strong>{detail.ringkasan.rendah}</strong>
                  </div>
                </div>

                <div className="renstra-table renstra-table--detail ps-preview__table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Objek audit</th>
                        <th>Unit / Fungsi</th>
                        <th>Kategori</th>
                        <th>Kemungkinan</th>
                        <th>Dampak</th>
                        <th>Skor risiko</th>
                        <th>Ditambahkan oleh</th>
                      </tr>
                    </thead>
                    <tbody>
                      {barisTampil.map((item) => {
                        const skor = item.skorRisiko ?? item.kemungkinan * item.dampak
                        const tingkat = tingkatDariSkor(skor)
                        const isAdded = diff.ditambahIds.has(item.id)
                        const changedInfo = diff.diubahById.get(item.id)
                        const rowCls = isAdded
                          ? 'ps-diff-row--added'
                          : changedInfo
                            ? 'ps-diff-row--changed'
                            : undefined
                        return (
                          <tr key={item.id} className={rowCls}>
                            <td>
                              <div className="renstra-plan ps-diff-title">
                                <span>{item.namaObjek}</span>
                                {isAdded && <span className="ps-diff-badge ps-diff-badge--added">Ditambah</span>}
                                {changedInfo && <span className="ps-diff-badge ps-diff-badge--changed">Diubah</span>}
                              </div>
                              {changedInfo?.rincian && (
                                <div className="ps-diff-detail">{changedInfo.rincian}</div>
                              )}
                            </td>
                            <td>{item.unitFungsi || '—'}</td>
                            <td className="ps-col-nowrap">{KATEGORI_AU[item.kategori as keyof typeof KATEGORI_AU] ?? '—'}</td>
                            <td className="ps-col-nowrap ps-col-num">{item.kemungkinan} / 5</td>
                            <td className="ps-col-nowrap ps-col-num">{item.dampak} / 5</td>
                            <td className="ps-col-nowrap">
                              <span className={`renstra-risk renstra-risk--${tingkat.key}`}>
                                {tingkat.label} · {skor}
                              </span>
                            </td>
                            <td>
                              {item.ditambahkanOleh ? (
                                <>
                                  <div>{item.ditambahkanOleh}</div>
                                  {item.jabatanPembuat && (
                                    <div className="ps-preview-sub">{item.jabatanPembuat}</div>
                                  )}
                                </>
                              ) : (
                                '—'
                              )}
                            </td>
                          </tr>
                        )
                      })}
                      {diff.dihapus.map((item) => (
                        <tr key={`del-${item.id}`} className="ps-diff-row--removed">
                          <td colSpan={7}>
                            <div className="renstra-plan ps-diff-title">
                              <span className="ps-diff-strike">{item.nama}</span>
                              <span className="ps-diff-badge ps-diff-badge--removed">Dihapus</span>
                            </div>
                            {item.rincian && <div className="ps-preview-sub">{item.rincian}</div>}
                          </td>
                        </tr>
                      ))}
                      {barisTampil.length === 0 && diff.dihapus.length === 0 && (
                        <tr>
                          <td colSpan={7} className="renstra-empty">
                            Belum ada objek audit pada versi ini.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          })()}

          {!loading && !error && detail?.kind === 'renstra' && (() => {
            const diff = detail.perubahan
            const itemsTampil = hanyaBerubah && diff.hasDiff
              ? detail.items.filter((item) => diff.ditambahIds.has(item.id) || diff.diubahById.has(item.id))
              : detail.items
            return (
              <div className="ps-preview__section">
                <div className="ps-preview__meta-bar">
                  <span>
                    PKAIT: <strong>{detail.renstra?.nama ?? `PKAIT ${detail.renstra?.tahun ?? ''}`}</strong>
                  </span>
                  {detail.renstra && (
                    <span>
                      Status:{' '}
                      <strong>{STATUS_RENSTRA[detail.renstra.status as keyof typeof STATUS_RENSTRA] ?? '—'}</strong>
                    </span>
                  )}
                </div>

                <DiffSummaryBar
                  perubahan={diff}
                  hanyaBerubah={hanyaBerubah}
                  onToggle={() => setHanyaBerubah((v) => !v)}
                />

                <div className="ps-preview__tiles">
                  {JENIS_RENSTRA_GRUP.map((grup) => {
                    const rows = detail.items.filter((item) => item.jenisPenugasan === grup.jenis)
                    const hari = rows.reduce((sum, item) => sum + item.hariKerja, 0)
                    return (
                      <div className="renstra-tile" key={grup.jenis}>
                        <span>{grup.judul}</span>
                        <strong>{rows.length} rencana</strong>
                        <small>{hari} hari-orang</small>
                      </div>
                    )
                  })}
                  <div className="renstra-tile">
                    <span>Total alokasi</span>
                    <strong>{detail.totalHari} hari-orang</strong>
                    <small>{detail.items.length} rencana</small>
                  </div>
                </div>

                <div className="renstra-table renstra-table--detail ps-preview__table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Rencana audit</th>
                        <th>Objek audit</th>
                        <th>Risiko</th>
                        <th>Waktu</th>
                        <th>Alokasi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {JENIS_RENSTRA_GRUP.map((grup) => {
                        const rows = itemsTampil.filter((item) => item.jenisPenugasan === grup.jenis)
                        if (rows.length === 0) return null
                        return [
                          <tr className="renstra-group" key={`g-${grup.jenis}`}>
                            <td colSpan={5}>
                              {grup.judul} ({rows.length})
                            </td>
                          </tr>,
                          ...rows.map((item) => {
                            const au = auById.get(item.auditUniverseId)
                            const risiko = au?.tingkatRisiko ? RISIKO_BADGE[au.tingkatRisiko] : undefined
                            const isAdded = diff.ditambahIds.has(item.id)
                            const changedInfo = diff.diubahById.get(item.id)
                            const rowCls = isAdded
                              ? 'ps-diff-row--added'
                              : changedInfo
                                ? 'ps-diff-row--changed'
                                : undefined
                            return (
                              <tr key={item.id} className={rowCls}>
                                <td className="renstra-plan">
                                  <div className="ps-diff-title">
                                    <span>{item.judul}</span>
                                    {isAdded && <span className="ps-diff-badge ps-diff-badge--added">Ditambah</span>}
                                    {changedInfo && <span className="ps-diff-badge ps-diff-badge--changed">Diubah</span>}
                                  </div>
                                  {changedInfo?.rincian && (
                                    <div className="ps-diff-detail">{changedInfo.rincian}</div>
                                  )}
                                </td>
                                <td>
                                  {au ? (
                                    <>
                                      <div>{au.namaObjek}</div>
                                      {au.unitFungsi && (
                                        <div className="ps-preview-sub">Unit: {au.unitFungsi}</div>
                                      )}
                                    </>
                                  ) : item.namaObjek ? (
                                    <div>{item.namaObjek}</div>
                                  ) : (
                                    <div className="ps-preview-sub">Tanpa objek (cadangan)</div>
                                  )}
                                </td>
                                <td className="ps-col-nowrap">
                                  {risiko ? (
                                    <span className={`renstra-risk ${risiko.cls}`}>
                                      {risiko.label} · {au?.skorRisiko ?? '-'}
                                    </span>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                                <td className="ps-col-nowrap">{TRIWULAN[item.triwulan as keyof typeof TRIWULAN] ?? '—'}</td>
                                <td className="ps-col-nowrap ps-col-num">{item.hariKerja} hari</td>
                              </tr>
                            )
                          }),
                        ]
                      })}
                      {diff.dihapus.map((item) => (
                        <tr key={`del-${item.id}`} className="ps-diff-row--removed">
                          <td colSpan={5}>
                            <div className="renstra-plan ps-diff-title">
                              <span className="ps-diff-strike">{item.nama}</span>
                              <span className="ps-diff-badge ps-diff-badge--removed">Dihapus</span>
                            </div>
                            {item.rincian && <div className="ps-preview-sub">{item.rincian}</div>}
                          </td>
                        </tr>
                      ))}
                      {itemsTampil.length === 0 && diff.dihapus.length === 0 && (
                        <tr>
                          <td colSpan={5} className="renstra-empty">
                            PKAIT ini belum memiliki item rencana.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          })()}

          {!loading && !error && detail?.kind === 'penugasan' && (
            <div className="ps-preview__section">
              {detail.penugasan.dihapus && (
                <div className="renstra-alert" role="status">
                  Penugasan ini telah dihapus dan diarsipkan
                  {detail.penugasan.namaPenghapus ? ` oleh ${detail.penugasan.namaPenghapus}` : ''}
                  {detail.penugasan.tanggalDihapus
                    ? ` (${formatWaktuIndonesia(detail.penugasan.tanggalDihapus)})`
                    : ''}
                  .
                </div>
              )}

              {detail.catatanPengajuan && (
                <div className="ps-preview__note">
                  <strong>Catatan pengajuan:</strong> {detail.catatanPengajuan}
                </div>
              )}

              <dl className="ps-preview__kv">
                <div className={perubahanPenugasan?.changedKeys.has('nama') ? 'ps-kv--changed' : undefined}>
                  <dt className="ps-diff-title">
                    <span>Nama penugasan</span>
                    {perubahanPenugasan?.changedKeys.has('nama') && <span className="ps-diff-badge ps-diff-badge--changed">Diubah</span>}
                  </dt>
                  <dd>{detail.penugasan.nama || '—'}</dd>
                  {perubahanPenugasan?.detailsByKey.nama && (
                    <div className="ps-diff-detail">{perubahanPenugasan.detailsByKey.nama.join('; ')}</div>
                  )}
                </div>
                <div>
                  <dt>Jenis penugasan</dt>
                  <dd>
                    {JENIS_PENUGASAN[detail.penugasan.jenis as keyof typeof JENIS_PENUGASAN] ?? '—'}
                  </dd>
                </div>
                <div className={perubahanPenugasan?.changedKeys.has('auditee') ? 'ps-kv--changed' : undefined}>
                  <dt className="ps-diff-title">
                    <span>Auditee</span>
                    {perubahanPenugasan?.changedKeys.has('auditee') && <span className="ps-diff-badge ps-diff-badge--changed">Diubah</span>}
                  </dt>
                  <dd>{detail.penugasan.auditee || '—'}</dd>
                  {perubahanPenugasan?.detailsByKey.auditee && (
                    <div className="ps-diff-detail">{perubahanPenugasan.detailsByKey.auditee.join('; ')}</div>
                  )}
                </div>
                <div className={perubahanPenugasan?.changedKeys.has('picAuditee') ? 'ps-kv--changed' : undefined}>
                  <dt className="ps-diff-title">
                    <span>PIC Auditee</span>
                    {perubahanPenugasan?.changedKeys.has('picAuditee') && <span className="ps-diff-badge ps-diff-badge--changed">Diubah</span>}
                  </dt>
                  <dd>{detail.penugasan.picAuditee || '—'}</dd>
                  {perubahanPenugasan?.detailsByKey.picAuditee && (
                    <div className="ps-diff-detail">{perubahanPenugasan.detailsByKey.picAuditee.join('; ')}</div>
                  )}
                </div>
                <div className={perubahanPenugasan?.changedKeys.has('periode') ? 'ps-kv--changed' : undefined}>
                  <dt className="ps-diff-title">
                    <span>Periode pelaksanaan</span>
                    {perubahanPenugasan?.changedKeys.has('periode') && <span className="ps-diff-badge ps-diff-badge--changed">Diubah</span>}
                  </dt>
                  <dd>
                    {formatTanggalIndonesia(detail.penugasan.mulai)} –{' '}
                    {formatTanggalIndonesia(detail.penugasan.rencanaSelesai)}
                  </dd>
                  {perubahanPenugasan?.detailsByKey.periode && (
                    <div className="ps-diff-detail">{perubahanPenugasan.detailsByKey.periode.join('; ')}</div>
                  )}
                </div>
                <div className={perubahanPenugasan?.changedKeys.has('itemRenstra') ? 'ps-kv--changed' : undefined}>
                  <dt className="ps-diff-title">
                    <span>Item PKAIT terkait</span>
                    {perubahanPenugasan?.changedKeys.has('itemRenstra') && <span className="ps-diff-badge ps-diff-badge--changed">Diubah</span>}
                  </dt>
                  <dd>{detail.penugasan.itemRenstraJudul || '—'}</dd>
                  {perubahanPenugasan?.detailsByKey.itemRenstra && (
                    <div className="ps-diff-detail">{perubahanPenugasan.detailsByKey.itemRenstra.join('; ')}</div>
                  )}
                </div>
                <div>
                  <dt>Status penugasan</dt>
                  <dd>
                    {STATUS_PENUGASAN[detail.penugasan.statusPersetujuan as keyof typeof STATUS_PENUGASAN] ?? '—'}
                  </dd>
                </div>
              </dl>

              <div className="ps-preview__group">
                <div className="ps-preview__section-head">
                  <h3 className="ps-diff-title">
                    <span>Tim penugasan</span>
                    <span className="ps-tab__count">{detail.penugasan.anggota.length}</span>
                    {perubahanPenugasan?.changedKeys.has('anggota') && <span className="ps-diff-badge ps-diff-badge--changed">Diubah</span>}
                  </h3>
                </div>
                {perubahanPenugasan?.detailsByKey.anggota && (
                  <div className="ps-diff-detail">{perubahanPenugasan.detailsByKey.anggota.join('; ')}</div>
                )}
                {detail.penugasan.anggota.length === 0 ? (
                  <p className="ps-preview__muted-box">Belum ada anggota tim tercatat.</p>
                ) : (
                  <div className="ps-preview__chips">
                    {detail.penugasan.anggota.map((anggota) => (
                      <div key={anggota.id} className="ps-preview__chip">
                        <strong>{anggota.nama}</strong>
                        <span>{anggota.peranTim}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="ps-preview__group">
                <div className="ps-preview__section-head">
                  <h3>Rencana tahapan &amp; langkah</h3>
                  <span className="ps-tab__count">{detail.langkah.length}</span>
                </div>
                {detail.langkah.length === 0 ? (
                  <p className="ps-preview__muted-box">Belum ada langkah kerja tercatat.</p>
                ) : (
                  <div className="renstra-table renstra-table--detail ps-preview__table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Kode</th>
                          <th>Rincian prosedur</th>
                          <th>Deliverable</th>
                          <th>Rencana selesai</th>
                          <th>Persetujuan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {grupLangkahPerFase(detail.langkah).map((grup) => [
                          <tr className="renstra-group" key={`f-${grup.fase}`}>
                            <td colSpan={5}>
                              {grup.fase} ({grup.items.length})
                            </td>
                          </tr>,
                          ...grup.items.map((l) => (
                            <tr key={l.id}>
                              <td className="renstra-plan ps-col-nowrap">{l.kode || '—'}</td>
                              <td>{l.rincian || '—'}</td>
                              <td className="renstra-muted">{l.deliverable || '—'}</td>
                              <td className="ps-col-nowrap">{l.rencanaSelesai ? formatTanggalIndonesia(l.rencanaSelesai) : '—'}</td>
                              <td className="ps-col-nowrap">
                                {l.perluPersetujuan ? (
                                  <span className="ps-log__stage">
                                    {l.kelompokPersetujuan && l.kelompokPersetujuan !== '-'
                                      ? `Ya · ${l.kelompokPersetujuan}`
                                      : 'Ya'}
                                  </span>
                                ) : (
                                  <span className="renstra-muted">Tidak</span>
                                )}
                              </td>
                            </tr>
                          )),
                        ])}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {!loading && !error && detail?.kind === 'realisasiBiaya' && (
            <div className="ps-preview__section">
              <dl className="ps-preview__kv">
                <div>
                  <dt>Penugasan</dt>
                  <dd>{detail.penugasan.nama || '—'}</dd>
                </div>
                <div>
                  <dt>Jenis penugasan</dt>
                  <dd>
                    {JENIS_PENUGASAN[detail.penugasan.jenis as keyof typeof JENIS_PENUGASAN] ?? '—'}
                  </dd>
                </div>
                <div>
                  <dt>Auditee</dt>
                  <dd>{detail.penugasan.auditee || '—'}</dd>
                </div>
                <div>
                  <dt>Periode</dt>
                  <dd>
                    {formatTanggalIndonesia(detail.penugasan.mulai)} –{' '}
                    {formatTanggalIndonesia(detail.penugasan.rencanaSelesai)}
                  </dd>
                </div>
                <div className="ps-preview__kv--highlight">
                  <dt>Nilai realisasi biaya diajukan</dt>
                  <dd className="ps-preview__amount">
                    {detail.biaya === null ? '—' : `Rp ${detail.biaya.toLocaleString('id-ID')}`}
                  </dd>
                </div>
              </dl>

              <div className="ps-preview__group">
                <div className="ps-preview__section-head">
                  <h3>Bukti realisasi biaya</h3>
                </div>
                {detail.namaBukti ? (
                  <div className="ps-preview__file-row">
                    <div className="ps-preview__file-info">
                      <span className="ps-preview__file-name">{detail.namaBukti}</span>
                    </div>
                    <div className="ps-aksi">
                      <button
                        type="button"
                        className="renstra-btn"
                        disabled={dokumenBusy}
                        onClick={() =>
                          onLihatBerkas({
                            id: `${AWALAN_BUKTI_BIAYA}${detail.penugasan.id}`,
                            nama: detail.namaBukti,
                          })
                        }
                      >
                        Lihat file
                      </button>
                      <button
                        type="button"
                        className="renstra-btn"
                        disabled={dokumenBusy}
                        onClick={() =>
                          onUnduhBerkas({
                            id: `${AWALAN_BUKTI_BIAYA}${detail.penugasan.id}`,
                            nama: detail.namaBukti,
                          })
                        }
                      >
                        Unduh
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="ps-preview__muted-box">Belum ada berkas bukti realisasi biaya.</p>
                )}
              </div>
              {dokumenError && (
                <div className="renstra-alert" role="alert">
                  {dokumenError}
                </div>
              )}
            </div>
          )}

          {!loading && !error && detail?.kind === 'extendDeadline' && (() => {
            const meta = detail.meta
            const isLangkah = meta?.mode === 'langkah' || adalahExtendLangkah(persetujuan)
            const deadlineLama =
              meta?.deadlineLama
              || (isLangkah ? detail.langkah?.rencanaSelesai : detail.penugasan.rencanaSelesai)
              || ''
            return (
              <div className="ps-preview__section">
                <div className="ps-preview__note">
                  <strong>{isLangkah ? 'Perpanjangan deadline langkah:' : 'Perpanjangan deadline penugasan:'}</strong>{' '}
                  {isLangkah
                    ? 'Setelah tahap akhir menyetujui, rencana selesai langkah akan diperbarui ke tanggal deadline baru.'
                    : 'Setelah tahap akhir menyetujui, penugasan baru dengan seluruh isi penugasan lama menggunakan deadline baru akan ditambahkan otomatis, dan tombol Extend deadline pada penugasan lama dinonaktifkan.'}
                </div>

                <dl className="ps-preview__kv">
                  <div>
                    <dt>Penugasan</dt>
                    <dd>{detail.penugasan.nama || '—'}</dd>
                  </div>
                  <div>
                    <dt>Jenis penugasan</dt>
                    <dd>{JENIS_PENUGASAN[detail.penugasan.jenis as keyof typeof JENIS_PENUGASAN] ?? '—'}</dd>
                  </div>
                  <div>
                    <dt>Auditee</dt>
                    <dd>{detail.penugasan.auditee || '—'}</dd>
                  </div>
                  {isLangkah && (
                    <div>
                      <dt>Langkah terkait</dt>
                      <dd>
                        {detail.langkah
                          ? `${detail.langkah.kode ? `${detail.langkah.kode} · ` : ''}${detail.langkah.rincian}`
                          : (meta?.mode === 'langkah' && meta.langkahKode ? `Langkah ${meta.langkahKode}` : '—')}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt>Deadline lama</dt>
                    <dd>{deadlineLama ? formatTanggalIndonesia(deadlineLama) : '—'}</dd>
                  </div>
                  <div className="ps-preview__kv--highlight">
                    <dt>Deadline baru diajukan</dt>
                    <dd className="ps-preview__amount">
                      {meta?.tanggalBaru ? formatTanggalIndonesia(meta.tanggalBaru) : '—'}
                    </dd>
                  </div>
                  {meta?.mode === 'penugasan' && (
                    <div>
                      <dt>Sesuaikan langkah terlambat</dt>
                      <dd>{meta.ikutLangkah ? 'Ya, ikut diperpanjang ke deadline baru' : 'Tidak, pertahankan rencana langkah lama'}</dd>
                    </div>
                  )}
                </dl>

                <div className="ps-preview__group">
                  <div className="ps-preview__section-head">
                    <h3>Alasan &amp; catatan pengajuan</h3>
                  </div>
                  <p className="ps-preview__muted-box" style={{ whiteSpace: 'pre-line' }}>
                    {meta?.alasan || bersihkanCatatanExtend(detail.catatanPengajuan) || 'Tidak ada catatan pengajuan.'}
                  </p>
                </div>
              </div>
            )
          })()}

          {!loading && !error && detail?.kind === 'outputLangkah' && (
            <div className="ps-preview__section">
              <dl className="ps-preview__kv">
                <div>
                  <dt>Penugasan</dt>
                  <dd>{detail.penugasan?.nama ?? (subjudul || '—')}</dd>
                </div>
                <div>
                  <dt>Fase</dt>
                  <dd>{detail.langkah[0]?.fase || '—'}</dd>
                </div>
                {detail.kelompok && (
                  <div>
                    <dt>Kelompok persetujuan</dt>
                    <dd>{detail.kelompok}</dd>
                  </div>
                )}
                {detail.penugasan && (
                  <div>
                    <dt>Auditee</dt>
                    <dd>{detail.penugasan.auditee || '—'}</dd>
                  </div>
                )}
              </dl>

              <div className="ps-preview__group">
                <div className="ps-preview__section-head">
                  <h3>Langkah yang diajukan</h3>
                  <span className="ps-tab__count">{detail.langkah.length}</span>
                </div>
                <div className="ps-preview__steps">
                  {detail.langkah.map((langkah) => (
                    <article key={langkah.id} className="ps-preview__step-card">
                      <div className="ps-preview__step-head">
                        <div className="ps-preview__step-title">
                          <strong>
                            {langkah.kode && <span className="ps-preview__code-pill">{langkah.kode}</span>}{' '}
                            {langkah.rincian}
                          </strong>
                          {langkah.deliverable && (
                            <div className="ps-preview-sub">Deliverable: {langkah.deliverable}</div>
                          )}
                        </div>
                        <span className="ps-log__stage">
                          {STATUS_LANGKAH[langkah.statusPersetujuan as keyof typeof STATUS_LANGKAH] ?? '—'}
                        </span>
                      </div>

                      <div className="ps-preview__step-meta">
                        <span>
                          Rencana selesai:{' '}
                          <strong>
                            {langkah.rencanaSelesai ? formatTanggalIndonesia(langkah.rencanaSelesai) : '—'}
                          </strong>
                        </span>
                        {langkah.realisasiSelesai && (
                          <span>
                            Realisasi selesai: <strong>{formatTanggalIndonesia(langkah.realisasiSelesai)}</strong>
                          </span>
                        )}
                      </div>

                      {langkah.ringkasanOutput.trim() && (
                        <div className="ps-preview__note">
                          <strong>Ringkasan output:</strong> {langkah.ringkasanOutput.trim()}
                        </div>
                      )}

                      <div className="ps-preview__files-block">
                        <div className="ps-preview__sublabel">Berkas output ({langkah.output.length})</div>
                        {langkah.output.length === 0 ? (
                          <p className="ps-preview__muted-box">Belum ada berkas output.</p>
                        ) : (
                          langkah.output.map((berkas) => (
                            <div key={berkas.id} className="ps-preview__file-row">
                              <div className="ps-preview__file-info">
                                <span className="ps-preview__file-name">{berkas.nama}</span>
                                {berkas.tanggalUpload && (
                                  <small className="renstra-muted">
                                    Diunggah {formatWaktuIndonesia(berkas.tanggalUpload)}
                                  </small>
                                )}
                              </div>
                              <div className="ps-aksi">
                                <button
                                  type="button"
                                  className="renstra-btn"
                                  disabled={dokumenBusy}
                                  onClick={() => onLihatBerkas(berkas)}
                                >
                                  Lihat file
                                </button>
                                <button
                                  type="button"
                                  className="renstra-btn"
                                  disabled={dokumenBusy}
                                  onClick={() => onUnduhBerkas(berkas)}
                                >
                                  Unduh
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      {langkah.lampiran.length > 0 && (
                        <div className="ps-preview__files-block">
                          <div className="ps-preview__sublabel">
                            Lampiran pendukung ({langkah.lampiran.length})
                          </div>
                          {langkah.lampiran.map((berkas) => (
                            <div key={berkas.id} className="ps-preview__file-row">
                              <div className="ps-preview__file-info">
                                <span className="ps-preview__file-name">{berkas.nama}</span>
                              </div>
                              <div className="ps-aksi">
                                <button
                                  type="button"
                                  className="renstra-btn"
                                  disabled={dokumenBusy}
                                  onClick={() => onLihatBerkas(berkas)}
                                >
                                  Lihat file
                                </button>
                                <button
                                  type="button"
                                  className="renstra-btn"
                                  disabled={dokumenBusy}
                                  onClick={() => onUnduhBerkas(berkas)}
                                >
                                  Unduh
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </div>

              {dokumenError && (
                <div className="renstra-alert" role="alert">
                  {dokumenError}
                </div>
              )}
            </div>
          )}

          {!loading && !error && detail?.kind === 'extendDeadline' && (() => {
            const meta = detail.meta
            const isLangkah = meta?.mode === 'langkah' || adalahExtendLangkah(persetujuan)
            const deadlineLama =
              meta?.deadlineLama
              || (isLangkah ? detail.langkah?.rencanaSelesai : detail.penugasan.rencanaSelesai)
              || ''
            return (
              <div className="ps-preview__section">
                <div className="ps-preview__note">
                  <strong>{isLangkah ? 'Perpanjangan deadline langkah:' : 'Perpanjangan deadline penugasan:'}</strong>{' '}
                  {isLangkah
                    ? 'Setelah tahap akhir menyetujui, rencana selesai langkah akan diperbarui ke tanggal deadline baru.'
                    : 'Setelah tahap akhir menyetujui, penugasan baru dengan seluruh isi penugasan lama menggunakan deadline baru akan ditambahkan otomatis, dan tombol Extend deadline pada penugasan lama dinonaktifkan.'}
                </div>

                <dl className="ps-preview__kv">
                  <div>
                    <dt>Penugasan</dt>
                    <dd>{detail.penugasan.nama || '—'}</dd>
                  </div>
                  <div>
                    <dt>Jenis penugasan</dt>
                    <dd>{JENIS_PENUGASAN[detail.penugasan.jenis as keyof typeof JENIS_PENUGASAN] ?? '—'}</dd>
                  </div>
                  <div>
                    <dt>Auditee</dt>
                    <dd>{detail.penugasan.auditee || '—'}</dd>
                  </div>
                  {isLangkah && (
                    <div>
                      <dt>Langkah terkait</dt>
                      <dd>
                        {detail.langkah
                          ? `${detail.langkah.kode ? `${detail.langkah.kode} · ` : ''}${detail.langkah.rincian}`
                          : (meta?.mode === 'langkah' && meta.langkahKode ? `Langkah ${meta.langkahKode}` : '—')}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt>Deadline lama</dt>
                    <dd>{deadlineLama ? formatTanggalIndonesia(deadlineLama) : '—'}</dd>
                  </div>
                  <div className="ps-preview__kv--highlight">
                    <dt>Deadline baru diajukan</dt>
                    <dd className="ps-preview__amount">
                      {meta?.tanggalBaru ? formatTanggalIndonesia(meta.tanggalBaru) : '—'}
                    </dd>
                  </div>
                  {meta?.mode === 'penugasan' && (
                    <div>
                      <dt>Sesuaikan langkah terlambat</dt>
                      <dd>{meta.ikutLangkah ? 'Ya, ikut diperpanjang ke deadline baru' : 'Tidak, pertahankan rencana langkah lama'}</dd>
                    </div>
                  )}
                </dl>

                <div className="ps-preview__group">
                  <div className="ps-preview__section-head">
                    <h3>Alasan &amp; catatan pengajuan</h3>
                  </div>
                  <p className="ps-preview__muted-box" style={{ whiteSpace: 'pre-line' }}>
                    {meta?.alasan || bersihkanCatatanExtend(detail.catatanPengajuan) || 'Tidak ada catatan pengajuan.'}
                  </p>
                </div>
              </div>
            )
          })()}

          {!loading && !error && detail?.kind === 'temuan' && (() => {
            const kategori = infoKategoriUmum(detail.temuan.tingkatRisiko)
            return (
              <div className="ps-preview__section">
                <dl className="ps-preview__kv">
                  <div>
                    <dt>Kode temuan</dt>
                    <dd>
                      <span className="ps-preview__code-pill">{detail.temuan.kode || '—'}</span>
                    </dd>
                  </div>
                  <div>
                    <dt>Penugasan</dt>
                    <dd>{detail.temuan.penugasanNama || '—'}</dd>
                  </div>
                  <div>
                    <dt>Kategori umum</dt>
                    <dd>
                      {kategori ? (
                        <span className={`pd-pill ${kategori.pillClass}`}>{kategori.label}</span>
                      ) : (
                        '—'
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>
                      {STATUS_TEMUAN[detail.temuan.status as keyof typeof STATUS_TEMUAN] ?? '—'}
                    </dd>
                  </div>
                  <div>
                    <dt>PIC Auditee</dt>
                    <dd>{detail.temuan.picAuditee || '—'}</dd>
                  </div>
                  <div>
                    <dt>Target penyelesaian</dt>
                    <dd>
                      {detail.temuan.target ? formatTanggalIndonesia(detail.temuan.target) : '—'}
                    </dd>
                  </div>
                </dl>

                <div className="ps-preview__group">
                  <div className="ps-preview__section-head">
                    <h3>Rincian temuan</h3>
                  </div>
                  <div className="ps-preview__text-blocks">
                    <div>
                      <strong>Kondisi</strong>
                      <p>{detail.temuan.kondisi || '—'}</p>
                    </div>
                    <div>
                      <strong>Kriteria</strong>
                      <p>{detail.temuan.kriteria || '—'}</p>
                    </div>
                    <div>
                      <strong>Rekomendasi</strong>
                      <p>{detail.temuan.rekomendasi || '—'}</p>
                    </div>
                  </div>
                </div>

                <div className="ps-preview__group">
                  <div className="ps-preview__section-head">
                    <h3>Tindak lanjut</h3>
                    <span className="ps-tab__count">{detail.temuan.tindakLanjut.length}</span>
                  </div>
                  {detail.temuan.tindakLanjut.length === 0 ? (
                    <p className="ps-preview__muted-box">Belum ada catatan tindak lanjut.</p>
                  ) : (
                    <div className="ps-preview__steps">
                      {detail.temuan.tindakLanjut.map((tl) => (
                        <article key={tl.id} className="ps-preview__step-card">
                          <div className="ps-preview__step-head">
                            <strong>{tl.judul || 'Tindak lanjut'}</strong>
                            <small className="renstra-muted">
                              {formatWaktuIndonesia(tl.createdOn || tl.tanggal)}
                            </small>
                          </div>
                          {tl.catatan && (
                            <p className="ps-preview__tl-text">{tl.catatan}</p>
                          )}
                          {tl.berkas && tl.berkas.length > 0 && (
                            <div className="ps-preview__files-block">
                              <div className="ps-preview__sublabel">Dokumen tindak lanjut ({tl.berkas.length})</div>
                              {tl.berkas.map((berkas) => (
                                <div key={berkas.id} className="ps-preview__file-row">
                                  <div className="ps-preview__file-info">
                                    <span className="ps-preview__file-name">{berkas.nama}</span>
                                  </div>
                                  <div className="ps-aksi">
                                    <button
                                      type="button"
                                      className="renstra-btn"
                                      disabled={dokumenBusy}
                                      onClick={() => onLihatBerkas(berkas)}
                                    >
                                      Lihat file
                                    </button>
                                    <button
                                      type="button"
                                      className="renstra-btn"
                                      disabled={dokumenBusy}
                                      onClick={() => onUnduhBerkas(berkas)}
                                    >
                                      Unduh
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </div>

                {dokumenError && (
                  <div className="renstra-alert" role="alert">
                    {dokumenError}
                  </div>
                )}
              </div>
            )
          })()}
        </div>
      </div>
    </div>
  )
}
