import { useEffect, useState } from 'react'

const EMBED_TIMEOUT_MS = 8000

type EmbedStatus = 'loading' | 'loaded' | 'timeout'

const STATUS_TEXT: Record<EmbedStatus, string> = {
  loading: 'Memuat pratinjau…',
  loaded: 'Sinyal load diterima — verifikasi visual tetap diperlukan.',
  timeout: 'Tidak ada sinyal load dalam 8 detik.',
}

/**
 * Atribut sandbox seminimal mungkin agar Office for the web tetap berjalan:
 * - allow-scripts: viewer Office adalah aplikasi JS.
 * - allow-same-origin: mempertahankan cookie/sesi tenant dan request internal
 *   viewer. Aman di sini karena dokumen berasal dari origin lain, sehingga
 *   tidak bisa mengakses DOM aplikasi induk.
 * - allow-forms: form di dalam viewer (pencarian, dialog) tetap berfungsi.
 * - allow-popups: alur login/auth Office membuka jendela baru.
 * - allow-popups-to-escape-sandbox: jendela login tidak mewarisi sandbox,
 *   sehingga proses autentikasi Microsoft bisa selesai.
 * - allow-downloads: tombol unduh berkas asli di viewer.
 */
const IFRAME_SANDBOX = [
  'allow-scripts',
  'allow-same-origin',
  'allow-forms',
  'allow-popups',
  'allow-popups-to-escape-sandbox',
  'allow-downloads',
].join(' ')

interface OfficeEmbedProps {
  url: string
  title: string
}

export default function OfficeEmbed({ url, title }: OfficeEmbedProps) {
  const [status, setStatus] = useState<EmbedStatus>('loading')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      // Hanya ubah bila masih loading; jangan menimpa hasil onLoad.
      setStatus((prev) => (prev === 'loading' ? 'timeout' : prev))
    }, EMBED_TIMEOUT_MS)
    return () => window.clearTimeout(timer)
  }, [reloadKey])

  const handleLoad = () => {
    // Catatan: iframe yang diblokir CSP/X-Frame-Options dapat tetap memicu
    // load (halaman error internal), jadi ini bukan bukti render sukses.
    setStatus('loaded')
  }

  const handleReload = () => {
    setStatus('loading')
    setReloadKey((key) => key + 1)
  }

  const openInNewTab = () => {
    // Tanpa logging URL/token. noopener+noreferrer mencegah akses balik
    // ke window aplikasi dan mencegah kebocoran referrer.
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="embed-shell">
      <div className="embed-toolbar">
        <span className={`embed-status embed-status-${status}`} role="status">
          {STATUS_TEXT[status]}
        </span>
        <div className="embed-actions">
          <button type="button" className="btn btn-ghost" onClick={handleReload}>
            Muat ulang embed
          </button>
          <button type="button" className="btn btn-primary" onClick={openInNewTab}>
            Buka &amp; edit di tab baru
          </button>
        </div>
      </div>

      {status === 'timeout' && (
        <div className="alert alert-error" role="alert">
          Embed mungkin diblokir oleh CSP/X-Frame-Options, atau sesi login
          diminta ulang. Gunakan tombol <strong>Buka &amp; edit di tab baru</strong>{' '}
          untuk memastikan dokumen tetap bisa diakses.
        </div>
      )}

      <div className="embed-frame-wrap">
        <iframe
          key={reloadKey}
          className="embed-frame"
          src={url}
          title={title}
          sandbox={IFRAME_SANDBOX}
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={handleLoad}
        />
        {status === 'loading' && (
          <div className="embed-overlay" role="status">
            Memuat pratinjau dokumen…
          </div>
        )}
      </div>

      <p className="embed-note">
        Status di atas hanya berdasarkan event <code>load</code> iframe. Frame
        kosong atau halaman error dapat tetap dianggap “loaded”, jadi periksa
        hasilnya secara visual.
      </p>
    </div>
  )
}
