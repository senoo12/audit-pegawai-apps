import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Asdp_spi_penugasansasdp_spi_jenis as JENIS_PENUGASAN,
  Asdp_spi_penugasansasdp_spi_status_persetujuan as STATUS_PERSETUJUAN,
} from '../../generated/models/Asdp_spi_penugasansModel'
import { Asdp_spi_temuansasdp_spi_status as STATUS_TEMUAN } from '../../generated/models/Asdp_spi_temuansModel'
import { formatTanggalIndonesia, potongTanggal } from '../../application/spi/berandaCalculator'
import { WARNA_STATUS, type StatusInfo } from '../../application/spi/berandaTypes'
import type {
  KomentarRingkas,
  LangkahBaruEdit,
  LangkahDetail,
  PegawaiOption,
  PenugasanDetailData,
  PenugasanRecord,
  PersetujuanRingkas,
  SpiApprovalStep,
  TemuanBaruEdit,
  TemuanDetail,
} from '../../application/spi/spiTypes'
import { spiApprovalService, spiDataService } from '../../infrastructure/container'

const STATUS_DRAF = 10
const STATUS_PROSES = 20
const STATUS_DISETUJUI = 30
const STATUS_DITOLAK = 40

const STATUS_LANGKAH_PERSETUJUAN: Record<number, string> = {
  0: 'Belum diajukan',
  10: 'Proses pengajuan',
  20: 'Disetujui',
  30: 'Ditolak',
}

const RISIKO: Record<number, { label: string; cls: string }> = {
  10: { label: 'Tinggi', cls: 'pd-pill--merah' },
  20: { label: 'Sedang', cls: 'pd-pill--kuning' },
  30: { label: 'Rendah', cls: 'pd-pill--hijau' },
}

const STATUS_TEMUAN_CLS: Record<number, string> = {
  10: 'pd-pill--abu',
  20: 'pd-pill--biru',
  30: 'pd-pill--kuning',
  40: 'pd-pill--hijau',
}

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : String(error)
}

function hariAntara(dari: string, sampai: string): number | null {
  const a = potongTanggal(dari)
  const b = potongTanggal(sampai)
  if (!a || !b) return null
  const [ya, ma, da] = a.split('-').map(Number)
  const [yb, mb, db] = b.split('-').map(Number)
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86_400_000)
}

function statusLangkah(langkah: LangkahDetail, hariIni: string): { label: string; cls: string } {
  const rencana = potongTanggal(langkah.rencanaSelesai)
  const realisasi = potongTanggal(langkah.realisasiSelesai)
  if (realisasi) {
    return realisasi <= rencana
      ? { label: 'Selesai', cls: 'pd-pill--hijau' }
      : { label: 'Selesai terlambat', cls: 'pd-pill--kuning' }
  }
  if (rencana && rencana < hariIni) return { label: 'Terlambat', cls: 'pd-pill--merah' }
  return { label: 'Berjalan', cls: 'pd-pill--biru' }
}

function kodeTemuanBerikut(temuan: TemuanDetail[]): string {
  const terakhir = [...temuan].map((t) => t.kode).sort().pop() ?? ''
  const cocok = /^(.*?)(\d+)$/.exec(terakhir)
  if (!cocok) return 'T-01'
  return `${cocok[1]}${String(Number(cocok[2]) + 1).padStart(cocok[2].length, '0')}`
}

type Modal =
  | { jenis: 'biaya'; nilai: string }
  | { jenis: 'langkah'; edit: LangkahBaruEdit }
  | { jenis: 'temuan'; edit: TemuanBaruEdit }
  | { jenis: 'lampiran' | 'komentar'; langkahId: string }
  | { jenis: 'output'; langkahId: string; ringkasan: string }
  | { jenis: 'temuanDetail'; temuanId: string }

interface PenugasanDetailProps {
  penugasan: PenugasanRecord
  pengajuan: PersetujuanRingkas | null
  flow: SpiApprovalStep[]
  statusInfo: StatusInfo | null
  tahunRenstra: number | null
  pegawai: PegawaiOption[]
  canEdit: boolean
  hariIni: string
  onBack: () => void
  onUbah: () => void
  onHapus: () => void
  onBukaRenstra?: () => void
  /** Memuat ulang daftar penugasan di halaman induk (statistik, status). */
  onChanged: () => Promise<void>
}

export default function PenugasanDetail({
  penugasan,
  pengajuan,
  flow,
  statusInfo,
  tahunRenstra,
  pegawai,
  canEdit,
  hariIni,
  onBack,
  onUbah,
  onHapus,
  onBukaRenstra,
  onChanged,
}: PenugasanDetailProps) {
  const [data, setData] = useState<PenugasanDetailData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [modal, setModal] = useState<Modal | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [komentarBaru, setKomentarBaru] = useState({ judul: '', isi: '' })

  const muat = useCallback(async () => {
    setData(await spiDataService.loadPenugasanDetail(penugasan.id))
  }, [penugasan.id])

  useEffect(() => {
    let active = true
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void muat()
      .catch((err: unknown) => {
        if (active) setError(`Gagal memuat detail penugasan: ${messageOf(err)}`)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [muat])

  const run = async (action: () => Promise<void>): Promise<boolean> => {
    setBusy(true)
    setError(null)
    try {
      await action()
      await Promise.all([muat(), onChanged()])
      return true
    } catch (err) {
      setError(messageOf(err))
      return false
    } finally {
      setBusy(false)
    }
  }

  const langkah = useMemo(
    () => [...(data?.langkah ?? [])].sort((a, b) => a.urutanFase - b.urutanFase || a.urutanLangkah - b.urutanLangkah),
    [data],
  )
  const temuan = data?.temuan ?? []
  const namaPegawai = useMemo(() => new Map(pegawai.map((p) => [p.id, p.nama])), [pegawai])

  // ---- ringkasan angka ----
  const kodeAkhir = spiApprovalService
    .templateFor(penugasan.jenis)
    .flatMap(({ langkahs }) => langkahs)
    .find((l) => l.laporanAkhir)?.kode
  const langkahAkhir = langkah.find((l) => kodeAkhir && l.kode === kodeAkhir) ?? null
  const rencanaAkhir = langkahAkhir?.rencanaSelesai ?? penugasan.rencanaSelesai
  const realisasiAkhir = langkahAkhir?.realisasiSelesai ?? null
  const total = langkah.length
  const selesai = langkah.filter((l) => l.realisasiSelesai).length
  const persen = (n: number) => (total === 0 ? 0 : Math.round((n / total) * 100))
  const dgnRencana = langkah.filter((l) => l.rencanaSelesai).length
  const qa = langkah.filter((l) => l.penandaQa).length
  const jumlahLampiran = langkah.reduce((sum, l) => sum + l.lampiran.length, 0)
  const langkahBeroutput = langkah.filter((l) => l.output.length > 0).length

  let keterlambatan = '—'
  if (realisasiAkhir) {
    const selisih = hariAntara(rencanaAkhir, realisasiAkhir) ?? 0
    keterlambatan = selisih <= 0 ? 'Tepat waktu' : `Terlambat ${selisih} hari`
  } else if (potongTanggal(rencanaAkhir) && potongTanggal(rencanaAkhir) < hariIni) {
    keterlambatan = 'Terlambat'
  } else if (langkahAkhir) {
    keterlambatan = 'Belum selesai'
  }
  const waktuAudit = realisasiAkhir ? hariAntara(penugasan.mulai, realisasiAkhir) : null

  // ---- rantai persetujuan penugasan ----
  const labels = ['Draf', 'Diajukan', ...flow.map((step) => step.peranPenyetuju), 'Disetujui']
  let selesaiChip = 0
  if (penugasan.statusPersetujuan === STATUS_PROSES) selesaiChip = 2 + Math.max(0, (pengajuan?.tahapSaatIni ?? 1) - 1)
  else if (penugasan.statusPersetujuan === STATUS_DISETUJUI) selesaiChip = labels.length
  else if (penugasan.statusPersetujuan === STATUS_DITOLAK) selesaiChip = 2
  const statusPersetujuanLabel = STATUS_PERSETUJUAN[penugasan.statusPersetujuan as keyof typeof STATUS_PERSETUJUAN] ?? '—'
  const bisaAjukan = canEdit && (penugasan.statusPersetujuan === STATUS_DRAF || penugasan.statusPersetujuan === STATUS_DITOLAK)

  const fasesTersedia = [...new Map(langkah.map((l) => [l.fase, l.urutanFase])).entries()].sort((a, b) => a[1] - b[1]).map(([nama]) => nama)

  const tutup = () => {
    setModal(null)
    setFormError(null)
  }

  const simpanBiaya = async () => {
    if (modal?.jenis !== 'biaya') return
    const teks = modal.nilai.trim().replace(/\./g, '').replace(',', '.')
    let nilai: number | null = null
    if (teks) {
      nilai = Number(teks)
      if (!Number.isFinite(nilai) || nilai < 0) return setFormError('Realisasi biaya harus angka 0 atau lebih.')
    }
    if (await run(() => spiDataService.updatePenugasanBiaya(penugasan.id, nilai))) tutup()
  }

  const bukaLangkahBaru = () => {
    setFormError(null)
    setModal({
      jenis: 'langkah',
      edit: { fase: fasesTersedia[0] ?? '', kode: '', rincian: '', deliverable: '', rencanaSelesai: potongTanggal(penugasan.rencanaSelesai), perluPersetujuan: true },
    })
  }

  const simpanLangkah = async () => {
    if (modal?.jenis !== 'langkah') return
    const edit = {
      ...modal.edit,
      fase: modal.edit.fase.trim(),
      kode: modal.edit.kode.trim(),
      rincian: modal.edit.rincian.trim(),
      deliverable: modal.edit.deliverable.trim(),
    }
    if (!edit.fase) return setFormError('Fase wajib diisi.')
    if (!edit.rincian) return setFormError('Rincian prosedur wajib diisi.')
    if (!edit.rencanaSelesai) return setFormError('Rencana selesai wajib diisi.')
    if (edit.kode && langkah.some((l) => l.kode.toLowerCase() === edit.kode.toLowerCase())) {
      return setFormError(`Kode ${edit.kode} sudah dipakai langkah lain di penugasan ini.`)
    }
    const dalamFase = langkah.filter((l) => l.fase === edit.fase)
    const urutanFase = dalamFase[0]?.urutanFase ?? langkah.reduce((m, l) => Math.max(m, l.urutanFase), 0) + 1
    const urutanLangkah = dalamFase.reduce((m, l) => Math.max(m, l.urutanLangkah), 0) + 1
    if (await run(() => spiDataService.createLangkahPenugasan(penugasan.id, edit, urutanFase, urutanLangkah))) tutup()
  }

  const bukaTemuanBaru = () => {
    setFormError(null)
    setModal({
      jenis: 'temuan',
      edit: { kode: kodeTemuanBerikut(temuan), judul: '', kondisi: '', kriteria: '', rekomendasi: '', picAuditee: penugasan.picAuditee, target: '', tingkatRisiko: 20 },
    })
  }

  const simpanTemuan = async () => {
    if (modal?.jenis !== 'temuan') return
    const e = modal.edit
    const edit = { ...e, kode: e.kode.trim(), judul: e.judul.trim(), kondisi: e.kondisi.trim(), kriteria: e.kriteria.trim(), rekomendasi: e.rekomendasi.trim(), picAuditee: e.picAuditee.trim() }
    if (!edit.kode || !edit.judul) return setFormError('Kode dan judul temuan wajib diisi.')
    if (!edit.kondisi || !edit.kriteria || !edit.rekomendasi) return setFormError('Kondisi, kriteria, dan rekomendasi wajib diisi.')
    if (!edit.picAuditee) return setFormError('PIC auditee wajib diisi.')
    if (!edit.target) return setFormError('Target penyelesaian wajib diisi.')
    if (temuan.some((t) => t.kode.toLowerCase() === edit.kode.toLowerCase())) return setFormError(`Kode ${edit.kode} sudah dipakai temuan lain.`)
    if (await run(() => spiDataService.createTemuan(penugasan.id, edit))) tutup()
  }

  const simpanRingkasan = async () => {
    if (modal?.jenis !== 'output') return
    const ringkasan = modal.ringkasan.trim()
    if (ringkasan.length > 4000) return setFormError('Ringkasan output maksimal 4000 karakter.')
    if (await run(() => spiDataService.updateRingkasanOutput(modal.langkahId, ringkasan))) {
      setFormError(null)
    }
  }

  const kirimKomentar = async (langkahId: string) => {
    const judul = komentarBaru.judul.trim()
    const isi = komentarBaru.isi.trim()
    if (!judul || !isi) return setFormError('Judul dan isi komentar wajib diisi.')
    if (await run(() => spiDataService.createKomentar(langkahId, judul, isi))) {
      setKomentarBaru({ judul: '', isi: '' })
      setFormError(null)
    }
  }

  const ajukan = () => void run(() => spiDataService.updatePenugasanStatus(penugasan.id, STATUS_PROSES))

  const modalLangkah = modal && 'langkahId' in modal ? langkah.find((l) => l.id === modal.langkahId) ?? null : null
  const modalTemuan = modal?.jenis === 'temuanDetail' ? temuan.find((t) => t.id === modal.temuanId) ?? null : null
  const warna = statusInfo ? WARNA_STATUS[statusInfo.tone] : null

  return (
    <div className="renstra-page pd-page">
      <nav className="pd-crumb" aria-label="Breadcrumb">
        <button type="button" className="pd-link" onClick={onBack}>Penugasan</button> / <span>{penugasan.nama}</span>
      </nav>

      <div className="pd-title">
        <h1>{penugasan.nama}</h1>
        <span className="pn-jenis pn-jenis--assurance">{JENIS_PENUGASAN[penugasan.jenis as keyof typeof JENIS_PENUGASAN] ?? '—'}</span>
        {statusInfo && warna && (
          <span className="beranda-badge" style={{ background: warna.background, color: warna.color }}>{statusInfo.label}</span>
        )}
        <div className="pd-title__aksi">
          {canEdit && (
            <>
              <button type="button" className="renstra-new" disabled={busy} onClick={() => { setFormError(null); setModal({ jenis: 'biaya', nilai: penugasan.biaya === null ? '' : String(penugasan.biaya) }) }}>
                Ubah realisasi biaya
              </button>
              <button type="button" className="renstra-btn renstra-btn--lg" disabled={busy} onClick={onUbah}>Ubah penugasan</button>
              <button type="button" className="renstra-btn renstra-btn--lg renstra-btn--danger" disabled={busy} onClick={onHapus}>Hapus</button>
            </>
          )}
        </div>
      </div>

      {error && <div className="renstra-alert" role="alert">{error}</div>}

      <div className="pn-rantai pd-rantai">
        {labels.map((label, index) => (
          <span key={index} className="pn-rantai__item">
            <span className={`pn-chip${index < selesaiChip ? ' pn-chip--done' : ''}`}>{index < selesaiChip ? '✓ ' : ''}{label}</span>
            {index < labels.length - 1 && <span className="pn-rantai__sep">›</span>}
          </span>
        ))}
        <span className={`renstra-badge ${penugasan.statusPersetujuan === STATUS_DISETUJUI ? 'renstra-badge--ok' : penugasan.statusPersetujuan === STATUS_DITOLAK ? 'renstra-badge--tolak' : penugasan.statusPersetujuan === STATUS_PROSES ? 'renstra-badge--proses' : 'renstra-badge--draf'}`}>
          {statusPersetujuanLabel}
        </span>
        {bisaAjukan && (
          <button type="button" className="renstra-btn" disabled={busy} onClick={ajukan}>
            {penugasan.statusPersetujuan === STATUS_DITOLAK ? 'Ajukan ulang' : 'Ajukan'} ke {flow[0]?.peranPenyetuju ?? 'penyetuju'}
          </button>
        )}
      </div>

      {penugasan.itemRenstraId && (
        <p className="pd-renstra">
          Dari Renstra{tahunRenstra ? ` ${tahunRenstra}` : ''}: {penugasan.itemRenstraJudul}{' '}
          {onBukaRenstra && <button type="button" className="pd-link" onClick={onBukaRenstra}>Lihat Renstra</button>}
        </p>
      )}

      <div className="pd-tiles">
        <div className="renstra-tile"><span>Auditee</span><strong className="pd-kecil">{penugasan.auditee}</strong></div>
        <div className="renstra-tile"><span>Realisasi mulai (SPRINT)</span><strong>{formatTanggalIndonesia(penugasan.mulai)}</strong></div>
        <div className="renstra-tile"><span>Rencana selesai (laporan akhir)</span><strong>{formatTanggalIndonesia(rencanaAkhir)}</strong>{langkahAkhir && <small>Langkah {langkahAkhir.kode}</small>}</div>
        <div className="renstra-tile"><span>Realisasi selesai (laporan akhir)</span><strong>{formatTanggalIndonesia(realisasiAkhir)}</strong>{langkahAkhir && <small>Langkah {langkahAkhir.kode}</small>}</div>
        <div className="renstra-tile"><span>Keterlambatan</span><strong>{keterlambatan}</strong><small>{keterlambatan}</small></div>
        <div className="renstra-tile"><span>Waktu audit</span><strong>{waktuAudit === null ? '—' : `${waktuAudit} hari`}</strong><small>SPRINT s.d. laporan akhir</small></div>
        <div className="renstra-tile"><span>Progres</span><strong>{persen(selesai)}%</strong><small>{selesai} dari {total} langkah selesai</small></div>
        <div className="renstra-tile"><span>Verifikasi QA</span><strong>{persen(qa)}%</strong><small>{qa} dari {total} langkah</small></div>
        <div className="renstra-tile"><span>Kelengkapan isian</span><strong>{Math.round((persen(dgnRencana) + persen(selesai)) / 2)}%</strong><small>Rencana {persen(dgnRencana)}% · realisasi selesai {persen(selesai)}%</small></div>
        <div className="renstra-tile"><span>Realisasi biaya</span><strong className="pd-kecil">{penugasan.biaya === null ? '—' : `Rp ${penugasan.biaya.toLocaleString('id-ID')}`}</strong></div>
        <div className="renstra-tile"><span>Lampiran</span><strong>{jumlahLampiran} berkas</strong><small>{langkahBeroutput} langkah beroutput</small></div>
      </div>

      <section className="pd-card">
        <div className="pd-card__head">
          <h2>Langkah penugasan</h2>
          {canEdit && <button type="button" className="renstra-new pt-tambah" disabled={busy} onClick={bukaLangkahBaru}>Tambah langkah</button>}
        </div>
        <div className="pd-scroll">
          <table className="pd-table">
            <thead>
              <tr>
                <th>Rincian prosedur</th><th>Deliverables</th><th>Pelaksana audit</th><th>Rencana selesai</th>
                <th>Realisasi</th><th>Ketepatan</th><th>QA</th><th>Lampiran</th><th>Output</th><th>Komentar</th>
              </tr>
            </thead>
            <tbody>
              {langkah.map((item, index) => {
                const fase = index === 0 || langkah[index - 1].fase !== item.fase
                const status = statusLangkah(item, hariIni)
                const qaNama = namaPegawai.get(item.petugasQaId) ?? ''
                return [
                  fase && (
                    <tr className="renstra-group" key={`f-${item.fase}-${item.id}`}>
                      <td colSpan={10}>{item.fase}</td>
                    </tr>
                  ),
                  <tr key={item.id}>
                    <td className="pd-rincian"><strong>{item.kode}</strong> {item.rincian}</td>
                    <td className="renstra-muted">{item.deliverable || '-'}</td>
                    <td className="renstra-muted">—</td>
                    <td className="pd-tgl">{formatTanggalIndonesia(item.rencanaSelesai)}</td>
                    <td className="pd-tgl">{item.realisasiSelesai ? formatTanggalIndonesia(item.realisasiSelesai) : '-'}</td>
                    <td>
                      <span className={`pd-pill ${status.cls}`}>{status.label}</span>
                      <div className="renstra-muted pd-sub">
                        {item.perluPersetujuan ? (STATUS_LANGKAH_PERSETUJUAN[item.statusPersetujuan] ?? '') : 'Tanpa persetujuan'}
                      </div>
                    </td>
                    <td>
                      {qaNama && <div className="renstra-muted">{qaNama}</div>}
                      {item.penandaQa && (
                        <span className="pd-pill pd-pill--hijau">Terverifikasi{item.tanggalQa ? ` ${formatTanggalIndonesia(item.tanggalQa)}` : ''}</span>
                      )}
                      {!qaNama && !item.penandaQa && <span className="renstra-muted">-</span>}
                    </td>
                    <td>
                      <button type="button" className="renstra-btn" onClick={() => setModal({ jenis: 'lampiran', langkahId: item.id })}>
                        Lampiran <span className="ps-tab__count">{item.lampiran.length}</span>
                      </button>
                    </td>
                    <td>
                      <button type="button" className="renstra-btn" disabled={!canEdit && item.output.length === 0 && !item.ringkasanOutput} onClick={() => { setFormError(null); setModal({ jenis: 'output', langkahId: item.id, ringkasan: item.ringkasanOutput }) }}>
                        Lihat output
                      </button>
                    </td>
                    <td>
                      <button type="button" className="renstra-btn" onClick={() => { setFormError(null); setModal({ jenis: 'komentar', langkahId: item.id }) }}>
                        Komentar <span className="ps-tab__count">{item.komentar.length}</span>
                      </button>
                    </td>
                  </tr>,
                ]
              })}
              {langkah.length === 0 && (
                <tr><td colSpan={10} className="renstra-empty">{loading ? 'Memuat…' : 'Belum ada langkah.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="pd-card">
        <div className="pd-card__head">
          <h2>Temuan penugasan ({temuan.length})</h2>
          {canEdit && <button type="button" className="renstra-new pt-tambah" disabled={busy} onClick={bukaTemuanBaru}>Catat temuan</button>}
        </div>
        <table className="pd-table">
          <thead>
            <tr><th>Temuan</th><th>Risiko</th><th>PIC auditee</th><th>Target</th><th>Status</th><th>Tindak lanjut</th><th>Aksi</th></tr>
          </thead>
          <tbody>
            {temuan.map((item) => {
              const risiko = RISIKO[item.tingkatRisiko]
              const lewat = potongTanggal(item.target) && potongTanggal(item.target) < hariIni && item.status !== 40
              return (
                <tr key={item.id}>
                  <td className="pd-rincian"><strong>{item.kode}</strong> {item.judul}</td>
                  <td>{risiko ? <span className={`pd-pill ${risiko.cls}`}>{risiko.label}</span> : '-'}</td>
                  <td className="renstra-muted">{item.picAuditee}</td>
                  <td>
                    <div className="pd-tgl">{formatTanggalIndonesia(item.target)}</div>
                    {lewat && <span className="pd-pill pd-pill--merah">Lewat target</span>}
                  </td>
                  <td><span className={`pd-pill ${STATUS_TEMUAN_CLS[item.status] ?? 'pd-pill--abu'}`}>{STATUS_TEMUAN[item.status as keyof typeof STATUS_TEMUAN] ?? '—'}</span></td>
                  <td>{item.tindakLanjut.length} catatan</td>
                  <td><button type="button" className="renstra-btn" onClick={() => setModal({ jenis: 'temuanDetail', temuanId: item.id })}>Detail</button></td>
                </tr>
              )
            })}
            {temuan.length === 0 && (
              <tr><td colSpan={7} className="renstra-empty">{loading ? 'Memuat…' : 'Belum ada temuan.'}</td></tr>
            )}
          </tbody>
        </table>
      </section>

      {modal && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Dialog penugasan">
          <div className={`modal au-modal pd-modal${modal.jenis === 'output' ? ' po-modal' : ''}`}>
            {modal.jenis === 'biaya' && (
              <>
                <div className="au-modal__head"><h2>Ubah realisasi biaya</h2><button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Tutup</button></div>
                <label className="au-field au-field--full">Realisasi biaya (Rp)
                  <input inputMode="numeric" value={modal.nilai} onChange={(e) => setModal({ jenis: 'biaya', nilai: e.target.value })} placeholder="Kosongkan bila belum ada" />
                </label>
                {formError && <span className="au-error au-field--full" role="alert">{formError}</span>}
                <div className="au-modal__actions"><button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Batal</button><button type="button" className="renstra-new" onClick={() => void simpanBiaya()} disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button></div>
              </>
            )}

            {modal.jenis === 'langkah' && (
              <>
                <div className="au-modal__head"><h2>Tambah langkah</h2><button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Tutup</button></div>
                <label className="au-field au-field--full">Fase
                  {fasesTersedia.length > 0 ? (
                    <select value={modal.edit.fase} onChange={(e) => setModal({ jenis: 'langkah', edit: { ...modal.edit, fase: e.target.value } })}>
                      {fasesTersedia.map((nama) => <option key={nama} value={nama}>{nama}</option>)}
                    </select>
                  ) : (
                    <input value={modal.edit.fase} onChange={(e) => setModal({ jenis: 'langkah', edit: { ...modal.edit, fase: e.target.value } })} />
                  )}
                </label>
                <label className="au-field">Kode<input value={modal.edit.kode} onChange={(e) => setModal({ jenis: 'langkah', edit: { ...modal.edit, kode: e.target.value } })} /></label>
                <label className="au-field">Rencana selesai<input type="date" value={modal.edit.rencanaSelesai} onChange={(e) => setModal({ jenis: 'langkah', edit: { ...modal.edit, rencanaSelesai: e.target.value } })} /></label>
                <label className="au-field au-field--full">Rincian prosedur<input value={modal.edit.rincian} onChange={(e) => setModal({ jenis: 'langkah', edit: { ...modal.edit, rincian: e.target.value } })} /></label>
                <label className="au-field au-field--full">Deliverable<input value={modal.edit.deliverable} onChange={(e) => setModal({ jenis: 'langkah', edit: { ...modal.edit, deliverable: e.target.value } })} /></label>
                <label className="au-field au-field--full pp-check"><input type="checkbox" checked={modal.edit.perluPersetujuan} onChange={(e) => setModal({ jenis: 'langkah', edit: { ...modal.edit, perluPersetujuan: e.target.checked } })} /><span>Perlu persetujuan</span></label>
                {formError && <span className="au-error au-field--full" role="alert">{formError}</span>}
                <div className="au-modal__actions"><button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Batal</button><button type="button" className="renstra-new" onClick={() => void simpanLangkah()} disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button></div>
              </>
            )}

            {modal.jenis === 'temuan' && (
              <>
                <div className="au-modal__head"><h2>Catat temuan</h2><button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Tutup</button></div>
                <label className="au-field">Kode<input value={modal.edit.kode} onChange={(e) => setModal({ jenis: 'temuan', edit: { ...modal.edit, kode: e.target.value } })} /></label>
                <label className="au-field">Tingkat risiko
                  <select value={modal.edit.tingkatRisiko} onChange={(e) => setModal({ jenis: 'temuan', edit: { ...modal.edit, tingkatRisiko: Number(e.target.value) } })}>
                    <option value={10}>Tinggi</option><option value={20}>Sedang</option><option value={30}>Rendah</option>
                  </select>
                </label>
                <label className="au-field au-field--full">Judul<input value={modal.edit.judul} onChange={(e) => setModal({ jenis: 'temuan', edit: { ...modal.edit, judul: e.target.value } })} /></label>
                <label className="au-field au-field--full">Kondisi<input value={modal.edit.kondisi} onChange={(e) => setModal({ jenis: 'temuan', edit: { ...modal.edit, kondisi: e.target.value } })} /></label>
                <label className="au-field au-field--full">Kriteria<input value={modal.edit.kriteria} onChange={(e) => setModal({ jenis: 'temuan', edit: { ...modal.edit, kriteria: e.target.value } })} /></label>
                <label className="au-field au-field--full">Rekomendasi<input value={modal.edit.rekomendasi} onChange={(e) => setModal({ jenis: 'temuan', edit: { ...modal.edit, rekomendasi: e.target.value } })} /></label>
                <label className="au-field">PIC auditee<input value={modal.edit.picAuditee} onChange={(e) => setModal({ jenis: 'temuan', edit: { ...modal.edit, picAuditee: e.target.value } })} /></label>
                <label className="au-field">Target penyelesaian<input type="date" value={modal.edit.target} onChange={(e) => setModal({ jenis: 'temuan', edit: { ...modal.edit, target: e.target.value } })} /></label>
                {formError && <span className="au-error au-field--full" role="alert">{formError}</span>}
                <div className="au-modal__actions"><button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Batal</button><button type="button" className="renstra-new" onClick={() => void simpanTemuan()} disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button></div>
              </>
            )}

            {modal.jenis === 'lampiran' && modalLangkah && (
              <>
                <div className="au-modal__head"><h2>Lampiran · {modalLangkah.kode}</h2><button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup}>Tutup</button></div>
                <div className="au-field--full pd-daftar">
                  {modalLangkah.lampiran.map((b) => <div key={b.id} className="pd-berkas">{b.nama}</div>)}
                  {modalLangkah.lampiran.length === 0 && <p className="renstra-muted">Belum ada lampiran.</p>}
                  <p className="renstra-muted">Nama berkas ditampilkan; membuka isi berkas belum tersedia di halaman ini.</p>
                </div>
              </>
            )}

            {modal.jenis === 'output' && modalLangkah && (() => {
              const status = statusLangkah(modalLangkah, hariIni)
              const terkunci = modalLangkah.perluPersetujuan && modalLangkah.statusPersetujuan === 20
              const labelSetuju = modalLangkah.perluPersetujuan ? (STATUS_LANGKAH_PERSETUJUAN[modalLangkah.statusPersetujuan] ?? '') : 'Tanpa persetujuan'
              const clsSetuju = modalLangkah.statusPersetujuan === 20 ? 'pd-pill--hijau' : modalLangkah.statusPersetujuan === 30 ? 'pd-pill--merah' : modalLangkah.statusPersetujuan === 10 ? 'pd-pill--kuning' : 'pd-pill--abu'
              const bisaSunting = canEdit && !terkunci
              return (
                <>
                  <div className="po-head">
                    <div>
                      <div className="renstra-muted">Output langkah {modalLangkah.kode} · {penugasan.nama}</div>
                      <h2>{modalLangkah.rincian}</h2>
                    </div>
                    <button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Tutup</button>
                  </div>
                  <div className="au-field--full po-meta">
                    <p className="renstra-muted">Deliverable yang diharapkan: {modalLangkah.deliverable || '-'}</p>
                    <div className="po-status">
                      <span className={`pd-pill ${clsSetuju}`}>{labelSetuju}</span>
                      <span className="renstra-muted">{status.label}</span>
                      <button type="button" className="renstra-btn" disabled title="Belum tersedia">Lihat riwayat</button>
                    </div>
                    {terkunci && <p className="renstra-muted">Output dikunci selama berstatus disetujui.</p>}
                  </div>

                  <section className="au-field--full po-bagian">
                    <h3>Ringkasan output</h3>
                    {bisaSunting ? (
                      <>
                        <textarea
                          className="po-area"
                          value={modal.ringkasan}
                          onChange={(e) => setModal({ jenis: 'output', langkahId: modal.langkahId, ringkasan: e.target.value })}
                          rows={4}
                          aria-label="Ringkasan output"
                        />
                        {formError && <span className="au-error" role="alert">{formError}</span>}
                        <div>
                          <button type="button" className="renstra-new pt-tambah" disabled={busy || modal.ringkasan.trim() === modalLangkah.ringkasanOutput.trim()} onClick={() => void simpanRingkasan()}>
                            {busy ? 'Menyimpan…' : 'Simpan ringkasan'}
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="po-kotak">{modalLangkah.ringkasanOutput || <span className="renstra-muted">Belum ada ringkasan output.</span>}</div>
                    )}
                  </section>

                  <section className="au-field--full po-bagian">
                    <h3>Berkas output ({modalLangkah.output.length})</h3>
                    {modalLangkah.output.map((b) => (
                      <div key={b.id} className="po-berkas">
                        <span>{b.nama}</span>
                        <button type="button" className="renstra-btn" disabled title="Membuka isi berkas belum tersedia">Lihat</button>
                      </div>
                    ))}
                    {modalLangkah.output.length === 0 && <div className="po-kotak renstra-muted">Belum ada berkas output.</div>}
                  </section>

                  <section className="au-field--full po-bagian">
                    <h3>Draf dokumen dengan AI</h3>
                    <div className="po-berkas">
                      <div>
                        <strong>{modalLangkah.deliverable || modalLangkah.rincian}</strong>
                        <div className="renstra-muted">AI menyusun bagian naratif dari data penugasan; fakta diisi sistem.</div>
                      </div>
                      <button type="button" className="renstra-btn" disabled title="Belum tersedia">Generate draf dengan AI</button>
                    </div>
                  </section>
                </>
              )
            })()}

            {modal.jenis === 'komentar' && modalLangkah && (
              <>
                <div className="au-modal__head"><h2>Komentar · {modalLangkah.kode}</h2><button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Tutup</button></div>
                <div className="au-field--full pd-daftar">
                  {modalLangkah.komentar.map((k: KomentarRingkas) => (
                    <div key={k.id} className="pd-komentar">
                      <strong>{k.judul}</strong> <small className="renstra-muted">{formatTanggalIndonesia(k.tanggal)}</small>
                      <div>{k.isi}</div>
                    </div>
                  ))}
                  {modalLangkah.komentar.length === 0 && <p className="renstra-muted">Belum ada komentar.</p>}
                </div>
                {canEdit && (
                  <>
                    <label className="au-field au-field--full">Judul komentar<input value={komentarBaru.judul} onChange={(e) => setKomentarBaru({ ...komentarBaru, judul: e.target.value })} /></label>
                    <label className="au-field au-field--full">Isi<input value={komentarBaru.isi} onChange={(e) => setKomentarBaru({ ...komentarBaru, isi: e.target.value })} /></label>
                    {formError && <span className="au-error au-field--full" role="alert">{formError}</span>}
                    <div className="au-modal__actions"><button type="button" className="renstra-new" disabled={busy} onClick={() => void kirimKomentar(modalLangkah.id)}>{busy ? 'Menyimpan…' : 'Tambah komentar'}</button></div>
                  </>
                )}
              </>
            )}

            {modal.jenis === 'temuanDetail' && modalTemuan && (
              <>
                <div className="au-modal__head"><h2>{modalTemuan.kode} · {modalTemuan.judul}</h2><button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup}>Tutup</button></div>
                <div className="au-field--full pd-daftar">
                  <p><strong>Kondisi</strong><br />{modalTemuan.kondisi || '-'}</p>
                  <p><strong>Kriteria</strong><br />{modalTemuan.kriteria || '-'}</p>
                  <p><strong>Rekomendasi</strong><br />{modalTemuan.rekomendasi || '-'}</p>
                  <p><strong>Tindak lanjut ({modalTemuan.tindakLanjut.length})</strong></p>
                  {modalTemuan.tindakLanjut.map((t) => (
                    <div key={t.id} className="pd-komentar"><strong>{t.judul}</strong> <small className="renstra-muted">{formatTanggalIndonesia(t.tanggal)}</small><div>{t.catatan}</div></div>
                  ))}
                  {modalTemuan.tindakLanjut.length === 0 && <p className="renstra-muted">Belum ada catatan tindak lanjut.</p>}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
