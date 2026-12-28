import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import {
  Asdp_spi_penugasansasdp_spi_jenis as JENIS_PENUGASAN,
  Asdp_spi_penugasansasdp_spi_status_persetujuan as STATUS_PERSETUJUAN,
} from '../../generated/models/Asdp_spi_penugasansModel'
import { Asdp_spi_temuansasdp_spi_status as STATUS_TEMUAN } from '../../generated/models/Asdp_spi_temuansModel'
import { formatTanggalIndonesia, potongTanggal, tambahHari, tanggalDalamRentang } from '../../application/spi/berandaCalculator'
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
import {
  PREFIKS_EXTEND_LANGKAH,
  PREFIKS_EXTEND_PENUGASAN,
  formatCatatanExtend,
  pengajuanExtendLangkahAktif,
  pengajuanExtendPenugasanAktif,
  penugasanSudahExtendIds,
} from '../../application/spi/penugasanExtend'
import { namaDariIsi } from '../../application/spi/berkasFormat'
import { BerkasPratinjau } from '../components/BerkasPratinjau'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { paginateItems } from '../components/pagination'
import { TindakLanjutWordEditor, type TindakLanjutExisting } from '../components/TindakLanjutWordEditor'

const ProsedurWordEditor = lazy(() =>
  import('../components/ProsedurWordEditor').then((m) => ({ default: m.ProsedurWordEditor })),
)
import { TablePagination } from '../components/TablePagination'
import {
  alasanBelumBisaSelesai as alasanSelesaiPenugasan,
  formatRupiah,
  hitungProgresDokumen,
  LABEL_BELUM_ADA_REALISASI_BIAYA,
} from '../../application/spi/penugasanSelesai'
import {
  infoKategoriUmum,
  KATEGORI_UMUM_OPTIONS,
  konfigurasiTabDetail,
} from '../../application/spi/penugasanDetailTabs'
import { ACCEPT_BERKAS, validasiBerkasLampiran } from '../../application/spi/berkasFormat'
import { SPI_JENIS_DOKUMEN } from '../../application/spi/SpiApprovalService'
import { currentUserEmail, currentUserName } from '../../infrastructure/auth/powerAppsUserContext'
import { spiApprovalService, spiDataService } from '../../infrastructure/container'

const STATUS_DRAF = 10
const STATUS_PROSES = 20
const STATUS_DISETUJUI = 30
const STATUS_DITOLAK = 40
const STATUS_TEMUAN_OPEN = 10
const STATUS_TEMUAN_PROSES = 20
const STATUS_TEMUAN_CLOSED = 40

const STATUS_LANGKAH_PERSETUJUAN: Record<number, string> = {
  0: 'Belum diajukan',
  10: 'Proses pengajuan',
  20: 'Disetujui',
  30: 'Ditolak',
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
  | { jenis: 'langkah'; edit: LangkahBaruEdit }
  | { jenis: 'temuan'; edit: TemuanBaruEdit }
  | { jenis: 'lampiran' | 'komentar'; langkahId: string }
  | { jenis: 'output'; langkahId: string; ringkasan: string }
  | { jenis: 'temuanDetail'; temuanId: string }
  | { jenis: 'biaya' }
  | { jenis: 'selesai' }
  | { jenis: 'extendPenugasan'; tanggal: string; ikutLangkah: boolean; alasan: string }
  | { jenis: 'extendLangkah'; langkahId: string; tanggal: string; alasan: string }

interface PenugasanDetailProps {
  penugasan: PenugasanRecord
  awalTab?: 'penugasan' | 'prosedur' | 'temuan' | 'tindakLanjut'
  pengajuan: PersetujuanRingkas | null
  pengajuanHapus?: PersetujuanRingkas | null
  pengajuanExtend?: PersetujuanRingkas | null
  sudahDiExtend?: boolean
  flow: SpiApprovalStep[]
  statusInfo: StatusInfo | null
  tahunRenstra: number | null
  pegawai: PegawaiOption[]
  namaPeran: string
  employeeName?: string
  canEdit: boolean
  hariIni: string
  onBack: () => void
  onUbah: () => void
  onHapus: () => void
  onBukaRenstra?: () => void
  /** Dipanggil setelah extend penugasan membuat salinan baru; berpindah ke detail penugasan baru. */
  onExtended?: (pesan: string, newPenugasanId: string) => void
  /** Memuat ulang daftar penugasan di halaman induk (statistik, status). */
  onChanged: () => Promise<void>
}

export default function PenugasanDetail({
  penugasan,
  awalTab = 'penugasan',
  pengajuan,
  pengajuanHapus = null,
  pengajuanExtend = null,
  sudahDiExtend = false,
  flow,
  statusInfo,
  tahunRenstra,
  pegawai,
  namaPeran,
  employeeName = '',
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
  const [lampiranBaru, setLampiranBaru] = useState<File | null>(null)
  const [outputBaru, setOutputBaru] = useState<File | null>(null)
  const [buktiBiaya, setBuktiBiaya] = useState<File | null>(null)
  const [buktiSelesai, setBuktiSelesai] = useState<File | null>(null)
  const [pratinjauBiaya, setPratinjauBiaya] = useState<{ nama: string; data: Uint8Array } | null>(null)
  /** Bukti realisasi biaya yang tersimpan; nama tidak ada di data penugasan sehingga diambil dari berkasnya. */
  const [buktiBiayaFile, setBuktiBiayaFile] = useState<{ nama: string; data: Uint8Array } | null>(null)
  const [biayaInput, setBiayaInput] = useState(() => (penugasan.biaya === null ? '' : String(penugasan.biaya)))
  const [detailTab, setDetailTab] = useState<'penugasan' | 'prosedur' | 'temuan' | 'tindakLanjut'>(awalTab)
  const [dokumenProsedurTersimpan, setDokumenProsedurTersimpan] = useState(false)
  const [editorTindakLanjut, setEditorTindakLanjut] = useState<{
    key: string
    seq: number
    temuanId: string
    existing: TindakLanjutExisting | null
  } | null>(null)
  const [ringkasanOpen, setRingkasanOpen] = useState(true)
  const [pageLangkah, setPageLangkah] = useState(1)
  const [pageSizeLangkah, setPageSizeLangkah] = useState(6)
  const [pageTemuan, setPageTemuan] = useState(1)
  const [pageSizeTemuan, setPageSizeTemuan] = useState(6)
  const [pageTindakLanjut, setPageTindakLanjut] = useState(1)
  const [pageSizeTindakLanjut, setPageSizeTindakLanjut] = useState(6)
  const [pengajuanLangkah, setPengajuanLangkah] = useState<PersetujuanRingkas[]>([])
  const [pengajuanTemuan, setPengajuanTemuan] = useState<PersetujuanRingkas[]>([])
  const [pengajuanExtendLokal, setPengajuanExtendLokal] = useState<PersetujuanRingkas | null>(null)
  const [sudahExtendLokal, setSudahExtendLokal] = useState(false)
  const [pengajuanExtendLangkah, setPengajuanExtendLangkah] = useState<PersetujuanRingkas[]>([])
  const [biayaDisetujui, setBiayaDisetujui] = useState(false)
  const [pengajuanBiaya, setPengajuanBiaya] = useState<PersetujuanRingkas | null>(null)

  const muat = useCallback(async () => {
    const [detail, semuaPersetujuan] = await Promise.all([
      spiDataService.loadPenugasanDetail(penugasan.id),
      spiDataService.listPersetujuan(),
      spiApprovalService.muatSalinan(penugasan.id),
    ]).then(([d, p]) => [d, p] as const)
    if (penugasan.statusPersetujuan === STATUS_DISETUJUI) {
      try {
        await spiApprovalService.bekukanBilaBelum(penugasan.id, penugasan.jenis)
      } catch {
        /* gagal membekukan: alur terbaru tetap dipakai seperti sebelumnya */
      }
    }
    setData(detail)
    setBiayaDisetujui(
      semuaPersetujuan.some((p) => p.penugasanId === penugasan.id && p.judul.startsWith('[Realisasi biaya]') && p.status === 20),
    )
    setPengajuanBiaya(
      semuaPersetujuan
        .filter((p) => p.penugasanId === penugasan.id && p.judul.startsWith('[Realisasi biaya]') && p.status !== 50)
        .sort((a, b) => a.tanggalDiajukan.localeCompare(b.tanggalDiajukan))
        .at(-1) ?? null,
    )
    setPengajuanLangkah(
      semuaPersetujuan.filter((p) => p.penugasanId === penugasan.id && /^\[Langkah:[^\]]+\]/.test(p.judul) && p.status !== 50),
    )
    setPengajuanTemuan(
      semuaPersetujuan.filter(
        (p) => p.jenisDokumen === SPI_JENIS_DOKUMEN.tindakLanjutTemuan && !!p.temuanId && p.status !== 50,
      ),
    )
    setPengajuanExtendLokal(pengajuanExtendPenugasanAktif(semuaPersetujuan, penugasan.id))
    setSudahExtendLokal(penugasanSudahExtendIds(semuaPersetujuan).has(penugasan.id))
    setPengajuanExtendLangkah(
      semuaPersetujuan.filter(
        (p) => p.penugasanId === penugasan.id && p.judul.startsWith(PREFIKS_EXTEND_LANGKAH) && p.status === 10,
      ),
    )
  }, [penugasan.id, penugasan.jenis, penugasan.statusPersetujuan])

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

  const bukaModalBiaya = () => {
    setBiayaInput(penugasan.biaya === null ? '' : String(penugasan.biaya))
    setFormError(null)
    setModal({ jenis: 'biaya' })
  }

  const modalJenis = modal?.jenis
  useEffect(() => {
    if (modalJenis !== 'biaya' && modalJenis !== 'selesai') return
    let aktif = true
    void (async () => {
      try {
        const data = await spiDataService.downloadBuktiRealisasiBiaya(penugasan.id)
        if (!aktif) return
        setBuktiBiayaFile((lama) => (data.length === 0 ? null : lama ?? { nama: namaDariIsi(data, penugasan.buktiRealisasiBiayaNama), data }))
      } catch {
        // Belum ada bukti tersimpan.
        if (aktif) setBuktiBiayaFile(null)
      }
    })()
    return () => { aktif = false }
  }, [modalJenis, penugasan.id, penugasan.buktiRealisasiBiayaNama])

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
  const temuan = useMemo(() => data?.temuan ?? [], [data])
  const daftarTindakLanjut = useMemo(
    () =>
      temuan
        .flatMap((t) =>
          t.tindakLanjut.map((tl) => ({
            ...tl,
            temuanId: t.id,
            temuanKode: t.kode,
            temuanJudul: t.judul,
            temuanStatus: t.status,
            picAuditee: t.picAuditee,
          })),
        )
        .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || '')),
    [temuan],
  )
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
  const progresDokumen = hitungProgresDokumen(langkah)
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
  const penugasanDisetujui = penugasan.statusPersetujuan === STATUS_DISETUJUI
  const bisaAjukan = canEdit && spiApprovalService.bolehMengajukan(SPI_JENIS_DOKUMEN.penugasan) && (penugasan.statusPersetujuan === STATUS_DRAF || penugasan.statusPersetujuan === STATUS_DITOLAK)

  const fasesTersedia = [...new Map(langkah.map((l) => [l.fase, l.urutanFase])).entries()].sort((a, b) => a[1] - b[1]).map(([nama]) => nama)

  const tutup = () => {
    setModal(null)
    setFormError(null)
    setLampiranBaru(null)
    setOutputBaru(null)
    setBuktiSelesai(null)
  }

  const bukaLangkahBaru = () => {
    if (biayaDisetujui || penugasanDisetujui) return
    setFormError(null)
    setModal({
      jenis: 'langkah',
      edit: { fase: fasesTersedia[0] ?? '', kode: '', rincian: '', deliverable: '', rencanaSelesai: potongTanggal(penugasan.rencanaSelesai), perluPersetujuan: true },
    })
  }

  const simpanLangkah = async () => {
    if (biayaDisetujui || penugasanDisetujui) {
      setFormError('Langkah tidak dapat ditambahkan setelah penugasan disetujui.')
      return
    }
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
    if (!tanggalDalamRentang(edit.rencanaSelesai)) return setFormError('Rencana selesai tidak valid: tahun harus antara 2000 dan 2100.')
    if (edit.kode && langkah.some((l) => l.kode.toLowerCase() === edit.kode.toLowerCase())) {
      return setFormError(`Kode ${edit.kode} sudah dipakai langkah lain di penugasan ini.`)
    }
    const dalamFase = langkah.filter((l) => l.fase === edit.fase)
    const urutanFase = dalamFase[0]?.urutanFase ?? langkah.reduce((m, l) => Math.max(m, l.urutanFase), 0) + 1
    const urutanLangkah = langkah.reduce((m, l) => Math.max(m, l.urutanLangkah), 0) + 1
    if (await run(() => spiDataService.createLangkahPenugasan(penugasan.id, edit, urutanFase, urutanLangkah))) tutup()
  }

  const bukaTemuanBaru = () => {
    if (!canCatatTemuan) return
    setFormError(null)
    setModal({
      jenis: 'temuan',
      edit: { kode: kodeTemuanBerikut(temuan), judul: '', kondisi: '', kriteria: '', rekomendasi: '', picAuditee: penugasan.picAuditee, target: '', tingkatRisiko: 20 },
    })
  }

  const simpanTemuan = async () => {
    if (!canCatatTemuan) {
      setFormError('Temuan penugasan baru dapat dicatat setelah penugasan keluar dari status Draf.')
      return
    }
    if (modal?.jenis !== 'temuan') return
    const e = modal.edit
    const edit = { ...e, kode: e.kode.trim(), judul: e.judul.trim(), kondisi: e.kondisi.trim(), kriteria: e.kriteria.trim(), rekomendasi: e.rekomendasi.trim(), picAuditee: e.picAuditee.trim() }
    if (!edit.kode || !edit.judul) return setFormError('Kode dan judul temuan wajib diisi.')
    if (!edit.kondisi || !edit.kriteria || !edit.rekomendasi) return setFormError('Kondisi, kriteria, dan rekomendasi wajib diisi.')
    if (!edit.picAuditee) return setFormError('PIC auditee wajib diisi.')
    if (!edit.target) return setFormError('Target penyelesaian wajib diisi.')
    if (!tanggalDalamRentang(edit.target)) return setFormError('Target penyelesaian tidak valid: tahun harus antara 2000 dan 2100.')
    if (temuan.some((t) => t.kode.toLowerCase() === edit.kode.toLowerCase())) return setFormError(`Kode ${edit.kode} sudah dipakai temuan lain.`)
    if (
      await run(() =>
        spiDataService.createTemuan(penugasan.id, edit, {
          email: currentUserEmail(),
          employeeName: employeeName.trim() || null,
        }),
      )
    ) tutup()
  }

  const bukaTindakLanjutBaru = (preferTemuanId?: string) => {
    if (!canCatatTemuan || temuan.length === 0) return
    const targetDefault =
      (preferTemuanId ? temuan.find((t) => t.id === preferTemuanId && t.status !== STATUS_TEMUAN_CLOSED) : undefined) ??
      temuan.find((t) => t.status !== STATUS_TEMUAN_CLOSED)
    if (!targetDefault) return
    setModal(null)
    setError(null)
    setDetailTab('tindakLanjut')
    setEditorTindakLanjut((lama) => {
      const seq = (lama?.seq ?? 0) + 1
      return {
        key: `baru-${seq}`,
        seq,
        temuanId: targetDefault.id,
        existing: null,
      }
    })
  }

  const bukaEditorTindakLanjut = (item: {
    id: string
    temuanId: string
    judul: string
    catatan: string
    berkas?: { id: string; nama: string }[]
  }) => {
    setModal(null)
    setError(null)
    setDetailTab('tindakLanjut')
    setEditorTindakLanjut((lama) => ({
      key: `edit-${item.id}`,
      seq: (lama?.seq ?? 0) + 1,
      temuanId: item.temuanId,
      existing: {
        tindakLanjutId: item.id,
        temuanId: item.temuanId,
        judul: item.judul,
        catatan: item.catatan,
        berkasId: item.berkas?.[0]?.id ?? null,
        namaBerkas: item.berkas?.[0]?.nama ?? null,
      },
    }))
  }

  const pengajuanTerbaruTemuan = (temuanId: string): PersetujuanRingkas | undefined =>
    pengajuanTemuan
      .filter((p) => p.temuanId === temuanId)
      .sort((a, b) => a.tanggalDiajukan.localeCompare(b.tanggalDiajukan))
      .at(-1)

  const sedangPengajuanTemuan = (temuanId: string, statusTemuan?: number): boolean =>
    pengajuanTerbaruTemuan(temuanId)?.status === 10 || statusTemuan === 30

  const alasanTidakBisaHapusTindakLanjut = (temuanId: string): string | null => {
    const induk = temuan.find((t) => t.id === temuanId)
    if (!induk) return null
    if (induk.status === STATUS_TEMUAN_CLOSED) {
      return `${tabConfig.kolomUtamaTemuan} sudah selesai (Closed).`
    }
    if (sedangPengajuanTemuan(induk.id, induk.status) && induk.tindakLanjut.length <= 1) {
      return `Tidak dapat menghapus ${tabConfig.tabTindakLanjut.toLowerCase()} terakhir karena ${tabConfig.kolomUtamaTemuan.toLowerCase()} sudah diajukan persetujuan.`
    }
    return null
  }

  const hapusTindakLanjut = async (item: { id: string; temuanId: string; judul: string }): Promise<boolean> => {
    const induk = temuan.find((t) => t.id === item.temuanId)
    if (!canCatatTemuan || biayaDisetujui || induk?.status === STATUS_TEMUAN_CLOSED) return false
    const alasanBlokir = alasanTidakBisaHapusTindakLanjut(item.temuanId)
    if (alasanBlokir) {
      setError(alasanBlokir)
      setFormError(alasanBlokir)
      return false
    }
    const labelItem = item.judul?.trim() || tabConfig.tabTindakLanjut
    const peringatanMenunggu =
      sedangPengajuanTemuan(item.temuanId, induk?.status)
        ? '\nCatatan: temuan ini sedang dalam pengajuan persetujuan dan belum disetujui.'
        : ''
    if (
      !window.confirm(
        `Hapus ${tabConfig.tabTindakLanjut.toLowerCase()} "${labelItem}"?${peringatanMenunggu}\nBerkas dokumennya akan dipindahkan ke Riwayat Berkas Dihapus.`,
      )
    ) {
      return false
    }
    const namaPenghapus = employeeName.trim() || currentUserName()?.trim() || 'Pengguna saat ini'
    const sisaSetelahHapus = (induk?.tindakLanjut.length ?? 0) - 1
    return run(async () => {
      await spiDataService.deleteTindakLanjut(item.id, namaPenghapus)
      // Jika temuan belum diajukan (Dalam proses) dan tidak ada tindak lanjut tersisa, kembalikan ke Open.
      if (induk && induk.status === STATUS_TEMUAN_PROSES && sisaSetelahHapus <= 0) {
        await spiDataService.updateTemuanStatus(induk.id, STATUS_TEMUAN_OPEN, null)
      }
    })
  }

  const ajukanPersetujuanTemuan = (item: TemuanDetail) => {
    setFormError(null)
    if (item.status === STATUS_TEMUAN_CLOSED) return
    if (!spiApprovalService.bolehMengajukan(SPI_JENIS_DOKUMEN.tindakLanjutTemuan)) {
      const pesan = 'Peran Anda tidak diizinkan mengajukan persetujuan tindak lanjut temuan (lihat Alur Persetujuan).'
      setError(pesan)
      setFormError(pesan)
      return
    }
    if (item.tindakLanjut.length === 0) {
      const pesan = `Catat minimal satu ${tabConfig.tabTindakLanjut.toLowerCase()} sebelum mengajukan persetujuan.`
      setError(pesan)
      setFormError(pesan)
      return
    }
    const tlFlow = spiApprovalService.flowTindakLanjut(penugasan.jenis)
    if (tlFlow.length === 0) {
      const pesan = `Alur persetujuan ${tabConfig.tabTindakLanjut} belum diatur di halaman Alur Persetujuan (tab Alur langkah & templat).`
      setError(pesan)
      setFormError(pesan)
      return
    }
    setError(null)
    void run(() =>
      spiDataService.ajukanTindakLanjutTemuan({
        temuanId: item.id,
        penugasanId: penugasan.id,
        judul: `${item.kode} ${item.judul}`.trim(),
        tanggal: hariIni,
        pembuat: namaPeran || 'Pengaju',
        tahap: tlFlow.map((step) => ({
          urutan: step.urutan,
          peranId: step.peranId,
          nama: step.peranPenyetuju,
        })),
      }),
    )
  }

  const simpanRingkasan = async () => {
    if (modal?.jenis !== 'output') return
    const ringkasan = modal.ringkasan.trim()
    if (ringkasan.length > 4000) return setFormError('Ringkasan output maksimal 4000 karakter.')
    if (await run(() => spiDataService.updateRingkasanOutput(modal.langkahId, ringkasan))) {
      setFormError(null)
      window.alert('Ringkasan output berhasil disimpan.')
    }
  }

  const kirimKomentar = async (langkahId: string) => {
    const judul = komentarBaru.judul.trim()
    const isi = komentarBaru.isi.trim()
    if (!judul || !isi) return setFormError('Judul dan isi komentar wajib diisi.')
    const langkahKomentar = langkah.find((item) => item.id === langkahId)
    if (langkahKomentar && !bisaLampiranKomentar) {
      return setFormError('Komentar dapat diisi setelah penugasan disetujui.')
    }
    if (await run(() => spiDataService.createKomentar(langkahId, judul, isi))) {
      setKomentarBaru({ judul: '', isi: '' })
      setFormError(null)
    }
  }

  const simpanLampiran = async () => {
    if (modal?.jenis !== 'lampiran' || !lampiranBaru) {
      setFormError('Pilih berkas lampiran terlebih dahulu.')
      return
    }
    const langkahUpload = langkah.find((item) => item.id === modal.langkahId)
    if (langkahUpload && !bisaLampiranKomentar) {
      setFormError('Lampiran dapat diisi setelah penugasan disetujui.')
      return
    }
    const errFormat = validasiBerkasLampiran(lampiranBaru)
    if (errFormat) {
      setFormError(errFormat)
      return
    }
    if (await run(() => spiDataService.uploadLampiranLangkah(modal.langkahId, lampiranBaru))) {
      setLampiranBaru(null)
      setFormError(null)
      window.alert(`Lampiran berhasil ditambahkan: ${lampiranBaru.name}`)
    }
  }

  const simpanOutput = async () => {
    if (modal?.jenis !== 'output' || !outputBaru) {
      setFormError('Pilih berkas output terlebih dahulu.')
      return
    }
    const langkahUpload = langkah.find((item) => item.id === modal.langkahId)
    if (langkahUpload && !bisaKelolaOutput(langkahUpload)) {
      setFormError('Output hanya dapat diubah saat penugasan disetujui dan langkah tidak sedang dalam proses atau sudah disetujui.')
      return
    }
    const errFormat = validasiBerkasLampiran(outputBaru)
    if (errFormat) {
      setFormError(errFormat)
      return
    }
    if (await run(() => spiDataService.uploadOutputLangkah(modal.langkahId, outputBaru))) {
      setOutputBaru(null)
      setFormError(null)
      window.alert(`Output berhasil ditambahkan: ${outputBaru.name}`)
    }
  }

  const unduhLampiran = async (berkas: { id: string; nama: string }) => {
    setBusy(true)
    setError(null)
    try {
      const bytes = await spiDataService.downloadLampiran(berkas.id)
      const copy = new Uint8Array(bytes.length)
      copy.set(bytes)
      const blob = new Blob([copy.buffer], { type: 'application/octet-stream' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = berkas.nama
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(`Gagal mengunduh lampiran: ${messageOf(err)}`)
    } finally {
      setBusy(false)
    }
  }

  const lihatLampiran = async (berkas: { id: string; nama: string }) => {
    setBusy(true)
    setError(null)
    try {
      const bytes = await spiDataService.downloadLampiran(berkas.id)
      if (bytes.length === 0) {
        setError(`Isi berkas "${berkas.nama}" tidak ditemukan di penyimpanan.`)
        return
      }
      setPratinjauBiaya({ nama: berkas.nama, data: bytes })
    } catch (err) {
      setError(`Gagal membuka berkas "${berkas.nama}": ${messageOf(err)}`)
    } finally {
      setBusy(false)
    }
  }

  const hapusLampiran = async (berkas: { id: string; nama: string }) => {
    if (!window.confirm(`Hapus berkas "${berkas.nama}"?\nBerkas akan dipindahkan ke Riwayat Berkas Dihapus di halaman Berkas Audit dan dokumennya tetap dapat dilihat.`)) return
    const namaPenghapus = currentUserName()?.trim() || 'Pengguna saat ini'
    await run(() => spiDataService.deleteLampiran(berkas.id, namaPenghapus))
  }

  const ajukan = () => {
    if (flow.length === 0 || !bisaAjukan) return
    void run(() =>
      spiDataService.ajukanPenugasan({
        penugasanId: penugasan.id,
        judul: penugasan.nama,
        tanggal: hariIni,
        pembuat: namaPeran || 'Pengaju',
        tahap: flow.map((step) => ({
          urutan: step.urutan,
          peranId: step.peranId,
          nama: step.peranPenyetuju,
        })),
      }),
    )
  }

  const kelompokAktif = (item: LangkahDetail) => (item.kelompokPersetujuan && item.kelompokPersetujuan !== '-' ? item.kelompokPersetujuan : '')

  /** Langkah yang diajukan bersama: kelompok sama dalam fase yang sama; langkah "Sendiri" berdiri sendiri. */
  const anggotaPengajuan = (item: LangkahDetail): LangkahDetail[] => {
    const kelompok = kelompokAktif(item)
    if (!kelompok) return [item]
    return langkah.filter((l) => l.perluPersetujuan && l.fase === item.fase && kelompokAktif(l) === kelompok)
  }

  const ajukanLangkah = (item: LangkahDetail) => {
    if (!item.perluPersetujuan || penugasan.statusPersetujuan !== STATUS_DISETUJUI) return
    if (!spiApprovalService.bolehMengajukan(SPI_JENIS_DOKUMEN.outputLangkah)) {
      setError('Peran Anda tidak diizinkan mengajukan output langkah (lihat Alur Persetujuan).')
      return
    }
    const anggota = anggotaPengajuan(item)
    // Galat dibuat lewat setError (banner halaman); setFormError hanya tampil di dalam jendela modal.
    if (!anggota.some((l) => l.output.length > 0)) {
      setError('Unggah minimal 1 file output sebelum mengajukan.')
      return
    }
    const langkahFlow = spiApprovalService.flowForLangkahPenugasan(penugasan.id, penugasan.jenis, kelompokAktif(item))
    if (langkahFlow.length === 0) {
      setError(`Alur persetujuan Output langkah untuk ${item.kode}${kelompokAktif(item) ? ` (kelompok ${kelompokAktif(item)})` : ''} belum diatur di halaman Alur Persetujuan.`)
      return
    }
    setError(null)
    void run(() =>
      spiDataService.ajukanLangkah({
        langkahId: anggota[0].id,
        langkahIds: anggota.map((l) => l.id),
        penugasanId: penugasan.id,
        judul: anggota.map((l) => `${l.kode} ${l.rincian}`.trim()).join('; '),
        tanggal: hariIni,
        pembuat: namaPeran || 'Pengaju',
        tahap: langkahFlow.map((step) => ({
          urutan: step.urutan,
          peranId: step.peranId,
          nama: step.peranPenyetuju,
        })),
      }),
    )
  }

  const ajukanRealisasiBiaya = () => {
    if (penugasan.biaya === null) {
      setFormError('Isi dan simpan nilai realisasi biaya beserta bukti terlebih dahulu.')
      return
    }
    const biayaFlow = spiApprovalService.flowRealisasiBiaya(penugasan.jenis)
    if (biayaFlow.length === 0) {
      setFormError('Alur persetujuan Realisasi biaya belum diatur untuk kategori penugasan ini (lihat halaman Alur Persetujuan).')
      return
    }
    void (async () => {
      const berhasil = await run(() =>
        spiDataService.ajukanRealisasiBiaya({
          penugasanId: penugasan.id,
          judul: penugasan.nama,
          tanggal: hariIni,
          pembuat: namaPeran || 'Pengaju',
          tahap: biayaFlow.map((step) => ({
            urutan: step.urutan,
            peranId: step.peranId,
            nama: step.peranPenyetuju,
          })),
        }),
      )
      if (berhasil) window.alert(`Realisasi biaya berhasil diajukan ke ${biayaFlow[0]?.peranPenyetuju ?? 'penyetuju'}.`)
    })()
  }

  const pengajuanExtendAktif = pengajuanExtendLokal ?? pengajuanExtend
  const penugasanSudahDiExtend = sudahExtendLokal || sudahDiExtend
  const flowExtend = spiApprovalService.flowExtendDeadline(penugasan.jenis)
  const bolehAjukanExtend = spiApprovalService.bolehMengajukanExtendDeadline()

  const simpanExtend = async () => {
    if (!modal || (modal.jenis !== 'extendPenugasan' && modal.jenis !== 'extendLangkah')) return
    const tanggal = modal.tanggal.trim()
    const alasan = modal.alasan.trim()
    if (!tanggal) return setFormError('Tanggal deadline baru wajib diisi.')
    if (!tanggalDalamRentang(tanggal)) return setFormError('Tahun tanggal harus antara 2000 dan 2100.')
    if (tanggal < hariIni) return setFormError('Deadline baru tidak boleh lebih awal dari hari ini.')
    const mulai = potongTanggal(penugasan.mulai)
    if (mulai && tanggal < mulai) return setFormError('Deadline baru tidak boleh sebelum tanggal mulai penugasan.')
    if (!alasan) return setFormError('Alasan extend deadline wajib diisi.')
    if (!bolehAjukanExtend) {
      return setFormError('Peran Anda dilarang mengajukan Extend Deadline di halaman Alur Persetujuan.')
    }
    if (flowExtend.length === 0) {
      return setFormError('Alur persetujuan Extend Deadline belum diatur di halaman Alur Persetujuan.')
    }

    const tahap = flowExtend.map((step) => ({
      urutan: step.urutan,
      peranId: step.peranId,
      nama: step.peranPenyetuju,
    }))
    const pengajuNama = currentUserName()?.trim()

    if (modal.jenis === 'extendPenugasan') {
      const catatan = formatCatatanExtend(
        {
          mode: 'penugasan',
          tanggalBaru: tanggal,
          ikutLangkah: modal.ikutLangkah,
          deadlineLama: potongTanggal(rencanaAkhir),
          alasan,
        },
        pengajuNama,
      )
      const ok = await run(() =>
        spiDataService.ajukanExtendDeadline({
          penugasanId: penugasan.id,
          judul: `${PREFIKS_EXTEND_PENUGASAN} ${penugasan.nama}`,
          tanggal: hariIni,
          pembuat: namaPeran || 'Pengaju',
          catatan,
          tahap,
        }),
      )
      if (ok) {
        tutup()
        window.alert(
          `Pengajuan extend deadline penugasan "${penugasan.nama}" ke ${formatTanggalIndonesia(tanggal)} berhasil dikirim ke ${flowExtend[0]?.peranPenyetuju ?? 'penyetuju'} sesuai Prosedur Extend Deadline.`,
        )
      }
      return
    }

    const targetLangkah = langkah.find((l) => l.id === modal.langkahId) ?? null
    const labelKode = targetLangkah?.kode ? `${targetLangkah.kode} · ` : ''
    const catatan = formatCatatanExtend(
      {
        mode: 'langkah',
        langkahId: modal.langkahId,
        langkahKode: targetLangkah?.kode,
        tanggalBaru: tanggal,
        deadlineLama: potongTanggal(targetLangkah?.rencanaSelesai),
        rencanaPenugasanSaatIni: potongTanggal(penugasan.rencanaSelesai),
        alasan,
      },
      pengajuNama,
    )
    const ok = await run(() =>
      spiDataService.ajukanExtendDeadline({
        penugasanId: penugasan.id,
        langkahId: modal.langkahId,
        judul: `${PREFIKS_EXTEND_LANGKAH} ${labelKode}${penugasan.nama}`,
        tanggal: hariIni,
        pembuat: namaPeran || 'Pengaju',
        catatan,
        tahap,
      }),
    )
    if (ok) {
      tutup()
      window.alert(
        `Pengajuan extend deadline langkah ${targetLangkah?.kode || ''} ke ${formatTanggalIndonesia(tanggal)} berhasil dikirim ke ${flowExtend[0]?.peranPenyetuju ?? 'penyetuju'} sesuai Prosedur Extend Deadline.`,
      )
    }
  }

  const bukaExtendPenugasan = () => {
    if (penugasan.statusPersetujuan === STATUS_DRAF || penugasanSudahDiExtend || pengajuanExtendAktif) return
    const batas = potongTanggal(rencanaAkhir)
    const usulan = batas && batas >= hariIni ? tambahHari(batas, 7) : tambahHari(hariIni, 7)
    setFormError(null)
    setModal({ jenis: 'extendPenugasan', tanggal: usulan, ikutLangkah: true, alasan: '' })
  }

  const bukaExtendLangkah = (item: LangkahDetail) => {
    if (
      penugasan.statusPersetujuan === STATUS_DRAF
      || penugasanSudahDiExtend
      || pengajuanExtendAktif
      || pengajuanExtendLangkahAktif(pengajuanExtendLangkah, penugasan.id, item.id)
    ) {
      return
    }
    const batas = potongTanggal(item.rencanaSelesai)
    const usulan = batas && batas >= hariIni ? tambahHari(batas, 7) : tambahHari(hariIni, 7)
    setFormError(null)
    setModal({ jenis: 'extendLangkah', langkahId: item.id, tanggal: usulan, alasan: '' })
  }

  const simpanBuktiBiaya = async () => {
    const nilai = Number(biayaInput)
    if (!buktiBiaya) {
      setFormError('Pilih file bukti realisasi biaya terlebih dahulu.')
      return
    }
    if (!Number.isFinite(nilai) || nilai < 0) {
      setFormError('Realisasi biaya harus berupa angka yang tidak negatif.')
      return
    }
    const berkasBaru = buktiBiaya
    if (await run(() => spiDataService.uploadBuktiRealisasiBiaya(penugasan.id, nilai, berkasBaru))) {
      const tersimpan = { nama: berkasBaru.name, data: new Uint8Array(await berkasBaru.arrayBuffer()) }
      setBuktiBiayaFile(tersimpan)
      setPratinjauBiaya(tersimpan)
      setBuktiBiaya(null)
      setFormError(null)
      window.alert('Realisasi biaya dan bukti berhasil disimpan.')
    }
  }

  const lihatBuktiBiaya = () => {
    if (buktiBiayaFile) setPratinjauBiaya(buktiBiayaFile)
  }

  /** Ringkasan dan rincian tahap persetujuan realisasi biaya dari pengajuan terbaru. */
  const biayaTahap = (() => {
    if (!pengajuanBiaya) return null
    const alur = spiApprovalService.flowRealisasiBiaya(penugasan.jenis)
    const jumlah = pengajuanBiaya.jumlahTahap || alur.length
    const ditolak = pengajuanBiaya.status === 30
    const disetujui = pengajuanBiaya.status === 20
    const daftar = Array.from({ length: jumlah }, (_, i) => {
      const urutan = i + 1
      const nama = alur[i]?.peranPenyetuju ?? `Tahap ${urutan}`
      const state: 'selesai' | 'aktif' | 'ditolak' | 'menunggu' =
        disetujui || urutan < pengajuanBiaya.tahapSaatIni ? 'selesai'
          : urutan === pengajuanBiaya.tahapSaatIni ? (ditolak ? 'ditolak' : 'aktif')
            : 'menunggu'
      return { urutan, nama, state }
    })
    const aktif = daftar.find((item) => item.state === 'aktif' || item.state === 'ditolak')
    const ringkas = disetujui
      ? 'Disetujui'
      : ditolak
        ? `Ditolak${aktif ? ` di tahap ${aktif.urutan}: ${aktif.nama}` : ''}`
        : `Menunggu tahap ${pengajuanBiaya.tahapSaatIni} dari ${jumlah}${aktif ? `: ${aktif.nama}` : ''}`
    return { daftar, ringkas, tanggal: pengajuanBiaya.tanggalDiajukan }
  })()

  const hapusBuktiBiaya = async () => {
    if (!buktiBiayaFile) return
    if (!window.confirm(`Hapus bukti realisasi biaya "${buktiBiayaFile.nama}"?`)) return
    if (await run(() => spiDataService.deleteBuktiRealisasiBiaya(penugasan.id))) {
      setBuktiBiayaFile(null)
      setPratinjauBiaya(null)
      setFormError(null)
      window.alert('Bukti realisasi biaya berhasil dihapus.')
    }
  }

  const unduhBuktiBiaya = () => {
    if (!buktiBiayaFile) return
    const copy = new Uint8Array(buktiBiayaFile.data.length)
    copy.set(buktiBiayaFile.data)
    const url = URL.createObjectURL(new Blob([copy.buffer], { type: 'application/octet-stream' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = buktiBiayaFile.nama
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  }

  /** Aturan penyelesaian dipakai bersama dengan tombol Selesaikan di daftar penugasan. */
  const alasanBiaya = biayaDisetujui
    ? null
    : 'Realisasi biaya belum disetujui. Isi realisasi biaya, lalu ajukan dan tunggu persetujuannya.'
  const alasanBelumBisaSelesai = [alasanSelesaiPenugasan(langkah), alasanBiaya].filter(Boolean).join(' ') || null

  const selesaikanPenugasan = async () => {
    if (alasanBelumBisaSelesai) {
      setError(`Penugasan belum dapat diselesaikan. ${alasanBelumBisaSelesai}`)
      return
    }
    // Penyelesaian mewajibkan lampiran biaya berformat PDF; diminta lewat formulir.
    setFormError(null)
    setBuktiSelesai(null)
    setModal({ jenis: 'selesai' })
  }

  const buktiBiayaTersimpanPdf = !!buktiBiayaFile && /\.pdf$/i.test(buktiBiayaFile.nama)

  /** Berkas harus benar-benar PDF: ekstensi .pdf dan awalan "%PDF-". */
  const validasiPdf = async (file: File): Promise<string | null> => {
    if (!/\.pdf$/i.test(file.name)) return 'Lampiran biaya harus berformat PDF (.pdf).'
    if (file.size === 0) return 'Berkas PDF kosong.'
    if (file.size > 10 * 1024 * 1024) return 'Ukuran berkas maksimal 10 MB.'
    const awal = await file.slice(0, 5).text()
    if (awal !== '%PDF-') return 'Isi berkas bukan PDF yang valid.'
    return null
  }

  const konfirmasiSelesai = async () => {
    if (alasanBelumBisaSelesai) {
      setFormError(`Penugasan belum dapat diselesaikan. ${alasanBelumBisaSelesai}`)
      return
    }
    if (!buktiSelesai && !buktiBiayaTersimpanPdf) {
      setFormError('Lampiran biaya (PDF) wajib diunggah untuk menyelesaikan penugasan.')
      return
    }
    if (buktiSelesai) {
      const galat = await validasiPdf(buktiSelesai)
      if (galat) {
        setFormError(galat)
        return
      }
    }
    const berhasil = await run(async () => {
      if (buktiSelesai) await spiDataService.uploadBuktiRealisasiBiaya(penugasan.id, penugasan.biaya, buktiSelesai)
      await spiDataService.completePenugasan(penugasan.id, hariIni)
    })
    if (berhasil) {
      tutup()
      window.alert('Penugasan berhasil diselesaikan.')
    }
  }

  const modalLangkah = modal && 'langkahId' in modal ? langkah.find((l) => l.id === modal.langkahId) ?? null : null
  const modalTemuan = modal?.jenis === 'temuanDetail' ? temuan.find((t) => t.id === modal.temuanId) ?? null : null
  const statusTampil = biayaDisetujui ? { kind: 'terealisasi', label: 'Terealisasi', tone: 'hijau' } as const : statusInfo
  const warna = statusTampil ? WARNA_STATUS[statusTampil.tone] : null

  const masihDraf = !penugasan.statusPersetujuan || penugasan.statusPersetujuan === STATUS_DRAF
  const canCatatTemuan = canEdit && !masihDraf
  const tabConfig = konfigurasiTabDetail(penugasan.jenis)
  const adaLangkahTerlambat = langkah.some((item) => statusLangkah(item, hariIni).label === 'Terlambat')
  const adaTerlambat = !biayaDisetujui && !realisasiAkhir && (
    statusTampil?.kind === 'terlambat'
    || keterlambatan === 'Terlambat'
    || adaLangkahTerlambat
    || (Boolean(potongTanggal(penugasan.rencanaSelesai)) && potongTanggal(penugasan.rencanaSelesai) < hariIni)
  )
  /** Output dapat diisi/diajukan saat penugasan disetujui, belum di-extend, dan langkah belum dalam proses atau selesai disetujui. */
  const bisaKelolaOutput = (item: LangkahDetail) =>
    penugasan.statusPersetujuan === STATUS_DISETUJUI &&
    !penugasanSudahDiExtend &&
    (!item.perluPersetujuan || item.statusPersetujuan === 0 || item.statusPersetujuan === 30)
  /** Lampiran, output, dan komentar terkunci bila penugasan belum disetujui atau sudah selesai di-extend. */
  const bisaBukaOutput = penugasan.statusPersetujuan === STATUS_DISETUJUI && !penugasanSudahDiExtend
  const bisaLampiranKomentar = penugasan.statusPersetujuan === STATUS_DISETUJUI && !penugasanSudahDiExtend
  const pagedLangkah = paginateItems(langkah, pageLangkah, pageSizeLangkah)
  const pagedTemuan = paginateItems(temuan, pageTemuan, pageSizeTemuan)
  const pagedTindakLanjut = paginateItems(daftarTindakLanjut, pageTindakLanjut, pageSizeTindakLanjut)

  const geserLangkah = (item: LangkahDetail, arah: -1 | 1) => {
    if (!canEdit || busy || biayaDisetujui) return
    const dalamFase = langkah.filter((l) => l.urutanFase === item.urutanFase && l.fase === item.fase)
    const posisi = dalamFase.findIndex((l) => l.id === item.id)
    const target = dalamFase[posisi + arah]
    if (posisi < 0 || !target) return
    void run(() =>
      spiDataService.tukarUrutanLangkah(
        penugasan.id,
        item.id,
        item.urutanLangkah,
        target.id,
        target.urutanLangkah,
      ),
    )
  }

  return (
    <div className="renstra-page pd-page">
      <div className="pd-topbar">
        <nav className="pd-crumb" aria-label="Breadcrumb">
          <button type="button" className="pd-link" onClick={onBack}>Penugasan</button> / <span>{penugasan.nama}</span>
        </nav>
        {penugasan.itemRenstraId && (
          <p className="pd-renstra">
            Dari PKAIT{tahunRenstra ? ` ${tahunRenstra}` : ''}: {penugasan.itemRenstraJudul}{' '}
            {onBukaRenstra && <button type="button" className="pd-link" onClick={onBukaRenstra}>Lihat PKAIT</button>}
          </p>
        )}
      </div>

      <div className="pd-title">
        <h1>{penugasan.nama}</h1>
        <span className="pn-jenis pn-jenis--assurance">{JENIS_PENUGASAN[penugasan.jenis as keyof typeof JENIS_PENUGASAN] ?? '—'}</span>
        {statusTampil && warna && (
          <span className={`beranda-badge beranda-badge--${statusTampil.tone}`} style={{ background: warna.background, color: warna.color }}>{statusTampil.label}</span>
        )}
        <div className="pd-title__aksi">
          {canEdit && (
            <>
              <button
                type="button"
                className="renstra-btn renstra-btn--lg"
                disabled={busy || biayaDisetujui || penugasan.statusPersetujuan === STATUS_PROSES}
                title={
                  biayaDisetujui
                    ? 'Penugasan sudah terealisasi'
                    : penugasan.statusPersetujuan === STATUS_PROSES
                      ? 'Penugasan sedang menunggu persetujuan dan tidak dapat diubah'
                      : penugasan.statusPersetujuan === STATUS_DISETUJUI
                        ? 'Perubahan penugasan yang sudah disetujui akan diajukan ulang lewat Alur Persetujuan Penugasan'
                        : undefined
                }
                onClick={onUbah}
              >
                Ubah penugasan
              </button>
              <button
                type="button"
                className="renstra-btn renstra-btn--lg"
                disabled={busy || biayaDisetujui || masihDraf || !adaTerlambat || penugasanSudahDiExtend || !!pengajuanExtendAktif}
                title={
                  biayaDisetujui
                    ? 'Penugasan sudah terealisasi'
                    : penugasanSudahDiExtend
                      ? 'Deadline penugasan ini sudah mati/di-extend; gunakan data penugasan baru hasil extend'
                      : pengajuanExtendAktif
                        ? `Pengajuan extend sedang menunggu persetujuan (Tahap ${pengajuanExtendAktif.tahapSaatIni} dari ${pengajuanExtendAktif.jumlahTahap})`
                        : masihDraf
                          ? 'Tidak tersedia saat penugasan masih berstatus Draf'
                          : !adaTerlambat
                            ? 'Hanya aktif jika ada keterangan Terlambat'
                            : 'Ajukan perpanjangan batas waktu penugasan sesuai Prosedur Extend Deadline'
                }
                onClick={bukaExtendPenugasan}
              >
                {pengajuanExtendAktif ? 'Menunggu extend' : 'Extend deadline'}
              </button>
              {penugasan.statusPersetujuan === STATUS_DISETUJUI && (
                <button
                  type="button"
                  className="renstra-btn renstra-btn--lg"
                  disabled={busy || biayaDisetujui}
                  title={biayaDisetujui ? 'Penugasan sudah terealisasi' : undefined}
                  onClick={bukaModalBiaya}
                >
                  Isi realisasi biaya
                </button>
              )}
              {!biayaDisetujui && !realisasiAkhir && penugasan.statusPersetujuan === STATUS_DISETUJUI && (
                <button
                  type="button"
                  className="renstra-new"
                  disabled={busy || loading || !!alasanBelumBisaSelesai}
                  title={alasanBelumBisaSelesai ?? undefined}
                  onClick={() => void selesaikanPenugasan()}
                >
                  Selesaikan penugasan
                </button>
              )}
              <button
                type="button"
                className="renstra-btn renstra-btn--lg renstra-btn--danger"
                disabled={busy || (!masihDraf && (biayaDisetujui || !!pengajuanHapus))}
                title={
                  masihDraf
                    ? 'Hapus penugasan draf secara langsung'
                    : biayaDisetujui
                      ? 'Penugasan sudah terealisasi'
                      : pengajuanHapus
                        ? `Penghapusan sedang menunggu persetujuan (Tahap ${pengajuanHapus.tahapSaatIni} dari ${pengajuanHapus.jumlahTahap})`
                        : 'Ajukan penghapusan melalui Alur Persetujuan Penugasan'
                }
                onClick={onHapus}
              >
                {!masihDraf && pengajuanHapus ? 'Menunggu persetujuan hapus' : 'Hapus'}
              </button>
            </>
          )}
        </div>
      </div>

      {error && <div className="renstra-alert" role="alert">{error}</div>}
      {pengajuanHapus && (
        <div className="renstra-alert" role="status">
          Pengajuan penghapusan penugasan ini sedang menunggu persetujuan (Tahap {pengajuanHapus.tahapSaatIni} dari {pengajuanHapus.jumlahTahap}).
          Penugasan baru dihapus dan diarsipkan setelah seluruh tahap menyetujui.
        </div>
      )}
      {pengajuanExtendAktif && (
        <div className="renstra-form" role="status">
          <span>
            Pengajuan extend deadline penugasan ini sedang menunggu persetujuan (Tahap {pengajuanExtendAktif.tahapSaatIni} dari {pengajuanExtendAktif.jumlahTahap}).
            Penugasan baru dengan deadline baru akan ditambahkan setelah seluruh tahap menyetujui.
          </span>
        </div>
      )}
      {!pengajuanExtendAktif && penugasanSudahDiExtend && (
        <div className="renstra-form" role="status">
          <span>
            Penugasan ini sudah pernah di-extend sehingga deadline lama sudah mati/tergantikan oleh data penugasan baru hasil extend.
            Tombol Extend deadline, Lampiran, Output, dan Komentar pada penugasan ini dinonaktifkan.
          </span>
        </div>
      )}

      <div className="pd-section-bar">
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
        <button
          type="button"
          className="renstra-btn"
          aria-expanded={ringkasanOpen}
          onClick={() => setRingkasanOpen((v) => !v)}
        >
          {ringkasanOpen ? 'Sembunyikan ringkasan' : 'Tampilkan ringkasan'}
        </button>
      </div>

      {ringkasanOpen && (
        <div className="pd-tiles">
          <div className="renstra-tile"><span>Auditee</span><strong className="pd-kecil">{penugasan.auditee}</strong></div>
          <div className="renstra-tile"><span>Realisasi mulai (SPRINT)</span><strong>{formatTanggalIndonesia(penugasan.mulai)}</strong></div>
          <div className="renstra-tile"><span>Rencana selesai (laporan akhir)</span><strong>{formatTanggalIndonesia(rencanaAkhir)}</strong>{langkahAkhir && <small>Langkah {langkahAkhir.kode}</small>}</div>
          <div className="renstra-tile"><span>Realisasi selesai (laporan akhir)</span><strong>{formatTanggalIndonesia(realisasiAkhir)}</strong>{langkahAkhir && <small>Langkah {langkahAkhir.kode}</small>}</div>
          <div className="renstra-tile"><span>Keterlambatan</span><strong>{keterlambatan}</strong></div>
          <div className="renstra-tile"><span>Waktu audit</span><strong>{waktuAudit === null ? '—' : `${waktuAudit} hari`}</strong><small>SPRINT s.d. laporan akhir</small></div>
          <div className="renstra-tile"><span>Progres</span><strong>{progresDokumen.persen}%</strong><small>{progresDokumen.selesai}/{progresDokumen.total} dokumen · {total} langkah</small></div>
          <div className="renstra-tile"><span>Verifikasi QA</span><strong>{persen(qa)}%</strong><small>{qa} dari {total} langkah</small></div>
          <div className="renstra-tile"><span>Kelengkapan isian</span><strong>{Math.round((persen(dgnRencana) + persen(selesai)) / 2)}%</strong><small>Rencana {persen(dgnRencana)}% · selesai {persen(selesai)}%</small></div>
          <button type="button" className="renstra-tile pd-tile-button" onClick={bukaModalBiaya}>
            <span>Realisasi biaya</span>
            <strong className="pd-kecil">{penugasan.biaya === null ? LABEL_BELUM_ADA_REALISASI_BIAYA : formatRupiah(penugasan.biaya)}</strong>
            <small>{buktiBiayaFile || penugasan.buktiRealisasiBiayaNama ? 'Bukti tersedia' : 'Belum ada bukti'}{biayaTahap ? ` · ${biayaTahap.ringkas}` : ' · Belum diajukan'}</small>
          </button>
          <div className="renstra-tile"><span>Lampiran</span><strong>{jumlahLampiran} berkas</strong><small>{langkahBeroutput} langkah beroutput</small></div>
        </div>
      )}

      <section className="pd-card">
        <div className="pd-card__head pd-card__head--tabs">
          <div className="ps-tabs" role="tablist" aria-label="Bagian detail penugasan">
            <button
              type="button"
              role="tab"
              aria-selected={detailTab === 'penugasan'}
              className={`ps-tab${detailTab === 'penugasan' ? ' is-active' : ''}`}
              onClick={() => setDetailTab('penugasan')}
            >
              {tabConfig.tabPenugasan} <span className="ps-tab__count">{langkah.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={detailTab === 'prosedur'}
              className={`ps-tab${detailTab === 'prosedur' ? ' is-active' : ''}`}
              onClick={() => setDetailTab('prosedur')}
            >
              {tabConfig.tabProsedur}
              {dokumenProsedurTersimpan && <span className="ps-tab__count">✓</span>}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={detailTab === 'temuan'}
              className={`ps-tab${detailTab === 'temuan' ? ' is-active' : ''}`}
              onClick={() => setDetailTab('temuan')}
            >
              {tabConfig.tabTemuan} <span className="ps-tab__count">{temuan.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={detailTab === 'tindakLanjut'}
              className={`ps-tab${detailTab === 'tindakLanjut' ? ' is-active' : ''}`}
              onClick={() => setDetailTab('tindakLanjut')}
            >
              {tabConfig.tabTindakLanjut} <span className="ps-tab__count">{daftarTindakLanjut.length}</span>
            </button>
          </div>
          {canEdit && detailTab === 'penugasan' && (
            <button
              type="button"
              className="renstra-new pt-tambah"
              disabled={busy || biayaDisetujui || penugasanDisetujui}
              title={
                biayaDisetujui
                  ? 'Penugasan sudah terealisasi'
                  : penugasanDisetujui
                    ? 'Penugasan sudah disetujui, langkah tidak dapat ditambahkan'
                    : undefined
              }
              onClick={bukaLangkahBaru}
            >
              Tambah langkah
            </button>
          )}
          {detailTab === 'prosedur' && (
            <span className="renstra-muted" style={{ fontSize: 12.5 }}>
              Editor dokumen (.docx) tersimpan di Dataverse
            </span>
          )}
          {canEdit && detailTab === 'temuan' && (
            <button
              type="button"
              className="renstra-new pt-tambah"
              disabled={busy || !canCatatTemuan}
              title={!canCatatTemuan ? 'Baru dapat dicatat setelah penugasan keluar dari status Draf' : undefined}
              onClick={bukaTemuanBaru}
            >
              {tabConfig.tombolTambahTemuan}
            </button>
          )}
          {canEdit && detailTab === 'tindakLanjut' && !editorTindakLanjut && (() => {
            const adaTemuanAktif = temuan.some((t) => t.status !== STATUS_TEMUAN_CLOSED)
            return (
              <button
                type="button"
                className="renstra-new pt-tambah"
                disabled={busy || !canCatatTemuan || temuan.length === 0 || !adaTemuanAktif}
                title={
                  !canCatatTemuan
                    ? 'Baru dapat dicatat setelah penugasan keluar dari status Draf'
                    : temuan.length === 0
                      ? tabConfig.syaratKosongTindakLanjut
                      : !adaTemuanAktif
                        ? `Semua ${tabConfig.kolomUtamaTemuan.toLowerCase()} sudah selesai (Closed)`
                        : undefined
                }
                onClick={() => bukaTindakLanjutBaru()}
              >
                {tabConfig.tombolTambahTindakLanjut}
              </button>
            )
          })()}
        </div>

        {detailTab === 'penugasan' && (
        <>
        <div className="pd-scroll">
          <table className="pd-table">
            <thead>
              <tr>
                <th>Rincian prosedur</th><th>Deliverables</th><th>Pelaksana audit</th><th>Rencana selesai</th>
                <th>Realisasi</th><th>Ketepatan</th><th>QA</th><th>Lampiran</th><th>Output</th><th>Komentar</th>
              </tr>
            </thead>
            <tbody>
              {pagedLangkah.items.map((item, index) => {
                const fase = index === 0 || pagedLangkah.items[index - 1].fase !== item.fase
                const status = statusLangkah(item, hariIni)
                const qaNama = namaPegawai.get(item.petugasQaId) ?? ''
                const dalamFase = langkah.filter((l) => l.urutanFase === item.urutanFase && l.fase === item.fase)
                const posDiFase = dalamFase.findIndex((l) => l.id === item.id)
                const bisaNaik = canEdit && !busy && !biayaDisetujui && posDiFase > 0
                const bisaTurun = canEdit && !busy && !biayaDisetujui && posDiFase >= 0 && posDiFase < dalamFase.length - 1
                return [
                  fase && (
                    <tr className="renstra-group" key={`f-${item.fase}-${item.id}`}>
                      <td colSpan={10}>{item.fase}</td>
                    </tr>
                  ),
                  <tr key={item.id}>
                    <td className="pd-rincian">
                      <div className="pd-rincian__row">
                        {canEdit && (
                          <span className="pd-order-group" role="group" aria-label={`Urutan langkah ${item.kode || item.rincian}`}>
                            <button
                              type="button"
                              className="pd-order-btn"
                              disabled={!bisaNaik}
                              title={biayaDisetujui ? 'Penugasan sudah terealisasi' : 'Naikkan urutan langkah'}
                              aria-label={`Naikkan langkah ${item.kode || item.rincian}`}
                              onClick={() => geserLangkah(item, -1)}
                            >
                              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                                <path d="M8 3.25V12.75M8 3.25L4.25 7M8 3.25L11.75 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            </button>
                            <button
                              type="button"
                              className="pd-order-btn"
                              disabled={!bisaTurun}
                              title={biayaDisetujui ? 'Penugasan sudah terealisasi' : 'Turunkan urutan langkah'}
                              aria-label={`Turunkan langkah ${item.kode || item.rincian}`}
                              onClick={() => geserLangkah(item, 1)}
                            >
                              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                                <path d="M8 12.75V3.25M8 12.75L4.25 9M8 12.75L11.75 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            </button>
                          </span>
                        )}
                        <div className="pd-rincian__text"><strong>{item.kode}</strong> {item.rincian}</div>
                      </div>
                    </td>
                    <td className="renstra-muted">{item.deliverable || '-'}</td>
                    <td className="renstra-muted">
                      {penugasan.anggota.length > 0
                        ? penugasan.anggota.map((anggota) => (
                          <div key={anggota.pegawaiId}>{anggota.nama || '—'}{anggota.peranTim ? ` · ${anggota.peranTim}` : ''}</div>
                        ))
                        : '—'}
                    </td>
                    <td className="pd-tgl">
                      <div>{formatTanggalIndonesia(item.rencanaSelesai)}</div>
                      {canEdit && (() => {
                        const extendLangkahAktif = pengajuanExtendLangkahAktif(pengajuanExtendLangkah, penugasan.id, item.id)
                        return (
                          <button
                            type="button"
                            className="renstra-btn pd-extend-btn"
                            disabled={
                              busy
                              || biayaDisetujui
                              || masihDraf
                              || status.label !== 'Terlambat'
                              || penugasanSudahDiExtend
                              || !!pengajuanExtendAktif
                              || !!extendLangkahAktif
                            }
                            title={
                              biayaDisetujui
                                ? 'Penugasan sudah terealisasi'
                                : penugasanSudahDiExtend
                                  ? 'Penugasan ini sudah di-extend; gunakan penugasan baru hasil extend'
                                  : pengajuanExtendAktif
                                    ? 'Penugasan sedang menunggu persetujuan extend deadline'
                                    : extendLangkahAktif
                                      ? `Pengajuan extend langkah sedang menunggu persetujuan (Tahap ${extendLangkahAktif.tahapSaatIni} dari ${extendLangkahAktif.jumlahTahap})`
                                      : masihDraf
                                        ? 'Tidak tersedia saat penugasan masih berstatus Draf'
                                        : status.label !== 'Terlambat'
                                          ? 'Hanya aktif jika langkah berstatus Terlambat'
                                          : `Ajukan perpanjangan deadline langkah ${item.kode} sesuai Prosedur Extend Deadline`
                            }
                            onClick={() => bukaExtendLangkah(item)}
                          >
                            {extendLangkahAktif ? 'Menunggu extend' : 'Extend deadline'}
                          </button>
                        )
                      })()}
                    </td>
                    <td className="pd-tgl">
                      {item.realisasiSelesaiUpload
                        ? formatTanggalIndonesia(potongTanggal(item.realisasiSelesaiUpload) || item.realisasiSelesaiUpload)
                        : (item.realisasiSelesai ? formatTanggalIndonesia(item.realisasiSelesai) : '-')}
                    </td>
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
                      <button
                        type="button"
                        className="renstra-btn"
                        disabled={busy || !bisaLampiranKomentar}
                        title={
                          penugasanSudahDiExtend
                            ? 'Penugasan ini sudah di-extend; gunakan data penugasan baru hasil extend'
                            : !bisaLampiranKomentar
                              ? 'Penugasan harus disetujui terlebih dahulu'
                              : undefined
                        }
                        onClick={() => { setFormError(null); setModal({ jenis: 'lampiran', langkahId: item.id }) }}
                      >
                        Lampiran <span className="ps-tab__count">{item.lampiran.length}</span>
                      </button>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="renstra-btn"
                        disabled={busy || !bisaBukaOutput}
                        title={
                          penugasanSudahDiExtend
                            ? 'Penugasan ini sudah di-extend; gunakan data penugasan baru hasil extend'
                            : !bisaBukaOutput
                              ? 'Penugasan harus disetujui terlebih dahulu'
                              : undefined
                        }
                        onClick={() => { setFormError(null); setModal({ jenis: 'output', langkahId: item.id, ringkasan: item.ringkasanOutput }) }}
                      >
                        Output <span className="ps-tab__count">{item.output.length}</span>
                      </button>
                      {item.perluPersetujuan && (() => {
                        const anggota = anggotaPengajuan(item)
                        const kelompok = kelompokAktif(item)
                        const kepala = anggota[0]
                        const langkahFlow = spiApprovalService.flowForLangkahPenugasan(penugasan.id, penugasan.jenis, kelompok)
                        const adaOutput = anggota.some((l) => l.output.length > 0)
                        const diproses = item.statusPersetujuan === 10
                        const disetujui = item.statusPersetujuan === 20
                        const ditolak = item.statusPersetujuan === 30
                        const pengajuanAktif = pengajuanLangkah
                          .filter((p) => p.judul.startsWith(`[Langkah:${kepala.id}]`))
                          .sort((a, b) => a.tanggalDiajukan.localeCompare(b.tanggalDiajukan))
                          .at(-1)
                        const tahapKe = pengajuanAktif?.tahapSaatIni ?? 1
                        const jumlahTahap = pengajuanAktif?.jumlahTahap || langkahFlow.length
                        const namaTahap = langkahFlow[tahapKe - 1]?.peranPenyetuju
                        const tombolTampil = canEdit && spiApprovalService.bolehMengajukan(SPI_JENIS_DOKUMEN.outputLangkah) && kepala.id === item.id && !diproses && !disetujui && adaOutput
                        return (
                          <>
                            {kepala.id !== item.id && <div className="renstra-muted pd-sub">Diajukan bersama {kepala.kode}</div>}
                            {tombolTampil && (
                              <button
                                type="button"
                                className="renstra-btn"
                                style={{ marginTop: 6 }}
                                disabled={busy || !bisaBukaOutput}
                                title={
                                  penugasanSudahDiExtend
                                    ? 'Penugasan ini sudah di-extend; gunakan data penugasan baru hasil extend'
                                    : !bisaBukaOutput
                                      ? 'Penugasan harus disetujui terlebih dahulu'
                                      : undefined
                                }
                                onClick={() => ajukanLangkah(item)}
                              >
                                {ditolak ? 'Ajukan ulang' : 'Ajukan output'}
                                {kelompok && anggota.length > 1 ? ` (${kelompok}, ${anggota.length} langkah)` : ''}
                              </button>
                            )}
                            {diproses && (
                              <div className="renstra-muted pd-sub">
                                Menunggu persetujuan tahap {tahapKe}{jumlahTahap ? ` dari ${jumlahTahap}` : ''}{namaTahap ? `: ${namaTahap}` : ''}
                              </div>
                            )}
                            {disetujui && <div className="renstra-muted pd-sub">Output disetujui</div>}
                            {ditolak && <div className="renstra-muted pd-sub">Output ditolak, perbaiki lalu ajukan ulang</div>}
                            {!diproses && !disetujui && !ditolak && !adaOutput && canEdit && (
                              <div className="renstra-muted pd-sub">Unggah minimal 1 output untuk mengajukan</div>
                            )}
                          </>
                        )
                      })()}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="renstra-btn"
                        disabled={busy || !bisaLampiranKomentar}
                        title={
                          penugasanSudahDiExtend
                            ? 'Penugasan ini sudah di-extend; gunakan data penugasan baru hasil extend'
                            : !bisaLampiranKomentar
                              ? 'Penugasan harus disetujui terlebih dahulu'
                              : undefined
                        }
                        onClick={() => { setFormError(null); setModal({ jenis: 'komentar', langkahId: item.id }) }}
                      >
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
        <TablePagination
          totalItems={langkah.length}
          page={pagedLangkah.safePage}
          pageSize={pageSizeLangkah}
          onPageChange={setPageLangkah}
          onPageSizeChange={setPageSizeLangkah}
          pageSizeOptions={[5, 6, 10, 20, 50]}
          itemLabel="langkah"
        />
        </>
        )}

        {detailTab === 'prosedur' && (
          <ErrorBoundary
            key={`err-prosedur-${penugasan.id}`}
            fallback={(err, reset) => (
              <div className="renstra-alert" role="alert" style={{ margin: 16 }}>
                Gagal menampilkan editor dokumen: {err.message}{' '}
                <button type="button" className="renstra-btn" onClick={reset}>Coba lagi</button>
              </div>
            )}
          >
            <Suspense fallback={<div className="renstra-empty">Memuat editor dokumen…</div>}>
              <ProsedurWordEditor
                key={penugasan.id}
                penugasanId={penugasan.id}
                jenisPenugasan={penugasan.jenis}
                namaPenugasan={penugasan.nama}
                auditee={penugasan.auditee}
                canEdit={canEdit}
                locked={biayaDisetujui}
                onSavedStatusChange={setDokumenProsedurTersimpan}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        {detailTab === 'temuan' && (
        <>
          <div className="pd-scroll">
          <table className="pd-table">
            <thead>
              <tr><th>{tabConfig.kolomUtamaTemuan}</th><th>Kategori umum</th><th>PIC auditee</th><th>Target</th><th>Status</th><th>{tabConfig.kolomCatatanTemuan}</th><th>Ditambahkan oleh</th><th>Aksi</th></tr>
            </thead>
            <tbody>
              {pagedTemuan.items.map((item) => {
                const kategori = infoKategoriUmum(item.tingkatRisiko)
                const lewat = potongTanggal(item.target) && potongTanggal(item.target) < hariIni && item.status !== 40
                const pengajuanAktif = pengajuanTerbaruTemuan(item.id)
                const tlFlow = spiApprovalService.flowTindakLanjut(penugasan.jenis)
                const diproses = pengajuanAktif?.status === 10
                const ditolak = pengajuanAktif?.status === 30
                const tahapKe = pengajuanAktif?.tahapSaatIni ?? 1
                const jumlahTahap = pengajuanAktif?.jumlahTahap || tlFlow.length
                const namaTahap = tlFlow[tahapKe - 1]?.peranPenyetuju
                const bisaAjukanTemuan =
                  canCatatTemuan &&
                  !biayaDisetujui &&
                  item.status !== STATUS_TEMUAN_CLOSED &&
                  !diproses &&
                  spiApprovalService.bolehMengajukan(SPI_JENIS_DOKUMEN.tindakLanjutTemuan)
                return (
                  <tr key={item.id}>
                    <td className="pd-rincian"><strong>{item.kode}</strong> {item.judul}</td>
                    <td>{kategori ? <span className={`pd-pill ${kategori.pillClass}`}>{kategori.label}</span> : '-'}</td>
                    <td className="renstra-muted">{item.picAuditee}</td>
                    <td>
                      <div className="pd-tgl">{formatTanggalIndonesia(item.target)}</div>
                      {lewat && <span className="pd-pill pd-pill--merah">Lewat target</span>}
                    </td>
                    <td>
                      <span className={`pd-pill ${STATUS_TEMUAN_CLS[item.status] ?? 'pd-pill--abu'}`}>{STATUS_TEMUAN[item.status as keyof typeof STATUS_TEMUAN] ?? '—'}</span>
                      {diproses && (
                        <div className="renstra-muted pd-sub">
                          Menunggu persetujuan tahap {tahapKe}{jumlahTahap ? ` dari ${jumlahTahap}` : ''}{namaTahap ? `: ${namaTahap}` : ''}
                        </div>
                      )}
                      {ditolak && item.status !== STATUS_TEMUAN_CLOSED && (
                        <div className="renstra-muted pd-sub">Persetujuan ditolak, perbaiki lalu ajukan ulang</div>
                      )}
                    </td>
                    <td>{item.tindakLanjut.length} catatan</td>
                    <td>
                      {item.ditambahkanOleh ? (
                        <>
                          <div>{item.ditambahkanOleh}</div>
                          {item.jabatanPembuat && <small className="renstra-muted">{item.jabatanPembuat}</small>}
                        </>
                      ) : '—'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="renstra-btn"
                          onClick={() => {
                            setFormError(null)
                            setModal({ jenis: 'temuanDetail', temuanId: item.id })
                          }}
                        >
                          Detail
                        </button>
                        {bisaAjukanTemuan && (
                          <button
                            type="button"
                            className="renstra-btn"
                            disabled={busy || item.tindakLanjut.length === 0}
                            title={
                              item.tindakLanjut.length === 0
                                ? `Catat minimal 1 ${tabConfig.tabTindakLanjut.toLowerCase()} sebelum mengajukan persetujuan`
                                : 'Ajukan persetujuan tindak lanjut temuan'
                            }
                            onClick={() => ajukanPersetujuanTemuan(item)}
                          >
                            {ditolak ? 'Ajukan ulang' : 'Ajukan persetujuan'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
              {temuan.length === 0 && (
                <tr><td colSpan={8} className="renstra-empty">{loading ? 'Memuat…' : tabConfig.kosongTemuan}</td></tr>
              )}
            </tbody>
          </table>
          </div>
          <TablePagination
            totalItems={temuan.length}
            page={pagedTemuan.safePage}
            pageSize={pageSizeTemuan}
            onPageChange={setPageTemuan}
            onPageSizeChange={setPageSizeTemuan}
            pageSizeOptions={[5, 6, 10, 20, 50]}
            itemLabel={tabConfig.itemLabelTemuan}
          />
        </>
        )}

        {detailTab === 'tindakLanjut' && (
          editorTindakLanjut ? (
            <ErrorBoundary
              key={`err-${editorTindakLanjut.key}`}
              fallback={(err, reset) => (
                <div className="renstra-alert" role="alert" style={{ margin: 16 }}>
                  Gagal menampilkan editor {tabConfig.tabTindakLanjut.toLowerCase()}: {err.message}{' '}
                  <button type="button" className="renstra-btn" onClick={reset}>Coba lagi</button>{' '}
                  <button type="button" className="renstra-btn" onClick={() => setEditorTindakLanjut(null)}>Kembali</button>
                </div>
              )}
            >
              <TindakLanjutWordEditor
                key={editorTindakLanjut.key}
                temuanList={temuan}
                initialTemuanId={editorTindakLanjut.temuanId}
                existing={editorTindakLanjut.existing}
                labelTemuan={tabConfig.kolomUtamaTemuan}
                labelDokumen={tabConfig.tabTindakLanjut}
                hariIni={hariIni}
                canEdit={canCatatTemuan}
                locked={biayaDisetujui}
                onSaved={async () => {
                  await Promise.all([muat(), onChanged()])
                }}
                onDelete={(info) => hapusTindakLanjut(info)}
                deleteDisabledReason={alasanTidakBisaHapusTindakLanjut(editorTindakLanjut.temuanId)}
                onClose={() => setEditorTindakLanjut(null)}
              />
            </ErrorBoundary>
          ) : (
            <>
              <div className="pd-scroll">
              <table className="pd-table">
                <thead>
                  <tr>
                    <th>{tabConfig.kolomUtamaTemuan}</th>
                    <th>{tabConfig.kolomCatatanTindakLanjut}</th>
                    <th>Tanggal</th>
                    <th>PIC auditee</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedTindakLanjut.items.map((item) => (
                    <tr key={item.id}>
                      <td className="pd-rincian"><strong>{item.temuanKode}</strong> {item.temuanJudul}</td>
                      <td>
                        <div><strong>{item.judul || 'Dokumen tindak lanjut'}</strong></div>
                        {item.catatan && item.catatan !== item.judul && (
                          <div className="renstra-muted pd-sub">{item.catatan.split('\n')[0]}</div>
                        )}
                        {item.berkas && item.berkas.length > 0 && (
                          <small className="renstra-muted">Berkas Word: {item.berkas[0].nama}</small>
                        )}
                      </td>
                      <td className="pd-tgl">{formatTanggalIndonesia(item.tanggal)}</td>
                      <td className="renstra-muted">{item.picAuditee || '-'}</td>
                      <td>
                        <span className={`pd-pill ${STATUS_TEMUAN_CLS[item.temuanStatus] ?? 'pd-pill--abu'}`}>
                          {STATUS_TEMUAN[item.temuanStatus as keyof typeof STATUS_TEMUAN] ?? '—'}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="renstra-btn"
                            onClick={() => bukaEditorTindakLanjut(item)}
                          >
                            {canCatatTemuan && !biayaDisetujui && item.temuanStatus !== STATUS_TEMUAN_CLOSED
                              ? 'Buka / Edit Word'
                              : 'Lihat Word'}
                          </button>
                          <button
                            type="button"
                            className="renstra-btn"
                            onClick={() => {
                              setFormError(null)
                              setModal({ jenis: 'temuanDetail', temuanId: item.temuanId })
                            }}
                          >
                            Detail {tabConfig.kolomUtamaTemuan.toLowerCase()}
                          </button>
                          {canCatatTemuan && !biayaDisetujui && item.temuanStatus !== STATUS_TEMUAN_CLOSED && (() => {
                            const alasanHapus = alasanTidakBisaHapusTindakLanjut(item.temuanId)
                            return (
                              <button
                                type="button"
                                className="renstra-btn renstra-btn--danger"
                                disabled={busy || !!alasanHapus}
                                title={alasanHapus ?? undefined}
                                onClick={() => void hapusTindakLanjut({ id: item.id, temuanId: item.temuanId, judul: item.judul })}
                              >
                                Hapus
                              </button>
                            )
                          })()}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {daftarTindakLanjut.length === 0 && (
                    <tr><td colSpan={6} className="renstra-empty">{loading ? 'Memuat…' : tabConfig.kosongTindakLanjut}</td></tr>
                  )}
                </tbody>
              </table>
              </div>
              <TablePagination
                totalItems={daftarTindakLanjut.length}
                page={pagedTindakLanjut.safePage}
                pageSize={pageSizeTindakLanjut}
                onPageChange={setPageTindakLanjut}
                onPageSizeChange={setPageSizeTindakLanjut}
                pageSizeOptions={[5, 6, 10, 20, 50]}
                itemLabel={tabConfig.itemLabelTindakLanjut}
              />
            </>
          )
        )}
      </section>

      {modal && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Dialog penugasan">
          <div
            className={`modal au-modal pd-modal${modal.jenis === 'output' ? ' po-modal' : modal.jenis === 'temuanDetail' ? ' td-modal' : ''}`}
          >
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
                <div className="au-modal__head"><h2>{tabConfig.judulModalTambahTemuan}</h2><button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Tutup</button></div>
                <label className="au-field">Kode<input value={modal.edit.kode} onChange={(e) => setModal({ jenis: 'temuan', edit: { ...modal.edit, kode: e.target.value } })} /></label>
                <label className="au-field">Kategori umum
                  <select value={modal.edit.tingkatRisiko} onChange={(e) => setModal({ jenis: 'temuan', edit: { ...modal.edit, tingkatRisiko: Number(e.target.value) } })}>
                    {KATEGORI_UMUM_OPTIONS.map((opsi) => (
                      <option key={opsi.value} value={opsi.value}>{opsi.label}</option>
                    ))}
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

            {modal.jenis === 'selesai' && (
              <>
                <div className="au-modal__head">
                  <h2>Selesaikan penugasan</h2>
                  <button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Batal</button>
                </div>
                <p className="renstra-muted au-field--full">
                  Unggah lampiran biaya penugasan dalam format PDF. Tanggal realisasi laporan akhir akan diisi hari ini.
                </p>
                <label className="au-field au-field--full">Lampiran biaya penugasan (PDF) *
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    disabled={busy}
                    onChange={(e) => { setFormError(null); setBuktiSelesai(e.target.files?.[0] ?? null) }}
                  />
                </label>
                {buktiSelesai && <p className="renstra-muted au-field--full">File dipilih: {buktiSelesai.name}</p>}
                {!buktiSelesai && buktiBiayaTersimpanPdf && (
                  <p className="renstra-muted au-field--full">Lampiran biaya tersimpan: {buktiBiayaFile?.nama}. Pilih berkas baru untuk menggantinya.</p>
                )}
                {formError && <span className="au-error au-field--full" role="alert">{formError}</span>}
                <div className="au-modal__actions">
                  <button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Batal</button>
                  <button type="button" className="renstra-new" disabled={busy || (!buktiSelesai && !buktiBiayaTersimpanPdf)} onClick={() => void konfirmasiSelesai()}>
                    {busy ? 'Menyimpan…' : 'Selesaikan penugasan'}
                  </button>
                </div>
              </>
            )}

            {modal.jenis === 'biaya' && (
              <>
                <div className="au-modal__head">
                  <h2>Realisasi biaya</h2>
                  <button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Tutup</button>
                </div>
                <label className="au-field au-field--full">Jumlah realisasi biaya (Rp)
                  <input type="number" min="0" step="1" value={biayaInput} onChange={(e) => setBiayaInput(e.target.value)} disabled={!canEdit || busy || biayaDisetujui} />
                </label>
                {canEdit && !biayaDisetujui && (
                  <label className="au-field au-field--full">Bukti realisasi biaya
                    <input type="file" onChange={(e) => setBuktiBiaya(e.target.files?.[0] ?? null)} disabled={busy} />
                  </label>
                )}
                {buktiBiaya && <p className="renstra-muted au-field--full">File dipilih: {buktiBiaya.name}</p>}
                {buktiBiayaFile && (
                  <div className="au-field--full">
                    <p className="renstra-muted">Bukti tersimpan: {buktiBiayaFile.nama}</p>
                    <div className="pd-berkas">
                      <span>{buktiBiayaFile.nama}</span>
                      <div>
                        <button type="button" className="renstra-btn" disabled={busy} onClick={lihatBuktiBiaya}>Lihat</button>
                        <button type="button" className="renstra-btn" disabled={busy} onClick={unduhBuktiBiaya}>Unduh</button>
                        {canEdit && !biayaDisetujui && (
                          <button type="button" className="renstra-btn" disabled={busy} onClick={() => void hapusBuktiBiaya()}>Hapus</button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
                <div className="au-field--full pd-biaya-progres">
                  <h3>Progres persetujuan realisasi biaya</h3>
                  {!biayaTahap ? (
                    <p className="renstra-muted">Belum diajukan.</p>
                  ) : (
                    <>
                      <p>
                        <strong>{biayaTahap.ringkas}</strong>
                        <small className="renstra-muted"> · diajukan {formatTanggalIndonesia(biayaTahap.tanggal)}</small>
                      </p>
                      <ol className="pd-biaya-tahap">
                        {biayaTahap.daftar.map((item) => (
                          <li key={item.urutan} className={`pd-biaya-tahap--${item.state}`}>
                            <span className="pd-biaya-tahap__no">{item.state === 'selesai' ? '✓' : item.state === 'ditolak' ? '✕' : item.urutan}</span>
                            <span>
                              {item.nama}
                              {item.state === 'aktif' ? ' · menunggu keputusan' : item.state === 'ditolak' ? ' · ditolak' : item.state === 'selesai' ? ' · disetujui' : ''}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </>
                  )}
                </div>
                {formError && <span className="au-error au-field--full" role="alert">{formError}</span>}
                {canEdit && !biayaDisetujui && (
                  <div className="au-modal__actions">
                    <button type="button" className="renstra-new" disabled={busy || !buktiBiaya} onClick={() => void simpanBuktiBiaya()}>
                      {busy ? 'Menyimpan…' : 'Simpan realisasi biaya'}
                    </button>
                    <button type="button" className="renstra-btn renstra-btn--lg" disabled={busy || penugasan.biaya === null} onClick={ajukanRealisasiBiaya}>Ajukan realisasi biaya</button>
                  </div>
                )}
              </>
            )}

            {modal.jenis === 'lampiran' && modalLangkah && (
              <>
                <div className="au-modal__head"><h2>Lampiran · {modalLangkah.kode}</h2><button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup}>Tutup</button></div>
                <div className="au-field--full pd-daftar">
                  {modalLangkah.lampiran.map((b) => (
                    <div key={b.id} className="pd-berkas">
                      <span>{b.nama}</span>
                      <div>
                        <button type="button" className="renstra-btn" disabled={busy} onClick={() => void lihatLampiran(b)}>Lihat</button>
                        <button type="button" className="renstra-btn" disabled={busy} onClick={() => void unduhLampiran(b)}>Unduh</button>
                        {canEdit && bisaLampiranKomentar && <button type="button" className="renstra-btn" disabled={busy} onClick={() => void hapusLampiran(b)}>Hapus</button>}
                      </div>
                    </div>
                  ))}
                  {modalLangkah.lampiran.length === 0 && <p className="renstra-muted">Belum ada lampiran.</p>}
                  {!bisaLampiranKomentar && <p className="renstra-muted">Lampiran terkunci sampai penugasan disetujui.</p>}
                  {canEdit && bisaLampiranKomentar && (
                    <div className="au-field--full">
                      <label className="au-field">Pilih berkas lampiran
                        <input type="file" accept={ACCEPT_BERKAS} onChange={(e) => { setFormError(null); setLampiranBaru(e.target.files?.[0] ?? null) }} disabled={busy} />
                      </label>
                      <p className="renstra-muted">Format: .docx, .pdf, .xlsx, .csv. Maksimal 10 MB.</p>
                      {formError && <span className="au-error" role="alert">{formError}</span>}
                      <button type="button" className="renstra-new" disabled={busy || !lampiranBaru} onClick={() => void simpanLampiran()}>
                        {busy ? 'Mengunggah…' : 'Lampirkan file'}
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}

            {modal.jenis === 'output' && modalLangkah && (
              <>
                <div className="po-head">
                  <div><div className="renstra-muted">Output langkah {modalLangkah.kode} · {penugasan.nama}</div><h2>{modalLangkah.rincian}</h2></div>
                  <button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Tutup</button>
                </div>
                <div className="au-field--full po-meta">
                  <p className="renstra-muted">Deliverable yang diharapkan: <strong>{modalLangkah.deliverable || '-'}</strong></p>
                  <label className="au-field au-field--full">Ringkasan output
                    <textarea
                      rows={5}
                      value={modal.ringkasan}
                      onChange={(e) => setModal({ ...modal, ringkasan: e.target.value })}
                      disabled={!canEdit || busy}
                      placeholder="Tuliskan ringkasan hasil atau output langkah ini"
                    />
                  </label>
                  {modalLangkah.output.length > 0 && (
                    <div className="au-field--full pd-daftar">
                      <strong>Berkas output</strong>
                      {modalLangkah.output.map((berkas) => (
                        <div key={berkas.id} className="pd-berkas">
                          <span>{berkas.nama}</span>
                          <div>
                            <button type="button" className="renstra-btn" disabled={busy} onClick={() => void lihatLampiran(berkas)}>Lihat</button>
                            <button type="button" className="renstra-btn" disabled={busy} onClick={() => void unduhLampiran(berkas)}>Unduh</button>
                            {canEdit && bisaKelolaOutput(modalLangkah) && <button type="button" className="renstra-btn" disabled={busy} onClick={() => void hapusLampiran(berkas)}>Hapus</button>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {modalLangkah.output.length === 0 && !modal.ringkasan.trim() && (
                    <p className="renstra-muted">Belum ada ringkasan atau berkas output untuk langkah ini.</p>
                  )}
                  {formError && <span className="au-error" role="alert">{formError}</span>}
                </div>
                {canEdit && bisaKelolaOutput(modalLangkah) && (
                  <div className="au-modal__actions">
                    <button type="button" className="renstra-new" disabled={busy} onClick={() => void simpanRingkasan()}>
                      {busy ? 'Menyimpan…' : 'Simpan ringkasan'}
                    </button>
                  </div>
                )}
                {canEdit && bisaKelolaOutput(modalLangkah) && (
                  <div className="au-field--full">
                    <label className="au-field">Pilih file output
                      <input type="file" accept={ACCEPT_BERKAS} onChange={(e) => { setFormError(null); setOutputBaru(e.target.files?.[0] ?? null) }} disabled={busy} />
                    </label>
                    {outputBaru && <p className="renstra-muted">File dipilih: {outputBaru.name}</p>}
                    <p className="renstra-muted">Format: .docx, .pdf, .xlsx, .csv. Maksimal 10 MB.</p>
                    {formError && <span className="au-error" role="alert">{formError}</span>}
                    <button type="button" className="renstra-new" disabled={busy || !outputBaru} onClick={() => void simpanOutput()}>
                      {busy ? 'Mengunggah…' : 'Lampirkan file output'}
                    </button>
                  </div>
                )}
              </>
            )}

            {modal.jenis === 'komentar' && modalLangkah && (
              <>
                <div className="au-modal__head"><h2>Komentar · {modalLangkah.kode}</h2><button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Tutup</button></div>
                <div className="au-field--full pd-daftar">
                  {modalLangkah.komentar.map((k: KomentarRingkas) => (
                    <div key={k.id} className="pd-komentar"><strong>{k.judul}</strong> <small className="renstra-muted">{formatTanggalIndonesia(k.tanggal)}</small><div>{k.isi}</div></div>
                  ))}
                  {modalLangkah.komentar.length === 0 && <p className="renstra-muted">Belum ada komentar.</p>}
                </div>
                {canEdit && bisaLampiranKomentar && (
                  <>
                    <label className="au-field au-field--full">Judul komentar<input value={komentarBaru.judul} onChange={(e) => setKomentarBaru({ ...komentarBaru, judul: e.target.value })} /></label>
                    <label className="au-field au-field--full">Isi<input value={komentarBaru.isi} onChange={(e) => setKomentarBaru({ ...komentarBaru, isi: e.target.value })} /></label>
                    {formError && <span className="au-error au-field--full" role="alert">{formError}</span>}
                    <div className="au-modal__actions"><button type="button" className="renstra-new" disabled={busy} onClick={() => void kirimKomentar(modalLangkah.id)}>{busy ? 'Menyimpan…' : 'Tambah komentar'}</button></div>
                  </>
                )}
              </>
            )}

            {modal.jenis === 'extendPenugasan' && (
              <>
                <div className="au-modal__head">
                  <h2>Ajukan extend deadline penugasan</h2>
                  <button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Tutup</button>
                </div>
                <div className="au-field--full renstra-form" role="note">
                  <span>
                    <strong>Extend deadline mengikuti prosedur persetujuan:</strong> Pengajuan akan melalui Prosedur
                    Extend Deadline (
                    {flowExtend.length > 0
                      ? ['Pengaju', ...flowExtend.map((s) => s.peranPenyetuju), 'Extend disetujui'].join(' → ')
                      : 'Alur belum diatur'}
                    ). Setelah seluruh tahap menyetujui, penugasan baru dengan seluruh isi penugasan lama menggunakan
                    deadline baru akan ditambahkan otomatis, dan tombol Extend deadline pada penugasan lama ini akan
                    dinonaktifkan.
                  </span>
                  {!bolehAjukanExtend && (
                    <span className="au-error" role="alert">
                      Peran Anda dilarang mengajukan Extend Deadline di halaman Alur Persetujuan.
                    </span>
                  )}
                  {flowExtend.length === 0 && (
                    <span className="au-error" role="alert">
                      Alur persetujuan Extend Deadline belum diatur di halaman Alur Persetujuan.
                    </span>
                  )}
                </div>
                <div className="au-field au-field--full">
                  <strong>{penugasan.nama}</strong>
                  <span className="renstra-muted">Deadline saat ini: {formatTanggalIndonesia(rencanaAkhir)}</span>
                </div>
                <label className="au-field au-field--full">
                  Tanggal deadline baru
                  <input
                    type="date"
                    min={hariIni}
                    value={modal.tanggal}
                    disabled={busy}
                    onChange={(e) => {
                      setFormError(null)
                      setModal({ ...modal, tanggal: e.target.value })
                    }}
                  />
                </label>
                <label className="au-field au-field--full pp-check">
                  <input
                    type="checkbox"
                    checked={modal.ikutLangkah}
                    disabled={busy}
                    onChange={(e) => setModal({ ...modal, ikutLangkah: e.target.checked })}
                  />
                  <span>Sesuaikan juga rencana selesai langkah yang sedang terlambat</span>
                </label>
                <label className="au-field au-field--full">
                  Alasan extend deadline
                  <textarea
                    rows={3}
                    value={modal.alasan}
                    disabled={busy}
                    placeholder="Jelaskan alasan perpanjangan deadline untuk ditinjau penyetuju…"
                    onChange={(e) => {
                      setFormError(null)
                      setModal({ ...modal, alasan: e.target.value })
                    }}
                  />
                </label>
                {formError && <span className="au-error au-field--full" role="alert">{formError}</span>}
                <div className="au-modal__actions">
                  <button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Batal</button>
                  <button
                    type="button"
                    className="renstra-new"
                    onClick={() => void simpanExtend()}
                    disabled={busy || !bolehAjukanExtend || flowExtend.length === 0}
                  >
                    {busy ? 'Mengajukan…' : 'Ajukan extend deadline'}
                  </button>
                </div>
              </>
            )}

            {modal.jenis === 'extendLangkah' && modalLangkah && (
              <>
                <div className="au-modal__head">
                  <h2>Ajukan extend deadline · {modalLangkah.kode}</h2>
                  <button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Tutup</button>
                </div>
                <div className="au-field--full renstra-form" role="note">
                  <span>
                    <strong>Extend deadline mengikuti prosedur persetujuan:</strong> Pengajuan akan melalui Prosedur
                    Extend Deadline (
                    {flowExtend.length > 0
                      ? ['Pengaju', ...flowExtend.map((s) => s.peranPenyetuju), 'Extend disetujui'].join(' → ')
                      : 'Alur belum diatur'}
                    ). Rencana selesai langkah diperbarui otomatis setelah seluruh tahap menyetujui.
                  </span>
                  {!bolehAjukanExtend && (
                    <span className="au-error" role="alert">
                      Peran Anda dilarang mengajukan Extend Deadline di halaman Alur Persetujuan.
                    </span>
                  )}
                  {flowExtend.length === 0 && (
                    <span className="au-error" role="alert">
                      Alur persetujuan Extend Deadline belum diatur di halaman Alur Persetujuan.
                    </span>
                  )}
                </div>
                <div className="au-field au-field--full">
                  <strong>{modalLangkah.kode} {modalLangkah.rincian}</strong>
                  <span className="renstra-muted">
                    Rencana selesai saat ini: {formatTanggalIndonesia(modalLangkah.rencanaSelesai)}
                  </span>
                </div>
                <label className="au-field au-field--full">
                  Tanggal deadline baru
                  <input
                    type="date"
                    min={hariIni}
                    value={modal.tanggal}
                    disabled={busy}
                    onChange={(e) => {
                      setFormError(null)
                      setModal({ ...modal, tanggal: e.target.value })
                    }}
                  />
                </label>
                <p className="renstra-muted au-field--full" style={{ margin: 0, fontSize: 13 }}>
                  Bila tanggal baru melewati rencana selesai penugasan, deadline penugasan akan otomatis ikut diperpanjang saat disetujui.
                </p>
                <label className="au-field au-field--full">
                  Alasan extend deadline
                  <textarea
                    rows={3}
                    value={modal.alasan}
                    disabled={busy}
                    placeholder="Jelaskan alasan perpanjangan deadline langkah ini untuk ditinjau penyetuju…"
                    onChange={(e) => {
                      setFormError(null)
                      setModal({ ...modal, alasan: e.target.value })
                    }}
                  />
                </label>
                {formError && <span className="au-error au-field--full" role="alert">{formError}</span>}
                <div className="au-modal__actions">
                  <button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Batal</button>
                  <button
                    type="button"
                    className="renstra-new"
                    onClick={() => void simpanExtend()}
                    disabled={busy || !bolehAjukanExtend || flowExtend.length === 0}
                  >
                    {busy ? 'Mengajukan…' : 'Ajukan extend deadline'}
                  </button>
                </div>
              </>
            )}

            {modal.jenis === 'temuanDetail' && modalTemuan && (() => {
              const kategori = infoKategoriUmum(modalTemuan.tingkatRisiko)
              const lewat = potongTanggal(modalTemuan.target) && potongTanggal(modalTemuan.target) < hariIni && modalTemuan.status !== STATUS_TEMUAN_CLOSED
              const sudahSelesai = modalTemuan.status === STATUS_TEMUAN_CLOSED
              const pengajuanAktif = pengajuanTerbaruTemuan(modalTemuan.id)
              const tlFlow = spiApprovalService.flowTindakLanjut(penugasan.jenis)
              const diproses = pengajuanAktif?.status === 10
              const ditolak = pengajuanAktif?.status === 30
              const tahapKe = pengajuanAktif?.tahapSaatIni ?? 1
              const jumlahTahap = pengajuanAktif?.jumlahTahap || tlFlow.length
              const namaTahap = tlFlow[tahapKe - 1]?.peranPenyetuju
              const bisaAjukanTemuan =
                canCatatTemuan &&
                !biayaDisetujui &&
                !sudahSelesai &&
                !diproses &&
                spiApprovalService.bolehMengajukan(SPI_JENIS_DOKUMEN.tindakLanjutTemuan)
              return (
              <div className="td-layout au-field--full">
                <div className="td-head">
                  <div className="td-head__title">
                    <div className="td-badges">
                      <span className="td-kode">{modalTemuan.kode}</span>
                      <span className={`pd-pill ${STATUS_TEMUAN_CLS[modalTemuan.status] ?? 'pd-pill--abu'}`}>
                        {STATUS_TEMUAN[modalTemuan.status as keyof typeof STATUS_TEMUAN] ?? '—'}
                      </span>
                      {kategori && <span className={`pd-pill ${kategori.pillClass}`}>{kategori.label}</span>}
                      {lewat && <span className="pd-pill pd-pill--merah">Lewat target</span>}
                    </div>
                    <h2>{modalTemuan.judul}</h2>
                  </div>
                  <button type="button" className="renstra-btn renstra-btn--lg" onClick={tutup} disabled={busy}>Tutup</button>
                </div>

                <div className="td-meta-grid">
                  <div className="td-meta-card">
                    <span className="td-meta-card__label">PIC Auditee</span>
                    <strong className="td-meta-card__val">{modalTemuan.picAuditee || '—'}</strong>
                  </div>
                  <div className="td-meta-card">
                    <span className="td-meta-card__label">Target penyelesaian</span>
                    <strong className="td-meta-card__val">{formatTanggalIndonesia(modalTemuan.target)}</strong>
                  </div>
                  <div className="td-meta-card">
                    <span className="td-meta-card__label">Ditambahkan oleh</span>
                    <strong className="td-meta-card__val">{modalTemuan.ditambahkanOleh || '—'}</strong>
                    {modalTemuan.jabatanPembuat && (
                      <small className="td-meta-card__sub">{modalTemuan.jabatanPembuat}</small>
                    )}
                  </div>
                </div>

                {diproses && (
                  <div className="td-banner td-banner--info" role="status">
                    <strong>Dalam proses persetujuan:</strong> Menunggu tahap {tahapKe}
                    {jumlahTahap ? ` dari ${jumlahTahap}` : ''}
                    {namaTahap ? ` (${namaTahap})` : ''}.
                  </div>
                )}
                {ditolak && !sudahSelesai && (
                  <div className="td-banner td-banner--warn" role="status">
                    <strong>Pengajuan sebelumnya ditolak:</strong> Perbaiki {tabConfig.tabTindakLanjut.toLowerCase()} lalu ajukan ulang persetujuan.
                  </div>
                )}

                <div className="td-sections">
                  <div className="td-block">
                    <span className="td-block__label">Kondisi</span>
                    <p className="td-block__body">{modalTemuan.kondisi || '—'}</p>
                  </div>
                  <div className="td-block">
                    <span className="td-block__label">Kriteria</span>
                    <p className="td-block__body">{modalTemuan.kriteria || '—'}</p>
                  </div>
                  <div className="td-block">
                    <span className="td-block__label">Rekomendasi</span>
                    <p className="td-block__body">{modalTemuan.rekomendasi || '—'}</p>
                  </div>
                </div>

                <div className="td-tl-section">
                  <div className="td-tl-head">
                    <h3>{tabConfig.tabTindakLanjut}</h3>
                    <span className="ps-tab__count">{modalTemuan.tindakLanjut.length}</span>
                  </div>
                  {modalTemuan.tindakLanjut.length === 0 ? (
                    <div className="td-tl-empty">{tabConfig.kosongTindakLanjut}</div>
                  ) : (
                    <div className="td-tl-list">
                      {modalTemuan.tindakLanjut.map((t) => (
                        <article key={t.id} className="td-tl-card">
                          <div className="td-tl-card__head">
                            <div className="td-tl-card__meta">
                              <strong>{t.judul || tabConfig.tabTindakLanjut}</strong>
                              <span className="td-tl-card__date">{formatTanggalIndonesia(t.tanggal)}</span>
                            </div>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="renstra-btn"
                                disabled={busy}
                                onClick={() => bukaEditorTindakLanjut({ ...t, temuanId: modalTemuan.id })}
                              >
                                {canCatatTemuan && !biayaDisetujui && !sudahSelesai
                                  ? 'Buka / Edit Word'
                                  : 'Lihat Word'}
                              </button>
                              {canCatatTemuan && !biayaDisetujui && !sudahSelesai && (() => {
                                const alasanHapus = alasanTidakBisaHapusTindakLanjut(modalTemuan.id)
                                return (
                                  <button
                                    type="button"
                                    className="renstra-btn renstra-btn--danger"
                                    disabled={busy || !!alasanHapus}
                                    title={alasanHapus ?? undefined}
                                    onClick={() => void hapusTindakLanjut({ id: t.id, temuanId: modalTemuan.id, judul: t.judul })}
                                  >
                                    Hapus
                                  </button>
                                )
                              })()}
                            </div>
                          </div>
                          {t.catatan && (
                            <p className="td-tl-card__excerpt">{t.catatan}</p>
                          )}
                          {t.berkas && t.berkas.length > 0 && (
                            <div className="td-tl-card__file">
                              <span>Dokumen Word:</span> <strong>{t.berkas[0].nama}</strong>
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </div>

                {formError && <div className="renstra-alert" role="alert">{formError}</div>}

                <div className="td-actions">
                  {sudahSelesai ? (
                    <span className="pd-pill pd-pill--hijau">
                      {tabConfig.kolomUtamaTemuan} sudah selesai (Closed)
                    </span>
                  ) : canCatatTemuan && !biayaDisetujui ? (
                    <>
                      <button
                        type="button"
                        className="renstra-btn renstra-btn--lg"
                        disabled={busy}
                        onClick={() => bukaTindakLanjutBaru(modalTemuan.id)}
                      >
                        + {tabConfig.tombolTambahTindakLanjut}
                      </button>
                      {bisaAjukanTemuan && (
                        <button
                          type="button"
                          className="renstra-new"
                          disabled={busy || modalTemuan.tindakLanjut.length === 0}
                          title={
                            modalTemuan.tindakLanjut.length === 0
                              ? `Catat minimal 1 ${tabConfig.tabTindakLanjut.toLowerCase()} sebelum mengajukan persetujuan`
                              : undefined
                          }
                          onClick={() => ajukanPersetujuanTemuan(modalTemuan)}
                        >
                          {ditolak ? 'Ajukan ulang persetujuan' : 'Ajukan persetujuan'}
                        </button>
                      )}
                    </>
                  ) : null}
                </div>
              </div>
              )
            })()}
          </div>
        </div>
      )}

      {pratinjauBiaya && (
        <BerkasPratinjau nama={pratinjauBiaya.nama} data={pratinjauBiaya.data} onClose={() => setPratinjauBiaya(null)} />
      )}
    </div>
  )
}
