import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { Intro } from './ui/Intro.jsx'
import { THEMES, applyTheme } from './theme.js'
import '@fontsource-variable/fredoka'
import '@fontsource-variable/figtree'
// Hebrew and Arabic letters: fallbacks after each theme's font; each alphabet's file loads only when used
import '@fontsource-variable/rubik/wght.css'
import '@fontsource-variable/noto-sans-arabic'
import './i18n.js'

// The animated intro (dots growing into the three bars) is kept but switched off:
// Android's own launch screen can't be turned off, and two launch screens in a row feel slow.
// Set to true to bring it back.
const SHOW_INTRO = false

// The saved theme, before anything is drawn: no frame in the default colours first
try { applyTheme(THEMES[JSON.parse(localStorage.getItem('shopSettings'))?.theme] || THEMES.default, null) } catch { applyTheme(THEMES.default, null) }

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
    {SHOW_INTRO && <Intro />}
  </React.StrictMode>
)

// The first screen appears as it is; page changes after that slide in as usual.
// The pages already on screen keep no animation, so switching it on doesn't replay it on them.
setTimeout(() => {
  document.querySelectorAll('.page').forEach((p) => { p.style.animation = 'none' })
  document.documentElement.classList.add('booted')
}, 600)
