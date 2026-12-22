import { useState } from 'react'
import {
  RESET_CONFIRMATION_PHRASE,
  type ResetDataResult,
  type ResetTableCount,
} from '../../application/spi/SpiResetDataService'
import {
  riwayatKonfigurasiService,
  type RiwayatDetailBaris,
} from '../../application/spi/RiwayatKonfigurasiService'
import { spiResetDataService } from '../../infrastructure/container'

interface ResetDataPanelProps {
  canEdit: boolean
  disabled?: boolean
}

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : String(error)
}

/**
 * Panel khusus Superuser (di halaman Pengaturan Prosedur) untuk membersihkan
 * seluruh data transaksi SPI tanpa menyentuh master peran, pegawai, alur
 * persetujuan, dan templat pengaturan prosedur.
 */
export default function ResetDataPanel({ canEdit, disabled = false }: ResetDataPanelProps) {
  const [ringkasan, setRingkasan] = useState<{ baris: ResetTableCount[]; total: number } | null>(null)
  const [memeriksa, setMemeriksa] = useState(false)
  const [menghapus, setMenghapus] = useState(false)
  const [konfirmasi, setKonfirmasi] = useState('')
  const [progres, setProgres] = useState<string | null>(null)
  const [hasil, setHasil] = useState<ResetDataResult | null>(null)
  const [galatUmum, setGalatUmum] = useState<string | null>(null)

  const busy = disabled || memeriksa || menghapus
  const fraseCocok = konfirmasi.trim() === RESET_CONFIRMATION_PHRASE

  const periksaJumlah = async () => {
    setMemeriksa(true)
    setGalatUmum(null)
    try {
      const data = await spiResetDataService.hitungRingkasan()
      setRingkasan(data)
    } catch (err) {
      setGalatUmum(`Gagal memeriksa jumlah data: ${messageOf(err)}`)
    } finally {
      setMemeriksa(false)
    }
  }

  const jalankanReset = async () => {
    if (!canEdit || !fraseCocok || busy) return
    setGalatUmum(null)

    const pesanKonfirmasi = [
      'Anda akan menghapus SELURUH data transaksi SPI di Dataverse:',
      '• Audit Universe & Versinya, PKAIT (Program Kerja Audit Internal Tahunan) & Itemnya',
      '• Penugasan, Tim Penugasan, Salinan Alur Penugasan, Langkah',
      '• Berkas Audit & Dokumen, Temuan, Tindak Lanjut',
      '• Persetujuan (beserta Tahap & Log), Komentar, Log AI',
      '',
      'Data yang DIPERTAHANKAN:',
      '• Peran & Akses Peran, Peran Tim, Pemetaan Jabatan–Peran',
      '• Pegawai, Jabatan, Divisi',
      '• Alur Persetujuan & Larangan Pengaju',
      '• Pengaturan Prosedur (Templat Fase & Langkah)',
      '',
      'Tindakan ini TIDAK dapat dibatalkan. Lanjutkan penghapusan?',
    ].join('\n')

    if (!window.confirm(pesanKonfirmasi)) return

    setMenghapus(true)
    setHasil(null)
    setProgres('Memulai penghapusan data transaksi…')
    try {
      const res = await spiResetDataService.hapusSemuaDataTransaksi(setProgres)
      setHasil(res)
      setKonfirmasi('')

      const detail: RiwayatDetailBaris[] = res.rincian
        .filter((item) => item.dihapus > 0 || item.gagal > 0)
        .map((item) => ({
          label: item.label,
          keterangan: item.gagal > 0
            ? `${item.dihapus} dihapus, ${item.gagal} gagal`
            : `${item.dihapus} dihapus`,
        }))

      riwayatKonfigurasiService.catat({
        area: 'Sistem',
        aksi: 'Reset data transaksi SPI',
        ringkasan: res.totalGagal > 0
          ? `${res.totalDihapus} baris dihapus, ${res.totalGagal} gagal`
          : `${res.totalDihapus} baris data transaksi dihapus (role, pegawai, alur & prosedur dipertahankan)`,
        detail: detail.length > 0 ? detail : [{ label: 'Status', keterangan: 'Tidak ada baris transaksi untuk dihapus' }],
      })

      try {
        setRingkasan(await spiResetDataService.hitungRingkasan())
      } catch {
        /* abaikan galat hitung ulang setelah reset */
      }
    } catch (err) {
      setGalatUmum(`Proses reset terhenti karena galat: ${messageOf(err)}`)
    } finally {
      setProgres(null)
      setMenghapus(false)
    }
  }

  const semuaGalatTabel = hasil ? hasil.rincian.flatMap((item) => item.galat) : []

  return (
    <section className="pp-card ei-card ei-reset" aria-labelledby="reset-data-heading">
      <div className="ei-reset__head">
        <div>
          <h2 id="reset-data-heading">Reset Data Transaksi SPI</h2>
          <p className="renstra-muted">
            Khusus Superuser. Menghapus seluruh data operasional SPI agar lingkungan bersih untuk pengujian atau mulai ulang.
          </p>
        </div>
        <button
          type="button"
          className="renstra-btn"
          disabled={busy}
          onClick={() => void periksaJumlah()}
        >
          {memeriksa ? 'Memeriksa…' : 'Periksa jumlah data'}
        </button>
      </div>

      <div className="ei-reset__scope">
        <div className="ei-reset__box ei-reset__box--keep">
          <strong>Dipertahankan (tidak disentuh)</strong>
          <ul>
            <li>Peran, Akses Peran, Peran Tim, Pemetaan Jabatan–Peran</li>
            <li>Pegawai, Jabatan, Divisi</li>
            <li>Alur Persetujuan &amp; Larangan Pengaju</li>
            <li>Pengaturan Prosedur (Templat Fase &amp; Langkah)</li>
          </ul>
        </div>
        <div className="ei-reset__box ei-reset__box--drop">
          <strong>Dihapus permanen</strong>
          <ul>
            <li>Audit Universe &amp; Versi Audit Universe</li>
            <li>PKAIT (Program Kerja Audit Internal Tahunan) &amp; Item PKAIT</li>
            <li>Penugasan, Tim Penugasan, Salinan Alur Penugasan, Langkah</li>
            <li>Berkas Audit/Dokumen, Temuan, Tindak Lanjut, Persetujuan &amp; Log, Komentar, Log AI</li>
          </ul>
        </div>
      </div>

      {ringkasan && (
        <div className="ei-reset__counts">
          <div className="ei-reset__counts-head">
            <span>Total baris transaksi saat ini: <strong>{ringkasan.total}</strong></span>
          </div>
          <ul className="ei-reset__count-grid">
            {ringkasan.baris.map((item) => (
              <li key={item.key} className={item.galat ? 'is-error' : item.jumlah > 0 ? 'has-rows' : ''}>
                <span>{item.label}</span>
                <strong>{item.galat ? 'Galat' : item.jumlah}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}

      {galatUmum && (
        <div className="renstra-alert" role="alert">{galatUmum}</div>
      )}

      {progres && (
        <p className="renstra-muted ei-reset__progress" role="status">{progres}</p>
      )}

      {hasil && (
        <div className={hasil.totalGagal > 0 ? 'renstra-alert' : 'ei-reset__done'} role="status">
          <strong>
            Reset selesai: {hasil.totalDihapus} baris dihapus
            {hasil.totalGagal > 0 ? `, ${hasil.totalGagal} gagal.` : '.'}
          </strong>
          {hasil.rincian.some((item) => item.dihapus > 0) && (
            <ul className="ei-catatan">
              {hasil.rincian
                .filter((item) => item.dihapus > 0 || item.gagal > 0)
                .map((item) => (
                  <li key={item.key}>
                    {item.label}: {item.dihapus} dihapus{item.gagal > 0 ? `, ${item.gagal} gagal` : ''}
                  </li>
                ))}
            </ul>
          )}
          {semuaGalatTabel.length > 0 && (
            <ul className="ei-galat">
              {semuaGalatTabel.map((msg, idx) => <li key={idx}>{msg}</li>)}
            </ul>
          )}
        </div>
      )}

      <div className="ei-reset__confirm">
        <label htmlFor="ei-reset-phrase">
          Ketik <code>{RESET_CONFIRMATION_PHRASE}</code> untuk mengaktifkan tombol hapus:
        </label>
        <div className="ei-reset__controls">
          <input
            id="ei-reset-phrase"
            type="text"
            className="ei-reset__input"
            value={konfirmasi}
            onChange={(e) => setKonfirmasi(e.target.value)}
            placeholder={RESET_CONFIRMATION_PHRASE}
            disabled={!canEdit || busy}
            autoComplete="off"
            spellCheck={false}
          />
          <button
            type="button"
            className="renstra-btn renstra-btn--danger ei-bawaan"
            disabled={!canEdit || busy || !fraseCocok}
            onClick={() => void jalankanReset()}
          >
            {menghapus ? 'Menghapus…' : 'Hapus Semua Data Transaksi'}
          </button>
        </div>
      </div>
    </section>
  )
}
