import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import { load } from './store'
import './ui/style.css'

const root = createRoot(document.getElementById('root')!)
load().then(() => root.render(<App />)).catch(e => root.render(
  <main className="page"><h1>No puedo abrir tus datos</h1><p>No he borrado ni cambiado nada. Cierra la app y vuelve a abrirla.</p><p className="muted">{String(e?.message ?? e)}</p></main>))
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js')
