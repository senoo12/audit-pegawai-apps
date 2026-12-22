import { useEffect, useState } from 'react'
import type { AuthResult } from './domain/auth/authTypes'
import { authService } from './infrastructure/container'
import { DeveloperCreditModal } from './presentation/components/DeveloperCreditModal'
import { useDeveloperCreditShortcut } from './presentation/hooks/useDeveloperCreditShortcut'
import AccessDeniedPage from './presentation/pages/AccessDeniedPage'
import EmployeeDashboard from './presentation/pages/EmployeeDashboard'
import LoadingScreen from './presentation/pages/LoadingScreen'
import './App.css'
import './presentation/theme/lightTheme.css'

type AuthState = { status: 'loading' } | AuthResult

export default function App() {
  const [auth, setAuth] = useState<AuthState>({ status: 'loading' })
  const { open: showDeveloperCredit, close: closeDeveloperCredit } = useDeveloperCreditShortcut()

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

  let content = <LoadingScreen />
  if (auth.status === 'denied') {
    content = <AccessDeniedPage authResult={auth} />
  } else if (auth.status === 'allowed') {
    content = <EmployeeDashboard user={auth.user} />
  }

  return (
    <>
      {content}
      <DeveloperCreditModal open={showDeveloperCredit} onClose={closeDeveloperCredit} />
    </>
  )
}
