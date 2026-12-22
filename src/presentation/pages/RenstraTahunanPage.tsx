import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Asdp_spi_renstrasasdp_spi_status as STATUS_RENSTRA,
} from '../../generated/models/Asdp_spi_renstrasModel'
import { SPI_JENIS_DOKUMEN } from '../../application/spi/SpiApprovalService'
import { spiApprovalService, spiDataService } from '../../infrastructure/container'
import { SPI_KUNCI_UMUM, type AuditUniverseRecord, type PenugasanRecord, type RenstraItemRecord, type RenstraRecord } from '../../application/spi/spiTypes'
import { ProcedureFlowchart, type FlowNode } from '../components/ProcedureFlowchart'
import { paginateItems } from '../components/pagination'
import { TablePagination } from '../components/TablePagination'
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
  const [procOpen, setProcOpen] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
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
      setError(`Gagal memuat PKAIT (Program Kerja Audit Internal Tahunan): ${messageOf(err)}`)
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
  const pagedSorted = useMemo(() => paginateItems(sorted, page, pageSize), [sorted, page, pageSize])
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
      setSaveError(`PKAIT tahun ${tahun} sudah ada.`)
      return
    }
    setSaving(true)
    setSaveError(null)
    try {
      await spiDataService.createRenstra(tahun)
      setFormOpen(false)
      await load()
    } catch (err) {
      setSaveError(`Gagal membuat PKAIT: ${messageOf(err)}`)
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
      <header className="renstra-head renstra-head--row">
        <div>
          <h1>PKAIT (Program Kerja Audit Internal Tahunan)</h1>
          <p>Rencana audit tahunan per seksi. Pilih tahun untuk melihat rincian rencana auditnya.</p>
        </div>
        {canEdit && (
          <button type="button" className="renstra-new" onClick={bukaFormBaru} disabled={saving || formOpen}>
            PKAIT tahun baru
          </button>
        )}
      </header>

      {error && <div className="renstra-alert" role="alert">{error}</div>}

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
            {saving ? 'Menyimpan…' : 'Buat PKAIT'}
          </button>
          <button type="button" className="renstra-btn" onClick={() => setFormOpen(false)} disabled={saving}>
            Batal
          </button>
          {saveError && <span className="renstra-alert" role="alert">{saveError}</span>}
        </div>
      )}

      <ProcedureFlowchart
        title="Prosedur persetujuan PKAIT (Program Kerja Audit Internal Tahunan)"
        summary={`Draf → Ajukan → ${flow.map((s) => s.peranPenyetuju).join(' → ') || 'Penyetuju'} → Disetujui`}
        description="Diajukan dan disetujui bertahap sesuai urutan berikut. Diagram ini mengikuti Alur Persetujuan dan akses peran, sehingga otomatis menyesuaikan bila prosedur diubah."
        open={procOpen}
        onToggle={() => setProcOpen((v) => !v)}
        nodes={[
          {
            id: 'draf',
            badge: 'Penyusunan',
            title: 'Susun draf PKAIT',
            subtitle: 'Status Draf',
            meta: 'Auditor Tata Kelola',
            tone: 'slate',
          },
          {
            id: 'ajukan',
            badge: 'Pengajuan',
            title: 'Ajukan persetujuan',
            subtitle: 'Status Proses pengajuan',
            meta: 'Menunggu tinjauan berjenjang',
            tone: 'amber',
          },
          ...flow.map<FlowNode>((step, index) => ({
            id: step.id,
            badge: `Tahap ${index + 1}`,
            title: step.peranPenyetuju,
            subtitle: 'Meninjau dan memutuskan',
            tone: index % 2 === 0 ? 'sky' : 'indigo',
          })),
          {
            id: 'disetujui',
            badge: 'Final',
            title: 'Disetujui',
            subtitle: 'Rencana dapat dijadikan penugasan',
            tone: 'emerald',
          },
        ]}
        rejectNote={{
          label: 'Ditolak di tahap mana pun',
          description: 'Status menjadi Ditolak dan PKAIT dikembalikan ke penyusun untuk diperbaiki, lalu diajukan ulang dari tahap 1.',
        }}
        footnote='Setelah disetujui: buka Detail tahun terkait lalu pilih "Buat penugasan" pada tiap rencana.'
      />

      <section className="renstra-table">
        <div className="spi-table-scroll spi-table-scroll--tall">
        <table>
          <thead>
            <tr><th>Tahun</th><th>Status</th><th>Aksi</th></tr>
          </thead>
          <tbody>
            {pagedSorted.items.map((item) => (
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
              <tr><td colSpan={3} className="renstra-empty">{loading ? 'Memuat…' : 'Belum ada PKAIT.'}</td></tr>
            )}
          </tbody>
        </table>
        </div>
        <TablePagination
          totalItems={sorted.length}
          page={pagedSorted.safePage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="tahun PKAIT"
        />
      </section>
    </div>
  )
}
