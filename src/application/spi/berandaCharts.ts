import { penugasanTerealisasiIds, potongTanggal, statusLangkah, statusPenugasan } from './berandaCalculator'
import { NAMA_JENIS_DOKUMEN, type BerandaData } from './berandaTypes'

export interface DonutSegmen {
  key: string
  label: string
  nilai: number
  persen: number
  warna: string
}

export interface RisikoBarItem {
  key: string
  label: string
  nilai: number
  persen: number
  warna: string
}

export interface StatusTemuanBarItem {
  key: string
  label: string
  nilai: number
  persen: number
  warna: string
}

export interface TrenBulananItem {
  bulanKey: string
  label: string
  diajukan: number
  disetujui: number
  ditolak: number
  total: number
}

export interface DokumenPersetujuanBarItem {
  jenis: number
  label: string
  disetujui: number
  menunggu: number
  ditolak: number
  total: number
}

export interface ProgresBarItem {
  id: string
  nama: string
  progres: number
  selesai: number
  total: number
  statusLabel: string
  warna: string
}

export interface BerandaChartsModel {
  statusPenugasan: DonutSegmen[]
  totalPenugasan: number
  risikoTemuan: RisikoBarItem[]
  statusTemuan: StatusTemuanBarItem[]
  totalTemuan: number
  persenTemuanClosed: number
  trenAktivitas: TrenBulananItem[]
  persetujuanPerDokumen: DokumenPersetujuanBarItem[]
  progresPenugasan: ProgresBarItem[]
}

const BULAN_SINGKAT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

function persen(nilai: number, total: number): number {
  return total === 0 ? 0 : Math.round((nilai / total) * 100)
}

function geserBulan(tahun: number, bulan1Based: number, offset: number): { tahun: number; bulan: number } {
  const idx = tahun * 12 + (bulan1Based - 1) + offset
  return { tahun: Math.floor(idx / 12), bulan: (idx % 12) + 1 }
}

function buatKunciBulan(tahun: number, bulan: number): string {
  return `${tahun}-${String(bulan).padStart(2, '0')}`
}

function labelBulan(tahun: number, bulan: number): string {
  const nama = BULAN_SINGKAT[bulan - 1] ?? String(bulan)
  return `${nama} '${String(tahun).slice(-2)}`
}

/**
 * Hitung seluruh dataset grafik dashboard Beranda secara murni dari `BerandaData`.
 */
export function susunDataGrafikBeranda(data: BerandaData, hariIni: string): BerandaChartsModel {
  // 1. Distribusi status penugasan
  let selesai = 0
  let berjalan = 0
  let terlambat = 0
  let belumDisetujui = 0

  const terealisasiIds = penugasanTerealisasiIds(data.persetujuan)
  const progresPenugasan: ProgresBarItem[] = []

  for (const p of data.penugasan) {
    const st = statusPenugasan(p, hariIni, terealisasiIds)
    const sudahSelesai = st.kind === 'selesai' || st.kind === 'terealisasi'
    if (sudahSelesai) selesai += 1
    else if (st.kind === 'terlambat') terlambat += 1
    else if (st.kind === 'berjalan') berjalan += 1
    else belumDisetujui += 1

    const totalLangkah = p.langkah.length
    const selesaiLangkah = sudahSelesai
      ? totalLangkah
      : p.langkah.filter((l) => {
        const k = statusLangkah(l, hariIni).kind
        return k === 'selesaiTepatWaktu' || k === 'selesaiTerlambat'
      }).length
    const pct = sudahSelesai
      ? 100
      : totalLangkah === 0 ? 0 : Math.round((selesaiLangkah / totalLangkah) * 100)
    const warna = sudahSelesai
      ? '#34d399'
      : st.kind === 'terlambat'
        ? '#ff5c82'
        : st.kind === 'berjalan'
          ? '#38bdf8'
          : '#a78bfa'

    progresPenugasan.push({
      id: p.id,
      nama: p.nama,
      progres: pct,
      selesai: selesaiLangkah,
      total: totalLangkah,
      statusLabel: st.label,
      warna,
    })
  }

  progresPenugasan.sort((a, b) => b.progres - a.progres || a.nama.localeCompare(b.nama))

  const totalPenugasan = data.penugasan.length
  const statusPenugasanSegmen: DonutSegmen[] = [
    { key: 'berjalan', label: 'Berjalan', nilai: berjalan, persen: persen(berjalan, totalPenugasan), warna: '#38bdf8' },
    { key: 'terlambat', label: 'Terlambat', nilai: terlambat, persen: persen(terlambat, totalPenugasan), warna: '#ff5c82' },
    { key: 'selesai', label: 'Selesai / Terealisasi', nilai: selesai, persen: persen(selesai, totalPenugasan), warna: '#34d399' },
    { key: 'belum', label: 'Draf / Menunggu', nilai: belumDisetujui, persen: persen(belumDisetujui, totalPenugasan), warna: '#a78bfa' },
  ]

  // 2. Temuan per risiko & status
  const totalTemuan = data.temuan.length
  const tinggi = data.temuan.filter((t) => t.tingkatRisiko === 10).length
  const sedang = data.temuan.filter((t) => t.tingkatRisiko === 20).length
  const rendah = data.temuan.filter((t) => t.tingkatRisiko === 30).length

  const risikoTemuan: RisikoBarItem[] = [
    { key: 'tinggi', label: 'Mayor', nilai: tinggi, persen: persen(tinggi, totalTemuan), warna: '#ff5c82' },
    { key: 'sedang', label: 'Minor', nilai: sedang, persen: persen(sedang, totalTemuan), warna: '#fbbf24' },
    { key: 'rendah', label: 'Catatan', nilai: rendah, persen: persen(rendah, totalTemuan), warna: '#34d399' },
  ]

  const tOpen = data.temuan.filter((t) => t.status === 10).length
  const tProses = data.temuan.filter((t) => t.status === 20).length
  const tVerif = data.temuan.filter((t) => t.status === 30).length
  const tClosed = data.temuan.filter((t) => t.status === 40).length

  const statusTemuan: StatusTemuanBarItem[] = [
    { key: 'open', label: 'Open', nilai: tOpen, persen: persen(tOpen, totalTemuan), warna: '#94a3b8' },
    { key: 'proses', label: 'Dalam proses', nilai: tProses, persen: persen(tProses, totalTemuan), warna: '#38bdf8' },
    { key: 'verifikasi', label: 'Menunggu verifikasi', nilai: tVerif, persen: persen(tVerif, totalTemuan), warna: '#fbbf24' },
    { key: 'closed', label: 'Closed', nilai: tClosed, persen: persen(tClosed, totalTemuan), warna: '#34d399' },
  ]

  // 3. Tren aktivitas persetujuan 6 bulan terakhir
  const logDenganBulan = data.log
    .map((entri) => {
      const tgl = potongTanggal(entri.waktuAsli) || potongTanggal(entri.tanggal)
      return tgl ? { bulanKey: tgl.slice(0, 7), keputusan: entri.keputusan } : null
    })
    .filter((item): item is { bulanKey: string; keputusan: number } => item !== null)

  const dasarTanggal = potongTanggal(hariIni) || '2026-01-01'
  let akhirTahun = Number(dasarTanggal.slice(0, 4))
  let akhirBulan = Number(dasarTanggal.slice(5, 7))

  // Bila 6 bulan terakhir dari hariIni kosong tetapi ada log historis, geser jendela ke bulan log terbaru.
  const kunciJendelaHariIni = new Set(
    Array.from({ length: 6 }, (_, i) => {
      const m = geserBulan(akhirTahun, akhirBulan, i - 5)
      return buatKunciBulan(m.tahun, m.bulan)
    }),
  )
  const adaDiJendelaKini = logDenganBulan.some((item) => kunciJendelaHariIni.has(item.bulanKey))
  if (!adaDiJendelaKini && logDenganBulan.length > 0) {
    const terbaru = logDenganBulan.map((item) => item.bulanKey).sort().at(-1)!
    akhirTahun = Number(terbaru.slice(0, 4))
    akhirBulan = Number(terbaru.slice(5, 7))
  }

  const trenAktivitas: TrenBulananItem[] = Array.from({ length: 6 }, (_, i) => {
    const { tahun, bulan } = geserBulan(akhirTahun, akhirBulan, i - 5)
    const bulanKey = buatKunciBulan(tahun, bulan)
    let diajukan = 0
    let disetujui = 0
    let ditolak = 0
    for (const item of logDenganBulan) {
      if (item.bulanKey !== bulanKey) continue
      if (item.keputusan === 10) diajukan += 1
      else if (item.keputusan === 20) disetujui += 1
      else if (item.keputusan === 30) ditolak += 1
    }
    return {
      bulanKey,
      label: labelBulan(tahun, bulan),
      diajukan,
      disetujui,
      ditolak,
      total: diajukan + disetujui + ditolak,
    }
  })

  // 4. Persetujuan per jenis dokumen (kecualikan yang dihapus status 50)
  const jenisUrut = [10, 20, 30, 40, 50]
  const persetujuanPerDokumen: DokumenPersetujuanBarItem[] = jenisUrut.map((jenis) => {
    const cocok = data.persetujuan.filter((p) => p.jenisDokumen === jenis && p.status !== 50)
    const disetujuiCount = cocok.filter((p) => p.status === 20).length
    const menungguCount = cocok.filter((p) => p.status === 10).length
    const ditolakCount = cocok.filter((p) => p.status === 30).length
    return {
      jenis,
      label: NAMA_JENIS_DOKUMEN[jenis] ?? `Jenis ${jenis}`,
      disetujui: disetujuiCount,
      menunggu: menungguCount,
      ditolak: ditolakCount,
      total: disetujuiCount + menungguCount + ditolakCount,
    }
  })

  return {
    statusPenugasan: statusPenugasanSegmen,
    totalPenugasan,
    risikoTemuan,
    statusTemuan,
    totalTemuan,
    persenTemuanClosed: persen(tClosed, totalTemuan),
    trenAktivitas,
    persetujuanPerDokumen,
    progresPenugasan,
  }
}
