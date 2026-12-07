import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Asdp_spi_renstrasasdp_spi_status as STATUS_RENSTRA,
} from '../../generated/models/Asdp_spi_renstrasModel'
import { SPI_JENIS_DOKUMEN } from '../../application/spi/SpiApprovalService'
import { spiApprovalService, spiDataService } from '../../infrastructure/container'
import { SPI_KUNCI_UMUM, type AuditUniverseRecord, type PenugasanRecord, type RenstraItemRecord, type RenstraRecord } from '../../application/spi/spiTypes'
import RenstraDetail from './RenstraDetail'
import './SpiPages.css'
import './RenstraTahunanPage.css'

interface RenstraTahunanPageProps {
  canEdit: boolean
  /** Nama peran aktif; dicatat sebagai pengaju di riwayat persetujuan. */
  namaPeran: string
}

const STATUS_BADGE: Record<number, string> = {
  10: 'renstra-badge--draf',
  20: 'renstra-badge--proses',
  30: 'renstra-badge--ok',
  40: 'renstra-badge--tolak',
}

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : String(error)
}

export default function RenstraTahunanPage({ canEdit, namaPeran }: RenstraTahunanPageProps) {
  const [renstra, setRenstra] = useState<RenstraRecord[]>([])
  const [items, setItems] = useState<RenstraItemRecord[]>([])
  const [auditUniverse, setAuditUniverse] = useState<AuditUniverseRecord[]>([])
  const [penugasan, setPenugasan] = useState<PenugasanRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [tahunBaru, setTahunBaru] = useState('')
  const [, setFlowVersion] = useState(0)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [listRenstra, listItems, listAu, listTugas] = await Promise.all([
        spiDataService.listRenstra(),
        spiDataService.listRenstraItems(),
        spiDataService.listAuditUniverse(),
        spiDataService.listPenugasan(),
      ])
      setRenstra(listRenstra)
      setItems(listItems)
      setAuditUniverse(listAu)
      setPenugasan(listTugas)
    } catch (err) {
      setError(`Gagal memuat Renstra Tahunan: ${messageOf(err)}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
    // Selalu muat ulang agar diagram sama dengan yang tersimpan di halaman Alur Persetujuan.
    void spiApprovalService
      .load(true)
      .then(() => setFlowVersion((v) => v + 1))
      .catch(() => undefined)
  }, [load])

  const sorted = useMemo(() => [...renstra].sort((a, b) => b.tahun - a.tahun), [renstra])
  const selected = renstra.find((item) => item.id === detailId) ?? null
  const itemTerpilih = useMemo(() => items.filter((item) => item.renstraId === detailId), [items, detailId])
  // Cakupan yang sama dengan kartu "Renstra Tahunan" di halaman Alur Persetujuan.
  const flow = spiApprovalService.stepsInScope({
    jenisDokumen: SPI_JENIS_DOKUMEN.renstra,
    jenisPenugasan: null,
    kunciBlok: SPI_KUNCI_UMUM,
  })
  const statusLabel = (value: number) => STATUS_RENSTRA[value as keyof typeof STATUS_RENSTRA] ?? '—'

  const openDetail = (item: RenstraRecord) => {
    setDetailId(item.id)
    setSaveError(null)
  }

  const bukaFormBaru = () => {
    const tertinggi = renstra.reduce((max, item) => Math.max(max, item.tahun), new Date().getFullYear() - 1)
    setTahunBaru(String(tertinggi + 1))
    setSaveError(null)
    setFormOpen(true)
  }

  const simpanBaru = async () => {
    const tahun = Number(tahunBaru)
    if (!Number.isInteger(tahun) || tahun < 2000 || tahun > 2100) {
      setSaveError('Tahun harus berupa angka antara 2000 dan 2100.')
      return
    }
    if (renstra.some((item) => item.tahun === tahun)) {
      setSaveError(`Renstra tahun ${tahun} sudah ada.`)
      return
    }
    setSaving(true)
    setSaveError(null)
    try {
      await spiDataService.createRenstra(tahun)
      setFormOpen(false)
      await load()
    } catch (err) {
      setSaveError(`Gagal membuat Renstra: ${messageOf(err)}`)
    } finally {
      setSaving(false)
    }
  }

  if (selected) {
    return (
      <RenstraDetail
        renstra={selected}
        items={itemTerpilih}
        auditUniverse={auditUniverse}
        penugasan={penugasan}
        flow={flow}
        canEdit={canEdit}
        namaPeran={namaPeran}
        onBack={() => setDetailId(null)}
        onChanged={load}
      />
    )
  }

  return (
    <div className="renstra-page">
      <header className="renstra-head">
        <h1>Renstra Tahunan</h1>
        <p>Rencana audit tahunan per seksi. Setelah disetujui Kepala SPI, tiap rencana dijalankan menjadi penugasan.</p>
      </header>

      {error && <div className="renstra-alert" role="alert">{error}</div>}

      <div className="renstra-bar">
        <p>Pilih tahun untuk melihat rencana audit tahunannya.</p>
        {canEdit && (
          <button type="button" className="renstra-new" onClick={bukaFormBaru} disabled={saving || formOpen}>
            Renstra tahun baru
          </button>
        )}
      </div>

      {formOpen && (
        <div className="renstra-form">
          <label htmlFor="renstra-tahun-baru">Tahun</label>
          <input
            id="renstra-tahun-baru"
            type="number"
            value={tahunBaru}
            onChange={(event) => setTahunBaru(event.target.value)}
          />
          <button type="button" className="renstra-btn" onClick={() => void simpanBaru()} disabled={saving}>
            {saving ? 'Menyimpan…' : 'Buat Renstra'}
          </button>
          <button type="button" className="renstra-btn" onClick={() => setFormOpen(false)} disabled={saving}>
            Batal
          </button>
          {saveError && <span className="renstra-alert" role="alert">{saveError}</span>}
        </div>
      )}

      <section className="renstra-proc">
        <h2>Prosedur persetujuan Renstra Tahunan</h2>
        <p>
          Diajukan dan disetujui bertahap sesuai urutan di bawah. Diagram ini mengikuti Alur Persetujuan dan akses
          peran, sehingga ikut berubah bila prosedur diubah.
        </p>
        <div className="renstra-flow">
          <div className="renstra-step renstra-step--draf">
            <strong>1. Susun draf</strong>
            <span>Status Draf · Auditor Tata Kelola</span>
          </div>
          <span className="renstra-arrow">→</span>
          <div className="renstra-step renstra-step--ajukan">
            <strong>2. Ajukan</strong>
            <span>Status Proses pengajuan</span>
          </div>
          {flow.map((step, index) => (
            <span className="renstra-flow__pair" key={step.id} style={{ display: 'contents' }}>
              <span className="renstra-arrow">→</span>
              <div className="renstra-step renstra-step--tahap">
                <strong>Tahap {index + 1}: {step.peranPenyetuju}</strong>
                <span>Meninjau dan memutuskan</span>
              </div>
            </span>
          ))}
          <span className="renstra-arrow">→</span>
          <div className="renstra-step renstra-step--ok">
            <strong>Disetujui</strong>
            <span>Rencana dapat dijadikan penugasan</span>
          </div>
        </div>
        <div className="renstra-reject">
          <div className="renstra-reject__box"><strong>Ditolak</strong> di tahap mana pun</div>
          <span className="renstra-arrow">→</span>
          <span className="renstra-reject__text">
            Status menjadi Ditolak dan Renstra dikembalikan ke penyusun untuk diperbaiki, lalu diajukan ulang dari
            tahap 1.
          </span>
        </div>
        <p className="renstra-after">
          Setelah disetujui: buka Detail tahun terkait lalu pilih "Buat penugasan" pada tiap rencana.
        </p>
      </section>

      <section className="renstra-table">
        <table>
          <thead>
            <tr><th>Tahun</th><th>Status</th><th>Aksi</th></tr>
          </thead>
          <tbody>
            {sorted.map((item) => (
              <tr key={item.id}>
                <td className="renstra-year">{item.tahun}</td>
                <td>
                  <span className={`renstra-badge ${STATUS_BADGE[item.status] ?? 'renstra-badge--draf'}`}>
                    {statusLabel(item.status)}
                  </span>
                </td>
                <td>
                  <button type="button" className="renstra-btn" onClick={() => openDetail(item)}>Detail</button>
                </td>
              </tr>
            ))}
            {sorted.length === 0 && (
              <tr><td colSpan={3} className="renstra-empty">{loading ? 'Memuat…' : 'Belum ada Renstra.'}</td></tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  )
}
