import { Bell, Bot, ChevronDown, Plus, Trash2, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import EmptyState from '../components/EmptyState'
import { useConfirmDialog } from '../components/ConfirmModal'
import ToggleSwitch from '../components/ToggleSwitch'
import { useToast } from '../components/Toast'
import { buildUserContext } from '../lib/buildUserContext'
import { askGroq } from '../lib/groq'
import { logActivity } from '../lib/logActivity'
import { clearCache, readCache, writeCache } from '../lib/cache'
import { compactSessionIfNeeded, isBadRequestError } from '../lib/sessionRepair'
import { supabase } from '../lib/supabase'
import { formatTime } from '../lib/utils'
import { markdownToHtml } from '../lib/markdown'
import { useLanguage } from '../components/LanguageProvider'
import SEO from '../components/SEO'
import TimePicker from '../components/TimePicker'

const initialForm = { title: '', reminder_time: '09:00', repeat_type: 'once', is_active: true }

export default function RemindersPage() {
  const [items, setItems] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(initialForm)
  const [plan, setPlan] = useState('')
  const [planLoading, setPlanLoading] = useState(false)
  const { showToast } = useToast()
  const { confirm, ConfirmDialog } = useConfirmDialog()
  const { t } = useLanguage()

  useEffect(() => { 
    fetchItems()
    
    // Load daily plan from localStorage
    const savedPlan = localStorage.getItem('daily_study_plan_content')
    const savedDate = localStorage.getItem('daily_study_plan_date')
    const today = new Date().toISOString().split('T')[0]
    if (savedPlan && savedDate === today) {
      setPlan(savedPlan)
    }

    // Subscribe to realtime reminder updates and local auto-close events
    const channel = supabase
      .channel('reminders-realtime-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reminders' }, () => {
        fetchItems()
      })
      .subscribe()

    function onReminderUpdated(e) {
      if (e.detail && e.detail.id) {
        setItems(prev => prev.map(item => item.id === e.detail.id ? { ...item, is_active: e.detail.is_active } : item))
      }
    }
    window.addEventListener('axon_reminder_updated', onReminderUpdated)

    return () => {
      supabase.removeChannel(channel)
      window.removeEventListener('axon_reminder_updated', onReminderUpdated)
    }
  }, [])
  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') setShowForm(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const remindersCacheKey = uid => `axon_reminders_${uid}`

  async function fetchItems(opts = {}) {
    const retried = opts?.retried === true
    const { data: { session } } = await supabase.auth.getSession()
    const user = session?.user || (await supabase.auth.getUser()).data.user
    if (!user) return

    const cacheKey = remindersCacheKey(user.id)
    const cached = readCache(cacheKey, 10 * 60 * 1000)
    const fallback = cached || readCache(cacheKey, 7 * 24 * 60 * 60 * 1000)
    if (cached) {
      setItems(cached)
    }

    const { data, error } = await supabase.from('reminders').select('*').eq('user_id', user.id).order('reminder_time')
    if (error) {
      if (!retried && isBadRequestError(error)) {
        const compacted = await compactSessionIfNeeded(session, { force: true })
        if (compacted?.repaired) {
          return fetchItems({ retried: true })
        }
      }
      console.error('Error loading reminders:', error)
      if (fallback && !cached) setItems(fallback)
      showToast(`Failed to load reminders: ${error.message}`, 'error')
      return
    }

    const nextItems = data || []
    setItems(nextItems)
    writeCache(cacheKey, nextItems)
  }

  async function addItem(e) {
    e.preventDefault()
    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase.from('reminders').insert({ ...form, user_id: user.id })
    if (error) return showToast('Reminder could not be added.', 'error')
    await logActivity('Added reminder', 'reminder', form.title, user.id, {
      reminder_time: form.reminder_time
    })
    clearCache(remindersCacheKey(user.id))
    setForm(initialForm)
    setShowForm(false)
    fetchItems()
  }

  async function updateItem(id, updates) {
    const { error } = await supabase.from('reminders').update(updates).eq('id', id)
    if (error) return showToast('Reminder could not be updated.', 'error')
    const { data: { session } } = await supabase.auth.getSession()
    const user = session?.user || (await supabase.auth.getUser()).data.user
    const item = items.find(i => i.id === id)
    if (updates.completed !== undefined) {
      await logActivity(updates.completed ? 'Completed reminder' : 'Updated reminder', 'reminder', item?.title || 'Reminder', user?.id, {
        reminder_time: item?.reminder_time
      })
    }
    setItems(prev => {
      const next = prev.map(item => item.id === id ? { ...item, ...updates } : item)
      if (user?.id) writeCache(remindersCacheKey(user.id), next)
      return next
    })
  }

  async function deleteItem(id) {
    if (!await confirm({ title: 'Delete reminder?', message: 'This reminder will be removed.', confirmText: 'Delete' })) return
    const item = items.find(i => i.id === id)
    const { error } = await supabase.from('reminders').delete().eq('id', id)
    if (error) return showToast('Reminder could not be deleted.', 'error')
    const { data: { session } } = await supabase.auth.getSession()
    const user = session?.user || (await supabase.auth.getUser()).data.user
    if (item) {
      await logActivity('Deleted reminder', 'reminder', item.title, user?.id)
    }
    setItems(prev => {
      const next = prev.filter(item => item.id !== id)
      if (user?.id) writeCache(remindersCacheKey(user.id), next)
      return next
    })
  }

  async function clearReminders() {
    if (!await confirm({ title: 'Clear reminders?', message: 'All reminders will be deleted. This cannot be undone.', confirmText: 'Clear' })) return
    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase.from('reminders').delete().eq('user_id', user.id)
    if (error) return showToast('Could not clear reminders.', 'error')
    clearCache(remindersCacheKey(user.id))
    setItems([])
    showToast('Reminders cleared.', 'success')
  }

  async function generatePlan() {
    setPlanLoading(true)
    try {
      const context = await buildUserContext()
      const newPlan = await askGroq('Create a practical hour-by-hour study schedule for today from 8am to 10pm. Include breaks. Be specific and encouraging.', context)
      setPlan(newPlan)
      localStorage.setItem('daily_study_plan_content', newPlan)
      localStorage.setItem('daily_study_plan_date', new Date().toISOString().split('T')[0])
    } catch {
      setPlan('Could not generate a plan right now. Try again after checking your Groq API key.')
    } finally {
      setPlanLoading(false)
    }
  }

  function deletePlan() {
    setPlan('')
    localStorage.removeItem('daily_study_plan_content')
    localStorage.removeItem('daily_study_plan_date')
  }

  return (
    <>
      <SEO title="Reminders | Axon" description="Manage deadlines, study alerts, and custom academic reminders." />
      <main className="main-content">
        <h1 className="page-title">{t('reminders.title')}</h1>
      <section className="card mb-6 border-l-4 border-l-purple-500">
        <div className="mb-4 flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <h2 className="section-header mb-0"><Bot className="h-5 w-5 text-purple-400" /> {t('reminders.aiPlan')}</h2>
          {!plan && !planLoading && <button className="btn-plan" onClick={generatePlan}>{t('reminders.generatePlan')}</button>}
        </div>
        {planLoading ? <div className="skeleton h-36 rounded-xl" /> : plan ? (
          <div>
            <div className="scrollbar-hide max-h-96 overflow-y-auto text-sm leading-6 mb-4" dangerouslySetInnerHTML={{ __html: markdownToHtml(plan) }} />
            <div className="flex gap-2 justify-end mt-4 pt-4 border-t border-white/5">
              <button className="px-4 py-2 text-sm font-medium text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-colors flex items-center gap-2" onClick={deletePlan}>
                <Trash2 className="h-4 w-4" /> Delete Plan
              </button>
              <button className="btn-plan !min-h-0 !py-2 !px-4 text-sm" onClick={generatePlan}>
                <RefreshCw className="h-4 w-4" /> Regenerate
              </button>
            </div>
          </div>
        ) : <p className="muted">{t('reminders.planDesc')}</p>}
      </section>
      <section className="card">
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center justify-between">
            <h2 className="section-header mb-0"><Bell className="h-5 w-5 text-theme-400" /> {t('reminders.myReminders')}</h2>
            {items.length > 0 && (
              <button className="text-red-400 hover:text-red-300 hover:bg-red-500/10 p-2 rounded-lg transition-colors flex sm:hidden items-center justify-center gap-2 shrink-0" onClick={clearReminders}>
                <Trash2 className="h-4 w-4" /> <span className="text-sm">{t('reminders.clear')}</span>
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button className={showForm ? 'btn-ghost border-red-500/30 text-red-300' : 'btn-add'} onClick={() => setShowForm(v => !v)}>{showForm ? '✕ Cancel' : <><Plus className="h-4 w-4" /> {t('reminders.add')} <span className="h-5 w-px bg-white/25" /><ChevronDown className="h-4 w-4" /></>}</button>
            {items.length > 0 && (
              <button className="hidden sm:flex text-red-400 hover:text-red-300 hover:bg-red-500/10 border border-red-500/20 hover:border-red-500/40 h-[48px] w-[48px] rounded-lg transition-colors items-center justify-center shrink-0" onClick={clearReminders} title="Clear All Reminders">
                <Trash2 className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>
        <div className={`overflow-hidden transition-all duration-300 ease-in-out ${showForm ? 'max-h-[500px] opacity-100' : 'max-h-0 opacity-0'}`}>
          <form onSubmit={addItem} className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input className="input sm:col-span-2 lg:col-span-2" required placeholder="Reminder title" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
            <TimePicker value={form.reminder_time} onChange={val => setForm({ ...form, reminder_time: val })} title="Select Reminder Time" />
            <select className="input" value={form.repeat_type} onChange={e => setForm({ ...form, repeat_type: e.target.value })}>{['once', 'daily', 'weekly'].map(t => <option key={t}>{t}</option>)}</select>
            <button className="btn-primary sm:col-span-2 lg:col-span-4">Save Reminder</button>
          </form>
        </div>
        {items.length === 0 ? <EmptyState emoji="🔔" message="No reminders yet." /> : (
          <div className="grid gap-3 md:grid-cols-2">
            {items.map(item => (
              <article key={item.id} className="flex items-center gap-3 rounded-xl border border-white/10 p-4">
                <Bell className={`h-5 w-5 ${item.is_active ? 'text-theme-400' : 'text-slate-500'}`} />
                <div className="flex-1"><p className="font-semibold">{item.title}</p><p className="muted">{formatTime(item.reminder_time) || 'No time'} · {item.repeat_type}</p></div>
                <ToggleSwitch isOn={item.is_active} onToggle={() => updateItem(item.id, { is_active: !item.is_active })} />
                <button className="btn-danger" onClick={() => deleteItem(item.id)}><Trash2 className="h-4 w-4" /></button>
              </article>
            ))}
          </div>
        )}
      </section>
      {ConfirmDialog}
    </main>
  </>
  )
}
