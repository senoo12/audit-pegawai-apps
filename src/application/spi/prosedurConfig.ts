import { SPI_LEVEL, SPI_PAGES } from './spiTypes'

/**
 * Format berkas ekspor/impor Pengaturan Prosedur. Bentuknya mengikuti konfigurasi
 * awal (`seeds/seed-export.json`): roles, akses, pegawai, peranTim, tpl, final, flows.
 * Fungsi di sini murni (tanpa Dataverse) sehingga mudah diuji.
 */

export const JENIS_PENUGASAN_NAMA = ['Assurance', 'Advisory', 'Investigatif'] as const
export type JenisPenugasanNama = (typeof JENIS_PENUGASAN_NAMA)[number]

/** Kunci halaman di berkas -> label halaman di tabel Akses Peran. */
export const HALAMAN_KUNCI: { kunci: string; halaman: string }[] = [
  { kunci: 'beranda', halaman: SPI_PAGES.beranda },
  { kunci: 'renstra', halaman: SPI_PAGES.renstra },
  { kunci: 'universe', halaman: SPI_PAGES.auditUniverse },
  { kunci: 'penugasan', halaman: SPI_PAGES.penugasan },
  { kunci: 'temuan', halaman: SPI_PAGES.temuan },
  { kunci: 'berkas', halaman: SPI_PAGES.berkas },
  { kunci: 'persetujuan', halaman: SPI_PAGES.persetujuan },
  { kunci: 'alur', halaman: SPI_PAGES.alur },
  { kunci: 'prosedur', halaman: SPI_PAGES.prosedur },
  { kunci: 'ai', halaman: SPI_PAGES.ai },
  { kunci: 'dataAkun', halaman: SPI_PAGES.dataAkun },
]

/** Nama dokumen di berkas -> kode `asdp_spi_jenis_dokumen`. */
export const DOKUMEN_KODE: Record<string, number> = {
  'Audit Universe': 10,
  'Renstra Tahunan': 20,
  Penugasan: 30,
  'Output langkah': 40,
  'Tindak lanjut temuan': 50,
}

const LEVEL_TEKS: Record<string, number> = {
  '': SPI_LEVEL.tidakAda,
  lihat: SPI_LEVEL.lihat,
  edit: SPI_LEVEL.ubah,
  ubah: SPI_LEVEL.ubah,
}

export function levelKeTeks(level: number): string {
  if (level >= SPI_LEVEL.ubah) return 'edit'
  if (level >= SPI_LEVEL.lihat) return 'lihat'
  return ''
}

export interface LangkahConfig {
  kode: string
  rincian: string
  deliverable: string
  subKegiatanDari: string
  kelompok: string
  perluPersetujuan: boolean
}

export interface FaseConfig {
  nama: string
  langkah: LangkahConfig[]
}

export interface ProsedurConfig {
  versi: number
  roles: string[]
  /** peran -> kunci halaman -> level (0/1/2) */
  akses: Record<string, Record<string, number>>
  pegawai: string[]
  peranTim: string[]
  tpl: Partial<Record<JenisPenugasanNama, FaseConfig[]>>
  final: Partial<Record<JenisPenugasanNama, string>>
  /** nama dokumen -> daftar nama peran penyetuju (alur umum) */
  flows: Record<string, string[]>
}

export type HasilParse =
  | { ok: true; config: ProsedurConfig }
  | { ok: false; errors: string[] }

const MAKS_PANJANG = 500_000
const MAKS_ERROR = 15

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function daftarTeks(value: unknown, nama: string, errors: string[]): string[] {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    errors.push(`"${nama}" harus berupa daftar teks.`)
    return []
  }
  const hasil = value.map((item) => (item as string).trim()).filter(Boolean)
  if (new Set(hasil.map((item) => item.toLowerCase())).size !== hasil.length) {
    errors.push(`"${nama}" memuat nama ganda.`)
  }
  return hasil
}

/** Baca dan periksa teks JSON; tidak ada yang ditulis sebelum seluruh berkas lolos. */
export function parseKonfigurasi(teks: string): HasilParse {
  const errors: string[] = []
  const catat = (pesan: string) => {
    if (errors.length < MAKS_ERROR) errors.push(pesan)
  }
  if (!teks.trim()) return { ok: false, errors: ['Tempel JSON konfigurasi terlebih dulu.'] }
  if (teks.length > MAKS_PANJANG) return { ok: false, errors: ['Berkas terlalu besar (maksimal 500 KB).'] }

  let mentah: unknown
  try {
    mentah = JSON.parse(teks)
  } catch (err) {
    return { ok: false, errors: [`JSON tidak valid: ${err instanceof Error ? err.message : String(err)}`] }
  }
  if (!isRecord(mentah)) return { ok: false, errors: ['Isi berkas harus berupa objek JSON.'] }

  const roles = daftarTeks(mentah.roles, 'roles', errors)
  const pegawai = daftarTeks(mentah.pegawai, 'pegawai', errors)
  const peranTim = daftarTeks(mentah.peranTim, 'peranTim', errors)

  // ---- akses ----
  const akses: ProsedurConfig['akses'] = {}
  if (mentah.akses !== undefined) {
    if (!isRecord(mentah.akses)) {
      catat('"akses" harus berupa objek.')
    } else {
      for (const [peran, baris] of Object.entries(mentah.akses)) {
        if (!isRecord(baris)) {
          catat(`Akses untuk "${peran}" harus berupa objek.`)
          continue
        }
        akses[peran] = {}
        for (const [kunci, nilai] of Object.entries(baris)) {
          if (!HALAMAN_KUNCI.some((item) => item.kunci === kunci)) {
            catat(`Halaman tidak dikenal pada akses "${peran}": "${kunci}".`)
            continue
          }
          const level = typeof nilai === 'string' ? LEVEL_TEKS[nilai.trim().toLowerCase()] : undefined
          if (level === undefined) {
            catat(`Level akses "${peran}.${kunci}" harus "", "lihat", atau "edit".`)
            continue
          }
          akses[peran][kunci] = level
        }
      }
    }
  }

  // ---- templat ----
  const tpl: ProsedurConfig['tpl'] = {}
  if (mentah.tpl !== undefined) {
    if (!isRecord(mentah.tpl)) {
      catat('"tpl" harus berupa objek per jenis penugasan.')
    } else {
      for (const [jenis, daftarFase] of Object.entries(mentah.tpl)) {
        if (!JENIS_PENUGASAN_NAMA.includes(jenis as JenisPenugasanNama)) {
          catat(`Jenis penugasan tidak dikenal pada "tpl": "${jenis}".`)
          continue
        }
        if (!Array.isArray(daftarFase)) {
          catat(`"tpl.${jenis}" harus berupa daftar fase.`)
          continue
        }
        const fases: FaseConfig[] = []
        const kodeDipakai = new Set<string>()
        const namaFase = new Set<string>()
        daftarFase.forEach((fase, indexFase) => {
          const lokasi = `tpl.${jenis}[${indexFase}]`
          if (!Array.isArray(fase) || typeof fase[0] !== 'string' || !Array.isArray(fase[1])) {
            catat(`${lokasi} harus berbentuk [namaFase, [langkah...]].`)
            return
          }
          const nama = fase[0].trim()
          if (!nama) catat(`${lokasi}: nama fase kosong.`)
          if (namaFase.has(nama.toLowerCase())) catat(`${lokasi}: nama fase "${nama}" ganda.`)
          namaFase.add(nama.toLowerCase())
          const langkah: LangkahConfig[] = []
          fase[1].forEach((baris: unknown, indexLangkah: number) => {
            const lok = `${lokasi}.langkah[${indexLangkah}]`
            if (!Array.isArray(baris) || baris.length < 2 || baris.length > 6) {
              catat(`${lok} harus berupa [kode, rincian, deliverable?, sub-kegiatan?, kelompok?, tanpaPersetujuan?].`)
              return
            }
            const teksBaris = (i: number) => (typeof baris[i] === 'string' ? (baris[i] as string).trim() : '')
            const kode = teksBaris(0)
            const rincian = teksBaris(1)
            if (!rincian) {
              catat(`${lok}: rincian wajib diisi.`)
              return
            }
            // Kode boleh kosong (kolom opsional); yang terisi tidak boleh ganda.
            if (kode) {
              if (kodeDipakai.has(kode.toLowerCase())) catat(`${lok}: kode "${kode}" ganda pada jenis ${jenis}.`)
              kodeDipakai.add(kode.toLowerCase())
            }
            langkah.push({
              kode,
              rincian,
              deliverable: teksBaris(2),
              subKegiatanDari: teksBaris(3),
              kelompok: teksBaris(4),
              perluPersetujuan: !(baris[5] === 1 || baris[5] === true || baris[5] === '1'),
            })
          })
          fases.push({ nama, langkah })
        })
        tpl[jenis as JenisPenugasanNama] = fases
      }
    }
  }

  // ---- final (langkah laporan akhir) ----
  const final: ProsedurConfig['final'] = {}
  if (mentah.final !== undefined) {
    if (!isRecord(mentah.final)) {
      catat('"final" harus berupa objek per jenis penugasan.')
    } else {
      for (const [jenis, kode] of Object.entries(mentah.final)) {
        if (!JENIS_PENUGASAN_NAMA.includes(jenis as JenisPenugasanNama) || typeof kode !== 'string') {
          catat(`"final.${jenis}" tidak valid.`)
          continue
        }
        const fases = tpl[jenis as JenisPenugasanNama]
        if (fases && !fases.some((fase) => fase.langkah.some((l) => l.kode.toLowerCase() === kode.trim().toLowerCase()))) {
          catat(`"final.${jenis}" menunjuk kode ${kode} yang tidak ada di templat ${jenis}.`)
          continue
        }
        final[jenis as JenisPenugasanNama] = kode.trim()
      }
    }
  }

  // ---- alur umum ----
  const flows: ProsedurConfig['flows'] = {}
  if (mentah.flows !== undefined) {
    if (!isRecord(mentah.flows)) {
      catat('"flows" harus berupa objek per dokumen.')
    } else {
      for (const [dokumen, penyetuju] of Object.entries(mentah.flows)) {
        if (DOKUMEN_KODE[dokumen] === undefined) {
          catat(`Dokumen tidak dikenal pada "flows": "${dokumen}".`)
          continue
        }
        const daftar = daftarTeks(penyetuju, `flows.${dokumen}`, errors)
        if (daftar.length === 0) catat(`"flows.${dokumen}" minimal berisi satu penyetuju.`)
        flows[dokumen] = daftar
      }
    }
  }

  // ---- konsistensi antar bagian ----
  const namaPeranTersedia = new Set(roles.map((nama) => nama.toLowerCase()))
  for (const peran of Object.keys(akses)) {
    if (!namaPeranTersedia.has(peran.toLowerCase())) catat(`Akses menyebut peran "${peran}" yang tidak ada di "roles".`)
  }
  for (const [dokumen, daftar] of Object.entries(flows)) {
    for (const peran of daftar) {
      if (!namaPeranTersedia.has(peran.toLowerCase())) catat(`Alur "${dokumen}" menyebut peran "${peran}" yang tidak ada di "roles".`)
    }
  }

  if (errors.length > 0) return { ok: false, errors }
  const versi = typeof mentah.versi === 'number' ? mentah.versi : 1
  return { ok: true, config: { versi, roles, akses, pegawai, peranTim, tpl, final, flows } }
}

/** Bentuk teks ekspor (mengikuti format konfigurasi awal). */
export function serialisasiKonfigurasi(config: ProsedurConfig): string {
  const akses: Record<string, Record<string, string>> = {}
  for (const [peran, baris] of Object.entries(config.akses)) {
    akses[peran] = {}
    for (const { kunci } of HALAMAN_KUNCI) akses[peran][kunci] = levelKeTeks(baris[kunci] ?? 0)
  }
  const tpl: Record<string, unknown> = {}
  for (const jenis of JENIS_PENUGASAN_NAMA) {
    const fases = config.tpl[jenis]
    if (!fases) continue
    tpl[jenis] = fases.map((fase) => [
      fase.nama,
      fase.langkah.map((l) => [l.kode, l.rincian, l.deliverable, l.subKegiatanDari, l.kelompok, l.perluPersetujuan ? 0 : 1]),
    ])
  }
  return JSON.stringify(
    {
      format: 'spi-prosedur',
      versi: config.versi,
      roles: config.roles,
      akses,
      pegawai: config.pegawai,
      peranTim: config.peranTim,
      tpl,
      final: config.final,
      flows: config.flows,
    },
    null,
    1,
  )
}

export interface RingkasanImpor {
  peran: number
  peranPerluDibuat: string[]
  akses: number
  fase: number
  langkah: number
  jenisTemplat: string[]
  alur: number
  pegawaiBaru: string[]
  peranTimBaru: string[]
}

/** Ringkasan untuk konfirmasi sebelum menulis; `ada*` = nama yang sudah ada di Dataverse. */
export function ringkasImpor(
  config: ProsedurConfig,
  ada: { peran: string[]; pegawai: string[]; peranTim: string[] },
): RingkasanImpor {
  const ke = (daftar: string[]) => new Set(daftar.map((nama) => nama.toLowerCase()))
  const adaPeran = ke(ada.peran)
  const adaPegawai = ke(ada.pegawai)
  const adaPeranTim = ke(ada.peranTim)
  const jenis = Object.keys(config.tpl)
  const fases = jenis.flatMap((j) => config.tpl[j as JenisPenugasanNama] ?? [])
  return {
    peran: config.roles.length,
    peranPerluDibuat: config.roles.filter((nama) => !adaPeran.has(nama.toLowerCase())),
    akses: Object.keys(config.akses).length,
    fase: fases.length,
    langkah: fases.reduce((jumlah, fase) => jumlah + fase.langkah.length, 0),
    jenisTemplat: jenis,
    alur: Object.keys(config.flows).length,
    pegawaiBaru: config.pegawai.filter((nama) => !adaPegawai.has(nama.toLowerCase())),
    peranTimBaru: config.peranTim.filter((nama) => !adaPeranTim.has(nama.toLowerCase())),
  }
}
