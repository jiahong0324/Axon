import { CheckSquare, MapPin, Square, Trash2, User } from 'lucide-react'
import ClassTypeBadge from '../ClassTypeBadge'
import { formatTime } from '../../lib/utils'

function toMinutes(timeStr) {
  if (!timeStr) return 8 * 60
  const [h, m] = String(timeStr).split(':').map(Number)
  if (isNaN(h)) return 8 * 60
  return h * 60 + (isNaN(m) ? 0 : m)
}

export function DesktopTimelineView({ displayedDays, classes, t, onDelete, selectMode, selectedClassIds, onToggleSelect }) {
  let minHour = 8
  let maxHour = 18
  for (const c of classes) {
    const sh = Math.floor(toMinutes(c.start_time) / 60)
    const eh = Math.ceil(toMinutes(c.end_time || c.start_time) / 60)
    if (sh < minHour) minHour = Math.max(0, sh)
    if (eh > maxHour) maxHour = Math.min(24, eh)
  }
  const pxPerHour = 68
  const totalHeight = Math.max(1, maxHour - minHour) * pxPerHour
  const hours = Array.from({ length: maxHour - minHour + 1 }, (_, i) => minHour + i)

  return (
    <section className="hidden md:block card overflow-x-auto">
      <div className="min-w-[700px]">
        <div className="grid gap-3 border-b border-white/10 pb-3 mb-3" style={{ gridTemplateColumns: `64px repeat(${displayedDays.length}, minmax(0, 1fr))` }}>
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider pt-1">Time</div>
          {displayedDays.map(day => (
            <div key={day} className="font-bold text-white text-sm">{t(`timetable.days.${day}`)}</div>
          ))}
        </div>
        <div className="grid gap-3 relative" style={{ gridTemplateColumns: `64px repeat(${displayedDays.length}, minmax(0, 1fr))`, height: `${totalHeight}px` }}>
          <div className="relative select-none">
            {hours.map(h => (
              <div key={h} className="absolute left-0 right-0 text-[11px] font-mono text-slate-500 -translate-y-2" style={{ top: `${(h - minHour) * pxPerHour}px` }}>
                {String(h).padStart(2, '0')}:00
              </div>
            ))}
          </div>
          {displayedDays.map(day => {
            const dayClasses = classes.filter(c => c.day?.toLowerCase() === day.toLowerCase())
            return (
              <div key={day} className="relative border-l border-white/5 bg-white/[0.01] rounded-xl">
                {hours.map(h => (
                  <div key={h} className="absolute left-0 right-0 border-t border-white/[0.04]" style={{ top: `${(h - minHour) * pxPerHour}px` }} />
                ))}
                {dayClasses.map(item => {
                  const startM = toMinutes(item.start_time)
                  const endM = Math.max(startM + 30, toMinutes(item.end_time || item.start_time))
                  const top = ((startM - minHour * 60) / 60) * pxPerHour
                  const height = Math.max(46, ((endM - startM) / 60) * pxPerHour - 4)
                  const border = item.class_type === 'T' ? 'border-l-emerald-500' : item.class_type === 'P' ? 'border-l-purple-500' : item.class_type === 'C' ? 'border-l-pink-500' : 'border-l-blue-500'
                  const isSelected = selectedClassIds.includes(item.id)
                  return (
                    <article
                      key={item.id}
                      onClick={() => { if (selectMode) onToggleSelect(item.id) }}
                      style={{ top: `${top}px`, height: `${height}px` }}
                      className={`group absolute left-1 right-1 rounded-xl border ${isSelected ? 'border-theme-400 ring-1 ring-theme-400/50 bg-theme-500/15' : 'border-white/10 bg-[#192436] hover:bg-[#202e45]'} border-l-4 ${border} p-2.5 overflow-hidden shadow-sm transition-colors ${selectMode ? 'cursor-pointer' : ''}`}
                    >
                      {selectMode ? (
                        <span className="absolute right-2 top-2 text-theme-300">
                          {isSelected ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4 text-slate-400" />}
                        </span>
                      ) : (
                        <button aria-label={`Delete ${item.subject}`} className="btn-danger !min-h-0 !min-w-0 !p-1 absolute right-1.5 top-1.5 opacity-0 group-hover:opacity-100" onClick={() => onDelete(item.id)}><Trash2 className="h-3.5 w-3.5" /></button>
                      )}
                      <div className="flex items-center gap-1.5 pr-6 mb-1">
                        <ClassTypeBadge type={item.class_type} />
                        <span className="text-[11px] text-slate-400 truncate">{formatTime(item.start_time)}–{formatTime(item.end_time)}</span>
                      </div>
                      <h3 className="font-semibold text-xs text-white line-clamp-1" title={item.subject}>{item.subject}</h3>
                      {height >= 76 && (
                        <p className="text-[11px] text-slate-400 truncate mt-0.5" title={item.classroom || 'TBA'}>{item.classroom || 'TBA'}</p>
                      )}
                    </article>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

export function DesktopClassTile({ item, onDelete, selectMode, isSelected, onToggleSelect }) {
  const border = item.class_type === 'T' ? 'border-l-emerald-500' : item.class_type === 'P' ? 'border-l-purple-500' : item.class_type === 'C' ? 'border-l-pink-500' : 'border-l-blue-500'
  return (
    <article
      onClick={() => { if (selectMode) onToggleSelect?.() }}
      className={`group relative rounded-xl border ${isSelected ? 'border-theme-400 ring-1 ring-theme-400/50 bg-theme-500/15' : 'border-white/10 bg-[#192436] hover:bg-[#202e45]'} border-l-4 ${border} p-4 transition-colors shadow-sm ${selectMode ? 'cursor-pointer' : ''}`}
    >
      {selectMode ? (
        <span className="absolute right-2.5 top-2.5 text-theme-300">
          {isSelected ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4 text-slate-400" />}
        </span>
      ) : (
        <button aria-label={`Delete ${item.subject}`} className="btn-danger absolute right-1 top-1 opacity-100 xl:opacity-0 xl:group-hover:opacity-100" onClick={onDelete}><Trash2 className="h-4 w-4" /></button>
      )}
      <div className="mb-2 pr-10 flex flex-wrap items-center gap-2">
        <ClassTypeBadge type={item.class_type} />
        {item.is_replacement && <span className="text-[10px] uppercase font-bold bg-orange-500/10 text-orange-400 px-1.5 py-0.5 rounded-md border border-orange-500/20">Rep: {item.date}</span>}
      </div>
      <h3 className="font-semibold line-clamp-2" title={item.subject}>{item.subject}</h3>
      <p className="muted">{formatTime(item.start_time)} - {formatTime(item.end_time)}</p>
      <p className="muted mt-2 flex items-center gap-2 truncate" title={item.classroom || 'TBA'}><MapPin className="h-4 w-4 shrink-0" /> <span className="truncate">{item.classroom || 'TBA'}</span></p>
      <p className="muted mt-1 flex items-center gap-2 truncate" title={item.lecturer || 'TBA'}><User className="h-4 w-4 shrink-0" /> <span className="truncate">{item.lecturer || 'TBA'}</span></p>
    </article>
  )
}

export function MobileClassTile({ item, onDelete, selectMode, isSelected, onToggleSelect }) {
  const typeColors = {
    L: { border: 'border-l-blue-500', text: 'text-blue-400', badge: 'bg-blue-500/20 text-blue-400' },
    T: { border: 'border-l-emerald-500', text: 'text-emerald-400', badge: 'bg-emerald-500/20 text-emerald-400' },
    P: { border: 'border-l-purple-500', text: 'text-purple-400', badge: 'bg-purple-500/20 text-purple-400' },
    C: { border: 'border-l-pink-500', text: 'text-pink-400', badge: 'bg-pink-500/20 text-pink-400' },
  }
  const colors = typeColors[item.class_type] || typeColors['C']

  const formattedStart = formatTime(item.start_time)
  const formattedEnd = formatTime(item.end_time)

  return (
    <article
      onClick={() => { if (selectMode) onToggleSelect?.() }}
      className={`group relative flex gap-3 w-full ${selectMode ? 'cursor-pointer' : ''}`}
    >
      <div className={`flex flex-col font-black text-[15px] pt-1 shrink-0 w-[70px] text-center ${colors.text}`}>
        <span>{formattedStart}</span>
        <span className="opacity-70 mt-1">{formattedEnd}</span>
      </div>

      <div className={`flex-1 rounded-[20px] border ${isSelected ? 'border-theme-400 ring-1 ring-theme-400/50 bg-theme-500/15' : 'border-white/10 bg-[#192436] hover:bg-[#202e45]'} p-5 border-l-4 ${colors.border} relative overflow-hidden shadow-sm transition-colors`}>
        {selectMode ? (
          <span className="absolute right-3 top-3 text-theme-300 z-10">
            {isSelected ? <CheckSquare className="h-5 w-5" /> : <Square className="h-5 w-5 text-slate-400" />}
          </span>
        ) : (
          <button aria-label={`Delete ${item.subject}`} className="btn-danger absolute right-2 top-2 opacity-0 group-hover:opacity-100 z-10" onClick={onDelete}>
            <Trash2 className="h-4 w-4" />
          </button>
        )}
        
        <div className="mb-3 flex flex-wrap items-center gap-2 pr-8">
          <ClassTypeBadge type={item.class_type} />
          {item.is_replacement && <span className="text-[10px] uppercase font-bold bg-orange-500/10 text-orange-400 px-1.5 py-0.5 rounded-md border border-orange-500/20">Rep: {item.date}</span>}
        </div>
        
        <div className={`flex items-start gap-1.5 mb-2 font-bold text-sm ${colors.text}`}>
          <MapPin className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{item.classroom || 'TBA'}</span>
        </div>
        
        <h3 className="font-black text-white mb-4 uppercase leading-tight tracking-wider text-[15px]">
          {item.subject}
        </h3>
        
        <div className="flex items-center gap-2 text-sm text-slate-400 font-medium">
          <User className="h-4 w-4 shrink-0" />
          <span className="truncate">{item.lecturer || 'TBA'}</span>
        </div>
      </div>
    </article>
  )
}
