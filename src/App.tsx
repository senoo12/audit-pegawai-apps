import { useEffect, useState } from 'react'
import type { AuthResult } from './domain/auth/authTypes'
import { authService } from './infrastructure/container'
import AccessDeniedPage from './presentation/pages/AccessDeniedPage'
import EmployeeDashboard from './presentation/pages/EmployeeDashboard'
import LoadingScreen from './presentation/pages/LoadingScreen'
import './App.css'

type AuthState = { status: 'loading' } | AuthResult

export default function App() {
  const [auth, setAuth] = useState<AuthState>({ status: 'loading' })

  useEffect(() => {
    let active = true

    void authService
      .authorizeCurrentUser()
      .then((result) => {
        if (active) setAuth(result)
      })
      .catch((error) => {
        if (active)
          setAuth({
            status: 'denied',
            reason: 'GAGAL_BACA_DATA',
            errorMessage: error instanceof Error ? error.message : 'Unknown error',
          })
      })

    return () => {
      active = false
    }
  }, [])

  if (auth.status === 'loading') return <LoadingScreen />
  if (auth.status === 'denied') return <AccessDeniedPage authResult={auth} />

  return <EmployeeDashboard user={auth.user} />
}
