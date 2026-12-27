import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { initDatadogDeferred } from './lib/datadog'
import { attemptChunkRecovery } from './lib/chunkRecovery'

// Automatically recover when a new deployment invalidates old hashed JS/CSS chunks
window.addEventListener('vite:preloadError', event => {
  if (attemptChunkRecovery()) {
    event.preventDefault()
  }
})

// Capture Android/Chromium PWA install prompt early so routes never miss it
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault()
  window.__axonDeferredInstallPrompt = event
  window.dispatchEvent(new CustomEvent('axon-install-prompt-ready'))
})

window.addEventListener('appinstalled', () => {
  window.__axonDeferredInstallPrompt = null
  window.dispatchEvent(new CustomEvent('axon-app-installed'))
})

initDatadogDeferred()

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then(reg => {
      reg.update()
    }).catch(console.error)
  })
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode><App /></React.StrictMode>
)
