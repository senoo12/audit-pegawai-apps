import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { initTheme } from './presentation/theme/theme'
import App from './App.tsx'

initTheme()

// Jangan menunggu getContext() di sini: App menampilkan layar loading,
// lalu AuthService memanggil getContext() sebelum data Dataverse diakses.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
