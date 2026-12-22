import { useCallback, useEffect, useRef, useState } from 'react'
import bawaan from '../../config/prosedurBawaan.json'
import { parseKonfigurasi, ringkasImpor, type ProsedurConfig } from '../../application/spi/prosedurConfig'
import { riwayatKonfigurasiService, type RiwayatDetailBaris } from '../../application/spi/RiwayatKonfigurasiService'
import { prosedurConfigService } from '../../infrastructure/container'
import ResetDataPanel from './ResetDataPanel'

interface EksporImporPanelProps {
  canEdit: boolean
  /** Dipanggil setelah impor selesai agar menu dan hak akses dimuat ulang. */
  onAksesBerubah: () => void
}

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : String(error)
}

export default function EksporImporPanel({ canEdit, onAksesBerubah }: EksporImporPanelProps) {
  const [ekspor, setEkspor] = useState('')
  const [impor, setImpor] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [progres, setProgres] = useState<string | null>(null)
  const [pesan, setPesan] = useState<string | null>(null)
  const [galat, setGalat] = useState<string[]>([])
  const [catatan, setCatatan] = useState<string[]>([])
  const areaEkspor = useRef<HTMLTextAreaElement>(null)

  const muatEkspor = useCallback(async () => {
    setEkspor(await prosedurConfigService.ekspor())
  }, [])

  useEffect(() => {
    let active = true
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void muatEkspor()
      .catch((err: unknown) => {
        if (active) setGalat([`Gagal memuat konfigurasi: ${messageOf(err)}`])
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [muatEkspor])

  const salin = async () => {
    setPesan(null)
    try {
      await navigator.clipboard.writeText(ekspor)
      setPesan('Konfigurasi disalin ke clipboard.')
    } catch {
      // Clipboard dapat diblokir di iframe; pilih teksnya agar bisa disalin manual (Ctrl+C).
      areaEkspor.current?.select()
      setPesan('Clipboard diblokir browser. Teks sudah dipilih, tekan Ctrl+C untuk menyalin.')
    }
  }

  const jalankan = async (config: ProsedurConfig, judul: string) => {
    setBusy(true)
    setGalat([])
    setCatatan([])
    setPesan(null)
    try {
      const ada = await prosedurConfigService.namaYangAda()
      const r = ringkasImpor(config, ada)
      const baris = [
        judul,
        '',
        `• Templat langkah diganti untuk: ${r.jenisTemplat.join(', ') || '(tidak ada)'} (${r.fase} fase, ${r.langkah} langkah)`,
        `• Akses ${r.akses} peran diganti (halaman yang tidak disebut menjadi "Tidak ada")`,
        `• Alur umum ${r.alur} dokumen diganti`,
        r.peranPerluDibuat.length ? `• Peran baru: ${r.peranPerluDibuat.join(', ')}` : null,
        r.pegawaiBaru.length ? `• Pegawai baru: ${r.pegawaiBaru.length} orang` : null,
        r.peranTimBaru.length ? `• Peran tim baru: ${r.peranTimBaru.join(', ')}` : null,
        '',
        'Data penugasan tidak berubah. Peran, pegawai, dan peran tim yang tidak disebut berkas tidak dihapus.',
        'Penerapan tidak dapat dibatalkan. Pastikan konfigurasi saat ini sudah Anda salin.',
        '',
        'Lanjutkan?',
      ].filter((x): x is string => x !== null)
      if (!window.confirm(baris.join('\n'))) return
      const hasil = await prosedurConfigService.terapkan(config, setProgres)
      setCatatan(hasil)
      setPesan('Konfigurasi diterapkan.')
      const isBawaan = judul.toLowerCase().includes('bawaan')
      const detailImpor: RiwayatDetailBaris[] = [
        {
          label: 'Templat langkah',
          sesudah: `${r.jenisTemplat.join(', ') || 'Tidak ada'} (${r.fase} fase, ${r.langkah} langkah)`,
        },
        { label: 'Akses peran', keterangan: `${r.akses} peran diperbarui` },
        { label: 'Alur persetujuan umum', keterangan: `${r.alur} jenis dokumen diperbarui` },
        ...(r.peranPerluDibuat.length ? [{ label: 'Peran baru dibuat', sesudah: r.peranPerluDibuat.join(', ') }] : []),
        ...(r.pegawaiBaru.length ? [{ label: 'Pegawai baru', sesudah: `${r.pegawaiBaru.length} orang (${r.pegawaiBaru.slice(0, 5).join(', ')}${r.pegawaiBaru.length > 5 ? ', …' : ''})` }] : []),
        ...(r.peranTimBaru.length ? [{ label: 'Peran tim baru', sesudah: r.peranTimBaru.join(', ') }] : []),
        ...hasil.map((barisHasil, i) => ({ label: `Catatan #${i + 1}`, keterangan: barisHasil })),
      ]
      riwayatKonfigurasiService.catat({
        area: 'Ekspor & Impor',
        aksi: isBawaan ? 'Kembalikan bawaan' : 'Impor konfigurasi',
        ringkasan: isBawaan
          ? `Konfigurasi dikembalikan ke bawaan (${r.fase} fase, ${r.langkah} langkah)`
          : `Konfigurasi JSON diterapkan (${r.fase} fase, ${r.langkah} langkah, ${r.akses} peran)`,
        detail: detailImpor,
      })
      setImpor('')
      onAksesBerubah()
      await muatEkspor()
    } catch (err) {
      setGalat([
        `Penerapan berhenti karena galat: ${messageOf(err)}`,
        'Langkah sebelum galat sudah tersimpan. Periksa tab lain, lalu perbaiki dan coba lagi.',
      ])
      try {
        await muatEkspor()
      } catch {
        /* galat muat ulang diabaikan */
      }
    } finally {
      setProgres(null)
      setBusy(false)
    }
  }

  const terapkan = () => {
    setPesan(null)
    const hasil = parseKonfigurasi(impor)
    if (!hasil.ok) {
      setGalat(hasil.errors)
      setCatatan([])
      return
    }
    void jalankan(hasil.config, 'Terapkan konfigurasi dari JSON yang ditempel?')
  }

  const kembalikan = () => {
    const hasil = parseKonfigurasi(JSON.stringify(bawaan))
    if (!hasil.ok) {
      setGalat(hasil.errors)
      return
    }
    void jalankan(hasil.config, 'Kembalikan konfigurasi ke bawaan (konfigurasi awal aplikasi)?')
  }

  return (
    <>
      {galat.length > 0 && (
        <div className="renstra-alert" role="alert">
          <ul className="ei-galat">{galat.map((g, i) => <li key={i}>{g}</li>)}</ul>
        </div>
      )}
      {pesan && <p className="renstra-muted" role="status">{pesan}</p>}
      {progres && <p className="renstra-muted" role="status">{progres}</p>}
      {catatan.length > 0 && (
        <ul className="renstra-muted ei-catatan">{catatan.map((c, i) => <li key={i}>{c}</li>)}</ul>
      )}

      <div className="ei-grid">
        <section className="pp-card ei-card">
          <h2>Ekspor</h2>
          <p className="renstra-muted">Salin konfigurasi ini untuk cadangan atau untuk dipasang di salinan aplikasi lain.</p>
          <textarea
            ref={areaEkspor}
            className="ei-area"
            readOnly
            value={loading ? 'Memuat…' : ekspor}
            aria-label="Konfigurasi hasil ekspor"
            spellCheck={false}
          />
          <div className="ei-aksi ei-aksi--kanan">
            <button type="button" className="renstra-new" disabled={loading || busy || !ekspor} onClick={() => void salin()}>
              Salin konfigurasi
            </button>
          </div>
        </section>

        <section className="pp-card ei-card">
          <h2>Impor</h2>
          <p className="renstra-muted">Tempel konfigurasi hasil ekspor. Konfigurasi saat ini akan diganti. Data penugasan tidak berubah.</p>
          <textarea
            className="ei-area ei-area--impor"
            value={impor}
            onChange={(e) => setImpor(e.target.value)}
            placeholder="Tempel JSON di sini"
            aria-label="Konfigurasi untuk diimpor"
            spellCheck={false}
            disabled={!canEdit || busy}
          />
          <div className="ei-aksi">
            <button type="button" className="renstra-btn renstra-btn--danger ei-bawaan" disabled={!canEdit || busy} onClick={kembalikan}>
              Kembalikan ke bawaan
            </button>
            <button type="button" className="renstra-new" disabled={!canEdit || busy || !impor.trim()} onClick={terapkan}>
              {busy ? 'Menerapkan…' : 'Terapkan konfigurasi'}
            </button>
          </div>
        </section>
      </div>

      <ResetDataPanel canEdit={canEdit} disabled={busy} />
    </>
  )
}
