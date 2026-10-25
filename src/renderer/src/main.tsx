import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/space-grotesk/400.css'
import '@fontsource/space-grotesk/500.css'
import '@fontsource/space-grotesk/600.css'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import './styles.css'
import { App } from './App'
import { Art } from './components/Art'
import { loadPrefs } from './prefs'

// #art:<game>:<kind>: one of Steam's library pictures, drawn for the main process to capture
const art = /^#art:([^:]+):(\w+)$/.exec(location.hash)

void loadPrefs().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>{art ? <Art id={art[1]} kind={art[2] as 'portrait'} /> : <App />}</StrictMode>
  )
})
