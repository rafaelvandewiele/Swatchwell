import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import {DevicePrivacy} from './components/DevicePrivacy'
import { I18nProvider } from './lib/i18n'
import './components/SwatchControls.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <App />
      <DevicePrivacy />
    </I18nProvider>
  </StrictMode>,
)
