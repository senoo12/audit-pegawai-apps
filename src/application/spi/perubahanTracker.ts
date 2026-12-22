import {
  Asdp_spi_audit_universesasdp_spi_kategori as KATEGORI_AU,
} from '../../generated/models/Asdp_spi_audit_universesModel'
import {
  Asdp_spi_renstra_itemsasdp_spi_jenis_penugasan as JENIS_RENSTRA,
  Asdp_spi_renstra_itemsasdp_spi_triwulan as TRIWULAN_RENSTRA,
} from '../../generated/models/Asdp_spi_renstra_itemsModel'
import type { LogPersetujuanBeranda, PersetujuanBeranda } from './berandaTypes'
import type { AuditUniverseRecord, RenstraItemRecord } from './spiTypes'

/**
 * Pelacakan dan pembacaan ringkasan perubahan objek/item untuk halaman Persetujuan.
 *
 * Baseline disimpan sementara di localStorage saat daftar dibuka untuk direvisi
 * (atau saat diajukan pertama kali), lalu ringkasan perubahannya ditulis ke kolom
 * `asdp_spi_catatan` pada log pengajuan Dataverse agar bisa dibaca penyetuju di
 * perangkat mana pun tanpa menambah tabel/kolom baru.
 */

const AU_BASELINE_PREFIX = 'asdp_spi_baseline_au_'
const RENSTRA_BASELINE_PREFIX = 'asdp_spi_baseline_renstra_'
const CATATAN_MAKS = 1900

export interface ItemPerubahanEntry {
  id: string
  nama: string
  rincian: string
}

export interface RingkasanPerubahan {
  ditambah: ItemPerubahanEntry[]
  diubah: ItemPerubahanEntry[]
  dihapus: ItemPerubahanEntry[]
  ditambahIds: Set<string>
  diubahById: Map<string, ItemPerubahanEntry>
  totalPerubahan: number
  hasDiff: boolean
}

export interface AuditUniverseSnapshotItem {
  id: string
  namaObjek: string
  unitFungsi: string
  kategori: number
  kemungkinan: number
  dampak: number
  skorRisiko: number
}

export interface RenstraSnapshotItem {
  id: string
  judul: string
  jenisPenugasan: number
  triwulan: number
  hariKerja: number
  auditUniverseId: string
  namaObjek: string
}

export type PenugasanChangedKey =
  | 'nama'
  | 'auditee'
  | 'picAuditee'
  | 'periode'
  | 'itemRenstra'
  | 'anggota'

export interface PerubahanPenugasanParsed {
  hasDiff: boolean
  changedKeys: Set<PenugasanChangedKey>
  detailsByKey: Partial<Record<PenugasanChangedKey, string[]>>
}

function skorAu(item: Pick<AuditUniverseRecord, 'skorRisiko' | 'kemungkinan' | 'dampak'>): number {
  return item.skorRisiko ?? item.kemungkinan * item.dampak
}

function labelKategoriAu(value: number): string {
  return KATEGORI_AU[value as keyof typeof KATEGORI_AU] ?? String(value)
}

function labelJenisRenstra(value: number): string {
  return JENIS_RENSTRA[value as keyof typeof JENIS_RENSTRA] ?? String(value)
}

function labelTriwulan(value: number): string {
  return TRIWULAN_RENSTRA[value as keyof typeof TRIWULAN_RENSTRA] ?? String(value)
}

function toRingkasan(
  ditambah: ItemPerubahanEntry[],
  diubah: ItemPerubahanEntry[],
  dihapus: ItemPerubahanEntry[],
): RingkasanPerubahan {
  const ditambahIds = new Set(ditambah.map((item) => item.id).filter(Boolean))
  const diubahById = new Map<string, ItemPerubahanEntry>()
  for (const item of diubah) {
    if (item.id) diubahById.set(item.id, item)
  }
  const totalPerubahan = ditambah.length + diubah.length + dihapus.length
  return {
    ditambah,
    diubah,
    dihapus,
    ditambahIds,
    diubahById,
    totalPerubahan,
    hasDiff: totalPerubahan > 0,
  }
}

export function ringkasanKosong(): RingkasanPerubahan {
  return toRingkasan([], [], [])
}

/* ==================== Snapshot localStorage ==================== */

export function snapshotAuditUniverse(items: AuditUniverseRecord[]): AuditUniverseSnapshotItem[] {
  return items.map((item) => ({
    id: item.id,
    namaObjek: item.namaObjek,
    unitFungsi: item.unitFungsi,
    kategori: item.kategori,
    kemungkinan: item.kemungkinan,
    dampak: item.dampak,
    skorRisiko: skorAu(item),
  }))
}

export function simpanBaselineUniverse(versiId: string, items: AuditUniverseRecord[]): void {
  if (!versiId) return
  try {
    localStorage.setItem(`${AU_BASELINE_PREFIX}${versiId}`, JSON.stringify(snapshotAuditUniverse(items)))
  } catch {
    /* abaikan jika storage tidak tersedia */
  }
}

export function bacaBaselineUniverse(versiId: string): AuditUniverseSnapshotItem[] | null {
  if (!versiId) return null
  try {
    const raw = localStorage.getItem(`${AU_BASELINE_PREFIX}${versiId}`)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as AuditUniverseSnapshotItem[]) : null
  } catch {
    return null
  }
}

export function hapusBaselineUniverse(versiId: string): void {
  if (!versiId) return
  try {
    localStorage.removeItem(`${AU_BASELINE_PREFIX}${versiId}`)
  } catch {
    /* abaikan */
  }
}

export function snapshotRenstraItems(items: RenstraItemRecord[]): RenstraSnapshotItem[] {
  return items.map((item) => ({
    id: item.id,
    judul: item.judul,
    jenisPenugasan: item.jenisPenugasan,
    triwulan: item.triwulan,
    hariKerja: item.hariKerja,
    auditUniverseId: item.auditUniverseId,
    namaObjek: item.namaObjek,
  }))
}

export function simpanBaselineRenstra(renstraId: string, items: RenstraItemRecord[]): void {
  if (!renstraId) return
  try {
    localStorage.setItem(`${RENSTRA_BASELINE_PREFIX}${renstraId}`, JSON.stringify(snapshotRenstraItems(items)))
  } catch {
    /* abaikan */
  }
}

export function bacaBaselineRenstra(renstraId: string): RenstraSnapshotItem[] | null {
  if (!renstraId) return null
  try {
    const raw = localStorage.getItem(`${RENSTRA_BASELINE_PREFIX}${renstraId}`)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as RenstraSnapshotItem[]) : null
  } catch {
    return null
  }
}

export function hapusBaselineRenstra(renstraId: string): void {
  if (!renstraId) return
  try {
    localStorage.removeItem(`${RENSTRA_BASELINE_PREFIX}${renstraId}`)
  } catch {
    /* abaikan */
  }
}

/* ==================== Perhitungan Diff ==================== */

export function hitungDiffUniverse(
  baseline: AuditUniverseSnapshotItem[],
  current: AuditUniverseRecord[],
): RingkasanPerubahan {
  const baseById = new Map(baseline.map((item) => [item.id, item]))
  const currById = new Map(current.map((item) => [item.id, item]))

  const ditambah: ItemPerubahanEntry[] = []
  const diubah: ItemPerubahanEntry[] = []
  const dihapus: ItemPerubahanEntry[] = []

  for (const curr of current) {
    const lama = baseById.get(curr.id)
    const skorBaru = skorAu(curr)
    if (!lama) {
      ditambah.push({
        id: curr.id,
        nama: curr.namaObjek,
        rincian: `${curr.unitFungsi || '—'} · ${labelKategoriAu(curr.kategori)} · Skor ${skorBaru}`,
      })
      continue
    }
    const perubahan: string[] = []
    if (lama.namaObjek.trim() !== curr.namaObjek.trim()) {
      perubahan.push(`Nama "${lama.namaObjek}" → "${curr.namaObjek}"`)
    }
    if (lama.unitFungsi.trim() !== curr.unitFungsi.trim()) {
      perubahan.push(`Unit "${lama.unitFungsi || '—'}" → "${curr.unitFungsi || '—'}"`)
    }
    if (lama.kategori !== curr.kategori) {
      perubahan.push(`Kategori ${labelKategoriAu(lama.kategori)} → ${labelKategoriAu(curr.kategori)}`)
    }
    if (lama.kemungkinan !== curr.kemungkinan) {
      perubahan.push(`Kemungkinan ${lama.kemungkinan} → ${curr.kemungkinan}`)
    }
    if (lama.dampak !== curr.dampak) {
      perubahan.push(`Dampak ${lama.dampak} → ${curr.dampak}`)
    }
    if (lama.skorRisiko !== skorBaru) {
      perubahan.push(`Skor ${lama.skorRisiko} → ${skorBaru}`)
    }
    if (perubahan.length > 0) {
      diubah.push({
        id: curr.id,
        nama: curr.namaObjek,
        rincian: perubahan.join('; '),
      })
    }
  }

  for (const lama of baseline) {
    if (!currById.has(lama.id)) {
      dihapus.push({
        id: lama.id,
        nama: lama.namaObjek,
        rincian: `${lama.unitFungsi || '—'} · ${labelKategoriAu(lama.kategori)} · Skor ${lama.skorRisiko}`,
      })
    }
  }

  return toRingkasan(ditambah, diubah, dihapus)
}

export function hitungDiffRenstra(
  baseline: RenstraSnapshotItem[],
  current: RenstraItemRecord[],
): RingkasanPerubahan {
  const baseById = new Map(baseline.map((item) => [item.id, item]))
  const currById = new Map(current.map((item) => [item.id, item]))

  const ditambah: ItemPerubahanEntry[] = []
  const diubah: ItemPerubahanEntry[] = []
  const dihapus: ItemPerubahanEntry[] = []

  for (const curr of current) {
    const lama = baseById.get(curr.id)
    if (!lama) {
      ditambah.push({
        id: curr.id,
        nama: curr.judul,
        rincian: `${labelJenisRenstra(curr.jenisPenugasan)} · ${labelTriwulan(curr.triwulan)} · ${curr.hariKerja} hari`,
      })
      continue
    }
    const perubahan: string[] = []
    if (lama.judul.trim() !== curr.judul.trim()) {
      perubahan.push(`Judul "${lama.judul}" → "${curr.judul}"`)
    }
    if (lama.jenisPenugasan !== curr.jenisPenugasan) {
      perubahan.push(`Jenis ${labelJenisRenstra(lama.jenisPenugasan)} → ${labelJenisRenstra(curr.jenisPenugasan)}`)
    }
    if (lama.triwulan !== curr.triwulan) {
      perubahan.push(`Waktu ${labelTriwulan(lama.triwulan)} → ${labelTriwulan(curr.triwulan)}`)
    }
    if (lama.hariKerja !== curr.hariKerja) {
      perubahan.push(`Alokasi ${lama.hariKerja} → ${curr.hariKerja} hari`)
    }
    if ((lama.auditUniverseId || '') !== (curr.auditUniverseId || '')) {
      perubahan.push(`Objek "${lama.namaObjek || 'Tanpa objek'}" → "${curr.namaObjek || 'Tanpa objek'}"`)
    }
    if (perubahan.length > 0) {
      diubah.push({
        id: curr.id,
        nama: curr.judul,
        rincian: perubahan.join('; '),
      })
    }
  }

  for (const lama of baseline) {
    if (!currById.has(lama.id)) {
      dihapus.push({
        id: lama.id,
        nama: lama.judul,
        rincian: `${labelJenisRenstra(lama.jenisPenugasan)} · ${labelTriwulan(lama.triwulan)} · ${lama.hariKerja} hari`,
      })
    }
  }

  return toRingkasan(ditambah, diubah, dihapus)
}

/* ==================== Serialisasi & Parsing Catatan Log ==================== */

function rapikanTeks(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim()
}

export function formatCatatanPerubahan(diff: RingkasanPerubahan): string {
  if (!diff.hasDiff) return ''
  const bagian: string[] = []
  if (diff.ditambah.length > 0) bagian.push(`${diff.ditambah.length} ditambah`)
  if (diff.diubah.length > 0) bagian.push(`${diff.diubah.length} diubah`)
  if (diff.dihapus.length > 0) bagian.push(`${diff.dihapus.length} dihapus`)

  const lines: string[] = [`Ringkasan perubahan: ${bagian.join(', ')}.`]
  for (const item of diff.ditambah) {
    lines.push(`+ [id:${item.id}] ${rapikanTeks(item.nama)} | ${rapikanTeks(item.rincian)}`)
  }
  for (const item of diff.diubah) {
    lines.push(`~ [id:${item.id}] ${rapikanTeks(item.nama)} | ${rapikanTeks(item.rincian)}`)
  }
  for (const item of diff.dihapus) {
    lines.push(`- [id:${item.id}] ${rapikanTeks(item.nama)} | ${rapikanTeks(item.rincian)}`)
  }

  // Jaga panjang di bawah batas kolom asdp_spi_catatan Dataverse secara rapi per baris.
  const out: string[] = []
  let panjang = 0
  for (const line of lines) {
    const tambah = (out.length > 0 ? 1 : 0) + line.length
    if (panjang + tambah > CATATAN_MAKS) break
    out.push(line)
    panjang += tambah
  }
  return out.join('\n')
}

const BARIS_DIFF_RE = /^([+~-])\s+\[id:([^\]]+)\]\s+(.+?)(?:\s+\|\s+(.*))?$/

export function parseRingkasanPerubahan(catatan: string | null | undefined): RingkasanPerubahan {
  if (!catatan?.trim()) return ringkasanKosong()
  const ditambah: ItemPerubahanEntry[] = []
  const diubah: ItemPerubahanEntry[] = []
  const dihapus: ItemPerubahanEntry[] = []

  for (const rawLine of catatan.split(/\r?\n/)) {
    const line = rawLine.trim()
    const match = BARIS_DIFF_RE.exec(line)
    if (!match) continue
    const [, tanda, id, nama, rincian = ''] = match
    const entry: ItemPerubahanEntry = {
      id: id.trim(),
      nama: nama.trim(),
      rincian: rincian.trim(),
    }
    if (tanda === '+') ditambah.push(entry)
    else if (tanda === '~') diubah.push(entry)
    else if (tanda === '-') dihapus.push(entry)
  }

  return toRingkasan(ditambah, diubah, dihapus)
}

/** Hapus tag `[id:...]`, pemisah `|`, dan baris metadata `[EXTEND_META]` agar catatan tampil rapi di riwayat log. */
export function bersihkanTampilanCatatan(catatan: string | null | undefined): string {
  if (!catatan?.trim()) return ''
  return catatan
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('[EXTEND_META]'))
    .map((line) => {
      const match = BARIS_DIFF_RE.exec(line.trim())
      if (!match) return line
      const [, tanda, , nama, rincian = ''] = match
      const label = tanda === '+' ? 'Ditambah' : tanda === '~' ? 'Diubah' : 'Dihapus'
      return rincian ? `• [${label}] ${nama.trim()} (${rincian.trim()})` : `• [${label}] ${nama.trim()}`
    })
    .join('\n')
    .trim()
}

/**
 * Mem-parsing catatan perubahan penugasan yang ditulis oleh `PenugasanPage`:
 * `"Perubahan penugasan: Nama: ... → ...; Auditee: ... → ...; ..."`
 */
export function parsePerubahanPenugasan(catatan: string | null | undefined): PerubahanPenugasanParsed {
  const changedKeys = new Set<PenugasanChangedKey>()
  const detailsByKey: Partial<Record<PenugasanChangedKey, string[]>> = {}
  if (!catatan?.trim()) return { hasDiff: false, changedKeys, detailsByKey }

  const prefix = /^Perubahan penugasan:\s*/i
  if (!prefix.test(catatan.trim())) return { hasDiff: false, changedKeys, detailsByKey }

  const isi = catatan.trim().replace(prefix, '')
  const tambahDetail = (key: PenugasanChangedKey, text: string) => {
    changedKeys.add(key)
    const list = detailsByKey[key] ?? []
    list.push(text)
    detailsByKey[key] = list
  }

  for (const bagian of isi.split(/;\s*/)) {
    const seg = bagian.trim()
    if (!seg) continue
    if (/^Nama:/i.test(seg)) tambahDetail('nama', seg.replace(/^Nama:\s*/i, ''))
    else if (/^Auditee:/i.test(seg)) tambahDetail('auditee', seg.replace(/^Auditee:\s*/i, ''))
    else if (/^PIC auditee:/i.test(seg)) tambahDetail('picAuditee', seg.replace(/^PIC auditee:\s*/i, ''))
    else if (/^(Mulai|Rencana selesai):/i.test(seg)) tambahDetail('periode', seg)
    else if (/^Relasi (?:Renstra|PKAIT):/i.test(seg)) tambahDetail('itemRenstra', seg.replace(/^Relasi (?:Renstra|PKAIT):\s*/i, ''))
    else if (/^Tim penugasan:/i.test(seg)) tambahDetail('anggota', seg.replace(/^Tim penugasan:\s*/i, ''))
  }

  return {
    hasDiff: changedKeys.size > 0,
    changedKeys,
    detailsByKey,
  }
}

/* ==================== Fallback Deteksi Perubahan via Timestamp Dataverse ==================== */

function parseWaktuMs(value: string | null | undefined): number | null {
  if (!value?.trim()) return null
  const ms = Date.parse(value.trim())
  return Number.isFinite(ms) ? ms : null
}

function waktuLogTerawalMs(persetujuan: PersetujuanBeranda, semuaLog: LogPersetujuanBeranda[]): number | null {
  const logs = semuaLog.filter((l) => l.persetujuanId === persetujuan.id)
  const times = logs
    .map((l) => parseWaktuMs(l.createdOn) ?? parseWaktuMs(l.waktuAsli) ?? parseWaktuMs(l.tanggal))
    .filter((ms): ms is number => ms !== null)
  if (times.length > 0) return Math.min(...times)
  return parseWaktuMs(persetujuan.tanggalDiajukan)
}

function waktuLogTerakhirMs(persetujuan: PersetujuanBeranda, semuaLog: LogPersetujuanBeranda[]): number | null {
  const logs = semuaLog.filter((l) => l.persetujuanId === persetujuan.id)
  const times = logs
    .map((l) => parseWaktuMs(l.createdOn) ?? parseWaktuMs(l.waktuAsli) ?? parseWaktuMs(l.tanggal))
    .filter((ms): ms is number => ms !== null)
  if (times.length > 0) return Math.max(...times)
  return parseWaktuMs(persetujuan.tanggalDiajukan)
}

function samaDokumen(a: PersetujuanBeranda, b: PersetujuanBeranda): boolean {
  if (a.jenisDokumen !== b.jenisDokumen) return false
  if (a.jenisDokumen === 10) {
    return !a.universeVersiId || !b.universeVersiId || a.universeVersiId === b.universeVersiId
  }
  if (a.jenisDokumen === 20) {
    if (a.renstraId && b.renstraId) return a.renstraId === b.renstraId
    const tahunA = /\b(20\d{2})\b/.exec(a.judul)?.[1]
    const tahunB = /\b(20\d{2})\b/.exec(b.judul)?.[1]
    return Boolean(tahunA && tahunA === tahunB)
  }
  return false
}

/**
 * Cari batas waktu persetujuan sebelumnya untuk dokumen yang sama (Audit Universe / Renstra)
 * agar item yang ditambah atau diubah setelah persetujuan sebelumnya tetap terdeteksi dari
 * kolom `createdon`/`modifiedon` Dataverse meski catatan log pengajuan kosong.
 */
export function cariBatasWaktuPersetujuanSebelumnya(
  persetujuan: PersetujuanBeranda,
  semuaPersetujuan: PersetujuanBeranda[],
  semuaLog: LogPersetujuanBeranda[],
): { prevEndMs: number; upperMs: number | null } | null {
  const currStartMs = waktuLogTerawalMs(persetujuan, semuaLog)
  if (currStartMs === null) return null

  const sejenis = semuaPersetujuan
    .filter((item) => item.id !== persetujuan.id && samaDokumen(item, persetujuan) && item.status !== 50)
    .map((item) => ({
      item,
      startMs: waktuLogTerawalMs(item, semuaLog),
      endMs: waktuLogTerakhirMs(item, semuaLog),
    }))
    .filter((x): x is { item: PersetujuanBeranda; startMs: number; endMs: number } => x.startMs !== null && x.endMs !== null)

  const sebelumnya = sejenis
    .filter((x) => x.startMs < currStartMs || (x.startMs === currStartMs && (x.item.status === 20 || x.item.status === 30)))
    .sort((a, b) => b.endMs - a.endMs)

  if (sebelumnya.length === 0) return null

  // Utamakan persetujuan sebelumnya yang sudah selesai diputuskan (Disetujui / Ditolak).
  const acuan = sebelumnya.find((x) => x.item.status === 20 || x.item.status === 30) ?? sebelumnya[0]
  const adaSetelahnya = sejenis.some((x) => x.startMs > currStartMs)
  const upperMs = adaSetelahnya ? currStartMs + 15_000 : null
  return { prevEndMs: acuan.endMs, upperMs }
}

export function deteksiPerubahanDariTimestamp(
  items: { id: string; nama: string; createdOn?: string; modifiedOn?: string }[],
  batas: { prevEndMs: number; upperMs: number | null } | null,
): RingkasanPerubahan {
  if (!batas) return ringkasanKosong()
  const { prevEndMs, upperMs } = batas
  const ditambah: ItemPerubahanEntry[] = []
  const diubah: ItemPerubahanEntry[] = []

  for (const item of items) {
    const createdMs = parseWaktuMs(item.createdOn)
    const modifiedMs = parseWaktuMs(item.modifiedOn)
    const dalamBatas = (ms: number | null) =>
      ms !== null && ms > prevEndMs && (upperMs === null || ms <= upperMs)

    if (dalamBatas(createdMs)) {
      ditambah.push({
        id: item.id,
        nama: item.nama,
        rincian: 'Objek/item baru ditambahkan sejak persetujuan sebelumnya',
      })
    } else if (dalamBatas(modifiedMs)) {
      diubah.push({
        id: item.id,
        nama: item.nama,
        rincian: 'Objek/item diperbarui sejak persetujuan sebelumnya',
      })
    }
  }

  return toRingkasan(ditambah, diubah, [])
}
