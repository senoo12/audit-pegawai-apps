import { useEffect, useState } from 'react'
import type { AuthResult } from '../../domain/auth/authTypes'
import { normalizeEmail } from '../../config/authConfig'
import { readCurrentUserContext } from '../../infrastructure/auth/powerAppsUserContext'
import { DataverseAccountRepository } from '../../infrastructure/repositories/DataverseAccountRepository'
import './AccessDeniedPage.css'

interface AccessDeniedPageProps {
  authResult: AuthResult
}

function isDeniedResult(result: AuthResult): result is Extract<AuthResult, { status: 'denied' }> {
  return result.status === 'denied'
}

export default function AccessDeniedPage({ authResult }: AccessDeniedPageProps) {
  const [diagnostic, setDiagnostic] = useState<{
    rawEmail: string
    normalizedEmail: string
    allowedDomains: string[]
    accountCount: number
    errorMessage: string | null
  } | null>(null)

  useEffect(() => {
    if (!import.meta.env.DEV) return
    if (!isDeniedResult(authResult)) return

    const deniedResult = authResult

    async function collectDiagnostic() {
      try {
        const context = await readCurrentUserContext()
        const rawEmail = context.email ?? ''
        const normalized = normalizeEmail(rawEmail)

        const repo = new DataverseAccountRepository()
        const accounts = await repo.list()
        const accountCount = accounts.length

        setDiagnostic({
          rawEmail,
          normalizedEmail: normalized,
          allowedDomains: ['example.com'],
          accountCount,
          errorMessage: deniedResult.reason === 'GAGAL_BACA_DATA' ? deniedResult.errorMessage ?? null : null,
        })
      } catch (error) {
        setDiagnostic({
          rawEmail: '',
          normalizedEmail: '',
          allowedDomains: ['example.com'],
          accountCount: 0,
          errorMessage: error instanceof Error ? error.message : 'Unknown error',
        })
      }
    }

    collectDiagnostic()
  }, [authResult])

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>Akses belum diberikan</h1>
        <p className="sub">Hubungi admin untuk mendapatkan akses.</p>

        {import.meta.env.DEV && isDeniedResult(authResult) && diagnostic && (
          <details className="diagnostic-panel" open>
            <summary>🔧 Panel Diagnosa (Development Only)</summary>
            <div className="diagnostic-grid">
              <div className="diagnostic-item">
                <label>Email mentah (UPN)</label>
                <code>{diagnostic.rawEmail || '(kosong)'}</code>
              </div>
              <div className="diagnostic-item">
                <label>Email ternormalisasi</label>
                <code>{diagnostic.normalizedEmail || '(kosong)'}</code>
              </div>
              <div className="diagnostic-item">
                <label>Domain diizinkan</label>
                <code>{diagnostic.allowedDomains.join(', ')}</code>
              </div>
              <div className="diagnostic-item">
                <label>Jumlah akun terbaca</label>
                <code>{diagnostic.accountCount}</code>
              </div>
              <div className="diagnostic-item">
                <label>Alasan penolakan</label>
                <code className="reason-code">{authResult.reason}</code>
              </div>
              {diagnostic.errorMessage && (
                <div className="diagnostic-item error-detail">
                  <label>Detail error</label>
                  <code>{diagnostic.errorMessage}</code>
                </div>
              )}
            </div>
          </details>
        )}
      </div>
    </div>
  )
}
