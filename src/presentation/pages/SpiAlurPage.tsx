import { useCallback, useEffect, useMemo, useState } from 'react'
import { spiApprovalService } from '../../infrastructure/container'
import { paginateItems } from '../components/pagination'
import { TablePagination } from '../components/TablePagination'
import {
  KUNCI_EXTEND_DEADLINE,
  KUNCI_REALISASI_BIAYA,
  SPI_JENIS_DOKUMEN,
  SPI_JENIS_PENUGASAN,
} from '../../application/spi/SpiApprovalService'
import {
  SPI_KUNCI_UMUM,
  SPI_NAMA_TAHAP_KETUA_TIM,
  SPI_PERAN_KETUA_TIM_ID,
  type SpiApprovalPeran,
  type SpiApprovalScope,
  type SpiTemplateFase,
  type SpiTemplateLangkah,
} from '../../application/spi/spiTypes'
import { buildFaseItems } from '../../application/spi/spiApprovalBlocks'
import {
  formatWaktuIndonesia,
  riwayatKonfigurasiService,
  type RiwayatDetailBaris,
  type RiwayatKonfigurasiItem,
} from '../../application/spi/RiwayatKonfigurasiService'
import './SpiAlurPage.css'

interface DokumenCardConfig {
  key: string
  jenis: number
  kunciBlok: string
  judul: string
  deskripsi: string
  finalLabel?: string
}

const DOKUMEN_CARDS: DokumenCardConfig[] = [
  {
    key: 'audit-universe',
    jenis: SPI_JENIS_DOKUMEN.auditUniverse,
    kunciBlok: SPI_KUNCI_UMUM,
    judul: 'Audit Universe',
    deskripsi: 'Diajukan Auditor Tata Kelola setelah daftar objek audit dan skor risikonya lengkap.',
  },
  {
    key: 'renstra',
    jenis: SPI_JENIS_DOKUMEN.renstra,
    kunciBlok: SPI_KUNCI_UMUM,
    judul: 'PKAIT (Program Kerja Audit Internal Tahunan)',
    deskripsi: 'Diajukan Auditor Tata Kelola setelah draf PKAIT lengkap.',
  },
  {
    key: 'penugasan',
    jenis: SPI_JENIS_DOKUMEN.penugasan,
    kunciBlok: SPI_KUNCI_UMUM,
    judul: 'Penugasan',
    deskripsi:
      'Diajukan oleh pembuat penugasan setelah tim, periode, dan langkah disusun. Output langkah baru dapat diajukan setelah penugasan disetujui.',
  },
  {
    key: 'output-langkah',
    jenis: SPI_JENIS_DOKUMEN.outputLangkah,
    kunciBlok: SPI_KUNCI_UMUM,
    judul: 'Output langkah',
    deskripsi:
      'Diajukan dari jendela Output pada langkah penugasan. Tahap dapat diarahkan ke peran aplikasi maupun Ketua Tim aktif pada penugasan terkait.',
  },
  {
    key: 'extend-deadline',
    jenis: SPI_JENIS_DOKUMEN.penugasan,
    kunciBlok: KUNCI_EXTEND_DEADLINE,
    judul: 'Extend Deadline',
    deskripsi:
      'Diajukan saat memperpanjang deadline penugasan maupun langkah kerja yang terlambat. Setelah tahap akhir menyetujui, penugasan baru dengan deadline baru ditambahkan otomatis (atau deadline langkah diperbarui) dan tombol Extend deadline pada penugasan lama otomatis dinonaktifkan.',
    finalLabel: 'Extend disetujui',
  },
]

const JENIS_PENUGASAN_OPTIONS = [
  { value: SPI_JENIS_PENUGASAN.assurance, label: 'Assurance' },
  { value: SPI_JENIS_PENUGASAN.advisory, label: 'Advisory' },
  { value: SPI_JENIS_PENUGASAN.investigatif, label: 'Investigatif' },
]

/** Warna blok persetujuan (berulang bila blok lebih banyak dari warna). */
const BLOCK_COLORS = [
  {
    bg: 'linear-gradient(135deg, rgba(190, 24, 68, 0.24), rgba(24, 21, 54, 0.92))',
    border: 'rgba(255, 92, 130, 0.36)',
    accent: '#ff5c82',
    tint: 'rgba(255, 92, 130, 0.16)',
  },
  {
    bg: 'linear-gradient(135deg, rgba(37, 99, 235, 0.24), rgba(19, 27, 64, 0.92))',
    border: 'rgba(96, 165, 250, 0.36)',
    accent: '#60a5fa',
    tint: 'rgba(96, 165, 250, 0.16)',
  },
  {
    bg: 'linear-gradient(135deg, rgba(5, 150, 105, 0.24), rgba(17, 33, 56, 0.92))',
    border: 'rgba(52, 211, 153, 0.36)',
    accent: '#34d399',
    tint: 'rgba(52, 211, 153, 0.16)',
  },
  {
    bg: 'linear-gradient(135deg, rgba(217, 119, 6, 0.22), rgba(33, 27, 52, 0.92))',
    border: 'rgba(251, 146, 60, 0.36)',
    accent: '#fb923c',
    tint: 'rgba(251, 146, 60, 0.16)',
  },
  {
    bg: 'linear-gradient(135deg, rgba(147, 51, 234, 0.24), rgba(27, 21, 60, 0.92))',
    border: 'rgba(192, 132, 252, 0.36)',
    accent: '#c084fc',
    tint: 'rgba(192, 132, 252, 0.16)',
  },
  {
    bg: 'linear-gradient(135deg, rgba(202, 138, 4, 0.20), rgba(32, 29, 52, 0.92))',
    border: 'rgba(250, 204, 21, 0.34)',
    accent: '#facc15',
    tint: 'rgba(250, 204, 21, 0.15)',
  },
  {
    bg: 'linear-gradient(135deg, rgba(13, 148, 136, 0.24), rgba(16, 32, 56, 0.92))',
    border: 'rgba(45, 212, 191, 0.36)',
    accent: '#2dd4bf',
    tint: 'rgba(45, 212, 191, 0.16)',
  },
]

function ArrowUpIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 13V3M3.5 7.5L8 3l4.5 4.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function ArrowDownIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 3v10M3.5 8.5L8 13l4.5-4.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function ArrowRightIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  )
}

interface ChainProps {
  ids: string[]
  roles: SpiApprovalPeran[]
  disabled: boolean
  finalLabel: string
  onChange: (ids: string[]) => void
  trailing?: React.ReactNode
}

/** Pengaju → tahap 1..N → label akhir; semua perubahan dikembalikan sebagai daftar peran baru. */
function ApprovalChain({ ids, roles, disabled, finalLabel, onChange, trailing }: ChainProps) {
  const move = (index: number) => {
    const next = [...ids]
    ;[next[index - 1], next[index]] = [next[index], next[index - 1]]
    onChange(next)
  }
  return (
    <div className="alur-chain">
      <span className="alur-pill alur-pill--pengaju">Pengaju</span>
      <span className="alur-arrow"><ArrowRightIcon /></span>
      {ids.map((peranId, index) => (
        <span className="alur-chain__item" key={index}>
          <span className="alur-stage">
            <span className="alur-stage__no">{index + 1}</span>
            <select
              className="alur-select"
              value={peranId}
              disabled={disabled}
              aria-label={`Peran penyetuju tahap ${index + 1}`}
              onChange={(event) => {
                const next = [...ids]
                next[index] = event.target.value
                onChange(next)
              }}
            >
              {!roles.some((role) => role.id === peranId) && <option value={peranId}>Peran tidak ditemukan</option>}
              {roles.map((role) => (
                <option key={role.id} value={role.id}>{role.nama}</option>
              ))}
            </select>
            <button
              type="button"
              className="alur-icon alur-icon--up"
              disabled={disabled || index === 0}
              aria-label={`Naikkan tahap ${index + 1}`}
              title="Pindahkan tahap lebih awal"
              onClick={() => move(index)}
            >
              <ArrowUpIcon />
            </button>
            <button
              type="button"
              className="alur-icon alur-icon--remove"
              disabled={disabled}
              aria-label={`Hapus tahap ${index + 1}`}
              title="Hapus tahap"
              onClick={() => onChange(ids.filter((_, i) => i !== index))}
            >
              <CloseIcon />
            </button>
          </span>
          <span className="alur-arrow"><ArrowRightIcon /></span>
        </span>
      ))}
      <span className="alur-pill alur-pill--final">{finalLabel}</span>
      {trailing}
    </div>
  )
}

interface FaseForm {
  id: string | null
  nama: string
}

export default function SpiAlurPage() {
  const [, setVersion] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [pilihLarangan, setPilihLarangan] = useState<Record<string, string>>({})
  const [galatLarangan, setGalatLarangan] = useState<{ key: string; pesan: string } | null>(null)
  const [formLangkah, setFormLangkah] = useState<{
    faseId: string
    kode: string
    rincian: string
    deliverable: string
    perluPersetujuan: boolean
  } | null>(null)
  const [galatLangkah, setGalatLangkah] = useState<string | null>(null)
  const [faseForm, setFaseForm] = useState<FaseForm | null>(null)
  const [galatFase, setGalatFase] = useState<string | null>(null)
  const [jenisPenugasan, setJenisPenugasan] = useState<number>(SPI_JENIS_PENUGASAN.assurance)
  const [tab, setTab] = useState<'dokumen' | 'langkah' | 'riwayat'>('dokumen')
  const [openFases, setOpenFases] = useState<Record<string, boolean>>({})
  const [riwayatAlur, setRiwayatAlur] = useState<RiwayatKonfigurasiItem[]>(() =>
    riwayatKonfigurasiService.list().filter((item) => item.area === 'Alur Persetujuan'),
  )
  const [cariRiwayat, setCariRiwayat] = useState('')
  const [filterAksi, setFilterAksi] = useState('Semua')
  const [pageRiwayat, setPageRiwayat] = useState(1)
  const [pageSizeRiwayat, setPageSizeRiwayat] = useState(5)

  const refresh = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => (
    riwayatKonfigurasiService.subscribe(() => {
      setRiwayatAlur(riwayatKonfigurasiService.list().filter((item) => item.area === 'Alur Persetujuan'))
    })
  ), [])

  useEffect(() => {
    let active = true
    void spiApprovalService
      .loadAll()
      .then(() => {
        if (active) refresh()
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [refresh])

  const roles = spiApprovalService.roles()
  const rolesDenganKetuaTim: SpiApprovalPeran[] = [
    { id: SPI_PERAN_KETUA_TIM_ID, nama: SPI_NAMA_TAHAP_KETUA_TIM },
    ...roles,
  ]
  const bisaPakaiKetuaTim = (jenisDokumen: number) =>
    jenisDokumen === SPI_JENIS_DOKUMEN.outputLangkah ||
    jenisDokumen === SPI_JENIS_DOKUMEN.penugasan ||
    jenisDokumen === SPI_JENIS_DOKUMEN.tindakLanjutTemuan
  const defaultRoleId = (roles.find((role) => role.nama === 'Kepala SPI') ?? roles[0])?.id ?? ''
  const templateFases = spiApprovalService.templateFor(jenisPenugasan)

  const umumScope = (jenisDokumen: number, kunciBlok: string = SPI_KUNCI_UMUM): SpiApprovalScope => ({
    jenisDokumen,
    jenisPenugasan: null,
    kunciBlok,
  })
  const idsOf = (scope: SpiApprovalScope) => spiApprovalService.stepsInScope(scope).map((step) => step.peranId)
  const nameOf = (id: string) =>
    id === SPI_PERAN_KETUA_TIM_ID
      ? SPI_NAMA_TAHAP_KETUA_TIM
      : (roles.find((role) => role.id === id)?.nama ?? 'Peran tidak ditemukan')
  const namaJenisPenugasan = (jenis: number) =>
    JENIS_PENUGASAN_OPTIONS.find((option) => option.value === jenis)?.label ?? String(jenis)
  const namaDokumen = (jenis: number, kunciBlok: string = SPI_KUNCI_UMUM) =>
    jenis === SPI_JENIS_DOKUMEN.tindakLanjutTemuan
      ? 'Tindak lanjut temuan'
      : (DOKUMEN_CARDS.find((card) => card.jenis === jenis && card.kunciBlok === kunciBlok)?.judul ?? `Dokumen ${jenis}`)
  const namaFaseById = (faseId: string) =>
    templateFases.find((entry) => entry.fase.id === faseId)?.fase.nama ?? 'Fase'
  const labelLangkahPenuh = (langkah: Pick<SpiTemplateLangkah, 'kode' | 'rincian'>) =>
    [langkah.kode, langkah.rincian].filter(Boolean).join(' — ')
  const formatRantai = (ids: string[], finalLabel: string) =>
    ids.length === 0 ? 'Belum ada tahap' : ['Pengaju', ...ids.map(nameOf), finalLabel].join(' → ')
  const jelaskanPerubahanRantai = (sebelum: string[], sesudah: string[]): string => {
    if (sesudah.length === sebelum.length + 1) {
      return `Tahap ${sesudah.length} ditambahkan: ${nameOf(sesudah[sesudah.length - 1])}`
    }
    if (sesudah.length === sebelum.length - 1) {
      let idx = sebelum.length - 1
      for (let i = 0; i < sesudah.length; i += 1) {
        if (sebelum[i] !== sesudah[i]) {
          idx = i
          break
        }
      }
      return `Tahap ${idx + 1} dihapus (${nameOf(sebelum[idx])})`
    }
    if (sesudah.length === sebelum.length) {
      const beda = sebelum.map((id, i) => (id !== sesudah[i] ? i : -1)).filter((i) => i >= 0)
      if (beda.length === 2 && beda[1] === beda[0] + 1 && sebelum[beda[0]] === sesudah[beda[1]] && sebelum[beda[1]] === sesudah[beda[0]]) {
        return `Urutan ditukar: Tahap ${beda[0] + 1} (${nameOf(sebelum[beda[0]])}) ↔ Tahap ${beda[1] + 1} (${nameOf(sebelum[beda[1]])})`
      }
      if (beda.length > 0) {
        return beda.map((i) => `Tahap ${i + 1}: ${nameOf(sebelum[i])} → ${nameOf(sesudah[i])}`).join('; ')
      }
    }
    return `Jumlah tahap: ${sebelum.length} → ${sesudah.length}`
  }

  const save = async (scope: SpiApprovalScope, ids: string[], opsi?: { catat?: boolean; finalLabel?: string }): Promise<boolean> => {
    const sebelumIds = idsOf(scope)
    const finalLabel =
      opsi?.finalLabel
      ?? (scope.kunciBlok === KUNCI_REALISASI_BIAYA
        ? 'Realisasi biaya disetujui'
        : scope.kunciBlok === KUNCI_EXTEND_DEADLINE
          ? 'Extend disetujui'
          : 'Final')
    setBusy(true)
    setError(null)
    try {
      await spiApprovalService.saveChain(scope, ids)
      if (opsi?.catat !== false) {
        const isBiaya = scope.kunciBlok === KUNCI_REALISASI_BIAYA
        const isExtend = scope.kunciBlok === KUNCI_EXTEND_DEADLINE
        const isTindakPerJenis =
          scope.jenisDokumen === SPI_JENIS_DOKUMEN.tindakLanjutTemuan && scope.jenisPenugasan !== null
        const target = isBiaya
          ? `Realisasi biaya (${namaJenisPenugasan(scope.jenisPenugasan ?? jenisPenugasan)})`
          : isExtend
            ? (scope.jenisPenugasan !== null
                ? `Extend Deadline (${namaJenisPenugasan(scope.jenisPenugasan)})`
                : 'Extend Deadline')
            : isTindakPerJenis
              ? (scope.jenisPenugasan === SPI_JENIS_PENUGASAN.advisory
                  ? `Saran (${namaJenisPenugasan(scope.jenisPenugasan)})`
                  : `Tindak lanjut temuan (${namaJenisPenugasan(scope.jenisPenugasan ?? jenisPenugasan)})`)
              : namaDokumen(scope.jenisDokumen, scope.kunciBlok)
        riwayatKonfigurasiService.catat({
          area: 'Alur Persetujuan',
          aksi: 'Ubah alur persetujuan',
          ringkasan: `Alur persetujuan ${target} diperbarui`,
          detail: [
            { label: 'Target', keterangan: target },
            { label: 'Perubahan', keterangan: jelaskanPerubahanRantai(sebelumIds, ids) },
            { label: 'Alur', sebelum: formatRantai(sebelumIds, finalLabel), sesudah: formatRantai(ids, finalLabel) },
          ],
        })
      }
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      try {
        await spiApprovalService.loadAll()
      } catch {
        /* galat pemuatan ulang diabaikan; galat simpan sudah ditampilkan */
      }
      return false
    } finally {
      setBusy(false)
      refresh()
    }
  }

  const ubahLarangan = async (
    cardKey: string,
    dokumenLabel: string,
    aksi: () => Promise<void>,
    log?: { tambah: boolean; peranNama: string },
  ) => {
    setBusy(true)
    setGalatLarangan(null)
    try {
      await aksi()
      if (log) {
        riwayatKonfigurasiService.catat({
          area: 'Alur Persetujuan',
          aksi: log.tambah ? 'Tambah larangan pengaju' : 'Hapus larangan pengaju',
          ringkasan: log.tambah
            ? `Larangan pengaju ${dokumenLabel}: ${log.peranNama} dilarang mengajukan`
            : `Larangan pengaju ${dokumenLabel}: ${log.peranNama} diperbolehkan kembali`,
          detail: [
            { label: 'Dokumen', keterangan: dokumenLabel },
            { label: 'Peran', keterangan: log.peranNama },
            {
              label: 'Status pengajuan',
              sebelum: log.tambah ? 'Boleh mengajukan' : 'Dilarang mengajukan',
              sesudah: log.tambah ? 'Dilarang mengajukan' : 'Boleh mengajukan',
            },
          ],
        })
      }
    } catch (err) {
      // Ditampilkan di kartu yang bersangkutan agar terlihat tanpa menggulir ke atas halaman.
      setGalatLarangan({ key: cardKey, pesan: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusy(false)
      refresh()
    }
  }

  /** Langkah "Tanpa persetujuan" dijadikan perlu persetujuan (kelompok = kode langkah) dengan satu tahap awal. */
  const aktifkanDenganTahap = async (langkah: SpiTemplateLangkah) => {
    if (!langkah.kode || !defaultRoleId) return
    const faseNama = namaFaseById(langkah.faseId)
    setBusy(true)
    setError(null)
    try {
      await spiApprovalService.ubahLangkah(langkah.id, {
        kode: langkah.kode,
        rincian: langkah.rincian,
        deliverable: langkah.deliverable,
        subKegiatanDari: langkah.subKegiatanDari,
        kelompok: langkah.kode,
        perluPersetujuan: true,
      })
      await spiApprovalService.saveChain(
        { jenisDokumen: SPI_JENIS_DOKUMEN.outputLangkah, jenisPenugasan, kunciBlok: langkah.kode },
        [defaultRoleId],
      )
      riwayatKonfigurasiService.catat({
        area: 'Alur Persetujuan',
        aksi: 'Aktifkan persetujuan langkah',
        ringkasan: `Persetujuan diaktifkan untuk langkah ${langkah.kode} (${namaJenisPenugasan(jenisPenugasan)})`,
        detail: [
          { label: 'Jenis penugasan', keterangan: `${namaJenisPenugasan(jenisPenugasan)} · Fase ${faseNama}` },
          { label: 'Langkah', keterangan: labelLangkahPenuh(langkah) },
          { label: 'Persetujuan', sebelum: 'Tanpa persetujuan', sesudah: 'Perlu persetujuan' },
          { label: 'Alur', sesudah: formatRantai([defaultRoleId], 'Disetujui') },
        ],
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      try {
        await spiApprovalService.loadAll()
      } catch {
        /* galat pemuatan ulang diabaikan; galat simpan sudah ditampilkan */
      }
    } finally {
      setBusy(false)
      refresh()
    }
  }

  /**
   * Alur khusus dicari lewat kelompok langkah. Langkah "Sendiri" (kelompok kosong) dijadikan
   * kelompok sendiri (kelompok = kode) sebelum alur khususnya disimpan, agar benar-benar dipakai.
   */
  const simpanAlurBlok = async (scope: SpiApprovalScope, block: { kelompok: string; langkahs: SpiTemplateLangkah[] }, ids: string[]) => {
    const customSebelumnya = idsOf(scope)
    const sebelumEfektif = customSebelumnya.length > 0 ? customSebelumnya : outputUmumIds
    const sesudahEfektif = ids.length > 0 ? ids : outputUmumIds
    const labelTarget = block.langkahs.length > 1 && block.kelompok
      ? `Kelompok ${block.kelompok} (${block.langkahs.map((l) => l.kode).filter(Boolean).join(', ')})`
      : block.langkahs.map(labelLangkahPenuh).join(', ')

    if (!block.kelompok) {
      setBusy(true)
      setError(null)
      try {
        for (const langkah of block.langkahs) {
          if (!langkah.kode) continue
          await spiApprovalService.ubahLangkah(langkah.id, {
            kode: langkah.kode,
            rincian: langkah.rincian,
            deliverable: langkah.deliverable,
            subKegiatanDari: langkah.subKegiatanDari,
            kelompok: langkah.kode,
            perluPersetujuan: langkah.perluPersetujuan,
          })
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
        setBusy(false)
        refresh()
        return
      }
      setBusy(false)
    }
    const ok = await save(scope, ids, { catat: false, finalLabel: 'Disetujui' })
    if (!ok) return
    riwayatKonfigurasiService.catat({
      area: 'Alur Persetujuan',
      aksi: 'Ubah alur langkah',
      ringkasan: `Alur langkah ${labelTarget} (${namaJenisPenugasan(jenisPenugasan)}) diperbarui`,
      detail: [
        { label: 'Jenis penugasan', keterangan: namaJenisPenugasan(jenisPenugasan) },
        { label: 'Langkah', keterangan: labelTarget },
        { label: 'Perubahan', keterangan: jelaskanPerubahanRantai(sebelumEfektif, sesudahEfektif) },
        {
          label: 'Alur',
          sebelum: `${formatRantai(sebelumEfektif, 'Disetujui')}${customSebelumnya.length === 0 ? ' (alur umum)' : ' (alur khusus)'}`,
          sesudah: `${formatRantai(sesudahEfektif, 'Disetujui')}${ids.length === 0 ? ' (mengikuti alur umum)' : ' (alur khusus)'}`,
        },
      ],
    })
  }

  /** Hapus langkah dari templat; alur khusus blok ikut dibersihkan bila langkah itu yang terakhir. */
  const hapusLangkahTemplat = async (langkah: SpiTemplateLangkah, sisaDiBlok: number) => {
    const peringatan = langkah.laporanAkhir ? ' Langkah ini adalah langkah laporan akhir; pilih penggantinya di Pengaturan Prosedur.' : ''
    if (!window.confirm(`Hapus langkah ${langkah.kode} "${langkah.rincian}"?${peringatan} Penugasan yang sudah ada tidak berubah.`)) return
    const faseNama = namaFaseById(langkah.faseId)
    setBusy(true)
    setError(null)
    try {
      if (sisaDiBlok === 0 && langkah.kode) {
        await spiApprovalService.saveChain(
          { jenisDokumen: SPI_JENIS_DOKUMEN.outputLangkah, jenisPenugasan, kunciBlok: langkah.kelompok && langkah.kelompok !== SPI_KUNCI_UMUM ? langkah.kelompok : langkah.kode },
          [],
        )
      }
      await spiApprovalService.hapusLangkah(langkah.id)
      riwayatKonfigurasiService.catat({
        area: 'Alur Persetujuan',
        aksi: 'Hapus langkah templat',
        ringkasan: `Langkah ${langkah.kode} dihapus dari fase ${faseNama} (${namaJenisPenugasan(jenisPenugasan)})`,
        detail: [
          { label: 'Jenis penugasan', keterangan: `${namaJenisPenugasan(jenisPenugasan)} · Fase ${faseNama}` },
          { label: 'Langkah dihapus', sebelum: labelLangkahPenuh(langkah) },
          { label: 'Persetujuan sebelumnya', keterangan: langkah.perluPersetujuan ? 'Perlu persetujuan' : 'Tanpa persetujuan' },
          ...(sisaDiBlok === 0 ? [{ label: 'Alur khusus', keterangan: 'Alur khusus blok ikut dibersihkan' }] : []),
        ],
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      try {
        await spiApprovalService.loadAll()
      } catch {
        /* galat pemuatan ulang diabaikan */
      }
    } finally {
      setBusy(false)
      refresh()
    }
  }

  /** Tahap terakhir dihapus: langkah dalam blok kembali menjadi "Tanpa persetujuan". */
  const nonaktifkanBlok = async (scope: SpiApprovalScope, langkahs: SpiTemplateLangkah[]) => {
    const sebelumEfektif = idsOf(scope).length > 0 ? idsOf(scope) : outputUmumIds
    const daftarLangkah = langkahs.map(labelLangkahPenuh).join(', ')
    setBusy(true)
    setError(null)
    try {
      await spiApprovalService.saveChain(scope, [])
      for (const langkah of langkahs) {
        await spiApprovalService.ubahLangkah(langkah.id, {
          kode: langkah.kode,
          rincian: langkah.rincian,
          deliverable: langkah.deliverable,
          subKegiatanDari: langkah.subKegiatanDari,
          kelompok: langkah.kelompok,
          perluPersetujuan: false,
        })
      }
      riwayatKonfigurasiService.catat({
        area: 'Alur Persetujuan',
        aksi: 'Nonaktifkan persetujuan langkah',
        ringkasan: `Persetujuan dinonaktifkan untuk ${langkahs.map((l) => l.kode).join(', ')} (${namaJenisPenugasan(jenisPenugasan)})`,
        detail: [
          { label: 'Jenis penugasan', keterangan: namaJenisPenugasan(jenisPenugasan) },
          { label: 'Langkah terdampak', keterangan: daftarLangkah },
          { label: 'Persetujuan', sebelum: 'Perlu persetujuan', sesudah: 'Tanpa persetujuan' },
          { label: 'Alur sebelumnya', sebelum: formatRantai(sebelumEfektif, 'Disetujui'), sesudah: 'Tanpa persetujuan' },
        ],
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      try {
        await spiApprovalService.loadAll()
      } catch {
        /* galat pemuatan ulang diabaikan; galat simpan sudah ditampilkan */
      }
    } finally {
      setBusy(false)
      refresh()
    }
  }

  /** Langkah baru masuk templat jenis penugasan ini sehingga wajib ada di setiap penugasan baru. */
  const simpanLangkahWajib = async () => {
    if (!formLangkah) return
    const kode = formLangkah.kode.trim()
    const rincian = formLangkah.rincian.trim()
    const deliverable = formLangkah.deliverable.trim()
    if (!kode) return setGalatLangkah('Kode wajib diisi.')
    if (!rincian) return setGalatLangkah('Rincian prosedur wajib diisi.')
    const kodeTerpakai = spiApprovalService
      .templateFor(jenisPenugasan)
      .some(({ langkahs }) => langkahs.some((l) => l.kode.toLowerCase() === kode.toLowerCase()))
    if (kodeTerpakai) return setGalatLangkah(`Kode ${kode} sudah dipakai langkah lain pada jenis penugasan ini.`)
    if (formLangkah.perluPersetujuan && !defaultRoleId) return setGalatLangkah('Belum ada peran penyetuju.')
    const faseNama = namaFaseById(formLangkah.faseId)
    setBusy(true)
    setGalatLangkah(null)
    try {
      await spiApprovalService.tambahLangkah(formLangkah.faseId, {
        kode,
        rincian,
        deliverable,
        subKegiatanDari: '',
        // Kelompok = kode agar alur khusus langkah ini dipakai saat pengajuan (kunci blok = kelompok).
        kelompok: formLangkah.perluPersetujuan ? kode : '',
        perluPersetujuan: formLangkah.perluPersetujuan,
      })
      if (formLangkah.perluPersetujuan) {
        await spiApprovalService.saveChain(
          { jenisDokumen: SPI_JENIS_DOKUMEN.outputLangkah, jenisPenugasan, kunciBlok: kode },
          [defaultRoleId],
        )
      }
      const detailLangkah: RiwayatDetailBaris[] = [
        { label: 'Jenis penugasan', keterangan: `${namaJenisPenugasan(jenisPenugasan)} · Fase ${faseNama}` },
        { label: 'Langkah baru', sesudah: `${kode} — ${rincian}` },
        ...(deliverable ? [{ label: 'Deliverable', sesudah: deliverable }] : []),
        {
          label: 'Persetujuan',
          sesudah: formLangkah.perluPersetujuan
            ? `Perlu persetujuan (${formatRantai([defaultRoleId], 'Disetujui')})`
            : 'Tanpa persetujuan',
        },
      ]
      riwayatKonfigurasiService.catat({
        area: 'Alur Persetujuan',
        aksi: 'Tambah langkah wajib',
        ringkasan: `Langkah ${kode} ditambahkan ke fase ${faseNama} (${namaJenisPenugasan(jenisPenugasan)})`,
        detail: detailLangkah,
      })
      setFormLangkah(null)
    } catch (err) {
      setGalatLangkah(err instanceof Error ? err.message : String(err))
      try {
        await spiApprovalService.loadAll()
      } catch {
        /* galat pemuatan ulang diabaikan */
      }
    } finally {
      setBusy(false)
      refresh()
    }
  }

  const jalankanFase = async (aksi: () => Promise<void>): Promise<boolean> => {
    setBusy(true)
    setError(null)
    try {
      await aksi()
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      try {
        await spiApprovalService.loadAll()
      } catch {
        /* galat pemuatan ulang diabaikan; galat utama sudah ditampilkan */
      }
      return false
    } finally {
      setBusy(false)
      refresh()
    }
  }

  const bukaFaseBaru = () => {
    setGalatFase(null)
    setFaseForm({ id: null, nama: '' })
  }

  const simpanFase = async () => {
    if (!faseForm) return
    const nama = faseForm.nama.trim()
    if (!nama) {
      setGalatFase('Nama fase wajib diisi.')
      return
    }
    if (templateFases.some(({ fase }) => fase.id !== faseForm.id && fase.nama.trim().toLowerCase() === nama.toLowerCase())) {
      setGalatFase('Sudah ada fase dengan nama ini pada jenis penugasan ini.')
      return
    }
    const namaLama = faseForm.id ? templateFases.find(({ fase }) => fase.id === faseForm.id)?.fase.nama ?? '' : ''
    setBusy(true)
    setGalatFase(null)
    setError(null)
    try {
      if (faseForm.id) {
        await spiApprovalService.ubahNamaFase(faseForm.id, nama)
        riwayatKonfigurasiService.catat({
          area: 'Alur Persetujuan',
          aksi: 'Ubah nama fase',
          ringkasan: `Nama fase diubah pada ${namaJenisPenugasan(jenisPenugasan)}: ${namaLama} → ${nama}`,
          detail: [
            { label: 'Jenis penugasan', keterangan: namaJenisPenugasan(jenisPenugasan) },
            { label: 'Nama fase', sebelum: namaLama, sesudah: nama },
          ],
        })
      } else {
        await spiApprovalService.tambahFase(jenisPenugasan, nama)
        riwayatKonfigurasiService.catat({
          area: 'Alur Persetujuan',
          aksi: 'Tambah fase',
          ringkasan: `Fase "${nama}" ditambahkan pada ${namaJenisPenugasan(jenisPenugasan)}`,
          detail: [
            { label: 'Jenis penugasan', keterangan: namaJenisPenugasan(jenisPenugasan) },
            { label: 'Fase baru', sesudah: nama },
          ],
        })
      }
      setFaseForm(null)
    } catch (err) {
      setGalatFase(err instanceof Error ? err.message : String(err))
      try {
        await spiApprovalService.loadAll()
      } catch {
        /* galat pemuatan ulang diabaikan; galat simpan sudah ditampilkan */
      }
    } finally {
      setBusy(false)
      refresh()
    }
  }

  const hapusFaseTemplat = async (fase: SpiTemplateFase, langkahDiFase: SpiTemplateLangkah[]) => {
    const adaLaporanAkhir = langkahDiFase.some((l) => l.laporanAkhir)
    const peringatanAkhir = adaLaporanAkhir
      ? ' Fase ini memuat langkah laporan akhir; pilih penggantinya di Pengaturan Prosedur.'
      : ''
    const pesan = langkahDiFase.length > 0
      ? `Hapus fase "${fase.nama}" beserta ${langkahDiFase.length} langkahnya?${peringatanAkhir} Penugasan yang sudah ada tidak berubah.`
      : `Hapus fase "${fase.nama}"?`
    if (!window.confirm(pesan)) return

    const kunciDari = (l: SpiTemplateLangkah) =>
      l.kelompok && l.kelompok !== SPI_KUNCI_UMUM ? l.kelompok : l.kode
    const kunciLain = new Set(
      templateFases
        .filter((entry) => entry.fase.id !== fase.id)
        .flatMap((entry) => entry.langkahs)
        .map(kunciDari)
        .filter((k) => Boolean(k) && k !== SPI_KUNCI_UMUM),
    )
    const kunciHapus = [
      ...new Set(
        langkahDiFase
          .map(kunciDari)
          .filter((k) => Boolean(k) && k !== SPI_KUNCI_UMUM && !kunciLain.has(k)),
      ),
    ]

    if (formLangkah?.faseId === fase.id) setFormLangkah(null)
    const ok = await jalankanFase(async () => {
      await spiApprovalService.hapusFase(fase.id)
      for (const kunciBlok of kunciHapus) {
        const scope: SpiApprovalScope = {
          jenisDokumen: SPI_JENIS_DOKUMEN.outputLangkah,
          jenisPenugasan,
          kunciBlok,
        }
        if (spiApprovalService.stepsInScope(scope).length > 0) {
          await spiApprovalService.saveChain(scope, [])
        }
      }
    })
    if (ok) {
      const daftarKode = langkahDiFase.map((l) => l.kode || l.rincian).join(', ')
      riwayatKonfigurasiService.catat({
        area: 'Alur Persetujuan',
        aksi: 'Hapus fase',
        ringkasan: `Fase "${fase.nama}" dihapus dari ${namaJenisPenugasan(jenisPenugasan)} (${langkahDiFase.length} langkah)`,
        detail: [
          { label: 'Jenis penugasan', keterangan: namaJenisPenugasan(jenisPenugasan) },
          { label: 'Fase dihapus', sebelum: fase.nama },
          {
            label: 'Langkah ikut terhapus',
            keterangan: langkahDiFase.length > 0 ? `${langkahDiFase.length} langkah (${daftarKode})` : 'Tidak ada langkah',
          },
        ],
      })
    }
  }

  const geserFaseTemplat = async (fase: SpiTemplateFase, faseIndex: number, arah: -1 | 1) => {
    const tetangga = templateFases[faseIndex + arah]?.fase
    const ok = await jalankanFase(() => spiApprovalService.geserFase(fase.id, jenisPenugasan, arah))
    if (ok && tetangga) {
      riwayatKonfigurasiService.catat({
        area: 'Alur Persetujuan',
        aksi: 'Ubah urutan fase',
        ringkasan: `Urutan fase "${fase.nama}" digeser ${arah === -1 ? 'naik' : 'turun'} (${namaJenisPenugasan(jenisPenugasan)})`,
        detail: [
          { label: 'Jenis penugasan', keterangan: namaJenisPenugasan(jenisPenugasan) },
          { label: 'Fase', keterangan: fase.nama },
          { label: 'Posisi', sebelum: `Urutan ke-${faseIndex + 1}`, sesudah: `Urutan ke-${faseIndex + 1 + arah}` },
          { label: 'Bertukar dengan', keterangan: tetangga.nama },
        ],
      })
    }
  }

  const geserLangkahTemplat = async (
    fase: SpiTemplateFase,
    langkahDiFase: SpiTemplateLangkah[],
    langkah: SpiTemplateLangkah,
    stepIndex: number,
    arah: -1 | 1,
  ) => {
    const tetangga = langkahDiFase[stepIndex + arah]
    const ok = await jalankanFase(() => spiApprovalService.geserLangkah(langkah.id, fase.id, arah))
    if (ok && tetangga) {
      riwayatKonfigurasiService.catat({
        area: 'Alur Persetujuan',
        aksi: 'Ubah urutan langkah',
        ringkasan: `Langkah ${langkah.kode || langkah.rincian} digeser ${arah === -1 ? 'naik' : 'turun'} di fase ${fase.nama}`,
        detail: [
          { label: 'Jenis penugasan', keterangan: `${namaJenisPenugasan(jenisPenugasan)} · Fase ${fase.nama}` },
          { label: 'Langkah', keterangan: labelLangkahPenuh(langkah) },
          { label: 'Posisi', sebelum: `Urutan ke-${stepIndex + 1}`, sesudah: `Urutan ke-${stepIndex + 1 + arah}` },
          { label: 'Bertukar dengan', keterangan: labelLangkahPenuh(tetangga) },
        ],
      })
    }
  }

  const outputUmumScope = umumScope(SPI_JENIS_DOKUMEN.outputLangkah)
  const outputUmumIds = idsOf(outputUmumScope)

  const biayaScope: SpiApprovalScope = {
    jenisDokumen: SPI_JENIS_DOKUMEN.penugasan,
    jenisPenugasan,
    kunciBlok: KUNCI_REALISASI_BIAYA,
  }
  const biayaIds = idsOf(biayaScope)

  const extendUmumIds = idsOf(umumScope(SPI_JENIS_DOKUMEN.penugasan, KUNCI_EXTEND_DEADLINE))
  const extendPerJenisScope: SpiApprovalScope = {
    jenisDokumen: SPI_JENIS_DOKUMEN.penugasan,
    jenisPenugasan,
    kunciBlok: KUNCI_EXTEND_DEADLINE,
  }
  const extendKhususIds = idsOf(extendPerJenisScope)
  const extendMengikutiUmum = extendKhususIds.length === 0
  const extendIdsTampil = extendMengikutiUmum ? extendUmumIds : extendKhususIds

  const adalahAdvisory = jenisPenugasan === SPI_JENIS_PENUGASAN.advisory
  const judulPanelTindakLanjut = adalahAdvisory ? 'Saran' : 'Tindak lanjut temuan'
  const labelAkhirTindakLanjut = adalahAdvisory ? 'Saran disetujui' : 'Temuan ditutup'
  const tindakLanjutScope: SpiApprovalScope = {
    jenisDokumen: SPI_JENIS_DOKUMEN.tindakLanjutTemuan,
    jenisPenugasan,
    kunciBlok: SPI_KUNCI_UMUM,
  }
  const tindakLanjutIds = idsOf(tindakLanjutScope)

  const faseItems = buildFaseItems(templateFases)
  const daftarAksi = useMemo(
    () => ['Semua', ...new Set(riwayatAlur.map((item) => item.aksi))],
    [riwayatAlur],
  )
  const riwayatTampil = useMemo(() => {
    const q = cariRiwayat.trim().toLowerCase()
    return riwayatAlur.filter((item) => {
      if (filterAksi !== 'Semua' && item.aksi !== filterAksi) return false
      if (!q) return true
      const gabung = [
        item.ringkasan,
        item.aksi,
        item.oleh,
        ...item.detail.flatMap((d) => [d.label, d.sebelum ?? '', d.sesudah ?? '', d.keterangan ?? '']),
      ].join(' ').toLowerCase()
      return gabung.includes(q)
    })
  }, [riwayatAlur, filterAksi, cariRiwayat])
  const pagedRiwayat = useMemo(
    () => paginateItems(riwayatTampil, pageRiwayat, pageSizeRiwayat),
    [riwayatTampil, pageRiwayat, pageSizeRiwayat],
  )

  return (
    <div className="alur-page">
      <header className="alur-head">
        <h1>Alur Persetujuan</h1>
        <p>Urutan peran penyetuju untuk tiap jenis dokumen. Perubahan berlaku untuk pengajuan berikutnya dan tercatat di riwayat.</p>
      </header>

      <div className="alur-tabs" role="tablist" aria-label="Tampilan Alur Persetujuan">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'dokumen'}
          className={`alur-tab${tab === 'dokumen' ? ' is-active' : ''}`}
          onClick={() => setTab('dokumen')}
        >
          Alur dokumen utama
          <span className="alur-tab__count">{DOKUMEN_CARDS.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'langkah'}
          className={`alur-tab${tab === 'langkah' ? ' is-active' : ''}`}
          onClick={() => setTab('langkah')}
        >
          Alur langkah &amp; templat
          <span className="alur-tab__count">{faseItems.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'riwayat'}
          className={`alur-tab${tab === 'riwayat' ? ' is-active' : ''}`}
          onClick={() => setTab('riwayat')}
        >
          Riwayat perubahan
          <span className="alur-tab__count">{riwayatAlur.length}</span>
        </button>
      </div>

      {error && <div className="alur-alert" role="alert">{error}</div>}
      {loading && tab !== 'riwayat' && <p className="alur-muted">Memuat…</p>}

      {tab === 'riwayat' && (
        <section className="alur-card alur-history">
          <div className="alur-card__head">
            <div>
              <h2>Riwayat perubahan Alur Persetujuan</h2>
              <p>
                Mencatat setiap perubahan tahap penyetuju dokumen, larangan pengaju, realisasi biaya, fase, dan langkah
                templat lengkap dengan perbandingan sebelum dan sesudah.
              </p>
            </div>
            <span className="alur-badge">{riwayatTampil.length} catatan</span>
          </div>

          <div className="alur-history__toolbar">
            <input
              type="search"
              className="alur-input alur-history__search"
              value={cariRiwayat}
              onChange={(event) => { setCariRiwayat(event.target.value); setPageRiwayat(1) }}
              placeholder="Cari perubahan, langkah, peran, atau pelaku…"
              aria-label="Cari riwayat perubahan alur persetujuan"
            />
            <select
              className="alur-select"
              value={filterAksi}
              onChange={(event) => { setFilterAksi(event.target.value); setPageRiwayat(1) }}
              aria-label="Filter jenis aksi perubahan"
            >
              {daftarAksi.map((aksi) => (
                <option key={aksi} value={aksi}>{aksi === 'Semua' ? 'Semua jenis perubahan' : aksi}</option>
              ))}
            </select>
          </div>

          {riwayatTampil.length === 0 ? (
            <p className="alur-muted alur-empty">
              {riwayatAlur.length === 0
                ? 'Belum ada riwayat perubahan pada Alur Persetujuan. Setiap perubahan tahap, larangan pengaju, fase, atau langkah akan otomatis tercatat di sini.'
                : 'Tidak ada riwayat perubahan yang cocok dengan filter atau pencarian.'}
            </p>
          ) : (
            <>
            <ol className="alur-history__list">
              {pagedRiwayat.items.map((item) => (
                <li key={item.id} className="alur-history__item">
                  <div className="alur-history__head">
                    <span className="alur-history__aksi">{item.aksi}</span>
                    <span className="alur-history__oleh">{item.oleh}</span>
                    <time className="alur-history__time" dateTime={item.tanggal}>
                      {formatWaktuIndonesia(item.tanggal)}
                    </time>
                  </div>
                  <div className="alur-history__summary">{item.ringkasan}</div>
                  {item.detail.length > 0 && (
                    <dl className="alur-history__detail">
                      {item.detail.map((baris, idx) => (
                        <div className="alur-history__row" key={idx}>
                          <dt>{baris.label}</dt>
                          <dd>
                            {baris.sebelum !== undefined && baris.sesudah !== undefined ? (
                              <span className="alur-history__diff">
                                <span className="alur-history__val alur-history__val--before">{baris.sebelum}</span>
                                <span className="alur-arrow" aria-hidden="true"><ArrowRightIcon /></span>
                                <span className="alur-history__val alur-history__val--after">{baris.sesudah}</span>
                              </span>
                            ) : baris.sebelum !== undefined ? (
                              <span className="alur-history__val alur-history__val--before">{baris.sebelum}</span>
                            ) : baris.sesudah !== undefined ? (
                              <span className="alur-history__val alur-history__val--after">{baris.sesudah}</span>
                            ) : (
                              <span>{baris.keterangan}</span>
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </li>
              ))}
            </ol>
            <TablePagination
              totalItems={riwayatTampil.length}
              page={pagedRiwayat.safePage}
              pageSize={pageSizeRiwayat}
              onPageChange={setPageRiwayat}
              onPageSizeChange={setPageSizeRiwayat}
              pageSizeOptions={[5, 10, 20, 50]}
              itemLabel="riwayat"
            />
            </>
          )}

          <p className="alur-muted alur-history__note">
            Riwayat ini juga muncul di Pengaturan Prosedur → Riwayat perubahan. Saat ini catatan disimpan di browser
            perangkat ini sampai tabel Dataverse Riwayat Konfigurasi tersedia.
          </p>
        </section>
      )}

      {tab === 'dokumen' && !loading && (
        <div className="alur-doc-grid">
        {DOKUMEN_CARDS.map((card) => {
        const scope = umumScope(card.jenis, card.kunciBlok)
        const ids = idsOf(scope)
        const pakaiKetuaTim = bisaPakaiKetuaTim(card.jenis)
        const finalLabel = card.finalLabel ?? 'Final'
        return (
          <section className="alur-card" key={card.key}>
            <div className="alur-card__head">
              <div>
                <h2>{card.judul}</h2>
                <p>{card.deskripsi}</p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                {pakaiKetuaTim && (
                  <button
                    type="button"
                    className="alur-add alur-add--subtle"
                    disabled={busy}
                    title="Tambahkan tahap persetujuan ke Ketua Tim yang aktif di penugasan terkait"
                    onClick={() => void save(scope, [...ids, SPI_PERAN_KETUA_TIM_ID], { finalLabel })}
                  >
                    + Tahap Ketua Tim
                  </button>
                )}
                <button
                  type="button"
                  className="alur-add"
                  disabled={busy || !defaultRoleId}
                  onClick={() => void save(scope, [...ids, defaultRoleId], { finalLabel })}
                >
                  Tambah tahap
                </button>
              </div>
            </div>
            {ids.length === 0 ? (
              <p className="alur-muted">Belum ada tahap persetujuan.</p>
            ) : (
              <ApprovalChain
                ids={ids}
                roles={pakaiKetuaTim ? rolesDenganKetuaTim : roles}
                disabled={busy}
                finalLabel={finalLabel}
                onChange={(next) => void save(scope, next, { finalLabel })}
              />
            )}
            {(() => {
              const dilarang = spiApprovalService.laranganUntuk(card.jenis, card.kunciBlok)
              const sudah = new Set(dilarang.map((item) => item.peranId))
              const pilihan = roles.filter((role) => !sudah.has(role.id))
              const terpilih = pilihLarangan[card.key] && pilihan.some((r) => r.id === pilihLarangan[card.key])
                ? pilihLarangan[card.key]
                : (pilihan[0]?.id ?? '')
              return (
                <div className="alur-larang">
                  <h3>Peran yang tidak boleh mengajukan</h3>
                  {dilarang.length === 0 ? (
                    <p className="alur-muted">Belum ada larangan; semua peran dengan akses ubah boleh mengajukan.</p>
                  ) : (
                    <ul className="alur-larang__list">
                      {dilarang.map((item) => (
                        <li key={item.id} className="alur-larang__chip">
                          <span>{nameOf(item.peranId)}</span>
                          <button
                            type="button"
                            className="alur-icon alur-icon--chip alur-icon--remove"
                            disabled={busy}
                            aria-label={`Hapus larangan ${nameOf(item.peranId)}`}
                            onClick={() => void ubahLarangan(
                              card.key,
                              card.judul,
                              () => spiApprovalService.hapusLarangan(item.id),
                              { tambah: false, peranNama: nameOf(item.peranId) },
                            )}
                          >
                            <CloseIcon />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="alur-larang__add">
                    <select
                      className="alur-select"
                      value={terpilih}
                      disabled={busy || pilihan.length === 0}
                      aria-label={`Peran yang dilarang mengajukan ${card.judul}`}
                      onChange={(event) => setPilihLarangan({ ...pilihLarangan, [card.key]: event.target.value })}
                    >
                      {pilihan.map((role) => (
                        <option key={role.id} value={role.id}>{role.nama}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="alur-add alur-add--inline"
                      disabled={busy || !terpilih}
                      onClick={() => void ubahLarangan(
                        card.key,
                        card.judul,
                        () => spiApprovalService.tambahLarangan(card.jenis, terpilih, card.kunciBlok),
                        { tambah: true, peranNama: nameOf(terpilih) },
                      )}
                    >
                      {busy ? 'Menyimpan…' : 'Tambah larangan'}
                    </button>
                  </div>
                  {galatLarangan?.key === card.key && (
                    <div className="alur-alert" role="alert">Gagal menyimpan larangan: {galatLarangan.pesan}</div>
                  )}
                </div>
              )
            })()}
          </section>
        )
      })}
        </div>
      )}

      {tab === 'langkah' && !loading && (
        <section className="alur-card alur-card--langkah">
          <div className="alur-card__head">
            <div>
              <h2>Alur persetujuan per langkah penugasan</h2>
              <p className="alur-lead">
                Tiap blok berwarna adalah kelompok langkah yang diajukan dan disetujui bersama. Hapus tahap terakhir
                untuk menjadikan langkah tanpa persetujuan; tombol &ldquo;Tambah tahap&rdquo; mengaktifkannya kembali.
                Langkah tanpa warna tidak memerlukan persetujuan.
              </p>
            </div>
          </div>

          <div className="alur-toolbar">
            <div className="alur-segmented" role="tablist" aria-label="Jenis penugasan">
              {JENIS_PENUGASAN_OPTIONS.map((option) => {
                const aktif = jenisPenugasan === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="tab"
                    aria-selected={aktif}
                    className={`alur-segmented__btn${aktif ? ' is-active' : ''}`}
                    onClick={() => {
                      setFormLangkah(null)
                      setFaseForm(null)
                      setGalatFase(null)
                      setJenisPenugasan(option.value)
                    }}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
            <span className="alur-muted alur-toolbar__note">Berlaku untuk penugasan baru. Penugasan yang sudah ada tidak berubah.</span>
            <div className="alur-toolbar__right">
              {faseItems.length > 1 && (
                <button
                  type="button"
                  className="alur-add alur-add--inline alur-add--subtle"
                  onClick={() => {
                    const semuaTerbuka = faseItems.every(({ fase }, idx) => (openFases[fase.id] ?? idx === 0))
                    setOpenFases(Object.fromEntries(faseItems.map(({ fase }) => [fase.id, !semuaTerbuka])))
                  }}
                >
                  {faseItems.every(({ fase }, idx) => (openFases[fase.id] ?? idx === 0)) ? 'Tutup semua fase' : 'Buka semua fase'}
                </button>
              )}
              <button
                type="button"
                className="alur-btn-primary"
                disabled={busy}
                onClick={bukaFaseBaru}
              >
                + Tambah fase
              </button>
            </div>
          </div>

          <div className="alur-subgrid">
            <div className="alur-subpanel">
              <div className="alur-subpanel__title">Alur umum Output langkah</div>
              <p className="alur-subpanel__desc">
                Dipakai semua blok langkah yang belum diatur khusus. Perubahan di sini otomatis tersinkron dengan kartu Output langkah di atas.
              </p>
              <ApprovalChain
                ids={outputUmumIds}
                roles={rolesDenganKetuaTim}
                disabled={busy}
                finalLabel="Disetujui"
                onChange={(next) => void save(outputUmumScope, next, { finalLabel: 'Disetujui' })}
                trailing={
                  <>
                    <button
                      type="button"
                      className="alur-add alur-add--inline"
                      disabled={busy || !defaultRoleId}
                      onClick={() => void save(outputUmumScope, [...outputUmumIds, defaultRoleId], { finalLabel: 'Disetujui' })}
                    >
                      + Tambah tahap
                    </button>
                    <button
                      type="button"
                      className="alur-add alur-add--inline alur-add--subtle"
                      disabled={busy}
                      title="Tambahkan tahap persetujuan ke Ketua Tim yang aktif di penugasan terkait"
                      onClick={() => void save(outputUmumScope, [...outputUmumIds, SPI_PERAN_KETUA_TIM_ID], { finalLabel: 'Disetujui' })}
                    >
                      + Ketua Tim
                    </button>
                    {outputUmumIds.length === 0 && <span className="alur-follow alur-follow--warn">Belum diatur</span>}
                  </>
                }
              />
            </div>

            <div className="alur-subpanel">
              <div className="alur-subpanel__title">Realisasi biaya</div>
              <p className="alur-subpanel__desc">
                Penugasan tidak dapat diselesaikan sebelum realisasi biayanya disetujui lewat alur ini.
              </p>
              <ApprovalChain
                ids={biayaIds}
                roles={rolesDenganKetuaTim}
                disabled={busy}
                finalLabel="Realisasi biaya disetujui"
                onChange={(next) => void save(biayaScope, next)}
                trailing={
                  <>
                    <button
                      type="button"
                      className="alur-add alur-add--inline"
                      disabled={busy || !defaultRoleId}
                      onClick={() => void save(biayaScope, [...biayaIds, defaultRoleId])}
                    >
                      + Tambah tahap
                    </button>
                    <button
                      type="button"
                      className="alur-add alur-add--inline alur-add--subtle"
                      disabled={busy}
                      title="Tambahkan tahap persetujuan ke Ketua Tim yang aktif di penugasan terkait"
                      onClick={() => void save(biayaScope, [...biayaIds, SPI_PERAN_KETUA_TIM_ID])}
                    >
                      + Ketua Tim
                    </button>
                    {biayaIds.length === 0 && <span className="alur-follow alur-follow--warn">Belum diatur</span>}
                  </>
                }
              />
            </div>

            <div className="alur-subpanel">
              <div className="alur-subpanel__title">{judulPanelTindakLanjut}</div>
              <p className="alur-subpanel__desc">
                {adalahAdvisory
                  ? 'Dipakai saat ruang perbaikan diajukan persetujuan setelah sarannya dicatat. Disetujui tahap akhir otomatis menutup ruang perbaikan (Closed).'
                  : 'Dipakai saat temuan diajukan persetujuan setelah tindak lanjutnya dicatat. Disetujui tahap akhir otomatis menutup temuan (Closed).'}
              </p>
              <ApprovalChain
                ids={tindakLanjutIds}
                roles={rolesDenganKetuaTim}
                disabled={busy}
                finalLabel={labelAkhirTindakLanjut}
                onChange={(next) => void save(tindakLanjutScope, next, { finalLabel: labelAkhirTindakLanjut })}
                trailing={
                  <>
                    <button
                      type="button"
                      className="alur-add alur-add--inline"
                      disabled={busy || !defaultRoleId}
                      onClick={() => void save(tindakLanjutScope, [...tindakLanjutIds, defaultRoleId], { finalLabel: labelAkhirTindakLanjut })}
                    >
                      + Tambah tahap
                    </button>
                    <button
                      type="button"
                      className="alur-add alur-add--inline alur-add--subtle"
                      disabled={busy}
                      title="Tambahkan tahap persetujuan ke Ketua Tim yang aktif di penugasan terkait"
                      onClick={() => void save(tindakLanjutScope, [...tindakLanjutIds, SPI_PERAN_KETUA_TIM_ID], { finalLabel: labelAkhirTindakLanjut })}
                    >
                      + Ketua Tim
                    </button>
                    {tindakLanjutIds.length === 0 && <span className="alur-follow alur-follow--warn">Belum diatur</span>}
                  </>
                }
              />
            </div>

            <div className="alur-subpanel">
              <div className="alur-subpanel__title">Extend Deadline</div>
              <p className="alur-subpanel__desc">
                Dipakai saat pengajuan Extend Deadline penugasan maupun langkah untuk kategori ini. Bila tidak diatur khusus, otomatis mengikuti alur umum Extend Deadline di tab Alur dokumen utama.
              </p>
              <ApprovalChain
                ids={extendIdsTampil}
                roles={rolesDenganKetuaTim}
                disabled={busy}
                finalLabel="Extend disetujui"
                onChange={(next) => void save(extendPerJenisScope, next, { finalLabel: 'Extend disetujui' })}
                trailing={
                  <>
                    <button
                      type="button"
                      className="alur-add alur-add--inline"
                      disabled={busy || !defaultRoleId}
                      onClick={() => void save(extendPerJenisScope, [...extendIdsTampil, defaultRoleId], { finalLabel: 'Extend disetujui' })}
                    >
                      + Tambah tahap
                    </button>
                    <button
                      type="button"
                      className="alur-add alur-add--inline alur-add--subtle"
                      disabled={busy}
                      title="Tambahkan tahap persetujuan ke Ketua Tim yang aktif di penugasan terkait"
                      onClick={() => void save(extendPerJenisScope, [...extendIdsTampil, SPI_PERAN_KETUA_TIM_ID], { finalLabel: 'Extend disetujui' })}
                    >
                      + Ketua Tim
                    </button>
                    {extendIdsTampil.length === 0 ? (
                      <span className="alur-follow alur-follow--warn">Belum diatur</span>
                    ) : extendMengikutiUmum ? (
                      <span className="alur-follow">Mengikuti alur umum</span>
                    ) : (
                      <span className="alur-follow alur-follow--custom">Alur khusus</span>
                    )}
                  </>
                }
              />
            </div>
          </div>

          {faseItems.length === 0 && <p className="alur-muted alur-empty">Belum ada templat fase untuk jenis ini.</p>}

          <div className="alur-fases">
          {faseItems.map(({ fase, items }, faseIndex) => {
            const langkahDiFase = templateFases[faseIndex]?.langkahs ?? []
            const indexLangkah = new Map(langkahDiFase.map((langkah, idx) => [langkah.id, idx]))
            const isOpen = openFases[fase.id] ?? faseIndex === 0
            return (
            <div className={`alur-fase${isOpen ? '' : ' is-collapsed'}`} key={fase.id}>
              <div className="alur-fase__head">
                <button
                  type="button"
                  className="alur-fase__toggle"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFases((prev) => ({ ...prev, [fase.id]: !isOpen }))}
                >
                  <span className="alur-fase__no">{faseIndex + 1}</span>
                  <h3>{fase.nama}</h3>
                  <span className="alur-badge">{langkahDiFase.length} langkah</span>
                  <span className="alur-fase__chev">{isOpen ? '▾' : '▸'}</span>
                </button>
                <div className="alur-fase__actions">
                  <button
                    type="button"
                    className="alur-add alur-add--inline alur-add--subtle"
                    disabled={busy}
                    onClick={() => { setGalatFase(null); setFaseForm({ id: fase.id, nama: fase.nama }) }}
                  >
                    Ubah nama
                  </button>
                  <span className="alur-move-group" role="group" aria-label={`Urutan fase ${fase.nama}`}>
                    <button
                      type="button"
                      className="alur-icon alur-icon--up"
                      aria-label={`Naikkan fase ${fase.nama}`}
                      title="Naikkan fase"
                      disabled={busy || faseIndex === 0}
                      onClick={() => void geserFaseTemplat(fase, faseIndex, -1)}
                    >
                      <ArrowUpIcon />
                    </button>
                    <button
                      type="button"
                      className="alur-icon alur-icon--up"
                      aria-label={`Turunkan fase ${fase.nama}`}
                      title="Turunkan fase"
                      disabled={busy || faseIndex === faseItems.length - 1}
                      onClick={() => void geserFaseTemplat(fase, faseIndex, 1)}
                    >
                      <ArrowDownIcon />
                    </button>
                  </span>
                  <button
                    type="button"
                    className="alur-add alur-add--inline alur-add--danger"
                    disabled={busy}
                    onClick={() => void hapusFaseTemplat(fase, langkahDiFase)}
                  >
                    Hapus fase
                  </button>
                </div>
              </div>
              {isOpen && (
                <div className="alur-fase__body">
              {items.length === 0 && <p className="alur-muted alur-empty">Fase ini belum memiliki langkah.</p>}
              {items.map((item) => {
                if (item.type === 'free') {
                  const stepIndex = indexLangkah.get(item.langkah.id) ?? -1
                  const labelLangkah = item.langkah.kode || item.langkah.rincian
                  return (
                    <div className="alur-free" key={item.langkah.id}>
                      <span className="alur-step-label">
                        {item.langkah.kode && <span className="alur-kode">{item.langkah.kode}</span>}
                        <span className="alur-step-text">{item.langkah.rincian}</span>
                      </span>
                      <span className="alur-free__actions">
                        <span className="alur-free__note">Tanpa persetujuan</span>
                        <button
                          type="button"
                          className="alur-add alur-add--inline"
                          disabled={busy || !defaultRoleId || !item.langkah.kode}
                          onClick={() => void aktifkanDenganTahap(item.langkah)}
                        >
                          + Tambah tahap
                        </button>
                        <span className="alur-move-group" role="group" aria-label={`Urutan langkah ${labelLangkah}`}>
                          <button
                            type="button"
                            className="alur-icon alur-icon--up"
                            aria-label={`Naikkan langkah ${labelLangkah}`}
                            title="Naikkan langkah"
                            disabled={busy || stepIndex <= 0}
                            onClick={() => void geserLangkahTemplat(fase, langkahDiFase, item.langkah, stepIndex, -1)}
                          >
                            <ArrowUpIcon />
                          </button>
                          <button
                            type="button"
                            className="alur-icon alur-icon--up"
                            aria-label={`Turunkan langkah ${labelLangkah}`}
                            title="Turunkan langkah"
                            disabled={busy || stepIndex < 0 || stepIndex >= langkahDiFase.length - 1}
                            onClick={() => void geserLangkahTemplat(fase, langkahDiFase, item.langkah, stepIndex, 1)}
                          >
                            <ArrowDownIcon />
                          </button>
                        </span>
                        <button
                          type="button"
                          className="alur-add alur-add--inline alur-add--danger"
                          disabled={busy}
                          aria-label={`Hapus langkah ${item.langkah.kode}`}
                          onClick={() => void hapusLangkahTemplat(item.langkah, 0)}
                        >
                          Hapus
                        </button>
                      </span>
                    </div>
                  )
                }
                const { block, colorIndex } = item
                const color = BLOCK_COLORS[colorIndex % BLOCK_COLORS.length]
                const scope: SpiApprovalScope = {
                  jenisDokumen: SPI_JENIS_DOKUMEN.outputLangkah,
                  jenisPenugasan,
                  kunciBlok: block.key,
                }
                const custom = spiApprovalService.stepsInScope(scope)
                const ids = custom.length > 0 ? custom.map((step) => step.peranId) : outputUmumIds
                const joined = block.langkahs.length > 1
                return (
                  <div
                    className={`alur-block alur-block--tone-${colorIndex % BLOCK_COLORS.length}`}
                    key={block.key}
                    style={{
                      '--blk': color.bg,
                      '--blk-border': color.border,
                      '--blk-accent': color.accent,
                      '--blk-tint': color.tint,
                    } as React.CSSProperties}
                  >
                    {joined && block.kelompok && (
                      <div className="alur-block__group">Satu pengajuan: <strong>{block.kelompok}</strong></div>
                    )}
                    <div className="alur-block__steps">
                      {block.langkahs.map((langkah) => {
                        const stepIndex = indexLangkah.get(langkah.id) ?? -1
                        const labelLangkah = langkah.kode || langkah.rincian
                        return (
                          <div className="alur-block__step" key={langkah.id}>
                            <span className="alur-step-label">
                              {langkah.kode && <span className="alur-kode alur-kode--block">{langkah.kode}</span>}
                              <span className="alur-step-text">{langkah.rincian}</span>
                            </span>
                            <span className="alur-block__step-actions">
                              <span className="alur-move-group" role="group" aria-label={`Urutan langkah ${labelLangkah}`}>
                                <button
                                  type="button"
                                  className="alur-icon alur-icon--up"
                                  aria-label={`Naikkan langkah ${labelLangkah}`}
                                  title="Naikkan langkah"
                                  disabled={busy || stepIndex <= 0}
                                  onClick={() => void geserLangkahTemplat(fase, langkahDiFase, langkah, stepIndex, -1)}
                                >
                                  <ArrowUpIcon />
                                </button>
                                <button
                                  type="button"
                                  className="alur-icon alur-icon--up"
                                  aria-label={`Turunkan langkah ${labelLangkah}`}
                                  title="Turunkan langkah"
                                  disabled={busy || stepIndex < 0 || stepIndex >= langkahDiFase.length - 1}
                                  onClick={() => void geserLangkahTemplat(fase, langkahDiFase, langkah, stepIndex, 1)}
                                >
                                  <ArrowDownIcon />
                                </button>
                              </span>
                              <button
                                type="button"
                                className="alur-add alur-add--inline alur-add--danger"
                                disabled={busy}
                                aria-label={`Hapus langkah ${langkah.kode}`}
                                onClick={() => void hapusLangkahTemplat(langkah, block.langkahs.length - 1)}
                              >
                                Hapus
                              </button>
                            </span>
                          </div>
                        )
                      })}
                    </div>
                    <div className="alur-block__chain">
                      <ApprovalChain
                        ids={ids}
                        roles={rolesDenganKetuaTim}
                        disabled={busy}
                        finalLabel="Disetujui"
                        onChange={(next) => {
                          if (next.length === 0) {
                            void nonaktifkanBlok(scope, block.langkahs)
                            return
                          }
                          // Susunan yang sama dengan alur umum tidak perlu disimpan sebagai alur khusus.
                          const sameAsUmum = next.length === outputUmumIds.length && next.every((id, i) => id === outputUmumIds[i])
                          void simpanAlurBlok(scope, block, sameAsUmum && block.kelompok ? [] : next)
                        }}
                        trailing={
                          <>
                            <button
                              type="button"
                              className="alur-add alur-add--inline"
                              disabled={busy || !defaultRoleId}
                              onClick={() => void simpanAlurBlok(scope, block, [...ids, defaultRoleId])}
                            >
                              + Tambah tahap
                            </button>
                            <button
                              type="button"
                              className="alur-add alur-add--inline alur-add--subtle"
                              disabled={busy}
                              title="Tambahkan tahap persetujuan ke Ketua Tim yang aktif di penugasan terkait"
                              onClick={() => void simpanAlurBlok(scope, block, [...ids, SPI_PERAN_KETUA_TIM_ID])}
                            >
                              + Ketua Tim
                            </button>
                            <span className={`alur-follow${custom.length > 0 ? ' alur-follow--custom' : ''}`}>
                              {custom.length === 0 ? 'Mengikuti alur umum' : 'Alur khusus'}
                            </span>
                          </>
                        }
                      />
                    </div>
                  </div>
                )
              })}
              {formLangkah?.faseId === fase.id ? (
                <div className="alur-newstep">
                  <div className="alur-newstep__title">Tambah langkah wajib</div>
                  <div className="alur-newstep__fields">
                    <input
                      className="alur-input alur-input--kode"
                      placeholder="Kode (mis. 6.1.13)"
                      value={formLangkah.kode}
                      disabled={busy}
                      onChange={(e) => setFormLangkah({ ...formLangkah, kode: e.target.value })}
                    />
                    <input
                      className="alur-input alur-input--wide"
                      placeholder="Rincian prosedur"
                      value={formLangkah.rincian}
                      disabled={busy}
                      onChange={(e) => setFormLangkah({ ...formLangkah, rincian: e.target.value })}
                    />
                    <input
                      className="alur-input alur-input--wide"
                      placeholder="Deliverable (opsional)"
                      value={formLangkah.deliverable}
                      disabled={busy}
                      onChange={(e) => setFormLangkah({ ...formLangkah, deliverable: e.target.value })}
                    />
                  </div>
                  <div className="alur-newstep__footer">
                    <label className="alur-check">
                      <input
                        type="checkbox"
                        checked={formLangkah.perluPersetujuan}
                        disabled={busy}
                        onChange={(e) => setFormLangkah({ ...formLangkah, perluPersetujuan: e.target.checked })}
                      />
                      <span>Perlu persetujuan</span>
                    </label>
                    <div className="alur-newstep__actions">
                      <button type="button" className="alur-add alur-add--inline alur-add--subtle" disabled={busy} onClick={() => setFormLangkah(null)}>
                        Batal
                      </button>
                      <button type="button" className="alur-btn-primary" disabled={busy} onClick={() => void simpanLangkahWajib()}>
                        {busy ? 'Menyimpan…' : 'Simpan langkah'}
                      </button>
                    </div>
                  </div>
                  {galatLangkah && <span className="alur-error" role="alert">{galatLangkah}</span>}
                </div>
              ) : (
                <button
                  type="button"
                  className="alur-add-step"
                  disabled={busy}
                  onClick={() => {
                    setGalatLangkah(null)
                    setFormLangkah({ faseId: fase.id, kode: '', rincian: '', deliverable: '', perluPersetujuan: true })
                  }}
                >
                  + Tambah langkah wajib
                </button>
              )}
                </div>
              )}
            </div>
            )
          })}
          </div>
        </section>
      )}

      {faseForm && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={faseForm.id ? 'Ubah nama fase' : 'Tambah fase'}>
          <form
            className="modal alur-modal"
            onSubmit={(event) => {
              event.preventDefault()
              void simpanFase()
            }}
          >
            <div className="alur-modal__head">
              <h2>{faseForm.id ? 'Ubah nama fase' : 'Tambah fase'}</h2>
              <button type="button" className="alur-add" disabled={busy} onClick={() => setFaseForm(null)}>
                Tutup
              </button>
            </div>
            <label className="alur-modal__field">
              Nama fase
              <input
                value={faseForm.nama}
                disabled={busy}
                onChange={(event) => setFaseForm({ ...faseForm, nama: event.target.value })}
              />
            </label>
            {galatFase && <span className="alur-error" role="alert">{galatFase}</span>}
            <div className="alur-modal__actions">
              <button type="button" className="alur-add" disabled={busy} onClick={() => setFaseForm(null)}>
                Batal
              </button>
              <button type="submit" className="alur-btn-primary" disabled={busy}>
                {busy ? 'Menyimpan…' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

