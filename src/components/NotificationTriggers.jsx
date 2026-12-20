import { useState, useEffect } from 'react'
import { Bell } from 'lucide-react'

export function NotificationBellButton({ className = '', size = 'default', showLabel = false }) {
  const [unreadCount, setUnreadCount] = useState(() => {
    return parseInt(localStorage.getItem('axon_unread_announcements_count') || '0', 10)
  })

  useEffect(() => {
    function onUpdate(e) {
      if (e?.detail?.count !== undefined) {
        setUnreadCount(e.detail.count)
      } else {
        const count = parseInt(localStorage.getItem('axon_unread_announcements_count') || '0', 10)
        setUnreadCount(count)
      }
    }
    window.addEventListener('axon_unread_count_updated', onUpdate)
    window.addEventListener('axon_announcements_updated', onUpdate)
    return () => {
      window.removeEventListener('axon_unread_count_updated', onUpdate)
      window.removeEventListener('axon_announcements_updated', onUpdate)
    }
  }, [])

  const iconClass =
    size === 'sm'
      ? 'h-4 w-4'
      : size === 'lg'
      ? 'h-[22px] w-[22px]'
      : size === 'xl'
      ? 'h-6 w-6'
      : 'h-5 w-5'

  const dotClass =
    size === 'sm'
      ? 'top-0 right-0 h-1.5 w-1.5'
      : 'top-0 right-0 h-2 w-2'

  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent('axon_open_notifications'))}
      className={`min-w-0 min-h-0 inline-flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 active:scale-95 transition-all ${className}`}
      title="Notifications"
      aria-label="Notifications"
    >
      <span className="relative inline-flex items-center justify-center">
        <Bell className={iconClass} />
        {unreadCount > 0 && (
          <span
            className={`absolute rounded-full bg-red-500 ring-2 ring-white dark:ring-[#0F172A] shadow-sm pointer-events-none ${dotClass}`}
          />
        )}
      </span>
      {showLabel && <span className="text-sm font-medium ml-2">Notifications</span>}
    </button>
  )
}

export function NotificationBadge({ className = '' }) {
  const [unreadCount, setUnreadCount] = useState(() => {
    return parseInt(localStorage.getItem('axon_unread_announcements_count') || '0', 10)
  })

  useEffect(() => {
    function onUpdate(e) {
      if (e?.detail?.count !== undefined) {
        setUnreadCount(e.detail.count)
      } else {
        const count = parseInt(localStorage.getItem('axon_unread_announcements_count') || '0', 10)
        setUnreadCount(count)
      }
    }
    window.addEventListener('axon_unread_count_updated', onUpdate)
    window.addEventListener('axon_announcements_updated', onUpdate)
    return () => {
      window.removeEventListener('axon_unread_count_updated', onUpdate)
      window.removeEventListener('axon_announcements_updated', onUpdate)
    }
  }, [])

  if (unreadCount <= 0) return null

  return (
    <span className={`inline-block h-2.5 w-2.5 rounded-full bg-red-500 shadow-sm ${className}`} />
  )
}
