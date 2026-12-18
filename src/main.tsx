import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './styles.css'

createRoot(document.getElementById('root')!).render(<App />)

// The previous static app used a service worker with a cached index.html.
// The replacement worker unregisters that cache. The cloud app requires a connection.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(registrations => {
    for (const registration of registrations) {
      if (registration.active?.scriptURL.endsWith('/sw.js')) void registration.update().catch(()=>{})
    }
  }).catch(()=>{})
}
