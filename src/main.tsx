import React from 'react'
import ReactDOM from 'react-dom/client'
import { MotionConfig } from 'motion/react'
import App from './App'
import './index.css'
import './components/Workspace.css'
import './components/Dashboard/ReadingLibrary.css'
import '@fontsource-variable/source-sans-3'
import '@fontsource-variable/inter'

import { initPwaUpdates } from './utils/pwaUpdate'
import { initFontScale } from './utils/fontScale'
import { initDeviceContext } from './utils/deviceContext'

// Apply device-local font scale and viewport/input traits before first paint.
initFontScale();
initDeviceContext();

// Production only. Checks for new deploys on load, focus, visibilitychange, and
// online reconnect; prompts before reloading so unsaved work is never lost.
if (import.meta.env.PROD) {
  initPwaUpdates();
}

// reducedMotion="user" makes motion/react honour prefers-reduced-motion itself.
// The blanket CSS override in index.css cannot do this: motion drives transforms
// via WAAPI/JS, which the `transition-duration` override does not reach.
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </React.StrictMode>,
)
