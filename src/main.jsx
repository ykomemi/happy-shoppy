import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { Intro } from './ui/Intro.jsx'
import '@fontsource-variable/fredoka'
import './i18n.js'

// The animated intro (dots growing into the three bars) is kept but switched off:
// Android's own launch screen can't be turned off, and two launch screens in a row feel slow.
// Set to true to bring it back.
const SHOW_INTRO = false

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
    {SHOW_INTRO && <Intro />}
  </React.StrictMode>
)
