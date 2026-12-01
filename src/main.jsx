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
