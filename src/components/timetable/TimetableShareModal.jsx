import { Check, Clock, Copy, Link2, Plus, Share2, Trash2, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import Modal from '../Modal'
import { useToast } from '../Toast'
import {
  buildShareUrl,
  decodeTimetableShare,
  encodeTimetableShare,
  findCommonFreeSlots,
  formatShareCode
} from '../../lib/timetableShare'

export default function TimetableShareModal({
  isOpen,
  onClose,
  ownerName = 'Student',
  classes = [],
  initialCompareToken = ''
}) {
  const { showToast } = useToast()
  const [tab, setTab] = useState(initialCompareToken ? 'compare' : 'share')
  const [copiedType, setCopiedType] = useState('')
  const [friendInput, setFriendInput] = useState('')
  const [friends, setFriends] = useState([])
  const [startHour, setStartHour] = useState(8)
  const [endHour, setEndHour] = useState(20)
  const [minDuration, setMinDuration] = useState(60)
  const [includeWeekend, setIncludeWeekend] = useState(false)

  useEffect(() => {
    if (!initialCompareToken) return
    const decoded = decodeTimetableShare(initialCompareToken)
    if (decoded) {
      setTab('compare')
      setFriends(prev => {
        if (prev.some(f => f.token === initialCompareToken)) return prev
        return [...prev, { id: Date.now(), token: initialCompareToken, ...decoded }]
      })
    }
  }, [initialCompareToken])

  const shareToken = useMemo(() => encodeTimetableShare(ownerName, classes), [ownerName, classes])
  const shareUrl = useMemo(
    () => buildShareUrl(typeof window !== 'undefined' ? window.location.origin : 'https://axon-com.vercel.app', shareToken),
    [shareToken]
  )
  const shareCode = useMemo(() => formatShareCode(shareToken), [shareToken])

  async function copyValue(text, type) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedType(type)
      showToast(type === 'link' ? 'Share link copied!' : 'Share code copied!', 'success')
      setTimeout(() => setCopiedType(''), 2000)
    } catch {
      showToast('Could not copy to clipboard.', 'error')
    }
  }

  function addFriendSchedule(e) {
    e?.preventDefault()
    const decoded = decodeTimetableShare(friendInput)
    if (!decoded) {
      showToast('Invalid Axon timetable link or share code.', 'error')
      return
    }
    setFriends(prev => [...prev, { id: Date.now(), token: friendInput.trim(), ...decoded }])
    setFriendInput('')
    showToast(`Added ${decoded.name}'s timetable (${decoded.classes.length} classes).`, 'success')
  }

  const daysToCheck = includeWeekend
    ? ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']

  const commonFreeSlots = useMemo(() => {
    const schedules = [classes, ...friends.map(f => f.classes)]
    return findCommonFreeSlots(schedules, {
      startHour: Number(startHour),
      endHour: Number(endHour),
      minDurationMin: Number(minDuration),
      days: daysToCheck
    })
  }, [classes, friends, startHour, endHour, minDuration, includeWeekend])

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Share & Find Common Free Slots" maxWidth="max-w-2xl">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-white/5 p-1">
          <button
            type="button"
            onClick={() => setTab('share')}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition-colors ${
              tab === 'share' ? 'bg-theme-500 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Share My Timetable</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('compare')}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition-colors ${
              tab === 'compare' ? 'bg-theme-500 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Common Free Slots ({friends.length + 1})</span>
          </button>
        </div>

        {tab === 'share' ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <p className="text-sm font-semibold text-white">Read-Only Timetable Link</p>
              <p className="mt-1 text-xs text-slate-400">
                Share this link in your group chat so friends can view your weekly schedule or compare common free time. Only course names, days, times, and rooms are encoded — never your email or student ID.
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  readOnly
                  value={shareUrl}
                  aria-label="Timetable share URL"
                  className="input flex-1 text-xs font-mono text-slate-300"
                />
                <button
                  type="button"
                  onClick={() => copyValue(shareUrl, 'link')}
                  className="btn-primary shrink-0 justify-center text-xs"
                >
                  {copiedType === 'link' ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
                  <span>{copiedType === 'link' ? 'Copied' : 'Copy Link'}</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-200">Compact Share Code</p>
                  <p className="text-[11px] text-slate-400">Paste directly into a friend&apos;s Common Free Slots tab.</p>
                </div>
                <button
                  type="button"
                  onClick={() => copyValue(shareCode, 'code')}
                  className="btn-secondary text-xs py-1.5 px-3"
                >
                  {copiedType === 'code' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedType === 'code' ? 'Copied' : 'Copy Code'}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <form onSubmit={addFriendSchedule} className="flex flex-col gap-2 sm:flex-row">
              <input
                className="input flex-1 text-xs"
                placeholder="Paste a friend's Axon timetable link or AXON-TT:... code"
                value={friendInput}
                onChange={e => setFriendInput(e.target.value)}
              />
              <button type="submit" className="btn-primary shrink-0 justify-center text-xs">
                <Plus className="h-4 w-4" />
                <span>Add Friend</span>
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-theme-500/30 bg-theme-500/15 px-3 py-1 text-xs font-semibold text-theme-200">
                You ({classes.filter(c => !c.is_replacement).length} classes)
              </span>
              {friends.map(friend => (
                <span key={friend.id} className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200">
                  {friend.name} ({friend.classes.length})
                  <button
                    type="button"
                    onClick={() => setFriends(prev => prev.filter(f => f.id !== friend.id))}
                    aria-label={`Remove ${friend.name}`}
                    className="!min-h-0 !min-w-0 rounded-full p-0.5 hover:bg-white/10"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <label className="block">
                <span className="label text-[11px]">From</span>
                <select className="input text-xs py-1.5" value={startHour} onChange={e => setStartHour(Number(e.target.value))}>
                  {[7, 8, 9, 10].map(h => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
                </select>
              </label>
              <label className="block">
                <span className="label text-[11px]">Until</span>
                <select className="input text-xs py-1.5" value={endHour} onChange={e => setEndHour(Number(e.target.value))}>
                  {[18, 19, 20, 21, 22].map(h => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
                </select>
              </label>
              <label className="block">
                <span className="label text-[11px]">Min Slot</span>
                <select className="input text-xs py-1.5" value={minDuration} onChange={e => setMinDuration(Number(e.target.value))}>
                  <option value={30}>30 min</option>
                  <option value={60}>1 hour</option>
                  <option value={90}>1.5 hours</option>
                  <option value={120}>2 hours</option>
                </select>
              </label>
              <label className="flex items-end pb-2 gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeWeekend}
                  onChange={e => setIncludeWeekend(e.target.checked)}
                  className="rounded border-white/20 bg-white/10"
                />
                <span>Include Sat/Sun</span>
              </label>
            </div>

            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1 scrollbar-hide">
              {daysToCheck.map(day => {
                const slots = commonFreeSlots[day] || []
                return (
                  <div key={day} className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-white">{day}</p>
                      <span className="text-[11px] text-slate-400">
                        {slots.length === 0 ? 'No matching free block' : `${slots.length} free ${slots.length === 1 ? 'window' : 'windows'}`}
                      </span>
                    </div>
                    {slots.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {slots.map((slot, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-200"
                          >
                            <Clock className="h-3 w-3 text-emerald-400" />
                            <span>{slot.start} – {slot.end}</span>
                            <span className="text-[10px] text-emerald-300/80">
                              ({slot.durationMin >= 60 ? `${(slot.durationMin / 60).toFixed(slot.durationMin % 60 === 0 ? 0 : 1)}h` : `${slot.durationMin}m`})
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
