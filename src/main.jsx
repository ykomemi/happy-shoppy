import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import '@fontsource-variable/fredoka'
import './i18n.js'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)

// Hand over from the launch frame to the app: wait for the app's first paint,
// then fade the logo out (one continuous launch, no second intro).
requestAnimationFrame(() => requestAnimationFrame(() => {
  const s = document.getElementById('splash')
  if (!s) return
  s.classList.add('gone')
  setTimeout(() => s.remove(), 300)
}))
