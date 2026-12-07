import type { SpiAccessService } from './SpiAccessService'
import type { SpiApprovalService } from './SpiApprovalService'
import type { SpiDataService } from './SpiDataService'
import {
  DOKUMEN_KODE,
  HALAMAN_KUNCI,
  JENIS_PENUGASAN_NAMA,
  serialisasiKonfigurasi,
  type JenisPenugasanNama,
  type ProsedurConfig,
} from './prosedurConfig'
import { SPI_KUNCI_UMUM, SPI_LEVEL } from './spiTypes'

const KODE_JENIS: Record<JenisPenugasanNama, number> = { Assurance: 10, Advisory: 20, Investigatif: 30 }

/**
 * Ekspor dan impor konfigurasi Pengaturan Prosedur. Impor menulis berurutan
 * (peran, akses, pegawai, peran tim, templat, alur) dan TIDAK atomik: bila satu
 * langkah gagal, langkah sebelumnya tetap tersimpan dan galatnya dilaporkan.
 */
export class ProsedurConfigService {
  private readonly access: SpiAccessService
  private readonly approval: SpiApprovalService
  private readonly data: SpiDataService

  constructor(access: SpiAccessService, approval: SpiApprovalService, data: SpiDataService) {
    this.access = access
    this.approval = approval
    this.data = data
  }

  private async muatSemua(): Promise<void> {
    await Promise.all([this.access.load(true), this.approval.loadAll()])
  }

  async ekspor(): Promise<string> {
    await this.muatSemua()
    const [pegawai, peranTim] = await Promise.all([this.data.listPegawaiOptions(), this.data.listPeranTimOptions()])
    const roles = this.access.roles()
    const rules = this.access.allRules()

    const akses: ProsedurConfig['akses'] = {}
    for (const role of roles.filter((item) => !item.bawaanSistem)) {
      akses[role.nama] = {}
      for (const { kunci, halaman } of HALAMAN_KUNCI) {
        akses[role.nama][kunci] = rules.find((r) => r.peranId === role.id && r.halaman === halaman)?.level ?? 0
      }
    }

    const tpl: ProsedurConfig['tpl'] = {}
    const final: ProsedurConfig['final'] = {}
    for (const jenis of JENIS_PENUGASAN_NAMA) {
      const fases = this.approval.templateFor(KODE_JENIS[jenis])
      tpl[jenis] = fases.map(({ fase, langkahs }) => ({
        nama: fase.nama,
        langkah: langkahs.map((l) => ({
          kode: l.kode,
          rincian: l.rincian,
          deliverable: l.deliverable,
          subKegiatanDari: l.subKegiatanDari,
          kelompok: l.kelompok === SPI_KUNCI_UMUM ? '' : l.kelompok,
          perluPersetujuan: l.perluPersetujuan,
        })),
      }))
      const akhir = fases.flatMap(({ langkahs }) => langkahs).find((l) => l.laporanAkhir)
      if (akhir) final[jenis] = akhir.kode
    }

    const flows: ProsedurConfig['flows'] = {}
    for (const [nama, kode] of Object.entries(DOKUMEN_KODE)) {
      flows[nama] = this.approval
        .stepsInScope({ jenisDokumen: kode, jenisPenugasan: null, kunciBlok: SPI_KUNCI_UMUM })
        .map((step) => step.peranPenyetuju)
    }

    return serialisasiKonfigurasi({
      versi: 1,
      roles: roles.map((role) => role.nama),
      akses,
      pegawai: pegawai.map((item) => item.nama),
      peranTim: peranTim.map((item) => item.nama),
      tpl,
      final,
      flows,
    })
  }

  /** Nama yang sudah ada di Dataverse, untuk ringkasan sebelum impor. */
  async namaYangAda(): Promise<{ peran: string[]; pegawai: string[]; peranTim: string[] }> {
    await this.access.load(true)
    const [pegawai, peranTim] = await Promise.all([this.data.listPegawaiOptions(), this.data.listPeranTimOptions()])
    return {
      peran: this.access.roles().map((role) => role.nama),
      pegawai: pegawai.map((item) => item.nama),
      peranTim: peranTim.map((item) => item.nama),
    }
  }

  async terapkan(config: ProsedurConfig, laporkan: (pesan: string) => void): Promise<string[]> {
    const catatan: string[] = []
    await this.muatSemua()

    // 1. Peran yang belum ada dibuat; peran yang tidak disebut berkas dibiarkan.
    for (const nama of config.roles) {
      if (this.access.roles().some((role) => role.nama.toLowerCase() === nama.toLowerCase())) continue
      laporkan(`Membuat peran ${nama}…`)
      await this.access.buatPeran(nama)
      catatan.push(`Peran dibuat: ${nama}`)
    }
    const tidakDisebut = this.access.roles().filter(
      (role) => !role.bawaanSistem && !config.roles.some((nama) => nama.toLowerCase() === role.nama.toLowerCase()),
    )
    if (tidakDisebut.length > 0) catatan.push(`Peran tidak disebut berkas (dibiarkan): ${tidakDisebut.map((r) => r.nama).join(', ')}`)

    // 2. Akses: halaman yang tidak disebut diperlakukan sebagai "tidak ada".
    const perubahan: { role: ReturnType<SpiAccessService['roles']>[number]; halaman: string; level: number }[] = []
    const rules = this.access.allRules()
    for (const [namaPeran, baris] of Object.entries(config.akses)) {
      const role = this.access.roles().find((item) => item.nama.toLowerCase() === namaPeran.toLowerCase())
      if (!role || role.bawaanSistem) continue
      for (const { kunci, halaman } of HALAMAN_KUNCI) {
        const level = baris[kunci] ?? SPI_LEVEL.tidakAda
        const sekarang = rules.find((r) => r.peranId === role.id && r.halaman === halaman)?.level ?? SPI_LEVEL.tidakAda
        if (sekarang !== level) perubahan.push({ role, halaman, level })
      }
    }
    if (perubahan.length > 0) {
      laporkan(`Menyimpan ${perubahan.length} perubahan akses…`)
      await this.access.aturLevelBanyak(perubahan)
    }
    catatan.push(`Akses diperbarui: ${perubahan.length} sel berubah`)

    // 3. Pegawai dan peran tim: hanya menambah yang belum ada.
    const ada = await this.namaYangAda()
    const adaPegawai = new Set(ada.pegawai.map((n) => n.toLowerCase()))
    for (const nama of config.pegawai) {
      if (adaPegawai.has(nama.toLowerCase())) continue
      laporkan(`Menambah pegawai ${nama}…`)
      await this.data.createPegawai(nama)
      catatan.push(`Pegawai ditambah: ${nama}`)
    }
    const adaPeranTim = new Set(ada.peranTim.map((n) => n.toLowerCase()))
    for (const nama of config.peranTim) {
      if (adaPeranTim.has(nama.toLowerCase())) continue
      laporkan(`Menambah peran tim ${nama}…`)
      await this.data.createPeranTim(nama)
      catatan.push(`Peran tim ditambah: ${nama}`)
    }

    // 4. Templat: diganti per jenis penugasan yang ada di berkas.
    for (const jenis of JENIS_PENUGASAN_NAMA) {
      const fases = config.tpl[jenis]
      if (!fases) continue
      laporkan(`Mengganti templat ${jenis}…`)
      await this.approval.gantiTemplat(KODE_JENIS[jenis], fases, config.final[jenis])
      catatan.push(`Templat ${jenis} diganti: ${fases.length} fase`)
    }

    // 5. Alur umum per dokumen.
    for (const [dokumen, penyetuju] of Object.entries(config.flows)) {
      laporkan(`Menyimpan alur ${dokumen}…`)
      const ids = penyetuju.map((nama) => {
        const role = this.access.roles().find((item) => item.nama.toLowerCase() === nama.toLowerCase())
        if (!role) throw new Error(`Peran penyetuju "${nama}" pada alur ${dokumen} tidak ditemukan.`)
        return role.id
      })
      await this.approval.saveChain(
        { jenisDokumen: DOKUMEN_KODE[dokumen], jenisPenugasan: null, kunciBlok: SPI_KUNCI_UMUM },
        ids,
      )
      catatan.push(`Alur ${dokumen}: ${penyetuju.join(' → ')}`)
    }
    return catatan
  }
}
