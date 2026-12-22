import { useState } from 'react'
import PeranAksesPanel from './PeranAksesPanel'
import PegawaiPeranTimPanel from './PegawaiPeranTimPanel'
import EksporImporPanel from './EksporImporPanel'
import RiwayatPanel from './RiwayatPanel'
import './RenstraTahunanPage.css'
import './AuditUniversePage.css'
import './PersetujuanPage.css'
import './PengaturanProsedurPage.css'

interface PengaturanProsedurPageProps {
  canEdit: boolean
  onAksesBerubah?: () => void
}

const TABS = ['Peran & akses', 'Pegawai & peran tim', 'Ekspor & impor', 'Riwayat perubahan']

export default function PengaturanProsedurPage({ canEdit, onAksesBerubah }: PengaturanProsedurPageProps) {
  const [tab, setTab] = useState(0)

  return (
    <div className="renstra-page pp-page">
      <header className="renstra-head pp-head">
        <h1>Pengaturan Prosedur</h1>
        <p>Atur peran, akses, dan pegawai. Perubahan langsung berlaku tanpa membangun ulang aplikasi; templat langkah dan alur extend deadline diatur di Alur Persetujuan.</p>
      </header>

      <div className="ps-tabs" role="tablist">
        {TABS.map((label, index) => (
          <button
            key={label}
            type="button"
            role="tab"
            aria-selected={tab === index}
            className={`ps-tab${tab === index ? ' is-active' : ''}`}
            onClick={() => setTab(index)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 0 && <PeranAksesPanel canEdit={canEdit} onAksesBerubah={onAksesBerubah ?? (() => undefined)} />}

      {tab === 1 && <PegawaiPeranTimPanel canEdit={canEdit} />}

      {tab === 2 && <EksporImporPanel canEdit={canEdit} onAksesBerubah={onAksesBerubah ?? (() => undefined)} />}

      {tab === 3 && <RiwayatPanel />}
    </div>
  )
}
