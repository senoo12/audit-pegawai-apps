import type { BerkasAuditHistoryItem } from '../../application/documents/BerkasAuditService'
import type { SaveStatus } from '../hooks/useBerkasAuditSave'

function formatWaktu(iso?: string): string {
  if (!iso) return '—'
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
}

/** Status simpan: menyimpan / berhasil / gagal. */
export function SaveStatusMessage({ status }: { status: SaveStatus }) {
  if (status.state === 'idle') return null
  if (status.state === 'saving') {
    return <div className="docx-trial-status" role="status">Menyimpan file {status.tipe.toLowerCase()} ke Dataverse…</div>
  }
  if (status.state === 'success') {
    return <div className="docx-trial-status" role="status" style={{ color: 'var(--success, #15803d)' }}>✓ {status.message}</div>
  }
  return <div className="docx-trial-error" role="alert" style={{ whiteSpace: 'pre-wrap' }}>{status.message}</div>
}

interface BerkasAuditHistoryProps {
  title: string
  items: BerkasAuditHistoryItem[]
  loading: boolean
  error: string | null
  onRefresh: () => void
  /** Jika diisi, tiap baris mendapat tombol Pratinjau. */
  onPreview?: (item: BerkasAuditHistoryItem) => void
  /** ID baris yang sedang dipratinjau / dimuat. */
  activePreviewId?: string
  previewLoading?: boolean
}

export function BerkasAuditHistory({
  title, items, loading, error, onRefresh, onPreview, activePreviewId, previewLoading,
}: BerkasAuditHistoryProps) {
  return (
    <div className="docx-trial-card">
      <div className="docx-trial-toolbar">
        <strong>{title}</strong>
        <div className="docx-trial-actions">
          <button type="button" className="btn btn-ghost" onClick={onRefresh} disabled={loading}>
            {loading ? 'Memuat…' : 'Muat ulang'}
          </button>
        </div>
      </div>

      {error && <div className="docx-trial-error" role="alert">{error}</div>}

      {!error && items.length === 0 && !loading && <p className="docx-trial-note">Belum ada berkas tersimpan.</p>}

      {items.length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table cellPadding={6} style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left' }}>Nama berkas</th>
                <th style={{ textAlign: 'left' }}>Tipe simpanan</th>
                <th style={{ textAlign: 'right' }}>Versi</th>
                <th style={{ textAlign: 'left' }}>Waktu</th>
                <th style={{ textAlign: 'left' }}>Pengunggah</th>
                {onPreview && <th style={{ textAlign: 'left' }}>Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>{item.namaBerkas}</td>
                  <td>{item.tipe ?? '—'}</td>
                  <td style={{ textAlign: 'right' }}>{item.versi}</td>
                  <td>{formatWaktu(item.createdOn)}</td>
                  <td>{item.pengunggahNama ?? '—'}</td>
                  {onPreview && (
                    <td>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => onPreview(item)}
                        disabled={previewLoading}
                        aria-pressed={activePreviewId === item.id}
                      >
                        {previewLoading && activePreviewId === item.id ? 'Memuat…' : 'Pratinjau'}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
