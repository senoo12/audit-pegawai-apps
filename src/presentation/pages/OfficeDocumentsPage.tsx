import { useState } from 'react'
import type { FormEvent } from 'react'
import type { AuthUser } from '../../domain/auth/authTypes'
import UserBadge from '../components/UserBadge'
import OfficeEmbed from '../components/OfficeEmbed'
import {
  OFFICE_URL_ERROR_MESSAGES,
  validateOfficeUrl,
} from '../../domain/office/officeUrlPolicy'

interface OfficeDocumentsPageProps {
  user?: AuthUser
  onBack: () => void
}

interface SubmittedDoc {
  url: string
  host: string
}

interface FieldErrors {
  word: string | null
  excel: string | null
}

const NO_FIELD_ERRORS: FieldErrors = { word: null, excel: null }

export default function OfficeDocumentsPage({ user, onBack }: OfficeDocumentsPageProps) {
  const [wordUrl, setWordUrl] = useState('')
  const [excelUrl, setExcelUrl] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>(NO_FIELD_ERRORS)
  const [formError, setFormError] = useState<string | null>(null)
  const [result, setResult] = useState<{ word: SubmittedDoc | null; excel: SubmittedDoc | null }>({
    word: null,
    excel: null,
  })
  const [runId, setRunId] = useState(0)

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()

    const wordRaw = wordUrl.trim()
    const excelRaw = excelUrl.trim()
    const wordCheck = wordRaw ? validateOfficeUrl(wordRaw) : null
    const excelCheck = excelRaw ? validateOfficeUrl(excelRaw) : null
    const nextErrors: FieldErrors = {
      word:
        wordCheck && !wordCheck.ok ? OFFICE_URL_ERROR_MESSAGES[wordCheck.code] : null,
      excel:
        excelCheck && !excelCheck.ok ? OFFICE_URL_ERROR_MESSAGES[excelCheck.code] : null,
    }

    setFieldErrors(nextErrors)

    if (!wordRaw && !excelRaw) {
      setFormError('Isi minimal satu URL dokumen (Word atau Excel).')
      return
    }

    setFormError(null)
    if (nextErrors.word || nextErrors.excel) return

    setResult({
      word:
        wordCheck && wordCheck.ok
          ? { url: wordCheck.url, host: wordCheck.host }
          : null,
      excel:
        excelCheck && excelCheck.ok
          ? { url: excelCheck.url, host: excelCheck.host }
          : null,
    })
    setRunId((id) => id + 1)
  }

  const hasResult = Boolean(result.word || result.excel)

  return (
    <>
      <header className="page-header">
        <div>
          <h1>Dokumen Office</h1>
          <p className="subtitle">
            Uji kelayakan pratinjau Word/Excel di dalam Code App.
          </p>
        </div>
        <div className="header-actions">
          <span className="spike-badge">Spike · belum fitur final</span>
          {user && <UserBadge user={user} />}
          <button type="button" className="btn btn-ghost" onClick={onBack}>
            Kembali ke Data Pegawai
          </button>
        </div>
      </header>

      <form className="doc-form" onSubmit={handleSubmit} noValidate>
        {formError && (
          <div className="alert alert-error" role="alert">
            {formError}
          </div>
        )}

        <div className="doc-form-grid">
          <div className="doc-field">
            <label htmlFor="office-word-url">
              URL dokumen Word
              <span className="hint">
                Tempel tautan web atau embed dari SharePoint/OneDrive.
              </span>
            </label>
            <input
              id="office-word-url"
              type="url"
              value={wordUrl}
              onChange={(event) => setWordUrl(event.target.value)}
              placeholder="https://tenant.sharepoint.com/..."
              autoComplete="off"
              spellCheck={false}
              aria-invalid={Boolean(fieldErrors.word)}
              aria-describedby={fieldErrors.word ? 'office-word-error' : undefined}
            />
            {fieldErrors.word && (
              <span className="field-error" id="office-word-error">
                {fieldErrors.word}
              </span>
            )}
          </div>

          <div className="doc-field">
            <label htmlFor="office-excel-url">
              URL dokumen Excel
              <span className="hint">
                Boleh dikosongkan bila hanya menguji dokumen Word.
              </span>
            </label>
            <input
              id="office-excel-url"
              type="url"
              value={excelUrl}
              onChange={(event) => setExcelUrl(event.target.value)}
              placeholder="https://tenant.sharepoint.com/..."
              autoComplete="off"
              spellCheck={false}
              aria-invalid={Boolean(fieldErrors.excel)}
              aria-describedby={fieldErrors.excel ? 'office-excel-error' : undefined}
            />
            {fieldErrors.excel && (
              <span className="field-error" id="office-excel-error">
                {fieldErrors.excel}
              </span>
            )}
          </div>
        </div>

        <div className="doc-form-actions">
          <button type="submit" className="btn btn-primary">
            Tampilkan
          </button>
        </div>
      </form>

      {hasResult && (
        <section className="doc-results" aria-label="Hasil pratinjau dokumen">
          {result.word && (
            <article className="doc-result">
              <h2>Pratinjau Word</h2>
              <p className="doc-host">Host: {result.word.host}</p>
              <OfficeEmbed
                key={`word-${runId}`}
                url={result.word.url}
                title={`Pratinjau Word dari ${result.word.host}`}
              />
            </article>
          )}

          {result.excel && (
            <article className="doc-result">
              <h2>Pratinjau Excel</h2>
              <p className="doc-host">Host: {result.excel.host}</p>
              <OfficeEmbed
                key={`excel-${runId}`}
                url={result.excel.url}
                title={`Pratinjau Excel dari ${result.excel.host}`}
              />
            </article>
          )}
        </section>
      )}

      <aside className="doc-notes">
        <h2>Catatan uji</h2>
        <ul>
          <li>Iframe hanya untuk pratinjau baca-saja; edit selalu di tab baru.</li>
          <li>URL divalidasi di klien dan tidak dicatat ke log.</li>
          <li>
            Gagal embed bisa berarti diblokir CSP/X-Frame-Options, dokumen tidak
            dapat diakses, atau sesi login diminta ulang.
          </li>
          <li>
            Untuk Local Play, jalankan dev server di port 8080 agar cocok dengan
            allowlist <code>frame-ancestors</code> SharePoint.
          </li>
        </ul>
      </aside>
    </>
  )
}
