import { useCallback, useEffect, useState } from 'react'
import type { RoleSetting } from '../../application/access/FileAccessService'
import { fileAccessService } from '../../infrastructure/container'
import './DocumentsPage.css'
import './DocxTrial.css'

interface FileAccessSettingsPageProps {
  onBack: () => void
}

type Status =
  | { state: 'idle' }
  | { state: 'saving' }
  | { state: 'success'; message: string }
  | { state: 'error'; message: string }

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return String(error)
}

/**
 * Halaman pengaturan akses berkas. Hanya dirender untuk Admin oleh
 * EmployeeDashboard.
 *
 * Pengaturan ini HANYA membatasi UI (tombol simpan & riwayat berkas), bukan
 * batas keamanan. Batas keamanan sebenarnya adalah security role Dataverse.
 */
export default function FileAccessSettingsPage({ onBack }: FileAccessSettingsPageProps) {
  const [settings, setSettings] = useState<RoleSetting[]>([])
  const [saved, setSaved] = useState<RoleSetting[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [status, setStatus] = useState<Status>({ state: 'idle' })

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      // Membuat baris Auditor Pelaksana Audit/Auditor Tata Kelola bila belum ada.
      const rows = await fileAccessService.loadSettings()
      setSettings(rows)
      setSaved(rows)
    } catch (error) {
      setLoadError(`Gagal memuat pengaturan akses: ${messageOf(error)}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const dirty = settings.some((s) => {
    const original = saved.find((o) => o.id === s.id)
    return !original || original.canSave !== s.canSave || original.canView !== s.canView
  })

  const toggle = (id: string, key: 'canSave' | 'canView') => {
    setStatus({ state: 'idle' })
    setSettings((prev) => prev.map((s) => (s.id === id ? { ...s, [key]: !s[key] } : s)))
  }

  const handleSave = async () => {
    setStatus({ state: 'saving' })
    try {
      await fileAccessService.saveSettings(settings)
      setSaved(settings)
      setStatus({ state: 'success', message: 'Pengaturan akses berhasil disimpan.' })
    } catch (error) {
      setStatus({ state: 'error', message: `Gagal menyimpan: ${messageOf(error)}` })
    }
  }

  const saving = status.state === 'saving'

  return (
    <div className="docx-trial documents-page">
      <header className="page-header">
        <div>
          <h1>Pengaturan Akses Berkas</h1>
          <p className="subtitle">Superuser · atur hak simpan dan lihat riwayat berkas per role.</p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-ghost" onClick={onBack} disabled={saving}>Kembali</button>
        </div>
      </header>

      {loading && <div className="docx-trial-card"><div className="docx-trial-status" role="status">Memuat pengaturan…</div></div>}

      {loadError && (
        <div className="docx-trial-card">
          <div className="docx-trial-error" role="alert">{loadError}</div>
          <button type="button" className="btn btn-ghost" onClick={() => void load()}>Coba lagi</button>
        </div>
      )}

      {!loading && !loadError && (
        <div className="docx-trial-card">
          <div style={{ overflowX: 'auto' }}>
            <table cellPadding={8} style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Role</th>
                  <th>Boleh Simpan</th>
                  <th>Boleh Lihat</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Superuser <span className="docx-trial-badge">terkunci</span></td>
                  <td style={{ textAlign: 'center' }}>
                    <input type="checkbox" checked disabled aria-label="Superuser boleh simpan (terkunci)" />
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <input type="checkbox" checked disabled aria-label="Superuser boleh lihat (terkunci)" />
                  </td>
                </tr>
                {settings.map((s) => (
                  <tr key={s.id}>
                    <td>{s.role}</td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={s.canSave}
                        disabled={saving}
                        onChange={() => toggle(s.id, 'canSave')}
                        aria-label={`${s.role} boleh simpan`}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={s.canView}
                        disabled={saving}
                        onChange={() => toggle(s.id, 'canView')}
                        aria-label={`${s.role} boleh lihat`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="docx-trial-actions" style={{ marginTop: 12 }}>
            <button type="button" className="btn btn-primary" onClick={() => void handleSave()} disabled={!dirty || saving}>
              {saving ? 'Menyimpan…' : 'Simpan'}
            </button>
            {dirty && !saving && <span className="dirty-indicator">● Ada perubahan belum disimpan</span>}
          </div>

          {status.state === 'success' && (
            <div className="docx-trial-status" role="status" style={{ color: 'var(--success, #15803d)' }}>✓ {status.message}</div>
          )}
          {status.state === 'error' && <div className="docx-trial-error" role="alert">{status.message}</div>}
        </div>
      )}

      <p className="documents-security-note" role="note">
        Pengaturan ini hanya membatasi tampilan aplikasi (tombol simpan dan daftar riwayat), bukan batas keamanan.
        Akses data sebenarnya ditentukan oleh security role Dataverse.
      </p>
    </div>
  )
}
