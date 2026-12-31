import { Maximize2, Pause, Play, Sparkles, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../../components/LanguageProvider'

const VIDEO_COPY = {
  en: {
    badge: '47-Second Product Film',
    title: 'See Axon in action',
    desc: 'Watch how timetable OCR, AI study helper, GPA simulation, meal scanning, and daily habit streaks come together in one fast workspace.',
    unmute: 'Play with sound',
    mute: 'Mute',
    pause: 'Pause',
    play: 'Play',
    fullscreen: 'Fullscreen'
  },
  zh: {
    badge: '47 秒产品宣传片',
    title: '47 秒看懂 Axon 怎么帮你省时间',
    desc: '直观预览截图导入课表、流式 AI 助手、GPA 模拟与课程计算、AI 拍照识餐与每日连胜打卡的完整体验。',
    unmute: '开启声音观看',
    mute: '静音',
    pause: '暂停',
    play: '播放',
    fullscreen: '全屏'
  },
  bm: {
    badge: 'Video Produk 47 Saat',
    title: 'Lihat Axon beraksi',
    desc: 'Tonton bagaimana import jadual OCR, pembantu belajar AI, simulator GPA, imbasan makanan AI dan penjejakan tabiat bergabung dalam satu aplikasi.',
    unmute: 'Main dengan bunyi',
    mute: 'Bisu',
    pause: 'Jeda',
    play: 'Main',
    fullscreen: 'Skrin penuh'
  }
}

export default function PromoVideoSection() {
  const { language } = useLanguage()
  const copy = VIDEO_COPY[language] || VIDEO_COPY.en
  const videoRef = useRef(null)
  const sectionRef = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(true)

  useEffect(() => {
    const video = videoRef.current
    const section = sectionRef.current
    if (!video || !section || typeof IntersectionObserver === 'undefined') return

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return
        if (entry.isIntersecting) {
          video.play().then(() => setPlaying(true)).catch(() => {})
        } else {
          video.pause()
          setPlaying(false)
        }
      },
      { threshold: 0.35 }
    )
    observer.observe(section)

    const handlePlayWithSound = () => {
      section.scrollIntoView({ behavior: 'smooth', block: 'center' })
      if (video) {
        video.currentTime = 0
        video.muted = false
        setMuted(false)
        video.play().then(() => setPlaying(true)).catch(() => {
          video.muted = true
          setMuted(true)
          video.play().then(() => setPlaying(true)).catch(() => {})
        })
      }
    }

    window.addEventListener('axon:play-promo-video', handlePlayWithSound)
    return () => {
      observer.disconnect()
      window.removeEventListener('axon:play-promo-video', handlePlayWithSound)
    }
  }, [])

  function togglePlay() {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      video.play().then(() => setPlaying(true)).catch(() => {})
    } else {
      video.pause()
      setPlaying(false)
    }
  }

  function toggleMute() {
    const video = videoRef.current
    if (!video) return
    const nextMuted = !video.muted
    video.muted = nextMuted
    setMuted(nextMuted)
    if (!nextMuted && video.paused) {
      video.play().then(() => setPlaying(true)).catch(() => {})
    }
  }

  function openFullscreen() {
    const video = videoRef.current
    if (!video) return
    if (video.requestFullscreen) {
      video.requestFullscreen().catch(() => {})
    } else if (video.webkitEnterFullscreen) {
      video.webkitEnterFullscreen()
    }
  }

  return (
    <section
      id="promo-video"
      ref={sectionRef}
      className="relative overflow-hidden border-b border-slate-200 bg-slate-950 py-16 md:py-24 dark:border-white/10"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(59,130,246,0.16),transparent_60%),radial-gradient(ellipse_at_bottom,rgba(139,92,246,0.12),transparent_60%)]" />
      <div className="relative mx-auto max-w-6xl px-5 md:px-8">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-theme-400/30 bg-theme-500/10 px-4 py-1.5 text-xs font-bold text-theme-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{copy.badge}</span>
          </div>
          <h2 className="font-heading text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            {copy.title}
          </h2>
          <p className="mt-4 text-base leading-7 text-slate-300">
            {copy.desc}
          </p>
        </div>

        <div className="group relative mx-auto overflow-hidden rounded-3xl border border-white/15 bg-slate-900 shadow-[0_25px_80px_-20px_rgba(59,130,246,0.35)]">
          <div className="flex items-center justify-between border-b border-white/10 bg-slate-900/95 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500/90" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400/90" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/90" />
              <span className="ml-2 font-mono text-[11px] font-medium text-slate-400">axon-official-promo.mp4</span>
            </div>
            <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
              HD · 0:47
            </span>
          </div>

          <div className="relative aspect-video w-full bg-black">
            <video
              ref={videoRef}
              src="/media/axon-promo.mp4?v=47s"
              poster="/media/axon-promo-poster.jpg?v=47s"
              muted={muted}
              loop
              playsInline
              preload="metadata"
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onClick={togglePlay}
              className="h-full w-full cursor-pointer object-cover"
            />

            {/* Floating unmute pill when autoplaying muted */}
            {muted && (
              <button
                type="button"
                onClick={toggleMute}
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-2.5 rounded-full border border-white/25 bg-slate-950/75 px-5 py-3 text-sm font-bold text-white shadow-2xl backdrop-blur-md transition-all hover:scale-105 hover:bg-theme-600/90"
              >
                <Volume2 className="h-4 w-4 text-theme-300" />
                <span>{copy.unmute}</span>
              </button>
            )}

            {/* Bottom glass control bar */}
            <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-950/75 px-3 py-2 backdrop-blur-md opacity-100 sm:opacity-90 sm:group-hover:opacity-100 transition-opacity">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={playing ? copy.pause : copy.play}
                  className="!min-h-0 !min-w-0 inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors"
                >
                  {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{playing ? copy.pause : copy.play}</span>
                </button>
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={muted ? copy.unmute : copy.mute}
                  className="!min-h-0 !min-w-0 inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors"
                >
                  {muted ? <VolumeX className="h-3.5 w-3.5 text-slate-300" /> : <Volume2 className="h-3.5 w-3.5 text-theme-300" />}
                  <span>{muted ? copy.mute : copy.unmute}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={openFullscreen}
                aria-label={copy.fullscreen}
                className="!min-h-0 !min-w-0 inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/20 transition-colors"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{copy.fullscreen}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
