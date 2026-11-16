/** Satu proyek Annual Plan dalam bentuk domain (tanggal = ISO string UTC). */
export interface AnnualPlanRecord {
  id: string
  namaProyek: string
  /** Nilai choice Residual dari model hasil generate. */
  residual: number
  /** Nilai choice Type dari model hasil generate. */
  type: number
  team: string
  startDate: string
  endDate: string
  hours: number
  quartile: string
}

export type AnnualPlanInput = Omit<AnnualPlanRecord, 'id' | 'hours' | 'quartile'>

export interface ChoiceOption {
  value: number
  label: string
}

export interface AnnualPlanRepository {
  list(): Promise<AnnualPlanRecord[]>
  create(record: Omit<AnnualPlanRecord, 'id'>): Promise<void>
  update(id: string, record: Omit<AnnualPlanRecord, 'id'>): Promise<void>
  remove(id: string): Promise<void>
  residualOptions(): ChoiceOption[]
  typeOptions(): ChoiceOption[]
}

const MAX_TEXT = { namaProyek: 850, team: 100 } as const
const HOUR_MS = 60 * 60 * 1000

/**
 * Total jam dari Start ke End (selisih jam kalender, bukan jam kerja),
 * dibulatkan ke bilangan bulat karena kolom Hours bertipe Whole Number.
 * Mengembalikan null jika tanggal tidak valid atau End tidak setelah Start.
 */
export function computeHours(startIso: string, endIso: string): number | null {
  const start = Date.parse(startIso)
  const end = Date.parse(endIso)
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return null
  return Math.round((end - start) / HOUR_MS)
}

/** Triwulan kalender (1–4) dari sebuah tanggal, menurut waktu lokal pengguna. */
function quarterOf(date: Date): number {
  return Math.floor(date.getMonth() / 3) + 1
}

/**
 * Quartile = triwulan Start Date s.d. triwulan End Date.
 * Sama → "Q1"; beda triwulan, tahun sama → "Q1 - Q2";
 * beda tahun → "Q4 2026 - Q1 2027".
 */
export function computeQuartile(startIso: string, endIso: string): string | null {
  const start = new Date(startIso)
  const end = new Date(endIso)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return null
  const qs = quarterOf(start)
  const qe = quarterOf(end)
  const ys = start.getFullYear()
  const ye = end.getFullYear()
  if (ys !== ye) return `Q${qs} ${ys} - Q${qe} ${ye}`
  return qs === qe ? `Q${qs}` : `Q${qs} - Q${qe}`
}

export type AnnualPlanErrors = Partial<Record<keyof AnnualPlanInput, string>>

export function validateAnnualPlan(input: AnnualPlanInput): AnnualPlanErrors {
  const errors: AnnualPlanErrors = {}
  if (!input.namaProyek.trim()) errors.namaProyek = 'Nama proyek wajib diisi.'
  else if (input.namaProyek.trim().length > MAX_TEXT.namaProyek) errors.namaProyek = `Maksimal ${MAX_TEXT.namaProyek} karakter.`
  if (!input.team.trim()) errors.team = 'Team wajib diisi.'
  else if (input.team.trim().length > MAX_TEXT.team) errors.team = `Maksimal ${MAX_TEXT.team} karakter.`
  if (!Number.isFinite(input.residual)) errors.residual = 'Pilih residual.'
  if (!Number.isFinite(input.type)) errors.type = 'Pilih type.'
  if (!input.startDate || Number.isNaN(Date.parse(input.startDate))) errors.startDate = 'Start date wajib diisi.'
  if (!input.endDate || Number.isNaN(Date.parse(input.endDate))) errors.endDate = 'End date wajib diisi.'
  else if (!errors.startDate && Date.parse(input.endDate) <= Date.parse(input.startDate)) {
    errors.endDate = 'End date harus setelah start date.'
  }
  return errors
}

/**
 * Hak tambah/edit/hapus Annual Plan hanya untuk Admin. Ini pembatas UI saja;
 * batas keamanan sebenarnya adalah security role Dataverse.
 */
export class AnnualPlanService {
  private readonly repo: AnnualPlanRepository

  constructor(repo: AnnualPlanRepository) {
    this.repo = repo
  }

  list(): Promise<AnnualPlanRecord[]> {
    return this.repo.list()
  }

  residualOptions(): ChoiceOption[] {
    return this.repo.residualOptions()
  }

  typeOptions(): ChoiceOption[] {
    return this.repo.typeOptions()
  }

  /** Validasi, hitung Hours & Quartile, lalu simpan (id kosong = baru). */
  async save(id: string | null, input: AnnualPlanInput): Promise<void> {
    const errors = validateAnnualPlan(input)
    const first = Object.values(errors)[0]
    if (first) throw new Error(first)

    const hours = computeHours(input.startDate, input.endDate)
    const quartile = computeQuartile(input.startDate, input.endDate)
    if (hours === null || quartile === null) throw new Error('Rentang tanggal tidak valid.')

    const record = {
      ...input,
      namaProyek: input.namaProyek.trim(),
      team: input.team.trim(),
      hours,
      quartile,
    }
    if (id) await this.repo.update(id, record)
    else await this.repo.create(record)
  }

  remove(id: string): Promise<void> {
    return this.repo.remove(id)
  }

  /**
   * Impor beberapa proyek sebagai baris baru (tidak menimpa data lama).
   * Diproses berurutan; kegagalan satu baris tidak menghentikan baris lain.
   */
  async importMany(
    inputs: { rowNumber: number; input: AnnualPlanInput }[],
    onProgress?: (done: number, total: number) => void,
  ): Promise<{ succeeded: number; failed: { rowNumber: number; message: string }[] }> {
    const failed: { rowNumber: number; message: string }[] = []
    let succeeded = 0
    for (const [index, item] of inputs.entries()) {
      try {
        await this.save(null, item.input)
        succeeded++
      } catch (error) {
        failed.push({ rowNumber: item.rowNumber, message: error instanceof Error ? error.message : String(error) })
      }
      onProgress?.(index + 1, inputs.length)
    }
    return { succeeded, failed }
  }
}
