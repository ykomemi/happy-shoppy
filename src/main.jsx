import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { Intro } from './ui/Intro.jsx'
import '@fontsource-variable/fredoka'
import './i18n.js'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
    <Intro />
  </React.StrictMode>
)
