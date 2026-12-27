import { Wifi, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'

export default function OfflineBanner() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  const [justReconnected, setJustReconnected] = useState(false)

  useEffect(() => {
    let reconnectTimer = null
    const handleOffline = () => {
      if (reconnectTimer) clearTimeout(reconnectTimer)
      setJustReconnected(false)
      setOnline(false)
    }
    const handleOnline = () => {
      setOnline(true)
      setJustReconnected(true)
      reconnectTimer = setTimeout(() => setJustReconnected(false), 3500)
    }

    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)
    return () => {
      if (reconnectTimer) clearTimeout(reconnectTimer)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
    }
  }, [])

  if (online && !justReconnected) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed top-3 left-1/2 z-[70] -translate-x-1/2 flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold shadow-lg backdrop-blur-md transition-all ${
        online
          ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
          : 'border-amber-500/40 bg-amber-950/95 text-amber-100'
      }`}
    >
      {online ? (
        <>
          <Wifi className="h-3.5 w-3.5 text-emerald-400" />
          <span>Back online — syncing latest data</span>
        </>
      ) : (
        <>
          <WifiOff className="h-3.5 w-3.5 text-amber-400" />
          <span>Offline mode — viewing cached schedule &amp; tasks</span>
        </>
      )}
    </div>
  )
}
