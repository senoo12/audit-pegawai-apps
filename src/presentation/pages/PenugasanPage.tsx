import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Asdp_spi_penugasansasdp_spi_jenis as JENIS_PENUGASAN,
  Asdp_spi_penugasansasdp_spi_status_persetujuan as STATUS_PERSETUJUAN,
} from '../../generated/models/Asdp_spi_penugasansModel'
import {
  formatTanggalIndonesia,
  hariIniJakarta,
  potongTanggal,
  statusPenugasan,
  tambahHari,
  tanggalDalamRentang,
} from '../../application/spi/berandaCalculator'
import { WARNA_STATUS, type BerandaData, type StatusInfo } from '../../application/spi/berandaTypes'
import { buildFaseItems } from '../../application/spi/spiApprovalBlocks'
import { SPI_JENIS_DOKUMEN } from '../../application/spi/SpiApprovalService'
import {
  SPI_KUNCI_UMUM,
  type AuditUniverseRecord,
  type PegawaiOption,
  type PenugasanEdit,
  type PenugasanRecord,
  type PeranTimOption,
  type PersetujuanRingkas,
  type RenstraItemRecord,
  type RenstraRecord,
  type SpiApprovalStep,
} from '../../application/spi/spiTypes'
import { berandaService, spiApprovalService, spiDataService } from '../../infrastructure/container'
import { ProcedureFlowchart, type FlowNode, type FlowNodeTone } from '../components/ProcedureFlowchart'
import { paginateItems } from '../components/pagination'
import { TablePagination } from '../components/TablePagination'
import PenugasanDetail from './PenugasanDetail'
import { alasanBelumBisaSelesai, hitungProgresDokumen, tampilanRealisasiBiaya } from '../../application/spi/penugasanSelesai'
import {
  indeksPegawaiDuplikat,
  normalisasiId,
  peranPegawaiDiBarisLain,
  validasiAnggotaTim,
} from '../../application/spi/penugasanTimValidation'
import { PREFIKS_HAPUS } from '../../application/spi/persetujuanPreview'
import {
  PREFIKS_EXTEND_PENUGASAN,
  adalahExtendDeadline,
  formatCatatanExtend,
  pengajuanExtendPenugasanAktif,
  penugasanSudahExtendIds,
} from '../../application/spi/penugasanExtend'
import { formatWaktuIndonesia } from '../../application/spi/RiwayatKonfigurasiService'
import './SpiPages.css'
import './RenstraTahunanPage.css'
import './AuditUniversePage.css'
import './PersetujuanPage.css'
import './PenugasanPage.css'
import './PenugasanDetail.css'
import { currentUserName } from '../../infrastructure/auth/powerAppsUserContext'

interface PenugasanPageProps {
  canEdit: boolean
  /** Membuka halaman Renstra Tahunan (tautan "Lihat Renstra" di detail). */
  onBukaRenstra?: () => void
  /** Langsung membuka detail penugasan ini (mis. dari halaman Berkas Audit). */
  awalDetailId?: string | null
  /** Tab awal saat membuka detail penugasan (mis. dari Beranda untuk temuan). */
  awalDetailTab?: 'penugasan' | 'prosedur' | 'temuan' | 'tindakLanjut' | null
  /** Nama peran pengguna, untuk menentukan peran default di tim penugasan baru. */
  namaPeran?: string
  /** Nama pegawai (employee name) pengguna yang sedang login. */
  employeeName?: string
}

const STATUS_DRAF = 10
const STATUS_PROSES = 20
const STATUS_DISETUJUI = 30
const STATUS_DITOLAK = 40
const STATUS_RENSTRA_DISETUJUI = 30

const FASE_TONES: FlowNodeTone[] = ['sky', 'indigo', 'teal', 'violet']

const JENIS_BADGE: Record<number, string> = {
  10: 'pn-jenis--assurance',
  20: 'pn-jenis--advisory',
  30: 'pn-jenis--investigatif',
}

function messageOf(error: unknown): string {
  const raw = error instanceof Error && error.message ? error.message : String(error)
  if (raw.includes('0x80060892') || raw.includes('DuplicateRecordEntityKey') || raw.includes('Kunci alternatif item_renstra')) {
    return 'Item PKAIT yang dipilih sudah terhubung ke penugasan lain (termasuk penugasan yang pernah dihapus/gagal sebelumnya). Pilih item PKAIT lain, kosongkan relasi PKAIT, atau hapus permanen penugasan lama pada tab Semua Riwayat.'
  }
  return raw
}

function Badge({ status }: { status: StatusInfo }) {
  const warna = WARNA_STATUS[status.tone]
  return (
    <span className={`beranda-badge beranda-badge--${status.tone}`} style={{ background: warna.background, color: warna.color }}>
      {status.label}
    </span>
  )
}

function tanggalInput(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : ''
}

interface AnggotaForm {
  pegawaiId: string
  peranTimId: string
}

interface FormState {
  id: string | null
  jenis: number
  nama: string
  pic: string
  itemRenstraId: string
  auditee: string
  mulai: string
  selesai: string
  anggota: AnggotaForm[]
}

interface FormErrors {
  nama?: string
  auditee?: string
  mulai?: string
  selesai?: string
  anggota?: string
}

export default function PenugasanPage({
  canEdit,
  namaPeran = '',
  employeeName = '',
  onBukaRenstra,
  awalDetailId = null,
  awalDetailTab = null,
}: PenugasanPageProps) {
  const [records, setRecords] = useState<PenugasanRecord[]>([])
  /** id penugasan -> alasan belum bisa diselesaikan (null = boleh); belum ada entri = masih diperiksa. */
  const [alasanSelesai, setAlasanSelesai] = useState<Record<string, string | null>>({})
  /** id penugasan -> progres (persen) dari kelengkapan lampiran dan output yang sah. */
  const [progresDokumen, setProgresDokumen] = useState<Record<string, number>>({})
  const [riwayatHapus, setRiwayatHapus] = useState<PenugasanRecord[]>([])
  const [persetujuan, setPersetujuan] = useState<PersetujuanRingkas[]>([])
  const [beranda, setBeranda] = useState<BerandaData | null>(null)
  const [pegawai, setPegawai] = useState<PegawaiOption[]>([])
  const [peranTim, setPeranTim] = useState<PeranTimOption[]>([])
  const [renstra, setRenstra] = useState<RenstraRecord[]>([])
  const [renstraItems, setRenstraItems] = useState<RenstraItemRecord[]>([])
  const [universe, setUniverse] = useState<AuditUniverseRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [filterJenis, setFilterJenis] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [riwayatQuery, setRiwayatQuery] = useState('')
  const [riwayatJenis, setRiwayatJenis] = useState('')
  const [riwayatStatusSebelum, setRiwayatStatusSebelum] = useState('')
  const [riwayatTahun, setRiwayatTahun] = useState('')
  const [riwayatPenghapus, setRiwayatPenghapus] = useState('')
  const [diagramJenis, setDiagramJenis] = useState(10)
  const [procOpen, setProcOpen] = useState(false)
  const [listTab, setListTab] = useState<'aktif' | 'riwayat'>('aktif')
  const [pageAktif, setPageAktif] = useState(1)
  const [pageSizeAktif, setPageSizeAktif] = useState(6)
  const [pageRiwayat, setPageRiwayat] = useState(1)
  const [pageSizeRiwayat, setPageSizeRiwayat] = useState(6)
  const [detailId, setDetailId] = useState<string | null>(awalDetailId)
  const [form, setForm] = useState<FormState | null>(null)
  const [formErrors, setFormErrors] = useState<FormErrors>({})
  const [formNoticeError, setFormNoticeError] = useState<string | null>(null)
  const [extendForm, setExtendForm] = useState<{
    item: PenugasanRecord
    tanggal: string
    ikutLangkah: boolean
    alasan: string
  } | null>(null)
  const [extendError, setExtendError] = useState<string | null>(null)
  const [deleteForm, setDeleteForm] = useState<{ item: PenugasanRecord; alasan: string } | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [draftDeleteForm, setDraftDeleteForm] = useState<{ item: PenugasanRecord; setelah?: () => void } | null>(null)
  const [teamModalItem, setTeamModalItem] = useState<PenugasanRecord | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [, setFlowVersion] = useState(0)
  const hariIni = useMemo(() => hariIniJakarta(), [])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [list, riwayat, setuju, berandaData, listPegawai, listPeran, listRenstra, listItems, listAu] = await Promise.all([
        spiDataService.listPenugasan(),
        spiDataService.listRiwayatPenugasan(),
        spiDataService.listPersetujuan(),
        berandaService.load(),
        spiDataService.listPegawaiOptions(),
        spiDataService.listPeranTimOptions(),
        spiDataService.listRenstra(),
        spiDataService.listRenstraItems(),
        spiDataService.listAuditUniverse(),
      ])
      setRecords(list)
      setRiwayatHapus(riwayat)
      setPersetujuan(setuju)
      setBeranda(berandaData)
      setPegawai(listPegawai)
      setPeranTim(listPeran)
      setRenstra(listRenstra)
      setRenstraItems(listItems)
      setUniverse(listAu)
    } catch (err) {
      setError(`Gagal memuat Penugasan: ${messageOf(err)}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
    void spiApprovalService
      .loadAll()
      .then(() => setFlowVersion((v) => v + 1))
      .catch(() => undefined)
  }, [load])

  useEffect(() => {
    if (!teamModalItem) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setTeamModalItem(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [teamModalItem])

  // Periksa kelengkapan langkah tiap penugasan yang sudah disetujui agar tombol Selesaikan bisa di-disable.
  useEffect(() => {
    let aktif = true
    const target = records.filter((item) => item.statusPersetujuan === STATUS_DISETUJUI)
    void Promise.all(
      target.map(async (item) => {
        try {
          const { langkah } = await spiDataService.loadPenugasanDetail(item.id)
          return [item.id, alasanBelumBisaSelesai(langkah), hitungProgresDokumen(langkah).persen] as const
        } catch {
          return [item.id, 'Kelengkapan langkah gagal diperiksa.', null] as const
        }
      }),
    ).then((hasil) => {
      if (!aktif) return
      setAlasanSelesai(Object.fromEntries(hasil.map(([id, alasan]) => [id, alasan])))
      setProgresDokumen(Object.fromEntries(hasil.flatMap(([id, , persen]) => (persen === null ? [] : [[id, persen] as const]))))
    })
    return () => { aktif = false }
  }, [records])

  const umumPenugasan = spiApprovalService.stepsInScope({
    jenisDokumen: SPI_JENIS_DOKUMEN.penugasan,
    jenisPenugasan: null,
    kunciBlok: SPI_KUNCI_UMUM,
  })
  const umumOutput = spiApprovalService.stepsInScope({
    jenisDokumen: SPI_JENIS_DOKUMEN.outputLangkah,
    jenisPenugasan: null,
    kunciBlok: SPI_KUNCI_UMUM,
  })

  /** Alur Penugasan untuk satu jenis: aturan khusus jenis bila ada, kalau tidak yang umum. */
  const alurPenugasan = (jenis: number): SpiApprovalStep[] => {
    const khusus = spiApprovalService.stepsInScope({
      jenisDokumen: SPI_JENIS_DOKUMEN.penugasan,
      jenisPenugasan: jenis,
      kunciBlok: SPI_KUNCI_UMUM,
    })
    return khusus.length > 0 ? khusus : umumPenugasan
  }

  // ---- statistik per penugasan ----
  const stat = useMemo(() => {
    const map = new Map<string, { status: StatusInfo; progres: number; langkah: number; temuan: number; terbuka: number }>()
    if (!beranda) return map
    for (const item of beranda.penugasan) {
      const total = item.langkah.length
      const selesai = item.langkah.filter((l) => l.realisasiSelesai).length
      const temuan = beranda.temuan.filter((t) => t.penugasanId === item.id)
      map.set(item.id, {
        status: statusPenugasan(item, hariIni),
        progres: progresDokumen[item.id] ?? (total === 0 ? 0 : Math.round((selesai / total) * 100)),
        langkah: total,
        temuan: temuan.length,
        terbuka: temuan.filter((t) => t.status !== 40).length,
      })
    }
    return map
  }, [beranda, hariIni, progresDokumen])

  /** Penugasan yang realisasi biayanya sudah selesai disetujui: berstatus Terealisasi dan dikunci. */
  const terealisasi = useMemo(
    () => new Set(
      persetujuan
        .filter((p) => p.penugasanId && p.judul.startsWith('[Realisasi biaya]') && p.status === 20)
        .map((p) => p.penugasanId as string),
    ),
    [persetujuan],
  )
  const STATUS_TEREALISASI: StatusInfo = { kind: 'terealisasi', label: 'Terealisasi', tone: 'hijau' }

  const statusOf = (item: PenugasanRecord): StatusInfo =>
    terealisasi.has(item.id) ? STATUS_TEREALISASI : stat.get(item.id)?.status ?? {
      kind: 'belumDisetujui',
      label: STATUS_PERSETUJUAN[item.statusPersetujuan as keyof typeof STATUS_PERSETUJUAN] ?? '—',
      tone: 'abu',
    }

  const statusOptions = useMemo(() => [...new Set(records.map((item) => statusOf(item).label))].sort(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [records, stat, terealisasi])

  const tampil = useMemo(() => {
    const q = query.trim().toLowerCase()
    return records.filter(
      (item) =>
        (!q || item.nama.toLowerCase().includes(q) || item.auditee.toLowerCase().includes(q)) &&
        (!filterJenis || String(item.jenis) === filterJenis) &&
        (!filterStatus || statusOf(item).label === filterStatus),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, query, filterJenis, filterStatus, stat])

  const riwayatTahunOptions = useMemo(() => {
    const years = new Set<string>()
    for (const item of riwayatHapus) {
      const tgl = potongTanggal(item.tanggalDihapus)
      if (tgl) years.add(tgl.slice(0, 4))
    }
    return [...years].sort((a, b) => b.localeCompare(a))
  }, [riwayatHapus])

  const riwayatPenghapusOptions = useMemo(() => {
    const names = new Set<string>()
    for (const item of riwayatHapus) {
      const nama = item.namaPenghapus?.trim() || 'Tidak tercatat'
      names.add(nama)
    }
    return [...names].sort((a, b) => a.localeCompare(b, 'id'))
  }, [riwayatHapus])

  const riwayatTampil = useMemo(() => {
    const q = riwayatQuery.trim().toLowerCase()
    return riwayatHapus.filter((item) => {
      const namaPenghapus = item.namaPenghapus?.trim() || 'Tidak tercatat'
      const tahun = potongTanggal(item.tanggalDihapus).slice(0, 4)
      if (riwayatJenis && String(item.jenis) !== riwayatJenis) return false
      if (riwayatStatusSebelum && String(item.statusPersetujuan) !== riwayatStatusSebelum) return false
      if (riwayatTahun && tahun !== riwayatTahun) return false
      if (riwayatPenghapus && namaPenghapus !== riwayatPenghapus) return false
      if (!q) return true
      return (
        item.nama.toLowerCase().includes(q)
        || item.auditee.toLowerCase().includes(q)
        || item.picAuditee.toLowerCase().includes(q)
        || namaPenghapus.toLowerCase().includes(q)
      )
    })
  }, [riwayatHapus, riwayatQuery, riwayatJenis, riwayatStatusSebelum, riwayatTahun, riwayatPenghapus])

  const riwayatAdaFilter = Boolean(
    riwayatQuery.trim() || riwayatJenis || riwayatStatusSebelum || riwayatTahun || riwayatPenghapus,
  )
  const pagedTampil = useMemo(() => paginateItems(tampil, pageAktif, pageSizeAktif), [tampil, pageAktif, pageSizeAktif])
  const pagedRiwayat = useMemo(() => paginateItems(riwayatTampil, pageRiwayat, pageSizeRiwayat), [riwayatTampil, pageRiwayat, pageSizeRiwayat])

  // ---- diagram prosedur (dari templat + Alur Persetujuan) ----
  const diagram = useMemo(() => {
    const fases = spiApprovalService.templateFor(diagramJenis)
    const grup = buildFaseItems(fases)
    const kunciRoles = (kunci: string): string[] => {
      const khusus = kunci
        ? spiApprovalService.stepsInScope({
            jenisDokumen: SPI_JENIS_DOKUMEN.outputLangkah,
            jenisPenugasan: diagramJenis,
            kunciBlok: kunci,
          })
        : []
      return (khusus.length > 0 ? khusus : umumOutput).map((step) => step.peranPenyetuju)
    }
    const boxes = grup.map(({ fase, items }) => {
      const blocks = items.filter((item) => item.type === 'block')
      const bebas = items.filter((item) => item.type === 'free').length
      const jumlahLangkah = items.reduce((sum, item) => sum + (item.type === 'free' ? 1 : item.block.langkahs.length), 0)
      const roles = [
        ...new Set(blocks.flatMap((item) => (item.type === 'block' ? kunciRoles(item.block.kelompok) : []))),
      ]
      return { id: fase.id, nama: fase.nama, jumlahLangkah, pengajuan: blocks.length, bebas, roles }
    })
    const laporan = fases.flatMap(({ langkahs }) => langkahs).find((l) => l.laporanAkhir)
    return { boxes, laporan: laporan?.kode ?? '' }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diagramJenis, loading, records.length])

  const sudahExtendIds = useMemo(() => penugasanSudahExtendIds(persetujuan), [persetujuan])

  const pengajuanPenugasanAktif = (penugasanId: string): PersetujuanRingkas | null => {
    const kandidat = persetujuan.filter(
      (p) =>
        p.penugasanId === penugasanId
        && p.jenisDokumen === SPI_JENIS_DOKUMEN.penugasan
        && !p.judul.startsWith('[Realisasi biaya]')
        && !p.judul.startsWith(PREFIKS_HAPUS)
        && !adalahExtendDeadline(p)
        && p.status !== 50,
    )
    const menunggu = kandidat.filter((p) => p.status === 10)
    const sumber = menunggu.length > 0 ? menunggu : kandidat
    return [...sumber].sort((a, b) => a.tanggalDiajukan.localeCompare(b.tanggalDiajukan)).at(-1) ?? null
  }

  const pengajuanExtendAktif = (penugasanId: string): PersetujuanRingkas | null =>
    pengajuanExtendPenugasanAktif(persetujuan, penugasanId)

  const pengajuanHapusAktif = (penugasanId: string): PersetujuanRingkas | null => {
    return (
      persetujuan
        .filter(
          (p) =>
            p.penugasanId === penugasanId
            && p.jenisDokumen === SPI_JENIS_DOKUMEN.penugasan
            && p.judul.startsWith(PREFIKS_HAPUS)
            && p.status === 10,
        )
        .sort((a, b) => a.tanggalDiajukan.localeCompare(b.tanggalDiajukan))
        .at(-1) ?? null
    )
  }

  // ---- rantai persetujuan di baris tabel ----
  const rantai = (item: PenugasanRecord) => {
    const flow = alurPenugasan(item.jenis)
    const pengajuan = pengajuanPenugasanAktif(item.id)
    const status = item.statusPersetujuan
    const labels = ['Draf', 'Diajukan', ...flow.map((step) => step.peranPenyetuju), 'Disetujui']
    let selesai = 0
    if (status === STATUS_PROSES) selesai = 2 + Math.max(0, (pengajuan?.tahapSaatIni ?? 1) - 1)
    else if (status === STATUS_DISETUJUI) selesai = labels.length
    else if (status === STATUS_DITOLAK) selesai = 2
    return labels.map((label, index) => ({ label, done: index < selesai }))
  }

  // ---- form ----
  const peranDefault = (nama: string) => peranTim.find((p) => p.nama === nama)?.id ?? peranTim[0]?.id ?? ''
  const pegawaiNamaById = useMemo(() => new Map(pegawai.map((p) => [p.id, p.nama])), [pegawai])
  const peranNamaById = useMemo(() => new Map(peranTim.map((p) => [p.id, p.nama])), [peranTim])

  const renstraTahunById = useMemo(() => new Map(renstra.map((r) => [r.id, r.tahun])), [renstra])
  const renstraItemById = useMemo(() => new Map(renstraItems.map((i) => [i.id, i])), [renstraItems])

  const itemTersedia = (editingId: string | null, currentItemId: string) => {
    const tahunById = new Map(renstra.filter((r) => r.status === STATUS_RENSTRA_DISETUJUI).map((r) => [r.id, r.tahun]))
    const terpakaiAktif = new Set(
      records.filter((r) => r.id !== editingId && r.itemRenstraId).map((r) => r.itemRenstraId as string),
    )
    // Alternate Key Dataverse (`Kunci alternatif item_renstra`) juga berlaku untuk baris soft-delete (statecode = 1).
    const terkunciRiwayatByItem = new Map<string, string>()
    for (const r of riwayatHapus) {
      if (r.id !== editingId && r.itemRenstraId && !terkunciRiwayatByItem.has(r.itemRenstraId)) {
        terkunciRiwayatByItem.set(r.itemRenstraId, r.nama || 'Penugasan dihapus')
      }
    }
    return renstraItems
      .filter((item) => tahunById.has(item.renstraId) && (!terpakaiAktif.has(item.id) || item.id === currentItemId))
      .map((item) => ({
        item,
        tahun: tahunById.get(item.renstraId) as number,
        terkunciRiwayatNama: item.id === currentItemId ? null : (terkunciRiwayatByItem.get(item.id) ?? null),
      }))
  }

  const bukaBaru = () => {
    setFormErrors({})
    setFormNoticeError(null)
    setForm({
      id: null,
      jenis: 10,
      nama: '',
      pic: '',
      itemRenstraId: '',
      auditee: '',
      mulai: '',
      selesai: '',
      anggota: ['Ketua Tim Audit', 'Tim Audit', 'Inspektur Operasional Audit'].map((nama) => ({
        pegawaiId: '',
        peranTimId: peranDefault(nama),
      })),
    })
  }

  const bukaUbah = (item: PenugasanRecord) => {
    if (item.statusPersetujuan === STATUS_PROSES) return
    setFormErrors({})
    setFormNoticeError(null)
    setForm({
      id: item.id,
      jenis: item.jenis,
      nama: item.nama,
      pic: item.picAuditee,
      itemRenstraId: item.itemRenstraId ?? '',
      auditee: item.auditee,
      mulai: tanggalInput(item.mulai),
      selesai: tanggalInput(item.rencanaSelesai),
      anggota: item.anggota.map((a) => ({ pegawaiId: a.pegawaiId, peranTimId: a.peranTimId })),
    })
  }

  const pilihRelasi = (itemId: string) => {
    if (!form) return
    const item = renstraItems.find((i) => i.id === itemId)
    if (!item) {
      setForm({ ...form, itemRenstraId: '' })
      return
    }
    const unit = universe.find((au) => au.id === item.auditUniverseId)?.unitFungsi ?? ''
    setForm({
      ...form,
      itemRenstraId: itemId,
      jenis: item.jenisPenugasan,
      nama: form.nama.trim() ? form.nama : item.judul,
      auditee: form.auditee.trim() ? form.auditee : unit,
    })
  }

  const validasi = (state: FormState): FormErrors => {
    const errors: FormErrors = {}
    if (!state.nama.trim()) errors.nama = 'Nama penugasan wajib diisi.'
    if (!state.auditee.trim()) errors.auditee = 'Unit atau fungsi yang diaudit wajib diisi.'
    if (!state.mulai) errors.mulai = 'Tanggal mulai wajib diisi.'
    else if (!tanggalDalamRentang(state.mulai)) errors.mulai = 'Tanggal mulai tidak valid: tahun harus antara 2000 dan 2100.'
    if (!state.selesai) errors.selesai = 'Rencana selesai wajib diisi.'
    else if (!tanggalDalamRentang(state.selesai)) errors.selesai = 'Rencana selesai tidak valid: tahun harus antara 2000 dan 2100.'
    else if (state.mulai && state.selesai < state.mulai) errors.selesai = 'Rencana selesai tidak boleh sebelum tanggal mulai.'
    const errorAnggota = validasiAnggotaTim(state.anggota, { pegawaiNamaById, peranNamaById })
    if (errorAnggota) errors.anggota = errorAnggota
    return errors
  }

  const ubahAnggota = (nextAnggota: AnggotaForm[]) => {
    setForm((prev) => (prev ? { ...prev, anggota: nextAnggota } : prev))
    setFormErrors((prev) => (prev.anggota ? { ...prev, anggota: undefined } : prev))
  }

  const run = async (action: () => Promise<void>): Promise<boolean> => {
    setBusy(true)
    setError(null)
    try {
      await action()
      await load()
      return true
    } catch (err) {
      setError(messageOf(err))
      return false
    } finally {
      setBusy(false)
    }
  }

  const ringkasPerubahanPenugasan = (lama: PenugasanRecord, baru: PenugasanEdit): string[] => {
    const daftar: string[] = []
    if (lama.nama.trim() !== baru.nama) daftar.push(`Nama: "${lama.nama}" → "${baru.nama}"`)
    if (lama.auditee.trim() !== baru.auditee) daftar.push(`Auditee: "${lama.auditee}" → "${baru.auditee}"`)
    if (lama.picAuditee.trim() !== baru.picAuditee) daftar.push(`PIC auditee: "${lama.picAuditee || '—'}" → "${baru.picAuditee || '—'}"`)
    if (tanggalInput(lama.mulai) !== baru.mulai) {
      daftar.push(`Mulai: ${formatTanggalIndonesia(lama.mulai)} → ${formatTanggalIndonesia(baru.mulai)}`)
    }
    if (tanggalInput(lama.rencanaSelesai) !== baru.rencanaSelesai) {
      daftar.push(`Rencana selesai: ${formatTanggalIndonesia(lama.rencanaSelesai)} → ${formatTanggalIndonesia(baru.rencanaSelesai)}`)
    }
    if ((lama.itemRenstraId ?? null) !== baru.itemRenstraId) {
      const judulBaru = baru.itemRenstraId
        ? renstraItems.find((i) => i.id === baru.itemRenstraId)?.judul ?? 'Item PKAIT'
        : 'Tanpa relasi'
      daftar.push(`Relasi PKAIT: "${lama.itemRenstraJudul || 'Tanpa relasi'}" → "${judulBaru}"`)
    }
    const kunciLama = lama.anggota.map((a) => `${a.pegawaiId}|${a.peranTimId}`).sort()
    const kunciBaru = baru.anggota.map((a) => `${a.pegawaiId}|${a.peranTimId}`).sort()
    if (kunciLama.join(',') !== kunciBaru.join(',')) {
      const formatTim = (list: { nama: string; peran: string }[]) =>
        list.map((a) => `${a.nama}${a.peran ? ` (${a.peran})` : ''}`).join(', ') || '—'
      const timLama = formatTim(lama.anggota.map((a) => ({ nama: a.nama, peran: a.peranTim })))
      const timBaru = formatTim(
        baru.anggota.map((a) => ({
          nama: a.pegawaiNama || pegawai.find((p) => p.id === a.pegawaiId)?.nama || '—',
          peran: peranTim.find((p) => p.id === a.peranTimId)?.nama ?? '',
        })),
      )
      daftar.push(`Tim penugasan: ${timLama} → ${timBaru}`)
    }
    return daftar
  }

  const simpan = async () => {
    if (!form || !canEdit) return
    setFormNoticeError(null)
    const errors = validasi(form)
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return
    const edit: PenugasanEdit = {
      jenis: form.jenis,
      nama: form.nama.trim(),
      auditee: form.auditee.trim(),
      picAuditee: form.pic.trim(),
      mulai: form.mulai,
      rencanaSelesai: form.selesai,
      itemRenstraId: form.itemRenstraId || null,
      anggota: form.anggota.map((a) => ({
        pegawaiId: a.pegawaiId,
        peranTimId: a.peranTimId,
        pegawaiNama: pegawai.find((p) => p.id === a.pegawaiId)?.nama ?? '',
      })),
    }

    const lama = form.id ? records.find((r) => r.id === form.id) ?? null : null
    const perluAlurUlang = !!lama && lama.statusPersetujuan === STATUS_DISETUJUI
    const flowPerubahan = perluAlurUlang ? alurPenugasan(edit.jenis) : []
    const perubahan = lama ? ringkasPerubahanPenugasan(lama, edit) : []

    if (perluAlurUlang) {
      if (perubahan.length === 0) {
        setFormNoticeError('Belum ada perubahan yang dilakukan pada penugasan ini.')
        return
      }
      if (!spiApprovalService.bolehMengajukan(SPI_JENIS_DOKUMEN.penugasan)) {
        setFormNoticeError('Peran Anda tidak diperbolehkan mengajukan perubahan penugasan.')
        return
      }
      if (flowPerubahan.length === 0) {
        setFormNoticeError('Alur persetujuan Penugasan belum diatur di halaman Alur Persetujuan.')
        return
      }
    }

    const ok = await run(async () => {
      if (form.id) {
        await spiDataService.updatePenugasan(form.id, edit, lama?.anggota ?? [])
        if (perluAlurUlang) {
          await spiDataService.ajukanPenugasan({
            penugasanId: form.id,
            judul: `[Perubahan] ${edit.nama}`,
            tanggal: hariIni,
            pembuat: namaPeran || 'Pengaju',
            catatan: `Perubahan penugasan: ${perubahan.join('; ')}`,
            tahap: flowPerubahan.map((step) => ({
              urutan: step.urutan,
              peranId: step.peranId,
              nama: step.peranPenyetuju,
            })),
          })
        }
      } else {
        await spiDataService.createPenugasan(edit, { fases: spiApprovalService.templateFor(form.jenis) })
      }
    })
    if (ok) {
      setForm(null)
      if (perluAlurUlang) {
        window.alert(
          `Perubahan penugasan berhasil disimpan dan diajukan kembali ke ${flowPerubahan[0]?.peranPenyetuju ?? 'penyetuju'} sesuai Alur Persetujuan Penugasan.`,
        )
      }
    }
  }

  const adalahDraf = (item: PenugasanRecord) => !item.statusPersetujuan || item.statusPersetujuan === STATUS_DRAF

  const konfirmasiHapusDraf = async () => {
    if (!draftDeleteForm || !canEdit) return
    const { item, setelah } = draftDeleteForm
    const namaPenghapus = currentUserName()?.trim() || 'Pengguna saat ini'
    const ok = await run(() => spiDataService.deletePenugasan(item.id, namaPenghapus))
    if (ok) {
      setDraftDeleteForm(null)
      setNotice(`Penugasan draf "${item.nama}" berhasil dihapus dan dipindahkan ke Semua Riwayat.`)
      setelah?.()
    }
  }

  const hapusPermanenRiwayat = async (item: PenugasanRecord) => {
    if (!canEdit) return
    const infoRelasi = item.itemRenstraId ? ' Relasi item PKAIT-nya akan dilepas sehingga bisa dipakai lagi.' : ''
    if (!window.confirm(`Hapus permanen riwayat penugasan "${item.nama}"? Tindakan ini tidak dapat dibatalkan.${infoRelasi}`)) {
      return
    }
    const ok = await run(() => spiDataService.hardDeletePenugasan(item.id))
    if (ok) {
      setNotice(`Riwayat penugasan "${item.nama}" dihapus permanen.${infoRelasi}`)
    }
  }

  const bukaHapus = (item: PenugasanRecord, setelahLangsung?: () => void) => {
    if (!canEdit) return
    setNotice(null)
    if (adalahDraf(item)) {
      setDraftDeleteForm({ item, setelah: setelahLangsung })
      return
    }
    if (pengajuanHapusAktif(item.id)) return
    setDeleteError(null)
    setDeleteForm({ item, alasan: '' })
  }

  const ajukanHapus = async () => {
    if (!deleteForm || !canEdit) return
    const alasan = deleteForm.alasan.trim()
    if (!alasan) {
      setDeleteError('Alasan penghapusan penugasan wajib diisi.')
      return
    }
    if (!spiApprovalService.bolehMengajukan(SPI_JENIS_DOKUMEN.penugasan)) {
      setDeleteError('Peran Anda dilarang mengajukan persetujuan Penugasan di pengaturan Alur Persetujuan.')
      return
    }
    const flowHapus = alurPenugasan(deleteForm.item.jenis)
    if (flowHapus.length === 0) {
      setDeleteError('Alur persetujuan Penugasan belum diatur di halaman Alur Persetujuan.')
      return
    }
    const pengajuNama = currentUserName()?.trim()
    const catatan = pengajuNama
      ? `Alasan penghapusan (diajukan oleh ${pengajuNama}): ${alasan}`
      : `Alasan penghapusan: ${alasan}`
    const target = deleteForm.item
    const ok = await run(() =>
      spiDataService.ajukanHapusPenugasan({
        penugasanId: target.id,
        judul: `${PREFIKS_HAPUS} ${target.nama}`,
        tanggal: hariIni,
        pembuat: namaPeran || 'Pengaju',
        catatan,
        tahap: flowHapus.map((step) => ({
          urutan: step.urutan,
          peranId: step.peranId,
          nama: step.peranPenyetuju,
        })),
      }),
    )
    if (ok) {
      setDeleteForm(null)
      setDeleteError(null)
      window.alert(
        `Pengajuan penghapusan penugasan "${target.nama}" berhasil dikirim ke ${flowHapus[0]?.peranPenyetuju ?? 'penyetuju'} sesuai Alur Persetujuan Penugasan.`,
      )
    }
  }

  const bukaExtend = (item: PenugasanRecord) => {
    if (item.statusPersetujuan === STATUS_DRAF || sudahExtendIds.has(item.id) || pengajuanExtendAktif(item.id)) return
    const batasLama = potongTanggal(item.rencanaSelesai)
    const usulan = batasLama && batasLama >= hariIni ? tambahHari(batasLama, 7) : tambahHari(hariIni, 7)
    setExtendError(null)
    setExtendForm({ item, tanggal: usulan, ikutLangkah: true, alasan: '' })
  }

  const simpanExtend = async () => {
    if (!extendForm) return
    const tanggal = extendForm.tanggal.trim()
    const alasan = extendForm.alasan.trim()
    if (!tanggal) return setExtendError('Tanggal deadline baru wajib diisi.')
    if (!tanggalDalamRentang(tanggal)) return setExtendError('Tahun tanggal harus antara 2000 dan 2100.')
    if (tanggal < hariIni) return setExtendError('Deadline baru tidak boleh lebih awal dari hari ini.')
    const mulai = potongTanggal(extendForm.item.mulai)
    if (mulai && tanggal < mulai) return setExtendError('Deadline baru tidak boleh sebelum tanggal mulai penugasan.')
    if (!alasan) return setExtendError('Alasan extend deadline wajib diisi.')
    if (!spiApprovalService.bolehMengajukanExtendDeadline()) {
      return setExtendError('Peran Anda dilarang mengajukan Extend Deadline di halaman Alur Persetujuan.')
    }
    const flowExtend = spiApprovalService.flowExtendDeadline(extendForm.item.jenis)
    if (flowExtend.length === 0) {
      return setExtendError('Alur persetujuan Extend Deadline belum diatur di halaman Alur Persetujuan.')
    }
    const target = extendForm.item
    const catatan = formatCatatanExtend(
      {
        mode: 'penugasan',
        tanggalBaru: tanggal,
        ikutLangkah: extendForm.ikutLangkah,
        deadlineLama: potongTanggal(target.rencanaSelesai),
        alasan,
      },
      currentUserName()?.trim(),
    )
    const ok = await run(() =>
      spiDataService.ajukanExtendDeadline({
        penugasanId: target.id,
        judul: `${PREFIKS_EXTEND_PENUGASAN} ${target.nama}`,
        tanggal: hariIni,
        pembuat: namaPeran || 'Pengaju',
        catatan,
        tahap: flowExtend.map((step) => ({
          urutan: step.urutan,
          peranId: step.peranId,
          nama: step.peranPenyetuju,
        })),
      }),
    )
    if (ok) {
      setExtendForm(null)
      setExtendError(null)
      const pesan = `Pengajuan extend deadline penugasan "${target.nama}" ke ${formatTanggalIndonesia(tanggal)} berhasil dikirim ke ${flowExtend[0]?.peranPenyetuju ?? 'penyetuju'} sesuai Prosedur Extend Deadline.`
      setNotice(pesan)
      window.alert(pesan)
    }
  }

  const selesaikan = async (item: PenugasanRecord) => {
    if (!canEdit || item.statusPersetujuan !== 30) return
    // Aturan sama dengan tombol "Selesaikan penugasan" di detail: perlu data langkah, jadi dimuat dulu.
    setBusy(true)
    setError(null)
    let alasan: string | null
    try {
      alasan = alasanBelumBisaSelesai((await spiDataService.loadPenugasanDetail(item.id)).langkah)
    } catch (err) {
      setError(`Gagal memeriksa langkah penugasan: ${messageOf(err)}`)
      return
    } finally {
      setBusy(false)
    }
    if (alasan) {
      setError(`Penugasan "${item.nama}" belum dapat diselesaikan. ${alasan}`)
      return
    }
    // Penyelesaian butuh lampiran biaya (PDF); formulirnya ada di halaman detail.
    setDetailId(item.id)
  }

  const detail = records.find((item) => item.id === detailId) ?? null

  const relasiOpsi = form ? itemTersedia(form.id, form.itemRenstraId) : []
  const jenisTerkunci = !!form && (!!form.id || !!form.itemRenstraId)
  const editingLama = form?.id ? records.find((r) => r.id === form.id) ?? null : null
  const ubahButuhAlur = !!editingLama && editingLama.statusPersetujuan === STATUS_DISETUJUI
  const flowUbah = form && ubahButuhAlur ? alurPenugasan(form.jenis) : []
  const bolehAjukanPenugasan = spiApprovalService.bolehMengajukan(SPI_JENIS_DOKUMEN.penugasan)
  const bolehAjukanExtend = spiApprovalService.bolehMengajukanExtendDeadline()
  const flowExtendModal = extendForm ? spiApprovalService.flowExtendDeadline(extendForm.item.jenis) : []
  const duplikatAnggota = form ? indeksPegawaiDuplikat(form.anggota) : new Set<number>()
  const pesanDuplikatLangsung =
    form && duplikatAnggota.size > 0
      ? validasiAnggotaTim(
          form.anggota.filter((a) => a.pegawaiId.trim() && a.peranTimId.trim()),
          { pegawaiNamaById, peranNamaById },
        )
      : null
  const pesanErrorAnggota = formErrors.anggota || pesanDuplikatLangsung
  const formModal = form && (

    <div className="overlay" role="dialog" aria-modal="true" aria-label={form.id ? 'Ubah penugasan' : 'Penugasan baru'}>
      <div className="modal au-modal pn-modal">
        <div className="au-modal__head">
          <h2>{form.id ? 'Ubah penugasan' : 'Penugasan baru'}</h2>
          <button type="button" className="renstra-btn renstra-btn--lg" onClick={() => setForm(null)} disabled={busy}>Tutup</button>
        </div>
        {ubahButuhAlur && (
          <div className="au-field--full renstra-form" role="note">
            <span>
              <strong>Perubahan memerlukan persetujuan ulang:</strong> Penugasan ini sudah berstatus Disetujui.
              Setelah disimpan, perubahan akan diajukan kembali melalui Alur Persetujuan Penugasan (
              {flowUbah.length > 0 ? ['Pengaju', ...flowUbah.map((s) => s.peranPenyetuju), 'Disetujui'].join(' → ') : 'Alur belum diatur'}
              ) dan status penugasan berubah menjadi <strong>Proses pengajuan</strong> sampai disetujui.
            </span>
            {!bolehAjukanPenugasan && (
              <span className="au-error" role="alert">Peran Anda dilarang mengajukan Penugasan di pengaturan Alur Persetujuan.</span>
            )}
            {flowUbah.length === 0 && (
              <span className="au-error" role="alert">Alur persetujuan Penugasan belum diatur di halaman Alur Persetujuan.</span>
            )}
          </div>
        )}
        <label className="au-field">Jenis penugasan
          <select value={form.jenis} disabled={jenisTerkunci} onChange={(e) => setForm({ ...form, jenis: Number(e.target.value) })}>
            {Object.entries(JENIS_PENUGASAN).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="au-field">PIC dari auditee
          <input value={form.pic} onChange={(e) => setForm({ ...form, pic: e.target.value })} />
        </label>
        <label className="au-field au-field--full">Nama penugasan
          <input value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} aria-invalid={!!formErrors.nama} />
          {formErrors.nama && <span className="au-error" role="alert">{formErrors.nama}</span>}
        </label>
        <label className="au-field au-field--full">Relasi ke PKAIT (Program Kerja Audit Internal Tahunan) — opsional
          <select value={form.itemRenstraId} onChange={(e) => pilihRelasi(e.target.value)}>
            <option value="">Tanpa relasi ke PKAIT</option>
            {relasiOpsi.map(({ item, tahun, terkunciRiwayatNama }) => (
              <option key={item.id} value={item.id} disabled={!!terkunciRiwayatNama}>
                {terkunciRiwayatNama
                  ? `${item.judul} (${tahun}) — terkunci riwayat hapus: ${terkunciRiwayatNama}`
                  : `${item.judul} (${tahun})`}
              </option>
            ))}
          </select>
          <small className="renstra-muted">
            Hanya rencana dari PKAIT yang sudah disetujui dan belum punya penugasan. Kosongkan untuk penugasan di luar PKAIT.
            {relasiOpsi.some((opsi) => opsi.terkunciRiwayatNama) && (
              <> Item bertanda <strong>terkunci riwayat hapus</strong> masih tertaut pada penugasan di tab <strong>Semua Riwayat (Dihapus)</strong>; klik <strong>Hapus permanen</strong> pada baris tersebut untuk membukanya kembali.</>
            )}
          </small>
        </label>
        <label className="au-field au-field--full">Unit atau fungsi yang diaudit (auditee)
          <input value={form.auditee} onChange={(e) => setForm({ ...form, auditee: e.target.value })} aria-invalid={!!formErrors.auditee} />
          {formErrors.auditee && <span className="au-error" role="alert">{formErrors.auditee}</span>}
        </label>
        <label className="au-field">Mulai (penerbitan SPRINT)
          <input type="date" value={form.mulai} onChange={(e) => setForm({ ...form, mulai: e.target.value })} aria-invalid={!!formErrors.mulai} />
          {formErrors.mulai && <span className="au-error" role="alert">{formErrors.mulai}</span>}
        </label>
        <label className="au-field">Rencana selesai (laporan akhir)
          <input type="date" value={form.selesai} onChange={(e) => setForm({ ...form, selesai: e.target.value })} aria-invalid={!!formErrors.selesai} />
          {formErrors.selesai && <span className="au-error" role="alert">{formErrors.selesai}</span>}
        </label>

        <div className="pn-tim">
          <div className="pn-tim__head">
            <strong>Tim penugasan</strong>
            <button
              type="button"
              className="renstra-btn"
              onClick={() => ubahAnggota([...form.anggota, { pegawaiId: '', peranTimId: peranDefault('Tim Audit') }])}
            >
              Tambah anggota
            </button>
          </div>
          <small className="renstra-muted">Setiap pegawai hanya dapat menempati satu peran dalam satu penugasan.</small>
          {form.anggota.map((anggota, index) => {
            const dipakaiLain = peranPegawaiDiBarisLain(form.anggota, index, peranNamaById)
            const idSaatIni = normalisasiId(anggota.pegawaiId)
            const barisDuplikat = duplikatAnggota.has(index)
            return (
              <div className="pn-tim__row" key={index}>
                <select
                  value={anggota.pegawaiId}
                  aria-label={`Pegawai anggota ${index + 1}`}
                  aria-invalid={barisDuplikat}
                  onChange={(e) => {
                    const next = [...form.anggota]
                    next[index] = { ...anggota, pegawaiId: e.target.value }
                    ubahAnggota(next)
                  }}
                >
                  <option value="">Pilih pegawai</option>
                  {pegawai.map((p) => {
                    const idOpsi = normalisasiId(p.id)
                    const peranLain = dipakaiLain.get(idOpsi)
                    const sudahDipilihLain = peranLain !== undefined && idOpsi !== idSaatIni
                    return (
                      <option key={p.id} value={p.id} disabled={sudahDipilihLain}>
                        {sudahDipilihLain
                          ? `${p.nama} (sudah dipilih${peranLain ? ` — ${peranLain}` : ''})`
                          : p.nama}
                      </option>
                    )
                  })}
                </select>
                <select
                  value={anggota.peranTimId}
                  aria-label={`Peran anggota ${index + 1}`}
                  aria-invalid={barisDuplikat}
                  onChange={(e) => {
                    const next = [...form.anggota]
                    next[index] = { ...anggota, peranTimId: e.target.value }
                    ubahAnggota(next)
                  }}
                >
                  {peranTim.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
                </select>
                <button
                  type="button"
                  className="renstra-btn renstra-btn--danger"
                  onClick={() => ubahAnggota(form.anggota.filter((_, i) => i !== index))}
                >
                  Hapus
                </button>
              </div>
            )
          })}
          {pesanErrorAnggota && <span className="au-error" role="alert">{pesanErrorAnggota}</span>}
          {!form.id && (
            <small className="renstra-muted">Langkah kerja dibuat otomatis dari templat jenis penugasan dan dapat diubah setelahnya.</small>
          )}
        </div>

        {formNoticeError && <span className="au-error au-field--full" role="alert">{formNoticeError}</span>}

        <div className="au-modal__actions">
          <button type="button" className="renstra-btn renstra-btn--lg" onClick={() => setForm(null)} disabled={busy}>Batal</button>
          <button
            type="button"
            className="renstra-new"
            onClick={() => void simpan()}
            disabled={busy || (ubahButuhAlur && (!bolehAjukanPenugasan || flowUbah.length === 0))}
          >
            {busy
              ? 'Menyimpan…'
              : ubahButuhAlur
                ? 'Simpan & ajukan perubahan'
                : form.id
                  ? 'Simpan perubahan'
                  : 'Buat penugasan'}
          </button>
        </div>
      </div>
    </div>
  )

  const flowHapusModal = deleteForm ? alurPenugasan(deleteForm.item.jenis) : []
  const deleteStat = deleteForm ? stat.get(deleteForm.item.id) : undefined
  const deleteModal = deleteForm && (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Ajukan penghapusan penugasan">
      <div className="modal au-modal">
        <div className="au-modal__head">
          <h2>Ajukan penghapusan penugasan</h2>
          <button type="button" className="renstra-btn renstra-btn--lg" onClick={() => setDeleteForm(null)} disabled={busy}>Tutup</button>
        </div>

        <div className="au-field--full renstra-form" role="note">
          <span>
            <strong>Penghapusan memerlukan persetujuan:</strong> Penugasan <strong>{deleteForm.item.nama}</strong> tidak langsung dihapus.
            Pengajuan akan mengikuti Alur Persetujuan Penugasan (
            {flowHapusModal.length > 0
              ? ['Pengaju', ...flowHapusModal.map((s) => s.peranPenyetuju), 'Dihapus & diarsipkan'].join(' → ')
              : 'Alur belum diatur'}
            ). Setelah seluruh tahap menyetujui, penugasan dipindahkan ke Semua Riwayat dengan status <strong>Dihapus</strong>.
            {deleteStat ? ` (${deleteStat.langkah} langkah${deleteStat.temuan > 0 ? `, ${deleteStat.temuan} temuan` : ''})` : ''}
          </span>
          {!bolehAjukanPenugasan && (
            <span className="au-error" role="alert">Peran Anda dilarang mengajukan Penugasan di pengaturan Alur Persetujuan.</span>
          )}
          {flowHapusModal.length === 0 && (
            <span className="au-error" role="alert">Alur persetujuan Penugasan belum diatur di halaman Alur Persetujuan.</span>
          )}
        </div>

        <label className="au-field au-field--full">
          Alasan penghapusan
          <textarea
            rows={3}
            value={deleteForm.alasan}
            disabled={busy}
            placeholder="Jelaskan alasan penghapusan penugasan ini untuk ditinjau penyetuju…"
            onChange={(e) => {
              setDeleteError(null)
              setDeleteForm({ ...deleteForm, alasan: e.target.value })
            }}
          />
          {deleteError && <span className="au-error" role="alert">{deleteError}</span>}
        </label>

        <div className="au-modal__actions">
          <button type="button" className="renstra-btn renstra-btn--lg" onClick={() => setDeleteForm(null)} disabled={busy}>Batal</button>
          <button
            type="button"
            className="renstra-btn renstra-btn--lg renstra-btn--danger"
            onClick={() => void ajukanHapus()}
            disabled={busy || !bolehAjukanPenugasan || flowHapusModal.length === 0}
          >
            {busy ? 'Mengajukan…' : 'Ajukan penghapusan'}
          </button>
        </div>
      </div>
    </div>
  )

  const draftDeleteStat = draftDeleteForm ? stat.get(draftDeleteForm.item.id) : undefined
  const draftDeleteModal = draftDeleteForm && (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Hapus penugasan draf">
      <div className="modal au-modal">
        <div className="au-modal__head">
          <h2>Hapus penugasan draf</h2>
          <button type="button" className="renstra-btn renstra-btn--lg" onClick={() => setDraftDeleteForm(null)} disabled={busy}>Tutup</button>
        </div>

        <div className="au-field--full renstra-form" role="note">
          <span>
            Penugasan <strong>{draftDeleteForm.item.nama}</strong> masih berstatus <strong>Draf</strong>, sehingga dapat dihapus langsung tanpa melalui alur persetujuan.
            {draftDeleteStat ? ` (${draftDeleteStat.langkah} langkah${draftDeleteStat.temuan > 0 ? `, ${draftDeleteStat.temuan} temuan` : ''})` : ''}{' '}
            Penugasan akan dipindahkan ke <strong>Semua Riwayat</strong> dengan status <strong>Dihapus</strong>.
          </span>
        </div>

        <div className="au-modal__actions">
          <button type="button" className="renstra-btn renstra-btn--lg" onClick={() => setDraftDeleteForm(null)} disabled={busy}>Batal</button>
          <button
            type="button"
            className="renstra-btn renstra-btn--lg renstra-btn--danger"
            onClick={() => void konfirmasiHapusDraf()}
            disabled={busy}
          >
            {busy ? 'Menghapus…' : 'Hapus langsung'}
          </button>
        </div>
      </div>
    </div>
  )

  // ================= DETAIL =================
  if (detail) {
    const tahunById = new Map(renstra.map((r) => [r.id, r.tahun]))
    const itemRenstra = renstraItems.find((i) => i.id === detail.itemRenstraId)
    return (
      <>
        <PenugasanDetail
          key={detail.id}
          penugasan={detail}
          awalTab={awalDetailTab ?? undefined}
          pengajuan={pengajuanPenugasanAktif(detail.id)}
          pengajuanHapus={pengajuanHapusAktif(detail.id)}
          pengajuanExtend={pengajuanExtendAktif(detail.id)}
          sudahDiExtend={sudahExtendIds.has(detail.id)}
          flow={alurPenugasan(detail.jenis)}
          statusInfo={terealisasi.has(detail.id) ? STATUS_TEREALISASI : (stat.get(detail.id)?.status ?? null)}
          tahunRenstra={itemRenstra ? (tahunById.get(itemRenstra.renstraId) ?? null) : null}
          pegawai={pegawai}
          namaPeran={namaPeran}
          employeeName={employeeName}
          canEdit={canEdit}
          hariIni={hariIni}
          onBack={() => setDetailId(null)}
          onUbah={() => bukaUbah(detail)}
          onHapus={() => bukaHapus(detail, () => setDetailId(null))}
          onBukaRenstra={onBukaRenstra}
          onExtended={(pesan, newPenugasanId) => {
            setNotice(pesan)
            setDetailId(newPenugasanId)
          }}
          onChanged={load}
        />
        {formModal}
        {deleteModal}
        {draftDeleteModal}
      </>
    )
  }

  // ================= DAFTAR =================

  return (
    <div className="renstra-page">
      <header className="renstra-head renstra-head--row">
        <div>
          <h1>Penugasan</h1>
          <p>Kelola penugasan, langkah kerja, lampiran, dan output dari tiap langkah.</p>
        </div>
        {canEdit && (
          <button type="button" className="renstra-new" disabled={busy} onClick={bukaBaru}>Penugasan baru</button>
        )}
      </header>

      {error && <div className="renstra-alert" role="alert">{error}</div>}
      {notice && (
        <div className="renstra-form" role="status">
          <span>{notice}</span>
          <button type="button" className="renstra-btn" onClick={() => setNotice(null)}>Tutup</button>
        </div>
      )}

      <ProcedureFlowchart
        title="Prosedur penugasan"
        summary={`PKAIT disetujui → Buat Draf → Persetujuan → ${diagram.boxes.length} fase pelaksanaan → Laporan akhir → Selesai`}
        description="Alur dari PKAIT (Program Kerja Audit Internal Tahunan) sampai laporan akhir. Penugasan baru berstatus Draf dan aktif setelah disetujui. Fase, langkah, dan penyetuju mengikuti Pengaturan Prosedur & Alur Persetujuan."
        open={procOpen}
        onToggle={() => setProcOpen((v) => !v)}
        controls={
          <select
            className="pn-select"
            value={diagramJenis}
            onChange={(event) => setDiagramJenis(Number(event.target.value))}
            aria-label="Jenis penugasan untuk diagram"
          >
            {Object.entries(JENIS_PENUGASAN).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        }
        nodes={[
          {
            id: 'renstra',
            badge: 'Mulai',
            title: 'PKAIT disetujui',
            subtitle: 'Rencana audit tahunan',
            tone: 'emerald',
          },
          {
            id: 'draf',
            badge: 'Inisiasi',
            title: 'Buat penugasan (Draf)',
            subtitle: 'Tim, periode, dan auditee',
            tone: 'slate',
          },
          {
            id: 'persetujuan',
            badge: 'Persetujuan',
            title: 'Persetujuan penugasan',
            subtitle: alurPenugasan(diagramJenis).map((s) => s.peranPenyetuju).join(' → ') || 'Belum ada alur',
            tone: 'amber',
          },
          ...diagram.boxes.map<FlowNode>((box, index) => ({
            id: box.id,
            badge: `Fase ${index + 1}`,
            title: box.nama,
            subtitle: `${box.jumlahLangkah} langkah · ${box.pengajuan} pengajuan${box.bebas > 0 ? ` · ${box.bebas} bebas` : ''}`,
            meta: box.roles.length > 0 ? `Penyetuju: ${box.roles.join(', ')}` : undefined,
            tone: FASE_TONES[index % FASE_TONES.length],
          })),
          {
            id: 'laporan',
            badge: 'Pelaporan',
            title: 'Laporan akhir',
            subtitle: diagram.laporan ? `Langkah ${diagram.laporan} menentukan keterlambatan` : 'Menentukan ketepatan waktu',
            tone: 'amber',
          },
          {
            id: 'selesai',
            badge: 'Selesai',
            title: 'Penugasan selesai',
            subtitle: 'Tepat waktu atau terlambat',
            tone: 'emerald',
          },
        ]}
        rejectNote={{
          label: 'Revisi output ditolak',
          description: 'Setiap pengajuan output yang ditolak dikembalikan ke pelaksana untuk diperbaiki dan diajukan ulang. Rincian blok persetujuan ada di halaman Alur Persetujuan.',
        }}
      />

      {riwayatHapus.length > 0 && (
        <div className="ps-tabs" role="tablist" aria-label="Daftar penugasan">
          <button
            type="button"
            role="tab"
            aria-selected={listTab === 'aktif'}
            className={`ps-tab${listTab === 'aktif' ? ' is-active' : ''}`}
            onClick={() => setListTab('aktif')}
          >
            Penugasan aktif <span className="ps-tab__count">{records.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={listTab === 'riwayat'}
            className={`ps-tab${listTab === 'riwayat' ? ' is-active' : ''}`}
            onClick={() => setListTab('riwayat')}
          >
            Semua Riwayat (Dihapus) <span className="ps-tab__count">{riwayatHapus.length}</span>
          </button>
        </div>
      )}

      {(listTab === 'aktif' || riwayatHapus.length === 0) && (
        <>
          <div className="au-toolbar">
            <input
              type="search"
              className="au-search"
              value={query}
              onChange={(event) => { setQuery(event.target.value); setPageAktif(1) }}
              placeholder="Cari penugasan atau auditee"
              aria-label="Cari penugasan"
            />
            <select className="pn-select" value={filterJenis} onChange={(e) => { setFilterJenis(e.target.value); setPageAktif(1) }} aria-label="Filter jenis">
              <option value="">Semua jenis</option>
              {Object.entries(JENIS_PENUGASAN).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select className="pn-select" value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setPageAktif(1) }} aria-label="Filter status">
              <option value="">Semua status</option>
              {statusOptions.map((label) => <option key={label} value={label}>{label}</option>)}
            </select>
          </div>

          <section className="renstra-table renstra-table--detail">
            <div className="spi-table-scroll">
            <table>
          <thead>
            <tr>
              <th>Penugasan</th><th>Jenis</th><th>Persetujuan</th><th>Status</th><th>Periode</th>
              <th>Progres</th><th>Temuan</th><th>Tim</th><th>Realisasi biaya</th><th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {pagedTampil.items.map((item) => {
              const s = stat.get(item.id)
              const st = statusOf(item)
              const realisasiBiaya = tampilanRealisasiBiaya(st.kind, item.biaya)
              const sudahTerealisasi = terealisasi.has(item.id)
              const hapusAktif = pengajuanHapusAktif(item.id)
              const extendAktif = pengajuanExtendAktif(item.id)
              const sudahDiExtend = sudahExtendIds.has(item.id)
              const batasPenugasan = potongTanggal(item.rencanaSelesai)
              const isTerlambat = !sudahTerealisasi && st.kind !== 'selesai' && (
                st.kind === 'terlambat' || (Boolean(batasPenugasan) && batasPenugasan < hariIni)
              )
              return (
                <tr key={item.id}>
                  <td>
                    <div className="pn-nama">{item.nama}</div>
                    <small className="renstra-muted">Auditee: {item.auditee}</small>
                  </td>
                  <td>
                    <span className={`pn-jenis ${JENIS_BADGE[item.jenis] ?? ''}`}>
                      {JENIS_PENUGASAN[item.jenis as keyof typeof JENIS_PENUGASAN] ?? '—'}
                    </span>
                  </td>
                  <td>
                    <div className="pn-rantai">
                      {rantai(item).map((chip, index, all) => (
                        <span key={index} className="pn-rantai__item">
                          <span className={`pn-chip${chip.done ? ' pn-chip--done' : ''}`}>{chip.done ? '✓ ' : ''}{chip.label}</span>
                          {index < all.length - 1 && <span className="pn-rantai__sep">›</span>}
                        </span>
                      ))}
                    </div>
                    <span className={`renstra-badge ${item.statusPersetujuan === STATUS_DISETUJUI ? 'renstra-badge--ok' : item.statusPersetujuan === STATUS_DITOLAK ? 'renstra-badge--tolak' : item.statusPersetujuan === STATUS_PROSES ? 'renstra-badge--proses' : 'renstra-badge--draf'}`}>
                      {STATUS_PERSETUJUAN[item.statusPersetujuan as keyof typeof STATUS_PERSETUJUAN] ?? '—'}
                    </span>
                    {hapusAktif && (
                      <div style={{ marginTop: 6 }}>
                        <span className="renstra-badge renstra-badge--tolak">
                          Menunggu persetujuan hapus (Tahap {hapusAktif.tahapSaatIni}/{hapusAktif.jumlahTahap})
                        </span>
                      </div>
                    )}
                    {extendAktif && (
                      <div style={{ marginTop: 6 }}>
                        <span className="renstra-badge renstra-badge--proses">
                          Menunggu persetujuan extend (Tahap {extendAktif.tahapSaatIni}/{extendAktif.jumlahTahap})
                        </span>
                      </div>
                    )}
                    {!extendAktif && sudahDiExtend && (
                      <div style={{ marginTop: 6 }}>
                        <span className="renstra-badge renstra-badge--draf">
                          Deadline sudah di-extend
                        </span>
                      </div>
                    )}
                  </td>
                  <td><Badge status={st} /></td>
                  <td>
                    <div>{formatTanggalIndonesia(item.mulai)}</div>
                    <small className="renstra-muted">s.d. {formatTanggalIndonesia(item.rencanaSelesai)}</small>
                  </td>
                  <td>
                    <div className="pn-angka">{s ? `${s.progres}%` : '—'}</div>
                    <small className="renstra-muted">{s ? `${s.langkah} langkah` : ''}</small>
                  </td>
                  <td>
                    <div className="pn-angka">{s ? s.temuan : '—'}</div>
                    <small className="renstra-muted">{s ? `${s.terbuka} terbuka` : ''}</small>
                  </td>
                  <td>
                    <div className="pn-tim-cell">
                      <div className="pn-angka">{item.anggota.length} orang</div>
                      <button
                        type="button"
                        className="renstra-btn pn-tim-cell__btn"
                        onClick={() => setTeamModalItem(item)}
                      >
                        Lihat tim
                      </button>
                    </div>
                  </td>
                  <td>
                    {realisasiBiaya.ada ? (
                      <div className="pn-angka pn-biaya__nilai">{realisasiBiaya.teks}</div>
                    ) : (
                      <span className="renstra-badge renstra-badge--draf pn-biaya__status">{realisasiBiaya.teks}</span>
                    )}
                  </td>
                  <td>
                    <div className="renstra-actions">
                      <button type="button" className="renstra-btn" onClick={() => setDetailId(item.id)}>Detail</button>
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            className="renstra-btn"
                            disabled={busy || sudahTerealisasi || item.statusPersetujuan === STATUS_PROSES}
                            title={
                              sudahTerealisasi
                                ? 'Penugasan sudah terealisasi'
                                : item.statusPersetujuan === STATUS_PROSES
                                  ? 'Penugasan sedang menunggu persetujuan dan tidak dapat diubah'
                                  : item.statusPersetujuan === STATUS_DISETUJUI
                                    ? 'Perubahan akan diajukan ulang lewat Alur Persetujuan Penugasan'
                                    : undefined
                            }
                            onClick={() => bukaUbah(item)}
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            className="renstra-btn"
                            disabled={busy || sudahTerealisasi || item.statusPersetujuan === STATUS_DRAF || !isTerlambat || sudahDiExtend || !!extendAktif}
                            title={
                              sudahTerealisasi
                                ? 'Penugasan sudah terealisasi'
                                : sudahDiExtend
                                  ? 'Deadline penugasan ini sudah mati/di-extend; gunakan data penugasan baru hasil extend'
                                  : extendAktif
                                    ? `Pengajuan extend sedang diproses (Tahap ${extendAktif.tahapSaatIni} dari ${extendAktif.jumlahTahap})`
                                    : item.statusPersetujuan === STATUS_DRAF
                                      ? 'Tidak tersedia saat penugasan masih berstatus Draf'
                                      : !isTerlambat
                                        ? 'Hanya aktif jika penugasan berstatus Terlambat'
                                        : 'Ajukan perpanjangan batas waktu penugasan sesuai Prosedur Extend Deadline'
                            }
                            onClick={() => bukaExtend(item)}
                          >
                            {extendAktif ? 'Menunggu extend' : 'Extend deadline'}
                          </button>
                          <button
                            type="button"
                            className="renstra-btn renstra-btn--danger"
                            disabled={busy || (!adalahDraf(item) && (sudahTerealisasi || !!hapusAktif))}
                            title={
                              adalahDraf(item)
                                ? 'Hapus penugasan draf secara langsung'
                                : sudahTerealisasi
                                  ? 'Penugasan sudah terealisasi'
                                  : hapusAktif
                                    ? `Penghapusan sedang diproses (Tahap ${hapusAktif.tahapSaatIni} dari ${hapusAktif.jumlahTahap})`
                                    : 'Ajukan penghapusan melalui Alur Persetujuan Penugasan'
                            }
                            onClick={() => bukaHapus(item)}
                          >
                            {!adalahDraf(item) && hapusAktif ? 'Menunggu hapus' : 'Hapus'}
                          </button>
                        </>
                      )}
                      {!sudahTerealisasi && (
                        <button
                          type="button"
                          className="renstra-btn"
                          disabled={busy || item.statusPersetujuan !== STATUS_DISETUJUI || alasanSelesai[item.id] !== null}
                          title={alasanSelesai[item.id] === undefined ? 'Memeriksa kelengkapan langkah…' : alasanSelesai[item.id] ?? undefined}
                          onClick={() => void selesaikan(item)}
                        >
                          Selesaikan
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
            {tampil.length === 0 && (
              <tr><td colSpan={10} className="renstra-empty">{loading ? 'Memuat…' : 'Belum ada penugasan.'}</td></tr>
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
              pageSizeOptions={[5, 6, 10, 20, 50]}
              itemLabel="penugasan"
            />
          </section>
        </>
      )}

      {riwayatHapus.length > 0 && listTab === 'riwayat' && (
        <section className="renstra-table renstra-table--detail">
          <div className="pn-riwayat-head">
            <div className="pn-riwayat-head__title">
              <h2>Semua Riwayat</h2>
              <small className="renstra-muted">
                Menampilkan {riwayatTampil.length} dari {riwayatHapus.length} riwayat penugasan dihapus
              </small>
            </div>
            <div className="pn-riwayat-filters" aria-label="Filter riwayat penugasan">
              <input
                type="search"
                className="au-search"
                value={riwayatQuery}
                onChange={(e) => setRiwayatQuery(e.target.value)}
                placeholder="Cari nama, auditee, PIC, atau penghapus…"
                aria-label="Cari riwayat penugasan"
              />
              <select
                className="pn-select"
                value={riwayatJenis}
                onChange={(e) => setRiwayatJenis(e.target.value)}
                aria-label="Filter jenis riwayat"
              >
                <option value="">Semua jenis</option>
                {Object.entries(JENIS_PENUGASAN).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              <select
                className="pn-select"
                value={riwayatStatusSebelum}
                onChange={(e) => setRiwayatStatusSebelum(e.target.value)}
                aria-label="Filter status terakhir riwayat"
              >
                <option value="">Semua status terakhir</option>
                {Object.entries(STATUS_PERSETUJUAN).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              {riwayatTahunOptions.length > 0 && (
                <select
                  className="pn-select"
                  value={riwayatTahun}
                  onChange={(e) => setRiwayatTahun(e.target.value)}
                  aria-label="Filter tahun dihapus"
                >
                  <option value="">Semua tahun hapus</option>
                  {riwayatTahunOptions.map((tahun) => (
                    <option key={tahun} value={tahun}>Tahun {tahun}</option>
                  ))}
                </select>
              )}
              {riwayatPenghapusOptions.length > 1 && (
                <select
                  className="pn-select"
                  value={riwayatPenghapus}
                  onChange={(e) => setRiwayatPenghapus(e.target.value)}
                  aria-label="Filter penghapus"
                >
                  <option value="">Semua penghapus</option>
                  {riwayatPenghapusOptions.map((nama) => (
                    <option key={nama} value={nama}>{nama}</option>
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
                    setRiwayatStatusSebelum('')
                    setRiwayatTahun('')
                    setRiwayatPenghapus('')
                  }}
                >
                  Reset filter
                </button>
              )}
            </div>
          </div>
          <div className="spi-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Penugasan</th><th>Rincian sebelum dihapus</th><th>Status</th><th>Waktu dihapus</th><th>Dihapus oleh</th>
                {canEdit && <th>Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {pagedRiwayat.items.map((item) => {
                const jenisLabel = JENIS_PENUGASAN[item.jenis as keyof typeof JENIS_PENUGASAN] ?? '—'
                const statusSebelum = STATUS_PERSETUJUAN[item.statusPersetujuan as keyof typeof STATUS_PERSETUJUAN] ?? '—'
                const itemRenstraTerkunci = item.itemRenstraId ? renstraItemById.get(item.itemRenstraId) ?? null : null
                const tahunRenstraTerkunci = itemRenstraTerkunci ? renstraTahunById.get(itemRenstraTerkunci.renstraId) : undefined
                return (
                  <tr key={item.id}>
                    <td>
                      <div className="pn-nama">{item.nama}</div>
                      <small className="renstra-muted">
                        {jenisLabel} · Auditee: {item.auditee || '—'}
                        {item.picAuditee ? ` · PIC: ${item.picAuditee}` : ''}
                      </small>
                    </td>
                    <td className="renstra-muted">
                      <div>Periode: {formatTanggalIndonesia(item.mulai)} – {formatTanggalIndonesia(item.rencanaSelesai)}</div>
                      <small>
                        Status terakhir: {statusSebelum}
                        {item.biaya !== null ? ` · Realisasi biaya: Rp ${item.biaya.toLocaleString('id-ID')}` : ''}
                      </small>
                      {item.itemRenstraId && (
                        <div>
                          <small>
                            Mengunci PKAIT:{' '}
                            <strong>
                              {itemRenstraTerkunci
                                ? `${itemRenstraTerkunci.judul}${tahunRenstraTerkunci ? ` (${tahunRenstraTerkunci})` : ''}`
                                : 'Item PKAIT terkait'}
                            </strong>
                          </small>
                        </div>
                      )}
                    </td>
                    <td><span className="renstra-badge renstra-badge--tolak">Dihapus</span></td>
                    <td>{item.tanggalDihapus ? formatWaktuIndonesia(item.tanggalDihapus) : '—'}</td>
                    <td>{item.namaPenghapus || 'Tidak tercatat'}</td>
                    {canEdit && (
                      <td>
                        {item.statusPersetujuan === STATUS_DRAF || item.itemRenstraId ? (
                          <button
                            type="button"
                            className="renstra-btn renstra-btn--danger"
                            disabled={busy}
                            onClick={() => void hapusPermanenRiwayat(item)}
                          >
                            Hapus permanen
                          </button>
                        ) : '—'}
                      </td>
                    )}
                  </tr>
                )
              })}
              {riwayatTampil.length === 0 && (
                <tr>
                  <td colSpan={canEdit ? 6 : 5} className="renstra-empty">
                    Tidak ada riwayat penugasan yang sesuai dengan filter.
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
            pageSizeOptions={[5, 6, 10, 20, 50]}
            itemLabel="riwayat penugasan"
          />
        </section>
      )}

      {formModal}
      {deleteModal}
      {draftDeleteModal}
      {teamModalItem && (
        <div
          className="overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Tim penugasan ${teamModalItem.nama}`}
          onClick={(event) => {
            if (event.target === event.currentTarget) setTeamModalItem(null)
          }}
        >
          <div className="modal au-modal pn-tim-modal">
            <div className="au-modal__head">
              <h2>Tim penugasan</h2>
              <button type="button" className="renstra-btn renstra-btn--lg" onClick={() => setTeamModalItem(null)}>Tutup</button>
            </div>
            <div className="au-field au-field--full">
              <strong>{teamModalItem.nama}</strong>
              <span className="renstra-muted">
                Auditee: {teamModalItem.auditee || '—'} · {teamModalItem.anggota.length} orang
              </span>
            </div>
            <div className="pn-tim-modal__body">
              {teamModalItem.anggota.length > 0 ? (
                <ul className="pn-tim-list">
                  {teamModalItem.anggota.map((anggota, index) => (
                    <li
                      key={anggota.id || `${anggota.pegawaiId}-${anggota.peranTimId}-${index}`}
                      className="pn-tim-list__item"
                    >
                      <div className="pn-tim-list__identity">
                        <span className="pn-tim-list__num">{index + 1}</span>
                        <span className="pn-tim-list__name">{anggota.nama || '—'}</span>
                      </div>
                      <span className="pn-chip pn-tim-list__role">{anggota.peranTim || 'Tanpa peran'}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="pn-tim-list__empty">Belum ada anggota tim pada penugasan ini.</div>
              )}
            </div>
          </div>
        </div>
      )}
      {extendForm && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Ajukan extend deadline penugasan">
          <div className="modal au-modal">
            <div className="au-modal__head">
              <h2>Ajukan extend deadline</h2>
              <button type="button" className="renstra-btn renstra-btn--lg" onClick={() => setExtendForm(null)} disabled={busy}>Tutup</button>
            </div>
            <div className="au-field--full renstra-form" role="note">
              <span>
                <strong>Extend deadline mengikuti prosedur persetujuan:</strong> Pengajuan untuk{' '}
                <strong>{extendForm.item.nama}</strong> akan melalui Prosedur Extend Deadline (
                {flowExtendModal.length > 0
                  ? ['Pengaju', ...flowExtendModal.map((s) => s.peranPenyetuju), 'Extend disetujui'].join(' → ')
                  : 'Alur belum diatur'}
                ). Setelah seluruh tahap menyetujui, penugasan baru dengan seluruh isi penugasan lama menggunakan deadline
                baru akan ditambahkan otomatis, dan tombol Extend deadline pada penugasan lama ini akan dinonaktifkan.
              </span>
              {!bolehAjukanExtend && (
                <span className="au-error" role="alert">
                  Peran Anda dilarang mengajukan Extend Deadline di halaman Alur Persetujuan.
                </span>
              )}
              {flowExtendModal.length === 0 && (
                <span className="au-error" role="alert">
                  Alur persetujuan Extend Deadline belum diatur di halaman Alur Persetujuan.
                </span>
              )}
            </div>
            <div className="au-field au-field--full">
              <strong>{extendForm.item.nama}</strong>
              <span className="renstra-muted">
                Deadline saat ini: {formatTanggalIndonesia(extendForm.item.rencanaSelesai)}
              </span>
            </div>
            <label className="au-field au-field--full">
              Tanggal deadline baru
              <input
                type="date"
                min={hariIni}
                value={extendForm.tanggal}
                disabled={busy}
                onChange={(e) => {
                  setExtendError(null)
                  setExtendForm({ ...extendForm, tanggal: e.target.value })
                }}
              />
            </label>
            <label className="au-field au-field--full pp-check">
              <input
                type="checkbox"
                checked={extendForm.ikutLangkah}
                disabled={busy}
                onChange={(e) => setExtendForm({ ...extendForm, ikutLangkah: e.target.checked })}
              />
              <span>Sesuaikan juga rencana selesai langkah yang sedang terlambat</span>
            </label>
            <label className="au-field au-field--full">
              Alasan extend deadline
              <textarea
                rows={3}
                value={extendForm.alasan}
                disabled={busy}
                placeholder="Jelaskan alasan perpanjangan deadline untuk ditinjau penyetuju…"
                onChange={(e) => {
                  setExtendError(null)
                  setExtendForm({ ...extendForm, alasan: e.target.value })
                }}
              />
            </label>
            {extendError && <span className="au-error au-field--full" role="alert">{extendError}</span>}
            <div className="au-modal__actions">
              <button type="button" className="renstra-btn renstra-btn--lg" onClick={() => setExtendForm(null)} disabled={busy}>Batal</button>
              <button
                type="button"
                className="renstra-new"
                onClick={() => void simpanExtend()}
                disabled={busy || !bolehAjukanExtend || flowExtendModal.length === 0}
              >
                {busy ? 'Mengajukan…' : 'Ajukan extend deadline'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
