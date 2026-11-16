import type { AccountRecord, AuthAccountRepository } from '../auth/AccountRepository'
import type { UserContextReader } from '../auth/AuthService'
import {
  DuplicateVersionError,
  type BerkasAuditRepository,
  type BerkasAuditRow,
  type JenisBerkas,
  type TipeSimpanan,
} from './BerkasAuditRepository'

/** Batas kolom File "Berkas" di Dataverse. */
export const MAX_BERKAS_AUDIT_BYTES = 5 * 1024 * 1024
/** Batas panjang kolom Nama Berkas Asli (schema Dataverse). */
const MAX_NAMA_LENGTH = 100
const MAX_ATTEMPTS = 3

const EXT_BY_JENIS: Record<JenisBerkas, string> = { Word: 'docx', Excel: 'xlsx' }

export interface SaveBerkasInput {
  jenis: JenisBerkas
  tipe: TipeSimpanan
  /** Nama file asli yang dibuka di editor (dengan ekstensi). */
  originalFileName: string
  data: Blob
}

export interface SaveBerkasResult {
  id: string
  namaBerkas: string
  versi: number
}

export interface BerkasAuditHistoryItem extends BerkasAuditRow {
  pengunggahNama?: string
}

/** Akses akun tanpa Password Hash (lihat DataverseAccountRepository). */
export interface AccountDirectory extends AuthAccountRepository {
  list(): Promise<AccountRecord[]>
}

/** Nama file tanpa ekstensi terakhir. */
export function getNamaBerkasAsli(fileName: string): string {
  const trimmed = fileName.trim()
  const dot = trimmed.lastIndexOf('.')
  return dot > 0 ? trimmed.slice(0, dot) : trimmed
}

export function buildNamaBerkas(namaBerkasAsli: string, versi: number, ext: string): string {
  return `${namaBerkasAsli}_versi_${versi}.${ext}`
}

export function validateBerkasForSave(
  jenis: JenisBerkas,
  originalFileName: string,
  size: number,
): string | null {
  const ext = EXT_BY_JENIS[jenis]
  if (!new RegExp(`\\.${ext}$`, 'i').test(originalFileName.trim())) {
    return `Ekstensi berkas harus .${ext} untuk editor ${jenis}.`
  }
  if (size <= 0) return 'Berkas kosong, tidak bisa disimpan.'
  if (size > MAX_BERKAS_AUDIT_BYTES) {
    const mb = (size / (1024 * 1024)).toFixed(2)
    return `Ukuran berkas ${mb} MB melebihi batas simpan 5 MB.`
  }
  const nama = getNamaBerkasAsli(originalFileName)
  if (!nama) return 'Nama berkas tidak valid.'
  if (nama.length > MAX_NAMA_LENGTH) {
    return `Nama berkas terlalu panjang (maks ${MAX_NAMA_LENGTH} karakter tanpa ekstensi).`
  }
  return null
}

/**
 * Menyimpan berkas editor ke tabel Berkas Audit sebagai baris baru (tidak
 * menimpa). Versi = jumlah baris dengan Nama Berkas Asli sama + 1.
 */
export class BerkasAuditService {
  private readonly repo: BerkasAuditRepository
  private readonly accounts: AccountDirectory
  private readonly readUserContext: UserContextReader
  private currentAccountId: Promise<string> | null = null

  constructor(
    repo: BerkasAuditRepository,
    accounts: AccountDirectory,
    readUserContext: UserContextReader,
  ) {
    this.repo = repo
    this.accounts = accounts
    this.readUserContext = readUserContext
  }

  /** ID baris Employee Account milik pengguna yang sedang login (di-cache). */
  private resolveCurrentAccountId(): Promise<string> {
    if (!this.currentAccountId) {
      this.currentAccountId = (async () => {
        const context = await this.readUserContext()
        if (!context.email) throw new Error('Email pengguna tidak tersedia dari Power Apps.')
        const account = await this.accounts.findByEmail(context.email)
        if (!account) throw new Error('Akun pengguna tidak ditemukan di Employee Account.')
        return account.id
      })()
      // Jangan cache kegagalan: percobaan berikutnya boleh mengulang.
      this.currentAccountId.catch(() => { this.currentAccountId = null })
    }
    return this.currentAccountId
  }

  async save(input: SaveBerkasInput): Promise<SaveBerkasResult> {
    const validationError = validateBerkasForSave(input.jenis, input.originalFileName, input.data.size)
    if (validationError) throw new Error(validationError)

    const ext = EXT_BY_JENIS[input.jenis]
    const namaBerkasAsli = getNamaBerkasAsli(input.originalFileName)
    const pengunggahAccountId = await this.resolveCurrentAccountId()

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const versi = (await this.repo.countByNamaBerkasAsli(namaBerkasAsli)) + 1
      const namaBerkas = buildNamaBerkas(namaBerkasAsli, versi, ext)

      let id: string
      try {
        id = await this.repo.create({
          namaBerkas,
          namaBerkasAsli,
          versi,
          jenis: input.jenis,
          tipe: input.tipe,
          pengunggahAccountId,
        })
      } catch (error) {
        if (error instanceof DuplicateVersionError && attempt < MAX_ATTEMPTS) continue
        if (error instanceof DuplicateVersionError) {
          throw new Error(`Gagal menyimpan: versi bentrok dengan penyimpanan lain setelah ${MAX_ATTEMPTS} percobaan. Coba lagi.`)
        }
        throw error
      }

      const file = new File([input.data], namaBerkas, { type: input.data.type })
      try {
        await this.repo.uploadFile(id, file)
      } catch (error) {
        // Rollback: jangan tinggalkan baris versi tanpa berkas.
        try {
          await this.repo.remove(id)
        } catch (cleanupError) {
          console.error('Gagal menghapus baris Berkas Audit setelah upload gagal:', cleanupError)
        }
        throw new Error(`Gagal mengunggah berkas: ${error instanceof Error ? error.message : String(error)}`)
      }

      return { id, namaBerkas, versi }
    }
    // Tidak tercapai; loop selalu return atau throw.
    throw new Error('Gagal menyimpan berkas.')
  }

  /** Unduh isi berkas tersimpan (untuk pratinjau). */
  async downloadBerkas(id: string): Promise<ArrayBuffer> {
    const bytes = await this.repo.downloadFile(id)
    if (!bytes || bytes.byteLength === 0) throw new Error('Berkas kosong atau belum terunggah.')
    // Salin ke ArrayBuffer tersendiri (Uint8Array bisa berupa view dari buffer lebih besar).
    return bytes.slice().buffer as ArrayBuffer
  }

  async listHistory(jenis: JenisBerkas): Promise<BerkasAuditHistoryItem[]> {
    const rows = await this.repo.listByJenis(jenis)
    const names = new Map<string, string>()
    try {
      for (const account of await this.accounts.list()) {
        names.set(account.id.toLowerCase(), account.employeeName || account.email)
      }
    } catch (error) {
      // Nama pengunggah hanya pelengkap; riwayat tetap ditampilkan.
      console.error('Gagal memuat nama pengunggah:', error)
    }
    return rows.map((row) => ({
      ...row,
      pengunggahNama: row.pengunggahAccountId ? names.get(row.pengunggahAccountId.toLowerCase()) : undefined,
    }))
  }
}
