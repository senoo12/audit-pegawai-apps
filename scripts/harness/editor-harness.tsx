import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../../src/index.css'
import '../../src/App.css'
import SuperDocTrialPage from '../../src/presentation/pages/SuperDocTrialPage'
import EigenpalTrialPage from '../../src/presentation/pages/EigenpalTrialPage'

const engine = new URLSearchParams(window.location.search).get('engine')
const noop = () => undefined

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <div className="page">
      {engine === 'eigenpal' ? (
        <EigenpalTrialPage onBack={noop} />
      ) : (
        <SuperDocTrialPage onBack={noop} />
      )}
    </div>
  </StrictMode>,
)
