import { useEffect, useRef, useState } from 'react'
import './DeveloperCreditModal.css'

const DEVELOPER_EMAIL = 'senoaji.pamungkas.work@gmail.com'

interface DeveloperCreditModalProps {
  open: boolean
  onClose: () => void
}

export function DeveloperCreditModal({ open, onClose }: DeveloperCreditModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  const copyTimerRef = useRef<number | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!open) return
    closeButtonRef.current?.focus()
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
        copyTimerRef.current = null
      }
      setCopied(false)
    }
  }, [open])

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(DEVELOPER_EMAIL)
      setCopied(true)
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false)
        copyTimerRef.current = null
      }, 2000)
    } catch {
      // Abaikan bila izin clipboard dibatasi host/iframe; link mailto tetap tersedia.
    }
  }

  if (!open) return null

  return (
    <div
      className="dev-credit-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dev-credit-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <div className="dev-credit-shell">
        <div className="dev-credit-card">
          <div className="dev-credit-aurora dev-credit-aurora--one" aria-hidden="true" />
          <div className="dev-credit-aurora dev-credit-aurora--two" aria-hidden="true" />
          <div className="dev-credit-grid" aria-hidden="true" />

          <button
            ref={closeButtonRef}
            type="button"
            className="dev-credit-close"
            onClick={onClose}
            aria-label="Tutup kredit pengembang"
            title="Tutup (Esc)"
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M4 4L12 12M12 4L4 12"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>

          <div className="dev-credit-body">
            <div className="dev-credit-emblem" aria-hidden="true">
              <span className="dev-credit-emblem__ring" />
              <span className="dev-credit-emblem__core">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M8.5 7.5L4 12L8.5 16.5M15.5 7.5L20 12L15.5 16.5M13.5 5.5L10.5 18.5"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            </div>

            <div className="dev-credit-kicker-row">
              <span className="dev-credit-line" aria-hidden="true" />
              <span className="dev-credit-kicker">dev by</span>
              <span className="dev-credit-line" aria-hidden="true" />
            </div>

            <h2 id="dev-credit-title" className="dev-credit-name">
              Senoaji Pamungkas
            </h2>

            <div className="dev-credit-date">
              <span className="dev-credit-date__spark" aria-hidden="true" />
              <span>Desember 2026</span>
            </div>

            <div className="dev-credit-contact">
              <span className="dev-credit-contact__label">Kontak</span>
              <div className="dev-credit-contact__row">
                <a
                  className="dev-credit-email"
                  href={`mailto:${DEVELOPER_EMAIL}`}
                  title="Kirim email"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect
                      x="3"
                      y="5"
                      width="18"
                      height="14"
                      rx="2.5"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    />
                    <path
                      d="M4.5 7L12 12.75L19.5 7"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>{DEVELOPER_EMAIL}</span>
                </a>
                <button
                  type="button"
                  className={`dev-credit-copy ${copied ? 'is-copied' : ''}`}
                  onClick={() => void handleCopyEmail()}
                  aria-label={copied ? 'Email tersalin' : 'Salin alamat email'}
                  title={copied ? 'Email tersalin' : 'Salin email'}
                >
                  {copied ? (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M5 13L9.5 17.5L19 8"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  ) : (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <rect
                        x="9"
                        y="9"
                        width="11"
                        height="11"
                        rx="2"
                        stroke="currentColor"
                        strokeWidth="1.8"
                      />
                      <path
                        d="M5 15H4.5C3.67 15 3 14.33 3 13.5V4.5C3 3.67 3.67 3 4.5 3H13.5C14.33 3 15 3.67 15 4.5V5"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                    </svg>
                  )}
                  <span>{copied ? 'Tersalin' : 'Salin'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="dev-credit-beam" aria-hidden="true" />

          <footer className="dev-credit-foot">
            <button type="button" className="dev-credit-action" onClick={onClose}>
              Tutup
            </button>
            <span className="dev-credit-hint">Tekan Esc atau klik di luar untuk menutup</span>
          </footer>
        </div>
      </div>
    </div>
  )
}
