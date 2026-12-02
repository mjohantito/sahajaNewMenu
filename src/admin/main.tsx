// /admin entry: a separate page (admin/index.html), so none of this code or its libraries
// (supabase-js, the WebP encoder) is ever part of the tablet menu's bundle. The editor itself
// is loaded only after a successful login.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/eb-garamond/latin-600.css'
import '@fontsource/plus-jakarta-sans/latin-400.css'
import '@fontsource/plus-jakarta-sans/latin-500.css'
import '@fontsource/plus-jakarta-sans/latin-600.css'
import '@fontsource/plus-jakarta-sans/latin-700.css'
import '../styles/tokens.css'
import './admin.css'
import AdminApp from './AdminApp.tsx'

// Follow the system theme while the page is open.
const mq = window.matchMedia('(prefers-color-scheme: dark)')
const applyTheme = () => document.documentElement.setAttribute('data-theme', mq.matches ? 'dark' : 'light')
mq.addEventListener('change', applyTheme)

createRoot(document.getElementById('admin-root')!).render(
  <StrictMode>
    <AdminApp />
  </StrictMode>,
)
