import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  adalahTahapKetuaTim,
  formatTanggalIndonesia,
  hariIniJakarta,
  potongTanggal,
  susunMenungguKeputusan,
  wewenangTahapPersetujuan,
} from '../../application/spi/berandaCalculator'
import {
  NAMA_JENIS_DOKUMEN,
  type BerandaData,
  type LogPersetujuanBeranda,
  type PenugasanBeranda,
  type PersetujuanBeranda,
  type TahapPersetujuanBeranda,
} from '../../application/spi/berandaTypes'
import { SPI_NAMA_TAHAP_KETUA_TIM, type LangkahDetail, type SpiRole, type TemuanRecord } from '../../application/spi/spiTypes'
import { detectDocumentKind, type DocumentSource } from '../../application/documents/DocumentService'
import { WordViewer } from '../components/WordViewer'
import { ExcelViewer } from '../components/ExcelViewer'
import { PersetujuanPreviewModal } from '../components/PersetujuanPreviewModal'
import { paginateItems } from '../components/pagination'
import { TablePagination } from '../components/TablePagination'
import {
  AWALAN_BUKTI_BIAYA,
  JENIS_OUTPUT_LANGKAH,
  JENIS_PENUGASAN,
  JENIS_RENSTRA,
  JENIS_TINDAK_LANJUT,
  JENIS_UNIVERSE,
  PREFIKS_BIAYA,
  adalahExtendDeadline,
  adalahExtendLangkah,
  adalahExtendPenugasan,
  adalahHapusPenugasan,
  langkahIdDariPersetujuan,
  muatDetailPengajuanPreview,
  namaTampilPersetujuan,
  type DetailPengajuanPreview,
} from '../../application/spi/persetujuanPreview'
import { parseCatatanExtend } from '../../application/spi/penugasanExtend'
import { namaDariIsi } from '../../application/spi/berkasFormat'
import { bersihkanTampilanCatatan, parseRingkasanPerubahan } from '../../application/spi/perubahanTracker'
import { formatWaktuIndonesia } from '../../application/spi/RiwayatKonfigurasiService'
import { currentUserName } from '../../infrastructure/auth/powerAppsUserContext'
import { berandaService, spiApprovalService, spiDataService } from '../../infrastructure/container'
import './RenstraTahunanPage.css'
import './PersetujuanPage.css'

interface PersetujuanPageProps {
  peran: SpiRole | null
  roles: SpiRole[]
  bisaUbahPersetujuan: boolean
  pegawaiId?: string | null
  employeeName?: string
  /** Langsung membuka modal detail persetujuan ini (mis. dari Beranda). */
  awalPersetujuanId?: string | null
}

type Tab = 'menunggu' | 'peran' | 'semua'

const STATUS_MENUNGGU = 10
const STATUS_DISETUJUI = 20
const STATUS_DITOLAK = 30
const STATUS_DIHAPUS = 50
const KEPUTUSAN_DIAJUKAN = 10
const KEPUTUSAN_DISETUJUI = 20

const STATUS_LABEL: Record<number, { label: string; cls: string }> = {
  10: { label: 'Menunggu', cls: 'ps-status--menunggu' },
  20: { label: 'Disetujui', cls: 'ps-status--ok' },
  30: { label: 'Ditolak', cls: 'ps-status--tolak' },
  50: { label: 'Dihapus', cls: 'ps-status--tolak' },
}

function errorMessage(err: unknown): string {
  return err instanceof Error && err.message ? err.message : String(err)
}

interface Baris {
  persetujuan: PersetujuanBeranda
  penugasan?: PenugasanBeranda
  ketuaTimNama: string[]
  subjudul: string
  jenis: string
  pengaju: string
  tahapLabel: string
  log: LogPersetujuanBeranda[]
  tahap: { id: string; urutan: number; nama: string; adalahKetuaTim: boolean; selesai: boolean; aktif: boolean }[]
  tahapData: TahapPersetujuanBeranda[]
}

export default function PersetujuanPage({
  peran,
  roles,
  bisaUbahPersetujuan,
  pegawaiId,
  employeeName,
  awalPersetujuanId = null,
}: PersetujuanPageProps) {
  const [data, setData] = useState<BerandaData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('semua')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(7)
  const [lihatId, setLihatId] = useState<string | null>(awalPersetujuanId)
  const [catatan, setCatatan] = useState('')
  const [memutuskan, setMemutuskan] = useState(false)
  const [galatKeputusan, setGalatKeputusan] = useState<string | null>(null)
  const [dokumenLangkah, setDokumenLangkah] = useState<LangkahDetail[] | null>(null)
  const [dokumenTemuan, setDokumenTemuan] = useState<TemuanRecord | null>(null)
  const [dokumenBiaya, setDokumenBiaya] = useState<{ penugasanId: string; biaya: number | null; nama: string } | null>(null)
  const [dokumenBusy, setDokumenBusy] = useState(false)
  const [dokumenError, setDokumenError] = useState<string | null>(null)
  const [pratinjau, setPratinjau] = useState<{ nama: string; source?: DocumentSource; pdfUrl?: string } | null>(null)
  const [previewBaris, setPreviewBaris] = useState<Baris | null>(null)
  const [previewDetail, setPreviewDetail] = useState<DetailPengajuanPreview | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const previewSeqRef = useRef(0)
  const hariIni = useMemo(() => hariIniJakarta(), [])

  const muat = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await berandaService.load())
    } catch (err) {
      setError(`Gagal memuat Persetujuan: ${errorMessage(err)}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void muat()
  }, [muat])

  const baris = useMemo<Baris[]>(() => {
    if (!data) return []
    const namaPeran = new Map(roles.map((role) => [role.id, role.nama]))
    const penugasanById = new Map(data.penugasan.map((item) => [item.id, item]))
    return [...data.persetujuan]
      .sort((a, b) => potongTanggal(a.tanggalDiajukan).localeCompare(potongTanggal(b.tanggalDiajukan)))
      .map((persetujuan) => {
        const log = data.log
          .filter((entri) => entri.persetujuanId === persetujuan.id)
          .sort((a, b) => (potongTanggal(a.waktuAsli) || potongTanggal(a.tanggal)).localeCompare(
            potongTanggal(b.waktuAsli) || potongTanggal(b.tanggal),
          ) || a.id.localeCompare(b.id))
        const daftarTahap = data.tahap
          .filter((tahap) => tahap.persetujuanId === persetujuan.id)
          .sort((a, b) => a.urutan - b.urutan)
        const disetujui = log.filter((entri) => entri.keputusan === KEPUTUSAN_DISETUJUI).length
        const urutanAktif = persetujuan.status === STATUS_MENUNGGU ? disetujui + 1 : 0
        const tahap = daftarTahap.map((item) => {
          const isKetuaTim = adalahTahapKetuaTim(item)
          return {
            id: item.id,
            urutan: item.urutan,
            nama: isKetuaTim ? SPI_NAMA_TAHAP_KETUA_TIM : (namaPeran.get(item.peranId) ?? item.namaTahap ?? '—'),
            adalahKetuaTim: isKetuaTim,
            selesai: persetujuan.status === STATUS_DISETUJUI || item.urutan <= disetujui,
            aktif: item.urutan === urutanAktif,
          }
        })
        const aktif = tahap.find((item) => item.aktif)
        let tahapLabel = '—'
        if (persetujuan.status === STATUS_DISETUJUI) tahapLabel = 'Selesai'
        else if (persetujuan.status === STATUS_DITOLAK) tahapLabel = 'Ditolak'
        else if (persetujuan.status === STATUS_DIHAPUS) tahapLabel = 'Dihapus'
        else if (aktif) {
          tahapLabel = `Tahap ${aktif.urutan} dari ${tahap.length}: ${aktif.nama}`
        }
        const diajukan = log.find((entri) => entri.keputusan === KEPUTUSAN_DIAJUKAN)
        const penugasanObj = persetujuan.penugasanId ? penugasanById.get(persetujuan.penugasanId) : undefined
        return {
          persetujuan,
          penugasan: penugasanObj,
          ketuaTimNama: penugasanObj?.ketuaTimNama ?? [],
          subjudul: penugasanObj?.nama ?? '',
          jenis: adalahHapusPenugasan(persetujuan)
            ? 'Hapus Penugasan'
            : adalahExtendPenugasan(persetujuan)
              ? 'Extend Deadline'
              : adalahExtendLangkah(persetujuan)
                ? 'Extend Deadline Langkah'
                : (NAMA_JENIS_DOKUMEN[persetujuan.jenisDokumen] ?? '—'),
          pengaju: diajukan?.pembuat ?? '',
          tahapLabel,
          log,
          tahap,
          tahapData: daftarTahap,
        }
      })
  }, [data, roles])

  const idMenunggu = useMemo(() => {
    if (!data) return new Set<string>()
    const items = susunMenungguKeputusan(
      { ...data, roles },
      { hariIni, peran, bisaUbahPersetujuan, pegawaiId, employeeName },
    )
    return new Set(items.map((item) => item.persetujuanId).filter((id): id is string => !!id))
  }, [data, roles, hariIni, peran, bisaUbahPersetujuan, pegawaiId, employeeName])

  const diajukanPeran = useMemo(
    () => baris.filter((item) => !!peran && item.pengaju === peran.nama),
    [baris, peran],
  )
  const menunggu = useMemo(() => baris.filter((item) => idMenunggu.has(item.persetujuan.id)), [baris, idMenunggu])

  const tampil = tab === 'menunggu' ? menunggu : tab === 'peran' ? diajukanPeran : baris
  const pagedTampil = paginateItems(tampil, page, pageSize)
  const lihat = baris.find((item) => item.persetujuan.id === lihatId) ?? null

  /**
   * Tahap aktif yang boleh diputuskan pengguna ini; berlaku untuk Renstra, Audit Universe,
   * Penugasan, Realisasi biaya, dan Output langkah (termasuk Ketua Tim penugasan terkait).
   */
  const tahapUntukSaya = useMemo(() => {
    if (!lihat || !bisaUbahPersetujuan) return null
    const jenis = lihat.persetujuan.jenisDokumen
    const biaya = lihat.persetujuan.judul.startsWith(PREFIKS_BIAYA)
    const jenisDidukung = biaya || jenis === JENIS_RENSTRA || jenis === JENIS_UNIVERSE || jenis === JENIS_PENUGASAN ||
      (jenis === JENIS_OUTPUT_LANGKAH && !!langkahIdDariPersetujuan(lihat.persetujuan)) ||
      (jenis === JENIS_TINDAK_LANJUT && !!lihat.persetujuan.temuanId)
    if (!jenisDidukung || lihat.persetujuan.status !== STATUS_MENUNGGU) return null
    const aktif = lihat.tahap.find((item) => item.aktif)
    const tahapData = aktif ? lihat.tahapData.find((item) => item.id === aktif.id) : undefined
    if (!aktif || !tahapData) return null
    const wewenang = wewenangTahapPersetujuan({
      tahap: tahapData,
      peran,
      penugasan: lihat.penugasan,
      pegawaiId,
      employeeName,
    })
    return wewenang.boleh
      ? {
          ...aktif,
          lewatPeran: wewenang.lewatPeran,
          lewatKetuaTim: wewenang.lewatKetuaTim,
        }
      : null
  }, [lihat, peran, bisaUbahPersetujuan, pegawaiId, employeeName])

  /** Alasan tombol Setujui/Tolak tidak tampil untuk pengajuan yang sedang dibuka. */
  const alasanTanpaKeputusan = useMemo(() => {
    if (!lihat || tahapUntukSaya || lihat.persetujuan.status !== STATUS_MENUNGGU) return null
    if (!peran) return 'Peran Anda belum terbaca.'
    if (!bisaUbahPersetujuan) return 'Peran Anda hanya boleh melihat halaman Persetujuan (tidak punya akses ubah).'
    const aktif = lihat.tahap.find((item) => item.aktif)
    if (!aktif) return 'Tidak ada tahap aktif pada pengajuan ini.'
    if (aktif.adalahKetuaTim) {
      return lihat.ketuaTimNama.length > 0
        ? `Tahap aktif menunggu Ketua Tim aktif penugasan ini (${lihat.ketuaTimNama.join(', ')}); Anda bukan Ketua Tim pada penugasan ini.`
        : 'Tahap aktif menunggu Ketua Tim penugasan ini, tetapi belum ada Ketua Tim ditetapkan pada tim penugasan.'
    }
    return `Tahap aktif menunggu peran ${aktif.nama}; peran Anda (${peran.nama}) bukan penyetuju tahap ini.`
  }, [lihat, tahapUntukSaya, peran, bisaUbahPersetujuan])

  const ubahPratinjau = (next: { nama: string; source?: DocumentSource; pdfUrl?: string } | null) => {
    setPratinjau((lama) => {
      if (lama?.pdfUrl && lama.pdfUrl !== next?.pdfUrl) URL.revokeObjectURL(lama.pdfUrl)
      return next
    })
  }

  const tutupLihat = () => {
    setLihatId(null)
    setDokumenLangkah(null)
    setDokumenTemuan(null)
    setDokumenBiaya(null)
    setDokumenError(null)
    ubahPratinjau(null)
  }

  const tutupPreview = useCallback(() => {
    previewSeqRef.current += 1
    setPreviewBaris(null)
    setPreviewDetail(null)
    setPreviewLoading(false)
    setPreviewError(null)
    setDokumenError(null)
  }, [])

  const bukaPreview = useCallback(async (item: Baris) => {
    const seq = previewSeqRef.current + 1
    previewSeqRef.current = seq
    setPreviewBaris(item)
    setPreviewDetail(null)
    setPreviewError(null)
    setDokumenError(null)
    setPreviewLoading(true)
    try {
      const hasil = await muatDetailPengajuanPreview(
        item.persetujuan,
        item.log,
        spiDataService,
        data ? { semuaPersetujuan: data.persetujuan, semuaLog: data.log } : undefined,
      )
      if (previewSeqRef.current !== seq) return
      setPreviewDetail(hasil)
    } catch (err) {
      if (previewSeqRef.current !== seq) return
      setPreviewError(`Gagal memuat preview pengajuan: ${errorMessage(err)}`)
    } finally {
      if (previewSeqRef.current === seq) setPreviewLoading(false)
    }
  }, [data])

  /** Langkah dalam satu pengajuan: langkah itu sendiri, atau seluruh kelompok dalam fase yang sama. */
  const muatLangkahPengajuan = async (penugasanId: string, langkahId: string): Promise<LangkahDetail[]> => {
    const detail = await spiDataService.loadPenugasanDetail(penugasanId)
    const utama = detail.langkah.find((item) => item.id === langkahId)
    if (!utama) throw new Error('Langkah tidak ditemukan.')
    const kelompok = utama.kelompokPersetujuan && utama.kelompokPersetujuan !== '-' ? utama.kelompokPersetujuan : ''
    const anggota = kelompok
      ? detail.langkah.filter((item) => item.perluPersetujuan && item.fase === utama.fase && item.kelompokPersetujuan === utama.kelompokPersetujuan)
      : [utama]
    return anggota.sort((a, b) => a.urutanLangkah - b.urutanLangkah)
  }

  /** Muat output langkah yang diajukan (beserta langkah lain dalam kelompok pengajuan yang sama). */
  const bukaDokumen = async () => {
    if (!lihat?.persetujuan.penugasanId) return
    const langkahId = langkahIdDariPersetujuan(lihat.persetujuan)
    if (!langkahId) return
    setDokumenBusy(true)
    setDokumenError(null)
    try {
      setDokumenLangkah(await muatLangkahPengajuan(lihat.persetujuan.penugasanId, langkahId))
    } catch (err) {
      setDokumenError(`Gagal memuat dokumen: ${errorMessage(err)}`)
    } finally {
      setDokumenBusy(false)
    }
  }

  /** Muat daftar tindak lanjut dan berkas Word milik temuan yang diajukan. */
  const bukaDokumenTemuan = async () => {
    const temuanId = lihat?.persetujuan.temuanId
    if (!temuanId) return
    setDokumenBusy(true)
    setDokumenError(null)
    try {
      const temuan = (await spiDataService.listTemuan()).find((item) => item.id === temuanId)
      if (!temuan) throw new Error('Data temuan tidak ditemukan.')
      setDokumenTemuan(temuan)
    } catch (err) {
      setDokumenError(`Gagal memuat dokumen tindak lanjut: ${errorMessage(err)}`)
    } finally {
      setDokumenBusy(false)
    }
  }

  /** Muat nilai dan nama bukti realisasi biaya dari penugasan pengajuan. */
  const bukaDokumenBiaya = async () => {
    const penugasanId = lihat?.persetujuan.penugasanId
    if (!penugasanId) return
    setDokumenBusy(true)
    setDokumenError(null)
    try {
      let rekam = (await spiDataService.listPenugasan()).find((item) => item.id === penugasanId)
      if (!rekam) {
        rekam = (await spiDataService.listRiwayatPenugasan()).find((item) => item.id === penugasanId)
      }
      if (!rekam) throw new Error('Penugasan tidak ditemukan.')
      // Nama berkas tidak tersimpan di data penugasan; deteksi berkas dengan mengunduhnya.
      let nama = ''
      try {
        const isi = await spiDataService.downloadBuktiRealisasiBiaya(penugasanId)
        if (isi.length > 0) nama = namaDariIsi(isi, rekam.buktiRealisasiBiayaNama)
      } catch {
        nama = ''
      }
      setDokumenBiaya({ penugasanId, biaya: rekam.biaya, nama })
    } catch (err) {
      setDokumenError(`Gagal memuat dokumen: ${errorMessage(err)}`)
    } finally {
      setDokumenBusy(false)
    }
  }

  const bacaBerkas = async (berkas: { id: string; nama: string }): Promise<Uint8Array> => {
    setDokumenError(null)
    try {
      if (berkas.id.startsWith(AWALAN_BUKTI_BIAYA)) {
        return await spiDataService.downloadBuktiRealisasiBiaya(berkas.id.slice(AWALAN_BUKTI_BIAYA.length))
      }
      return await spiDataService.downloadLampiran(berkas.id)
    } catch (err) {
      setDokumenError(`Gagal membuka ${berkas.nama}: ${errorMessage(err)}`)
      throw err
    }
  }

  const unduhBerkas = async (berkas: { id: string; nama: string }) => {
    setDokumenBusy(true)
    try {
      const bytes = await bacaBerkas(berkas)
      const copy = new Uint8Array(bytes.length)
      copy.set(bytes)
      const url = URL.createObjectURL(new Blob([copy.buffer], { type: 'application/octet-stream' }))
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = berkas.nama
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
    } catch {
      /* galat sudah ditampilkan */
    } finally {
      setDokumenBusy(false)
    }
  }

  const lihatBerkas = async (berkas: { id: string; nama: string }) => {
    setDokumenBusy(true)
    try {
      const bytes = await bacaBerkas(berkas)
      const data = new Uint8Array(bytes.length)
      data.set(bytes)
      if (/\.pdf$/i.test(berkas.nama)) {
        ubahPratinjau({ nama: berkas.nama, pdfUrl: URL.createObjectURL(new Blob([data.buffer], { type: 'application/pdf' })) })
        return
      }
      const kind = detectDocumentKind(berkas.nama)
      if (!kind) throw new Error('Pratinjau hanya tersedia untuk berkas Word (.docx), Excel (.xlsx), dan PDF; gunakan Unduh.')
      ubahPratinjau({
        nama: berkas.nama,
        source: { fileName: berkas.nama, kind, data: data.buffer, size: data.length },
      })
    } catch (err) {
      setDokumenError(`Gagal menampilkan ${berkas.nama}: ${errorMessage(err)}`)
    } finally {
      setDokumenBusy(false)
    }
  }

  const putuskan = async (keputusan: 20 | 30) => {
    if (!lihat || !tahapUntukSaya) return
    if (keputusan === 30 && !catatan.trim()) {
      setGalatKeputusan('Isi catatan alasan penolakan.')
      return
    }
    setMemutuskan(true)
    setGalatKeputusan(null)
    try {
      const adalahHapus = adalahHapusPenugasan(lihat.persetujuan)
      const adalahExtend = adalahExtendDeadline(lihat.persetujuan)
      const langkahId = langkahIdDariPersetujuan(lihat.persetujuan)
      let idLangkahPengajuan: string[] = []
      if (lihat.persetujuan.jenisDokumen === JENIS_OUTPUT_LANGKAH && langkahId && lihat.persetujuan.penugasanId) {
        idLangkahPengajuan = (await muatLangkahPengajuan(lihat.persetujuan.penugasanId, langkahId)).map((item) => item.id)
      }
      await spiDataService.putuskanPersetujuan({
        persetujuanId: lihat.persetujuan.id,
        dokumen:
          lihat.persetujuan.jenisDokumen === JENIS_OUTPUT_LANGKAH && langkahId
            ? { jenis: 'langkah', id: langkahId, ids: idLangkahPengajuan }
            : lihat.persetujuan.judul.startsWith(PREFIKS_BIAYA) || adalahHapus || adalahExtend
            ? null // realisasi biaya, pengajuan hapus, & extend deadline tidak mengubah status persetujuan penugasan
            : lihat.persetujuan.jenisDokumen === JENIS_TINDAK_LANJUT && lihat.persetujuan.temuanId
              ? { jenis: 'temuan', id: lihat.persetujuan.temuanId }
              : lihat.persetujuan.jenisDokumen === JENIS_RENSTRA && lihat.persetujuan.renstraId
            ? { jenis: 'renstra', id: lihat.persetujuan.renstraId }
            : lihat.persetujuan.jenisDokumen === JENIS_UNIVERSE && lihat.persetujuan.universeVersiId
              ? { jenis: 'universe', id: lihat.persetujuan.universeVersiId }
              : lihat.persetujuan.jenisDokumen === JENIS_PENUGASAN && lihat.persetujuan.penugasanId
                ? { jenis: 'penugasan', id: lihat.persetujuan.penugasanId }
                : null,
        keputusan,
        tahap: tahapUntukSaya.urutan,
        jumlahTahap: lihat.tahap.length,
        catatan: catatan.trim(),
        tanggal: hariIni,
        pembuat: !tahapUntukSaya.lewatPeran && tahapUntukSaya.lewatKetuaTim
          ? (employeeName?.trim() ? `${employeeName.trim()} (Ketua Tim)` : SPI_NAMA_TAHAP_KETUA_TIM)
          : tahapUntukSaya.adalahKetuaTim
            ? (peran?.nama || SPI_NAMA_TAHAP_KETUA_TIM)
            : tahapUntukSaya.nama,
      })
      setCatatan('')

      let galatPasca: string | null = null
      const tahapAkhirDisetujui = keputusan === 20 && tahapUntukSaya.urutan >= lihat.tahap.length

      // Pengajuan hapus penugasan yang disetujui pada tahap akhir: arsipkan/hapus penugasan terkait.
      if (tahapAkhirDisetujui && adalahHapus && lihat.persetujuan.penugasanId) {
        try {
          const pemohon = lihat.pengaju.trim()
          const penyetuju = currentUserName()?.trim() || tahapUntukSaya.nama
          const namaPenghapus = pemohon ? `${pemohon} (disetujui ${penyetuju})` : penyetuju
          await spiDataService.deletePenugasan(lihat.persetujuan.penugasanId, namaPenghapus)
        } catch (err) {
          galatPasca = `Persetujuan penghapusan tersimpan, tetapi penugasan gagal dipindahkan ke Semua Riwayat: ${errorMessage(err)}`
        }
      }

      // Pengajuan extend deadline yang disetujui pada tahap akhir: terapkan extend penugasan (buat salinan baru) atau extend langkah.
      if (tahapAkhirDisetujui && adalahExtend && lihat.persetujuan.penugasanId) {
        try {
          const catatanAwal = lihat.log.find((entri) => entri.keputusan === KEPUTUSAN_DIAJUKAN)?.catatan
          const meta = parseCatatanExtend(catatanAwal)
          if (!meta) {
            galatPasca = 'Persetujuan extend deadline tersimpan, tetapi rincian tanggal deadline baru tidak ditemukan pada catatan pengajuan.'
          } else if (meta.mode === 'penugasan') {
            const hasil = await spiDataService.extendPenugasanDeadline(
              lihat.persetujuan.penugasanId,
              meta.tanggalBaru,
              meta.ikutLangkah,
              hariIni,
            )
            try {
              const rekamBaru = (await spiDataService.listPenugasan()).find((item) => item.id === hasil.newPenugasanId)
              if (rekamBaru && rekamBaru.statusPersetujuan === 30) {
                await spiApprovalService.loadAll()
                await spiApprovalService.bekukanAlurPenugasan(hasil.newPenugasanId, rekamBaru.jenis)
              }
            } catch {
              /* gagal membekukan salinan alur pada penugasan baru tidak membatalkan hasil extend */
            }
          } else {
            const targetLangkahId = meta.langkahId || lihat.persetujuan.langkahId || ''
            if (!targetLangkahId) {
              galatPasca = 'Persetujuan extend deadline langkah tersimpan, tetapi ID langkah tidak ditemukan.'
            } else {
              await spiDataService.extendLangkahDeadline(
                targetLangkahId,
                lihat.persetujuan.penugasanId,
                meta.tanggalBaru,
                meta.rencanaPenugasanSaatIni || lihat.penugasan?.rencanaSelesai || '',
              )
            }
          }
        } catch (err) {
          galatPasca = `Persetujuan extend deadline tersimpan, tetapi penerapan deadline baru gagal dijalankan: ${errorMessage(err)}`
        }
      }

      // Penugasan yang baru disetujui: bekukan alur Output langkah yang berlaku saat ini.
      const penugasanDisetujui = tahapAkhirDisetujui && lihat.persetujuan.jenisDokumen === JENIS_PENUGASAN
        && !lihat.persetujuan.judul.startsWith(PREFIKS_BIAYA)
        && !adalahHapus
        && !adalahExtend
        && !!lihat.persetujuan.penugasanId
      if (penugasanDisetujui && lihat.persetujuan.penugasanId) {
        try {
          const penugasanId = lihat.persetujuan.penugasanId
          const rekam = (await spiDataService.listPenugasan()).find((item) => item.id === penugasanId)
          await spiApprovalService.loadAll()
          if (rekam) await spiApprovalService.bekukanAlurPenugasan(penugasanId, rekam.jenis)
        } catch (err) {
          galatPasca = `Penugasan disetujui, tetapi alur persetujuan belum tersimpan sebagai salinan: ${errorMessage(err)}`
        }
      }
      tutupLihat()
      await muat()
      if (galatPasca) setError(galatPasca)
    } catch (err) {
      setGalatKeputusan(`Gagal menyimpan keputusan: ${errorMessage(err)}`)
    } finally {
      setMemutuskan(false)
    }
  }

  const tabs: { key: Tab; label: string; jumlah: number }[] = [
    { key: 'menunggu', label: 'Menunggu keputusan saya', jumlah: menunggu.length },
    { key: 'peran', label: 'Diajukan peran saya', jumlah: diajukanPeran.length },
    { key: 'semua', label: 'Semua riwayat', jumlah: baris.length },
  ]

  return (
    <div className="renstra-page">
      <header className="renstra-head">
        <h1>Persetujuan</h1>
        <p>Dokumen yang menunggu keputusan Anda serta riwayat seluruh persetujuan.</p>
      </header>

      {error && (
        <div className="renstra-alert" role="alert">
          {error} <button type="button" className="renstra-btn" onClick={() => void muat()}>Coba lagi</button>
        </div>
      )}

      <div className="ps-tabs" role="tablist">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            className={`ps-tab${tab === item.key ? ' is-active' : ''}`}
            onClick={() => { setTab(item.key); setPage(1) }}
          >
            {item.label} <span className="ps-tab__count">{item.jumlah}</span>
          </button>
        ))}
      </div>

      <section className="renstra-table renstra-table--detail">
        <div className="spi-table-scroll spi-table-scroll--tall">
        <table>
          <thead>
            <tr><th>Dokumen</th><th>Jenis</th><th>Diajukan</th><th>Tahap</th><th>Status</th><th>Aksi</th></tr>
          </thead>
          <tbody>
            {pagedTampil.items.map((item) => {
              const status = STATUS_LABEL[item.persetujuan.status] ?? { label: '—', cls: '' }
              const logTerakhir = item.log[item.log.length - 1]
              return (
                <tr key={item.persetujuan.id}>
                  <td>
                    <div className="renstra-plan">{namaTampilPersetujuan(item.persetujuan.judul)}</div>
                    {item.subjudul && <small className="renstra-muted">{item.subjudul}</small>}
                  </td>
                  <td>{item.jenis}</td>
                  <td>
                    <div>{formatTanggalIndonesia(item.persetujuan.tanggalDiajukan)}</div>
                    {item.pengaju && <small className="renstra-muted">{item.pengaju}</small>}
                  </td>
                  <td className="renstra-muted">
                    {item.persetujuan.status === STATUS_DIHAPUS ? (
                      <>
                        <div>{item.persetujuan.tanggalDihapus ? formatWaktuIndonesia(item.persetujuan.tanggalDihapus) : '—'}</div>
                        <small>Dihapus oleh: {item.persetujuan.namaPenghapus || 'Tidak tercatat'}</small>
                      </>
                    ) : (
                      <>
                        <div>{item.tahapLabel}</div>
                        {logTerakhir && (
                          <small className="ps-row-meta">
                            Terakhir: {logTerakhir.keputusanLabel} oleh {logTerakhir.pembuat || 'Sistem'} ({formatWaktuIndonesia(logTerakhir.createdOn || logTerakhir.waktuAsli || logTerakhir.tanggal)})
                          </small>
                        )}
                        {logTerakhir?.catatan?.trim() && (
                          <small className="ps-row-note">
                            Catatan: &ldquo;{bersihkanTampilanCatatan(logTerakhir.catatan).split('\n')[0]}&rdquo;
                          </small>
                        )}
                      </>
                    )}
                  </td>
                  <td><span className={`ps-status ${status.cls}`}>{status.label}</span></td>
                  <td>
                    <div className="ps-aksi">
                      <button
                        type="button"
                        className="renstra-btn ps-btn-preview"
                        onClick={() => void bukaPreview(item)}
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        className="renstra-btn"
                        onClick={() => { setCatatan(''); setGalatKeputusan(null); setLihatId(item.persetujuan.id) }}
                      >
                        Lihat
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
            {tampil.length === 0 && (
              <tr><td colSpan={6} className="renstra-empty">{loading ? 'Memuat…' : 'Tidak ada persetujuan.'}</td></tr>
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
          pageSizeOptions={[5, 7, 10, 20, 50]}
          itemLabel="persetujuan"
        />
      </section>

      {lihat && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Detail persetujuan">
          <div className="modal ps-modal">
            <div className="ps-modal__head">
              <div>
                <h2>{namaTampilPersetujuan(lihat.persetujuan.judul)}</h2>
                <p className="renstra-muted">
                  {lihat.jenis}{lihat.subjudul ? ` · ${lihat.subjudul}` : ''} · diajukan {formatTanggalIndonesia(lihat.persetujuan.tanggalDiajukan)}
                </p>
              </div>
              <div className="ps-modal__head-actions">
                <button
                  type="button"
                  className="renstra-btn renstra-btn--lg ps-btn-preview"
                  onClick={() => void bukaPreview(lihat)}
                >
                  Preview
                </button>
                <button type="button" className="renstra-btn renstra-btn--lg" onClick={tutupLihat}>Tutup</button>
              </div>
            </div>
            {adalahHapusPenugasan(lihat.persetujuan) && (
              <div className="renstra-alert" role="note">
                <strong>Pengajuan penghapusan penugasan:</strong> Bila seluruh tahap menyetujui, penugasan terkait akan
                otomatis dihapus dan dipindahkan ke Semua Riwayat dengan status Dihapus. Bila ditolak, penugasan tetap aktif.
                {(() => {
                  const alasan = lihat.log.find((e) => e.keputusan === KEPUTUSAN_DIAJUKAN)?.catatan?.trim()
                  return alasan ? <div style={{ marginTop: 6 }}>{alasan}</div> : null
                })()}
              </div>
            )}
            {adalahExtendDeadline(lihat.persetujuan) && (() => {
              const catatanAwal = lihat.log.find((e) => e.keputusan === KEPUTUSAN_DIAJUKAN)?.catatan
              const meta = parseCatatanExtend(catatanAwal)
              const isLangkah = adalahExtendLangkah(lihat.persetujuan) || meta?.mode === 'langkah'
              return (
                <div className="renstra-form" role="note">
                  <span>
                    <strong>{isLangkah ? 'Pengajuan extend deadline langkah:' : 'Pengajuan extend deadline penugasan:'}</strong>{' '}
                    {isLangkah
                      ? 'Bila seluruh tahap menyetujui, rencana selesai langkah akan otomatis diperbarui ke deadline baru.'
                      : 'Bila seluruh tahap menyetujui, data penugasan baru dengan deadline baru akan otomatis ditambahkan, dan tombol Extend deadline pada penugasan lama akan dinonaktifkan.'}
                    {meta && (
                      <div style={{ marginTop: 6 }}>
                        Deadline: {meta.deadlineLama ? `${formatTanggalIndonesia(meta.deadlineLama)} → ` : ''}
                        <strong>{formatTanggalIndonesia(meta.tanggalBaru)}</strong>
                        {meta.mode === 'penugasan' && ` · Sesuaikan langkah terlambat: ${meta.ikutLangkah ? 'Ya' : 'Tidak'}`}
                        {meta.alasan && <div style={{ marginTop: 4 }}>Alasan: {meta.alasan}</div>}
                      </div>
                    )}
                  </span>
                </div>
              )
            })()}
            {(() => {
              const catatanAwal = lihat.log.find((e) => e.keputusan === KEPUTUSAN_DIAJUKAN)?.catatan
              const diff = parseRingkasanPerubahan(catatanAwal)
              if (!diff.hasDiff) return null
              return (
                <div className="ps-diff-bar" role="status">
                  <div className="ps-diff-bar__badges">
                    <strong>Item berubah:</strong>
                    {diff.ditambah.length > 0 && (
                      <span className="ps-diff-badge ps-diff-badge--added">+{diff.ditambah.length} Ditambah</span>
                    )}
                    {diff.diubah.length > 0 && (
                      <span className="ps-diff-badge ps-diff-badge--changed">~{diff.diubah.length} Diubah</span>
                    )}
                    {diff.dihapus.length > 0 && (
                      <span className="ps-diff-badge ps-diff-badge--removed">-{diff.dihapus.length} Dihapus</span>
                    )}
                  </div>
                  <button type="button" className="renstra-btn ps-btn-preview" onClick={() => void bukaPreview(lihat)}>
                    Lihat di Preview
                  </button>
                </div>
              )
            })()}
            <h3>Tahap persetujuan</h3>
            {lihat.tahap.length === 0 ? (
              <p className="renstra-muted">Belum ada tahap tercatat.</p>
            ) : (
              <>
                <ol className="ps-tahap">
                  {lihat.tahap.map((tahap) => (
                    <li key={tahap.id} className={tahap.selesai ? 'is-done' : tahap.aktif ? 'is-aktif' : ''}>
                      <span className="ps-tahap__no">{tahap.selesai ? '✓' : tahap.urutan}</span>
                      <span>
                        {tahap.nama}
                        {tahap.aktif ? ' · menunggu keputusan' : ''}
                      </span>
                    </li>
                  ))}
                </ol>
                {lihat.tahap.some((t) => t.adalahKetuaTim) && (
                  <p className="renstra-muted" style={{ marginTop: 6 }}>
                    {lihat.ketuaTimNama.length > 0
                      ? `Ketua Tim aktif pada penugasan ini: ${lihat.ketuaTimNama.join(', ')}.`
                      : 'Belum ada Ketua Tim yang ditetapkan pada penugasan ini.'}
                  </p>
                )}
              </>
            )}
            {lihat.persetujuan.judul.startsWith(PREFIKS_BIAYA) && (
              <>
                <h3>Dokumen realisasi biaya</h3>
                {dokumenBiaya === null ? (
                  <button type="button" className="renstra-btn" disabled={dokumenBusy} onClick={() => void bukaDokumenBiaya()}>
                    {dokumenBusy ? 'Memuat…' : 'Lihat dokumen'}
                  </button>
                ) : (
                  <div className="au-field--full pd-daftar">
                    <p>
                      Realisasi biaya:{' '}
                      <strong>{dokumenBiaya.biaya === null ? '—' : `Rp ${dokumenBiaya.biaya.toLocaleString('id-ID')}`}</strong>
                    </p>
                    {dokumenBiaya.nama ? (
                      <div className="pd-berkas">
                        <span>{dokumenBiaya.nama}</span>
                        <div>
                          <button
                            type="button"
                            className="renstra-btn"
                            disabled={dokumenBusy}
                            onClick={() => void lihatBerkas({ id: `${AWALAN_BUKTI_BIAYA}${dokumenBiaya.penugasanId}`, nama: dokumenBiaya.nama })}
                          >
                            Lihat
                          </button>
                          <button
                            type="button"
                            className="renstra-btn"
                            disabled={dokumenBusy}
                            onClick={() => void unduhBerkas({ id: `${AWALAN_BUKTI_BIAYA}${dokumenBiaya.penugasanId}`, nama: dokumenBiaya.nama })}
                          >
                            Unduh
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="renstra-muted">Belum ada bukti realisasi biaya.</p>
                    )}
                  </div>
                )}
                {dokumenError && <div className="renstra-alert" role="alert">{dokumenError}</div>}
              </>
            )}
            {lihat.persetujuan.jenisDokumen === JENIS_OUTPUT_LANGKAH && langkahIdDariPersetujuan(lihat.persetujuan) && (
              <>
                <h3>Dokumen output</h3>
                {dokumenLangkah === null ? (
                  <button type="button" className="renstra-btn" disabled={dokumenBusy} onClick={() => void bukaDokumen()}>
                    {dokumenBusy ? 'Memuat…' : 'Lihat dokumen'}
                  </button>
                ) : (
                  <div className="au-field--full pd-daftar">
                    {dokumenLangkah.map((langkah) => (
                      <div key={langkah.id}>
                        <strong>{langkah.kode}</strong> {langkah.rincian}
                        {langkah.ringkasanOutput.trim() && <p className="renstra-muted">{langkah.ringkasanOutput}</p>}
                        {langkah.output.length === 0 && <p className="renstra-muted">Belum ada berkas output.</p>}
                        {langkah.output.map((berkas) => (
                          <div key={berkas.id} className="pd-berkas">
                            <span>{berkas.nama}</span>
                            <div>
                              <button type="button" className="renstra-btn" disabled={dokumenBusy} onClick={() => void lihatBerkas(berkas)}>Lihat</button>
                              <button type="button" className="renstra-btn" disabled={dokumenBusy} onClick={() => void unduhBerkas(berkas)}>Unduh</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
                {dokumenError && <div className="renstra-alert" role="alert">{dokumenError}</div>}
              </>
            )}
            {lihat.persetujuan.jenisDokumen === JENIS_TINDAK_LANJUT && lihat.persetujuan.temuanId && (
              <>
                <h3>Dokumen tindak lanjut</h3>
                {dokumenTemuan === null ? (
                  <button type="button" className="renstra-btn" disabled={dokumenBusy} onClick={() => void bukaDokumenTemuan()}>
                    {dokumenBusy ? 'Memuat…' : 'Lihat dokumen tindak lanjut'}
                  </button>
                ) : (
                  <div className="au-field--full pd-daftar">
                    {dokumenTemuan.tindakLanjut.length === 0 && (
                      <p className="renstra-muted">Belum ada catatan tindak lanjut pada temuan ini.</p>
                    )}
                    {dokumenTemuan.tindakLanjut.map((tl) => (
                      <div key={tl.id}>
                        <strong>{tl.judul || 'Tindak lanjut'}</strong>{' '}
                        <small className="renstra-muted">{formatTanggalIndonesia(tl.tanggal)}</small>
                        {tl.catatan && <p className="renstra-muted">{tl.catatan}</p>}
                        {tl.berkas && tl.berkas.map((berkas) => (
                          <div key={berkas.id} className="pd-berkas">
                            <span>{berkas.nama}</span>
                            <div>
                              <button type="button" className="renstra-btn" disabled={dokumenBusy} onClick={() => void lihatBerkas(berkas)}>Lihat</button>
                              <button type="button" className="renstra-btn" disabled={dokumenBusy} onClick={() => void unduhBerkas(berkas)}>Unduh</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
                {dokumenError && <div className="renstra-alert" role="alert">{dokumenError}</div>}
              </>
            )}
            {alasanTanpaKeputusan && <p className="renstra-muted">{alasanTanpaKeputusan}</p>}
            {tahapUntukSaya && (
              <>
                <h3>Keputusan Anda</h3>
                {!tahapUntukSaya.lewatPeran && tahapUntukSaya.lewatKetuaTim && (
                  <p className="renstra-muted">
                    Anda berwenang memutuskan tahap ini sebagai <strong>Ketua Tim</strong> penugasan ini.
                  </p>
                )}
                <label className="au-field au-field--full">
                  Catatan {` (wajib bila menolak)`}
                  <textarea value={catatan} rows={3} onChange={(e) => setCatatan(e.target.value)} />
                </label>
                {galatKeputusan && <div className="renstra-alert" role="alert">{galatKeputusan}</div>}
                <div className="au-modal__actions">
                  <button type="button" className="renstra-btn renstra-btn--lg" disabled={memutuskan} onClick={() => void putuskan(30)}>
                    Tolak
                  </button>
                  <button type="button" className="renstra-new" disabled={memutuskan} onClick={() => void putuskan(20)}>
                    {memutuskan ? 'Menyimpan…' : 'Setujui'}
                  </button>
                </div>
              </>
            )}
            <h3>Riwayat ({lihat.log.length + (lihat.persetujuan.status === STATUS_DIHAPUS ? 1 : 0)})</h3>
            {lihat.log.length === 0 && lihat.persetujuan.status !== STATUS_DIHAPUS ? (
              <p className="renstra-muted">Belum ada riwayat.</p>
            ) : (
              <ol className="ps-log ps-log--timeline">
                {lihat.log.map((entri) => {
                  const infoTahap = entri.tahap && entri.tahap > 0
                    ? lihat.tahap.find((t) => t.urutan === entri.tahap)
                    : undefined
                  const labelTahap = entri.keputusan === KEPUTUSAN_DIAJUKAN
                    ? 'Pengajuan awal'
                    : entri.tahap && entri.tahap > 0
                      ? `Tahap ${entri.tahap}${infoTahap ? ` · ${infoTahap.nama}` : ''}`
                      : ''
                  const badgeCls = entri.keputusan === KEPUTUSAN_DISETUJUI
                    ? 'ps-status--ok'
                    : entri.keputusan === 30
                      ? 'ps-status--tolak'
                      : 'ps-status--menunggu'
                  const waktu = formatWaktuIndonesia(entri.createdOn || entri.waktuAsli || entri.tanggal)
                  return (
                    <li key={entri.id} className="ps-log__item">
                      <div className="ps-log__head">
                        <span className={`ps-status ps-status--sm ${badgeCls}`}>{entri.keputusanLabel}</span>
                        <strong>{entri.pembuat || 'Sistem'}</strong>
                        {labelTahap && <span className="ps-log__stage">{labelTahap}</span>}
                        <small className="ps-log__time">{waktu}</small>
                      </div>
                      {entri.catatan?.trim() && (
                        <div className="ps-log__note" style={{ whiteSpace: 'pre-line' }}>
                          <span>Catatan:</span> {bersihkanTampilanCatatan(entri.catatan)}
                        </div>
                      )}
                    </li>
                  )
                })}
                {lihat.persetujuan.status === STATUS_DIHAPUS && (
                  <li className="ps-log__item">
                    <div className="ps-log__head">
                      <span className="ps-status ps-status--sm ps-status--tolak">Dihapus</span>
                      <strong>{lihat.persetujuan.namaPenghapus || 'Tidak tercatat'}</strong>
                      <small className="ps-log__time">
                        {lihat.persetujuan.tanggalDihapus ? formatWaktuIndonesia(lihat.persetujuan.tanggalDihapus) : '—'}
                      </small>
                    </div>
                    <div className="ps-log__note">Penugasan terkait telah dihapus dan diarsipkan.</div>
                  </li>
                )}
              </ol>
            )}
          </div>
        </div>
      )}

      {previewBaris && (
        <PersetujuanPreviewModal
          key={previewBaris.persetujuan.id}
          persetujuan={previewBaris.persetujuan}
          jenisLabel={previewBaris.jenis}
          subjudul={previewBaris.subjudul}
          pengaju={previewBaris.pengaju}
          statusBadge={STATUS_LABEL[previewBaris.persetujuan.status] ?? { label: '—', cls: '' }}
          detail={previewDetail}
          loading={previewLoading}
          error={previewError}
          dokumenBusy={dokumenBusy}
          dokumenError={dokumenError}
          adaPratinjauBerkas={!!pratinjau}
          menungguSaya={idMenunggu.has(previewBaris.persetujuan.id)}
          onBukaKeputusan={
            !lihat
              ? () => {
                  const targetId = previewBaris.persetujuan.id
                  tutupPreview()
                  setCatatan('')
                  setGalatKeputusan(null)
                  setLihatId(targetId)
                }
              : undefined
          }
          onRetry={() => void bukaPreview(previewBaris)}
          onLihatBerkas={(berkas) => void lihatBerkas(berkas)}
          onUnduhBerkas={(berkas) => void unduhBerkas(berkas)}
          onClose={tutupPreview}
        />
      )}

      {pratinjau && (
        <div className="overlay ps-pratinjau" role="dialog" aria-modal="true" aria-label={`Pratinjau ${pratinjau.nama}`}>
          <div className="modal ps-pratinjau__modal">
            <div className="ps-modal__head">
              <h2>{pratinjau.nama}</h2>
              <button type="button" className="renstra-btn renstra-btn--lg" onClick={() => ubahPratinjau(null)}>Tutup</button>
            </div>
            {pratinjau.pdfUrl ? (
              <iframe className="ps-pratinjau__pdf" src={pratinjau.pdfUrl} title={`Pratinjau ${pratinjau.nama}`} />
            ) : pratinjau.source?.kind === 'xlsx' ? (
              <ExcelViewer source={pratinjau.source} key={pratinjau.nama} />
            ) : pratinjau.source ? (
              <WordViewer source={pratinjau.source} key={pratinjau.nama} />
            ) : null}
          </div>
        </div>
      )}
    </div>
  )
}
