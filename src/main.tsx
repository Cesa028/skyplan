import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { startLiquidGlass } from './lib/liquid'
import './index.css'
import { routeExternalLinks } from './lib/external'

routeExternalLinks()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

startLiquidGlass()
