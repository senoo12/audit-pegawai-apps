/**
 * Layanan pembersihan data transaksi SPI (khusus Superuser).
 *
 * Hanya menyentuh 16 tabel transaksi/operasional SPI dalam urutan anak → induk.
 * Tabel master/konfigurasi (peran, akses peran, peran tim, jabatan-peran,
 * pegawai, jabatan, divisi, alur persetujuan, larangan pengaju, templat fase,
 * templat langkah) serta tabel lama `cr123_*` TIDAK pernah disentuh.
 */

export const RESET_TABLE_ORDER = [
  { key: 'logAi', label: 'Log AI', tableName: 'asdp_spi_log_ais' },
  { key: 'komentar', label: 'Komentar', tableName: 'asdp_spi_komentars' },
  { key: 'persetujuanLog', label: 'Log Persetujuan', tableName: 'asdp_spi_persetujuan_logs' },
  { key: 'persetujuanTahap', label: 'Tahap Persetujuan', tableName: 'asdp_spi_persetujuan_tahaps' },
  { key: 'persetujuan', label: 'Persetujuan', tableName: 'asdp_spi_persetujuans' },
  { key: 'berkas', label: 'Berkas Audit & Dokumen', tableName: 'asdp_spi_berkases' },
  { key: 'tindakLanjut', label: 'Tindak Lanjut Temuan', tableName: 'asdp_spi_tindak_lanjuts' },
  { key: 'temuan', label: 'Temuan Audit', tableName: 'asdp_spi_temuans' },
  { key: 'langkah', label: 'Langkah Penugasan', tableName: 'asdp_spi_langkahs' },
  { key: 'timPenugasan', label: 'Tim Penugasan', tableName: 'asdp_spi_tim_penugasans' },
  { key: 'penugasanAlur', label: 'Salinan Alur Penugasan', tableName: 'asdp_spi_penugasan_alurs' },
  { key: 'penugasan', label: 'Penugasan', tableName: 'asdp_spi_penugasans' },
  { key: 'renstraItem', label: 'Item PKAIT', tableName: 'asdp_spi_renstra_items' },
  { key: 'renstra', label: 'PKAIT (Program Kerja Audit Internal Tahunan)', tableName: 'asdp_spi_renstras' },
  { key: 'auditUniverse', label: 'Audit Universe', tableName: 'asdp_spi_audit_universes' },
  { key: 'universeVersi', label: 'Versi Audit Universe', tableName: 'asdp_spi_universe_versis' },
] as const

export type ResetTableKey = (typeof RESET_TABLE_ORDER)[number]['key']

export interface ResetTableCount {
  key: ResetTableKey
  label: string
  tableName: string
  jumlah: number
  galat?: string
}

export interface ResetTableOutcome {
  key: ResetTableKey
  label: string
  tableName: string
  dihapus: number
  gagal: number
  galat: string[]
}

export interface ResetDataResult {
  rincian: ResetTableOutcome[]
  totalDihapus: number
  totalGagal: number
}

export interface SpiResetDataRepository {
  listIds(key: ResetTableKey): Promise<string[]>
  deleteById(key: ResetTableKey, id: string): Promise<void>
}

export const RESET_CONFIRMATION_PHRASE = 'HAPUS DATA'

const MAX_PASSES_PER_TABLE = 20
const DELETE_BATCH_SIZE = 5

function isNotFoundError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error)
  return /does not exist|404|not\s*found/i.test(msg)
}

function errorText(error: unknown): string {
  return error instanceof Error && error.message ? error.message : String(error)
}

export class SpiResetDataService {
  private readonly repo: SpiResetDataRepository

  constructor(repo: SpiResetDataRepository) {
    this.repo = repo
  }

  /** Hitung jumlah baris saat ini pada tiap tabel transaksi yang akan dihapus. */
  async hitungRingkasan(): Promise<{ baris: ResetTableCount[]; total: number }> {
    const baris = await Promise.all(
      RESET_TABLE_ORDER.map(async (target): Promise<ResetTableCount> => {
        try {
          const ids = await this.repo.listIds(target.key)
          return { ...target, jumlah: ids.length }
        } catch (err) {
          return { ...target, jumlah: 0, galat: errorText(err) }
        }
      }),
    )
    const total = baris.reduce((acc, item) => acc + item.jumlah, 0)
    return { baris, total }
  }

  /**
   * Hapus seluruh baris pada 16 tabel transaksi secara berurutan (anak → induk).
   * Bila satu baris sudah terhapus otomatis (cascade), dianggap selesai.
   */
  async hapusSemuaDataTransaksi(
    laporkan?: (pesan: string) => void,
  ): Promise<ResetDataResult> {
    const rincian: ResetTableOutcome[] = []

    for (let i = 0; i < RESET_TABLE_ORDER.length; i += 1) {
      const target = RESET_TABLE_ORDER[i]
      const outcome: ResetTableOutcome = {
        key: target.key,
        label: target.label,
        tableName: target.tableName,
        dihapus: 0,
        gagal: 0,
        galat: [],
      }

      laporkan?.(`(${i + 1}/${RESET_TABLE_ORDER.length}) Memeriksa ${target.label}…`)

      const sudahDiproses = new Set<string>()

      for (let pass = 0; pass < MAX_PASSES_PER_TABLE; pass += 1) {
        let ids: string[]
        try {
          ids = await this.repo.listIds(target.key)
        } catch (err) {
          outcome.gagal += 1
          outcome.galat.push(`Gagal membaca ${target.tableName}: ${errorText(err)}`)
          break
        }

        const kandidat = ids.filter((id) => id && !sudahDiproses.has(id))
        if (kandidat.length === 0) break

        let terhapusPadaPass = 0

        for (let offset = 0; offset < kandidat.length; offset += DELETE_BATCH_SIZE) {
          const batch = kandidat.slice(offset, offset + DELETE_BATCH_SIZE)
          for (const id of batch) sudahDiproses.add(id)
          laporkan?.(
            `(${i + 1}/${RESET_TABLE_ORDER.length}) Menghapus ${target.label} (${outcome.dihapus}/${outcome.dihapus + kandidat.length - offset})…`,
          )
          const hasilBatch = await Promise.all(
            batch.map(async (id) => {
              try {
                await this.repo.deleteById(target.key, id)
                return { id, ok: true as const }
              } catch (err) {
                if (isNotFoundError(err)) return { id, ok: true as const }
                return { id, ok: false as const, pesan: errorText(err) }
              }
            }),
          )

          for (const item of hasilBatch) {
            if (item.ok) {
              outcome.dihapus += 1
              terhapusPadaPass += 1
            } else {
              outcome.gagal += 1
              if (outcome.galat.length < 5) {
                outcome.galat.push(`${target.tableName} (${item.id}): ${item.pesan}`)
              }
            }
          }
        }

        if (terhapusPadaPass === 0) break
      }

      rincian.push(outcome)
    }

    const totalDihapus = rincian.reduce((acc, item) => acc + item.dihapus, 0)
    const totalGagal = rincian.reduce((acc, item) => acc + item.gagal, 0)
    return { rincian, totalDihapus, totalGagal }
  }
}
