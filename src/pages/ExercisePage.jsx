import { Award, Bot, Calendar, Check, Flame, Info, Pencil, RefreshCw, Shield, Trash2, Trophy, Zap, Lock, Dumbbell, Utensils } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useConfirmDialog } from '../components/ConfirmModal'
import EmptyState from '../components/EmptyState'
import { useLanguage } from '../components/LanguageProvider'
import Modal from '../components/Modal'
import { useToast } from '../components/Toast'
import { buildUserContext } from '../lib/buildUserContext'
import {
  ACTIVITY_ICONS,
  ACTIVITY_TYPES,
  MAX_FREEZES,
  calculateStreakAndStats,
  fetchExerciseData,
  formatDateYMD,
  getDailyMessage,
  getLevelInfo,
  getTodayStr,
  logExerciseCheckIn
} from '../lib/exerciseUtils'
import { askGroq } from '../lib/groq'
import { supabase } from '../lib/supabase'
import { logActivity } from '../lib/logActivity'
import { markdownToHtml } from '../lib/markdown'
import SEO from '../components/SEO'
import DietNutritionTab from '../components/exercise/DietNutritionTab'
import {
  DEFAULT_NUTRITION_GOALS,
  fetchNutritionData,
  saveNutritionGoals,
  saveFoodLogItem,
  deleteFoodLogItem
} from '../lib/nutritionUtils'

const DEFAULT_TABLE_PLAN = `| Phase | Exercise / Activity | Duration / Sets | Intensity | Coach Tips |
| :--- | :--- | :--- | :--- | :--- |
| **Warmup 🔥** | Dynamic Arm Circles & High Knees | 3 mins | Light | Warm up joints smoothly |
| **Strength 💪** | Bodyweight Push-ups & Squats | 2 sets x 12 reps | Moderate | Clean form, core engaged |
| **Cardio ⚡** | Brisk Campus Walk / Stairs | 15 mins | Moderate | Steady breathing pace |
| **Cooldown 🧘** | Hamstring & Shoulder Stretch | 3 mins | Gentle | Hold 30s to recover |

💡 **Personalized Coach Tips:**
Schedule this 25-min session between classes or after your last lecture. Keep a steady pace to maintain focus and stay hydrated!`

function formatPlanOrder(plan) {
  if (!plan || !plan.includes('💡 **Personalized Coach Tips:**') || !plan.includes('|')) return plan
  const tipIdx = plan.indexOf('💡 **Personalized Coach Tips:**')
  const tableIdx = plan.indexOf('|')
  if (tipIdx < tableIdx) {
    const tableIndexInOrig = plan.indexOf('|')
    const tipsSection = plan.slice(tipIdx, tableIndexInOrig).trim()
    const tableSection = plan.slice(tableIndexInOrig).trim()
    return `${tableSection}\n\n${tipsSection}`
  }
  return plan
}

export default function ExercisePage() {
  const { t } = useLanguage()
  const { showToast } = useToast()
  const { confirm, ConfirmDialog } = useConfirmDialog()
  const lastLoadedRef = useRef(Date.now())
  const currentUserIdRef = useRef(null)
  const isAndroid = useMemo(() => typeof navigator !== 'undefined' && /Android/i.test(navigator?.userAgent || ''), [])

  const [userId, setUserId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [logs, setLogs] = useState([])
  const [weeklyGoal, setWeeklyGoal] = useState(4)
  const [xpTotal, setXpTotal] = useState(0)
  const [freezesAvailable, setFreezesAvailable] = useState(MAX_FREEZES)
  const [frozenDates, setFrozenDates] = useState([])

  // Segmented Pill Tab state (workout vs diet)
  const [activeTab, setActiveTab] = useState(() => {
    try {
      return localStorage.getItem('axon_exercise_active_tab') || 'workout'
    } catch (e) {}
    return 'workout'
  })

  // Nutrition state
  const [nutritionGoals, setNutritionGoals] = useState(DEFAULT_NUTRITION_GOALS)
  const [nutritionLogs, setNutritionLogs] = useState([])
  const [hasSetNutritionGoals, setHasSetNutritionGoals] = useState(false)

  // Check-in state
  const [selectedTag, setSelectedTag] = useState('Gym')
  const [checkingIn, setCheckingIn] = useState(false)

  // Celebration modal state
  const [celebrationModal, setCelebrationModal] = useState(null)

  // Goal edit bottom sheet state
  const [showGoalSheet, setShowGoalSheet] = useState(false)
  const [tempGoal, setTempGoal] = useState(4)

  // Badge detail bottom sheet state
  const [selectedBadge, setSelectedBadge] = useState(null)

  // AI workout suggestion card state
  const [aiPlan, setAiPlan] = useState('')
  const [aiLoading, setAiLoading] = useState(false)

  const [todayStr, setTodayStr] = useState(() => getTodayStr())

  useEffect(() => {
    loadInitialData(true)
    const savedPlan = localStorage.getItem('axon_exercise_ai_plan_content')
    const savedDate = localStorage.getItem('axon_exercise_ai_plan_date')
    const deletedDate = localStorage.getItem('axon_exercise_ai_plan_deleted_date')

    if (savedPlan && savedDate === todayStr && deletedDate !== todayStr && savedPlan.includes('|')) {
      setAiPlan(formatPlanOrder(savedPlan))
    } else {
      setAiPlan('')
    }

    const { data: authSub } = supabase.auth.onAuthStateChange((event, session) => {
      // Ignore INITIAL_SESSION and USER_UPDATED to prevent concurrent race conditions when saving metadata
      const nextUid = session?.user?.id || null
      if (event === 'SIGNED_IN' && nextUid && nextUid !== currentUserIdRef.current) {
        loadInitialData(false)
      }
    })

    function handleAutoRefresh() {
      const latestToday = getTodayStr()
      if (latestToday !== todayStr) {
        setTodayStr(latestToday)
        return
      }
      if (document.visibilityState === 'visible' && Date.now() - lastLoadedRef.current > 15000) {
        loadInitialData(false)
      }
    }

    const midnightTimer = setInterval(() => {
      const latestToday = getTodayStr()
      if (latestToday !== todayStr) {
        setTodayStr(latestToday)
      }
    }, 30000)

    function handleExternalUpdate() {
      loadInitialData(false)
    }

    window.addEventListener('visibilitychange', handleAutoRefresh)
    window.addEventListener('focus', handleAutoRefresh)
    window.addEventListener('axon_diet_updated', handleExternalUpdate)
    window.addEventListener('axon_exercise_updated', handleExternalUpdate)

    return () => {
      clearInterval(midnightTimer)
      authSub?.subscription?.unsubscribe()
      window.removeEventListener('visibilitychange', handleAutoRefresh)
      window.removeEventListener('focus', handleAutoRefresh)
      window.removeEventListener('axon_diet_updated', handleExternalUpdate)
      window.removeEventListener('axon_exercise_updated', handleExternalUpdate)
    }
  }, [todayStr])

  async function loadInitialData(showLoading = true) {
    lastLoadedRef.current = Date.now()
    if (showLoading) setLoading(true)
    try {
      const authRes = await supabase.auth.getUser()
      const currentUserId = authRes?.data?.user?.id || null
      currentUserIdRef.current = currentUserId
      setUserId(currentUserId)

      const [exerciseData, nutritionData] = await Promise.all([
        fetchExerciseData(currentUserId).catch(err => {
          console.warn('fetchExerciseData error:', err)
          return {}
        }),
        fetchNutritionData(currentUserId).catch(err => {
          console.warn('fetchNutritionData error:', err)
          return { goals: DEFAULT_NUTRITION_GOALS, logs: [], hasSetGoals: false }
        })
      ])

      if (exerciseData) {
        setLogs(exerciseData.logs || [])
        setWeeklyGoal(exerciseData.weeklyGoal || 4)
        setXpTotal(exerciseData.xpTotal || 0)
        setFreezesAvailable(typeof exerciseData.freezesAvailable === 'number' ? exerciseData.freezesAvailable : MAX_FREEZES)
        setFrozenDates(exerciseData.frozenDates || [])
      }

      if (nutritionData) {
        setNutritionGoals(nutritionData.goals || DEFAULT_NUTRITION_GOALS)
        setNutritionLogs(nutritionData.logs || [])
        setHasSetNutritionGoals(Boolean(nutritionData.hasSetGoals))
      }
    } catch (err) {
      console.error('loadInitialData failed:', err)
    } finally {
      if (showLoading) {
        setLoading(false)
        window.hidePrerenderSplash?.()
      }
    }
  }

  function handleTabChange(tab) {
    setActiveTab(tab)
    try {
      localStorage.setItem('axon_exercise_active_tab', tab)
    } catch (e) {}
  }

  async function handleSaveNutritionGoals(newGoals) {
    const saved = await saveNutritionGoals(userId, newGoals)
    setNutritionGoals(saved)
    setHasSetNutritionGoals(true)
  }

  async function handleSaveFood(foodItem) {
    const result = await saveFoodLogItem(userId, foodItem, nutritionLogs)
    setNutritionLogs(result.logs)
  }

  async function handleDeleteFood(foodId) {
    const updated = await deleteFoodLogItem(userId, foodId, nutritionLogs)
    setNutritionLogs(updated)
  }

  const stats = useMemo(
    () => calculateStreakAndStats(logs, weeklyGoal, freezesAvailable, todayStr, xpTotal, frozenDates),
    [logs, weeklyGoal, freezesAvailable, todayStr, xpTotal, frozenDates]
  )

  const levelInfo = useMemo(
    () => getLevelInfo(xpTotal, t),
    [xpTotal, t]
  )

  const messagesPool = t('exercise.dailyMessages')
  const dailyMsg = useMemo(() => getDailyMessage(messagesPool, todayStr), [messagesPool, todayStr])
  const renderedAiPlan = useMemo(() => markdownToHtml(aiPlan), [aiPlan])

  // Determine Duolingo 3-State Flame: 'lit' | 'frozen' | 'pending'
  const flameState = stats.isCheckedInToday
    ? 'lit'
    : stats.isYesterdayFrozen
    ? 'frozen'
    : 'pending'

  async function handleCheckIn() {
    const activeTodayStr = getTodayStr()
    if (activeTodayStr !== todayStr) {
      setTodayStr(activeTodayStr)
    }
    if (stats.isCheckedInToday || checkingIn) return
    setCheckingIn(true)

    const preCheckInFreezes = stats.freezesAvailable
    const preCheckInFrozenDates = stats.frozenDates

    // 1. Optimistic Instant UI Update (0ms delay) with full preview calculation
    const optimisticLog = {
      id: `local-${Date.now()}`,
      user_id: userId,
      log_date: activeTodayStr,
      activity_type: selectedTag,
      xp_earned: 20
    }
    const optimisticLogs = [optimisticLog, ...logs]
    const previewStats = calculateStreakAndStats(
      optimisticLogs,
      weeklyGoal,
      preCheckInFreezes,
      activeTodayStr,
      xpTotal + 20,
      preCheckInFrozenDates
    )

    const previewWeeklyChest = stats.weeklyCount < weeklyGoal && previewStats.weeklyCount === weeklyGoal
    let previewBonusXP = previewWeeklyChest ? 50 : 0
    const previewUnlocked = []

    for (const afterB of previewStats.badgeStatuses) {
      const beforeB = stats.badgeStatuses.find(b => b.id === afterB.id)
      if (!beforeB?.unlocked && afterB.unlocked) {
        previewUnlocked.push(afterB)
        if (afterB.id !== 'weekly_goal') {
          previewBonusXP += (afterB.bonusXP || 50)
        }
      }
    }

    const previewTotalEarned = 20 + previewBonusXP
    optimisticLog.xp_earned = previewTotalEarned
    const previewEarnedFreeze = previewStats.earnedMilestoneFreezeToday || previewStats.earnedWeeklyGoalFreezeToday

    setFrozenDates(previewStats.frozenDates)
    setFreezesAvailable(previewStats.freezesAvailable)
    setLogs(optimisticLogs)
    setXpTotal(xpTotal + previewTotalEarned)

    showToast(
      previewWeeklyChest
        ? 'Weekly Target Met! 🏆 +50 XP & +1 Streak Freeze!'
        : previewEarnedFreeze
        ? 'Checked in! +1 Streak Freeze earned! 🛡️'
        : t('exercise.checkedInToday'),
      'success'
    )
    setCelebrationModal({
      xpEarned: previewTotalEarned,
      message: dailyMsg,
      earnedFreeze: previewEarnedFreeze,
      earnedMilestoneFreeze: previewStats.earnedMilestoneFreezeToday,
      earnedWeeklyGoalFreeze: previewStats.earnedWeeklyGoalFreezeToday,
      weeklyChestUnlocked: previewWeeklyChest,
      unlockedBadges: previewUnlocked
    })

    // 2. Persist in background
    try {
      const result = await logExerciseCheckIn({
        userId,
        logDate: activeTodayStr,
        activityType: selectedTag,
        currentWeeklyGoal: weeklyGoal,
        currentXpTotal: xpTotal,
        currentFreezes: preCheckInFreezes,
        currentFrozenDates: preCheckInFrozenDates,
        logs
      })

      if (!result.error) {
        setLogs(result.updatedLogs)
        setXpTotal(result.newXpTotal)
        setFreezesAvailable(result.newFreezes)
        if (result.newFrozenDates) setFrozenDates(result.newFrozenDates)
        setCelebrationModal(prev => prev ? {
          ...prev,
          xpEarned: result.xpEarned,
          message: dailyMsg,
          earnedFreeze: result.earnedFreeze,
          earnedMilestoneFreeze: result.earnedMilestoneFreeze,
          earnedWeeklyGoalFreeze: result.earnedWeeklyGoalFreeze,
          weeklyChestUnlocked: result.weeklyChestUnlocked,
          unlockedBadges: result.unlockedBadges || []
        } : null)
      }
    } catch {
      // Background sync error ignored if local state succeeded
    } finally {
      setCheckingIn(false)
    }
  }

  async function saveWeeklyGoal(e) {
    e.preventDefault()
    setWeeklyGoal(tempGoal)
    setShowGoalSheet(false)

    // Save immediately to localStorage so modification never disappears on refresh
    const cacheKey = userId ? `axon_exercise_data_${userId}` : 'axon_exercise_data_global'
    const updatedData = {
      logs,
      weeklyGoal: tempGoal,
      xpTotal,
      freezesAvailable,
      frozenDates
    }
    try {
      localStorage.setItem(cacheKey, JSON.stringify(updatedData))
      localStorage.setItem('axon_exercise_data_global', JSON.stringify(updatedData))
    } catch {}

    showToast(t('exercise.saveGoal'), 'success')

    try {
      await supabase.auth.updateUser({
        data: { axon_weekly_goal: tempGoal }
      })
    } catch {}

    if (userId) {
      try {
        await supabase.from('profiles').update({ weekly_exercise_goal: tempGoal }).eq('id', userId)
      } catch {
        // ignore offline
      }

      try {
        logActivity('Updated workout goal', 'exercise', `${tempGoal} days/week`, userId, {
          weekly_goal: tempGoal
        }).catch(() => {})
      } catch (e) {}
    }
  }

  async function generateAiSuggestion() {
    setAiLoading(true)
    try {
      localStorage.removeItem('axon_exercise_ai_plan_deleted_date')
      const context = await buildUserContext()
      const prompt = `You are an expert fitness coach for university students. Look at the student's TODAY'S CLASSES, weekly timetable, and current workout streak of ${stats.currentStreak} days in the provided context.
Generate brief, personalized workout tips tailored around their timetable today and a structured routine.

Your output MUST follow exactly this format:
1. A clean Markdown Table ONLY with exactly these columns:
| Phase | Exercise / Activity | Duration / Sets | Intensity | Coach Tips |

Include exactly 4 concise rows:
1. Warmup
2. Strength / Resistance
3. Cardio / Agility
4. Cooldown / Mobility

2. Below the table, add one short, punchy paragraph starting with "💡 **Personalized Coach Tips:**" containing 1 or 2 concise sentences (maximum 25 words total) on the best time today to exercise around their schedule and a quick tip on intensity or hydration.

Keep table text concise. Do NOT output anything extra outside the table and the short 1-2 sentence tip paragraph below it.`
      const plan = await askGroq(prompt, context)
      const finalPlan = formatPlanOrder(plan && plan.includes('|') ? plan : DEFAULT_TABLE_PLAN)
      setAiPlan(finalPlan)
      localStorage.setItem('axon_exercise_ai_plan_content', finalPlan)
      localStorage.setItem('axon_exercise_ai_plan_date', todayStr)
    } catch {
      setAiPlan(DEFAULT_TABLE_PLAN)
      localStorage.setItem('axon_exercise_ai_plan_content', DEFAULT_TABLE_PLAN)
      localStorage.setItem('axon_exercise_ai_plan_date', todayStr)
    } finally {
      setAiLoading(false)
    }
  }

  function deleteAiSuggestion() {
    setAiPlan('')
    localStorage.removeItem('axon_exercise_ai_plan_content')
    localStorage.removeItem('axon_exercise_ai_plan_date')
    localStorage.setItem('axon_exercise_ai_plan_deleted_date', todayStr)
  }

  // Aligned 4-week (28-day) Mon-Sun calendar matrix so columns match "This Week" strip
  const heatmapDays = useMemo(() => {
    const daysArr = []
    const loggedSet = new Set(logs.map(l => l.log_date))
    const frozenSet = new Set(stats.frozenDates || [])
    const todayDate = new Date(todayStr + 'T00:00:00')
    const dayOfWeek = (todayDate.getDay() + 6) % 7 // Monday = 0, Sunday = 6
    const currentMonday = new Date(todayDate)
    currentMonday.setDate(todayDate.getDate() - dayOfWeek)

    // Start 3 Mondays before currentMonday -> 4 full weeks (28 days, Mon to Sun)
    const startMonday = new Date(currentMonday)
    startMonday.setDate(currentMonday.getDate() - 21)

    for (let i = 0; i < 28; i++) {
      const d = new Date(startMonday)
      d.setDate(startMonday.getDate() + i)
      const ds = formatDateYMD(d)
      const m = String(d.getMonth() + 1).padStart(2, '0')
      const day = String(d.getDate()).padStart(2, '0')
      const log = logs.find(l => l.log_date === ds)
      daysArr.push({
        dateStr: ds,
        label: `${m}/${day}`,
        logged: loggedSet.has(ds),
        isFrozen: frozenSet.has(ds),
        isToday: ds === todayStr,
        isFuture: ds > todayStr,
        activity: log?.activity_type || null
      })
    }
    return daysArr
  }, [logs, stats.frozenDates, todayStr])

  if (loading) {
    return (
      <main className="main-content">
        <header className="mb-6">
          <h1 className="text-2xl md:text-3xl font-bold font-heading text-slate-900 dark:text-white tracking-tight mb-1">{t('exercise.title')}</h1>
        </header>
        <div className="skeleton h-48 rounded-2xl mb-6" />
        <div className="skeleton h-36 rounded-2xl" />
      </main>
    )
  }

  return (
    <>
      <SEO title="Health | Axon" description="Track workouts, nutrition, daily calories, streak freezes, and fitness routines." />
      <main className="main-content">
      {/* Page Header */}
      <div className="mb-3 sm:mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold font-heading text-slate-900 dark:text-white tracking-tight">
            {t('exercise.title')}
          </h1>
        </div>
      </div>

      {/* Navigation Tabs - Matching ExamResultsPage Pill style */}
      <div className="mb-4 sm:mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="w-full sm:w-auto rounded-xl bg-[#111827] p-1 sm:p-1.5 shadow-md border border-white/5">
          <div className="grid grid-cols-2 gap-1 sm:flex sm:items-center sm:gap-2">
            <button
              onClick={() => handleTabChange('workout')}
              className={`flex items-center justify-center gap-1.5 sm:gap-2 rounded-lg px-3 sm:px-6 py-2 sm:py-2.5 text-xs sm:text-sm font-bold transition-all text-center whitespace-nowrap overflow-hidden ${
                activeTab === 'workout'
                  ? 'bg-blue-500 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Dumbbell className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
              <span>{t('exercise.tabWorkout')}</span>
            </button>
            <button
              onClick={() => handleTabChange('diet')}
              className={`flex items-center justify-center gap-1.5 sm:gap-2 rounded-lg px-3 sm:px-6 py-2 sm:py-2.5 text-xs sm:text-sm font-bold transition-all text-center whitespace-nowrap overflow-hidden ${
                activeTab === 'diet'
                  ? 'bg-blue-500 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Utensils className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
              <span>{t('exercise.tabDiet')}</span>
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'workout' ? (
        <>
        {/* TOP 2 HERO CARDS - CLEAN DUOLINGO-STYLE DESIGN */}
      <div className="grid gap-6 md:grid-cols-2 mb-8">
        {/* HERO CARD 1: Streak & Consistency */}
        <section
          className={`rounded-2xl bg-[#131b2e] p-6 sm:p-7 shadow-xl border border-white/5 border-l-4 transition-colors flex flex-col justify-between ${
            flameState === 'lit'
              ? 'border-l-orange-500'
              : flameState === 'frozen'
              ? 'border-l-cyan-400'
              : 'border-l-amber-500/60'
          }`}
        >
          <div>
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`grid h-12 w-12 place-items-center rounded-2xl text-2xl sm:text-3xl shrink-0 border transition-all ${
                    flameState === 'lit'
                      ? 'bg-orange-500/20 border-orange-500/40 shadow-lg shadow-orange-500/20 scale-105'
                      : flameState === 'frozen'
                      ? 'bg-cyan-500/20 border-cyan-400/40 shadow-lg shadow-cyan-500/20'
                      : 'bg-slate-800/80 border-white/10 opacity-70'
                  }`}
                >
                  {flameState === 'frozen' ? '🧊' : '🔥'}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-0.5 truncate">
                    {t('exercise.currentStreak')}
                  </p>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl sm:text-4xl font-black text-white tracking-tight">
                      {stats.currentStreak}
                    </span>
                    <span className="text-sm font-bold text-orange-400 whitespace-nowrap">
                      {t('common.days')} 🔥
                    </span>
                  </div>
                </div>
              </div>

              {/* Weekly Target Pill */}
              <button
                onClick={() => { setTempGoal(weeklyGoal); setShowGoalSheet(true) }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-all shadow-sm border shrink-0 whitespace-nowrap ${
                  stats.weeklyCount >= weeklyGoal
                    ? 'bg-amber-500/20 border-amber-500/40 text-amber-300 hover:bg-amber-500/30'
                    : 'bg-blue-500/15 border-blue-500/30 text-blue-400 hover:bg-blue-500/25'
                }`}
                title={t('exercise.editGoal')}
              >
                <span>🎯 {stats.weeklyCount} / {weeklyGoal} Days</span>
                <Pencil className="h-3 w-3 opacity-70 shrink-0" />
              </button>
            </div>

            {/* Clean 1-Line Status Subtitle */}
            <p className="text-xs font-medium text-slate-300 mt-1 mb-4 flex items-center gap-1.5">
              {flameState === 'lit' ? (
                stats.isYesterdayFrozen ? (
                  <span className="text-cyan-300">🧊 Yesterday protected by Freeze · Streak extended today!</span>
                ) : (
                  <span className="text-emerald-400">✅ Checked in today · Streak is active!</span>
                )
              ) : flameState === 'frozen' ? (
                <span className="text-cyan-300">🧊 Streak frozen yesterday · Check in today to unfreeze!</span>
              ) : (
                <span className="text-amber-300/90">⏳ Check in today to extend your streak to {stats.currentStreak + 1} days</span>
              )}
            </p>
          </div>

          {/* Clean Streak Freeze Bar */}
          <div className="pt-3 border-t border-white/5 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold gap-2">
              <span className="text-slate-300 flex items-center gap-1.5 min-w-0">
                <Shield className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                <span className="truncate">Streak Freezes: <strong className="text-cyan-400">{stats.freezesAvailable}/{MAX_FREEZES}</strong></span>
              </span>
              <span className="text-[11px] text-slate-400 shrink-0 whitespace-nowrap">
                {stats.freezesAvailable >= MAX_FREEZES
                  ? 'Max full (5/5)'
                  : `+1 Freeze in ${5 - stats.freezeProgress} workouts`}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-cyan-400 transition-all duration-500"
                style={{ width: `${stats.freezesAvailable >= MAX_FREEZES ? 100 : (stats.freezeProgress / 5) * 100}%` }}
              />
            </div>
          </div>
        </section>

        {/* HERO CARD 2: Level & XP Progress */}
        <section className="rounded-2xl bg-[#131b2e] p-6 sm:p-7 shadow-xl border border-white/5 border-l-4 border-l-purple-500 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-purple-400 mb-0.5 truncate">
                  {t('exercise.level', { level: levelInfo.level })}
                </p>
                <h3 className="text-2xl sm:text-3xl font-black text-white tracking-tight truncate">
                  {levelInfo.title}
                </h3>
              </div>

              <div className="text-right shrink-0">
                <span className="text-3xl font-black text-white tracking-tight">{xpTotal}</span>
                <p className="text-xs font-bold text-slate-400">Total XP</p>
              </div>
            </div>

            <p className="text-xs text-slate-400 mt-1 mb-4">
              Best Streak: <strong className="text-slate-200">{stats.longestStreak} days</strong>
            </p>
          </div>

          {/* Clean Level Progress Bar */}
          <div className="pt-3 border-t border-white/5 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold gap-2">
              <span className="text-slate-300 min-w-0 truncate">Level Progress</span>
              <span className="text-[11px] text-purple-300 shrink-0 whitespace-nowrap">{levelInfo.xpNeeded} XP to next rank</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-purple-500 transition-all duration-500"
                style={{ width: `${levelInfo.progressPercent}%` }}
              />
            </div>
          </div>
        </section>
      </div>

      {/* STACKED SECTIONS BELOW HERO CARDS */}
      <div className="space-y-7">
        {/* 1. THIS WEEK DAY SELECTOR STRIP CARD (100% whole width on mobile, no horizontal scrolling) */}
        <section className="rounded-2xl bg-[#131b2e] p-5 sm:p-8 shadow-xl border border-white/5">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-xl font-extrabold text-white flex items-center gap-2">
                <Calendar className="h-5 w-5 text-blue-400" />
                {t('exercise.thisWeekStrip')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                Track your consistency across current week
              </p>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-3 w-full">
            {stats.currentWeekDays.map(day => {
              const isToday = day.dateStr === todayStr
              return (
                <div
                  key={day.dateStr}
                  className={`flex flex-col items-center justify-center rounded-xl p-2 sm:p-3.5 transition-all min-h-[64px] border ${
                    day.logged
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400 font-bold'
                      : day.isFrozen
                      ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400 font-bold'
                      : isToday
                      ? 'bg-blue-500/15 border-blue-500/30 text-blue-400 font-bold'
                      : 'bg-[#0e1626] border-white/5 text-slate-400'
                  }`}
                >
                  <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider">{day.dayName}</span>
                  {day.logged ? (
                    <span className="mt-1.5 text-base sm:text-lg">{ACTIVITY_ICONS[day.activityType] || '✅'}</span>
                  ) : day.isFrozen ? (
                    <span className="mt-1.5 text-base sm:text-lg" title="Protected by Streak Freeze">🧊</span>
                  ) : (
                    <span className="mt-2.5 h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-full border border-current opacity-30" />
                  )}
                </div>
              )
            })}
          </div>
        </section>

        {/* 2. MONTHLY CHECK-IN HEATMAP CARD (Aligned Mon-Sun 4-week matrix) */}
        <section className="rounded-2xl bg-[#131b2e] p-5 sm:p-8 shadow-xl border border-white/5">
          <div className="mb-5">
            <h3 className="text-xl font-extrabold text-white flex items-center gap-2">
              <Calendar className="h-5 w-5 text-emerald-400" />
              {t('exercise.monthlyHeatmap')}
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Your 4-week calendar activity matrix (Mon – Sun aligned)
            </p>
          </div>

          {/* Mon - Sun Column Headers */}
          <div className="grid grid-cols-7 gap-1 sm:gap-2 w-full mb-2">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(dName => (
              <div key={dName} className="text-center text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-400">
                {dName}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-2 w-full">
            {heatmapDays.map(day => (
              <div
                key={day.dateStr}
                title={`${day.dateStr} (${day.isFrozen ? 'Protected by Streak Freeze 🧊' : day.logged ? `Checked in: ${day.activity || 'Workout'}` : day.isFuture ? 'Upcoming' : 'No workout'})`}
                className={`flex flex-col items-center justify-center rounded-lg sm:rounded-xl p-1 sm:p-2 min-h-[42px] sm:min-h-[48px] border transition-colors ${
                  day.logged
                    ? 'bg-emerald-500/20 border-emerald-500/35 text-emerald-400 font-bold'
                    : day.isFrozen
                    ? 'bg-cyan-500/20 border-cyan-500/35 text-cyan-400 font-bold'
                    : day.isFuture
                    ? 'bg-[#0a101d]/40 border-white/[0.03] text-slate-600 opacity-40'
                    : 'bg-[#0e1626] border-white/5 text-slate-400'
                } ${day.isToday ? 'ring-1 ring-blue-400/70' : ''}`}
              >
                <span className="text-[9px] sm:text-[10px] font-mono">{day.label}</span>
                {day.logged ? (
                  <span className="text-[11px] sm:text-xs mt-0.5">{ACTIVITY_ICONS[day.activity] || '⚡'}</span>
                ) : day.isFrozen ? (
                  <span className="text-[11px] sm:text-xs mt-0.5">🧊</span>
                ) : null}
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-end gap-4 text-xs text-slate-400">
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-[#0e1626] border border-white/10" />
              <span>Rest / Missed</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-cyan-500/30 border border-cyan-500/50" />
              <span>Frozen 🧊</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-emerald-500/30 border border-emerald-500/50" />
              <span>Checked In ✅</span>
            </div>
          </div>
        </section>

        {/* 3. MILESTONE BADGES CARD (Clearly distinguished Unlocked vs Locked) */}
        <section className="rounded-2xl bg-[#131b2e] p-6 sm:p-8 shadow-xl border border-white/5">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="text-xl font-extrabold text-white flex items-center gap-2">
                <Award className="h-5 w-5 text-amber-400" />
                {t('exercise.badgesTitle')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                Earn badges by building streaks, consistency & XP
              </p>
            </div>
            <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-3 py-1 text-xs font-bold text-amber-400">
              {stats.badgeStatuses.filter(b => b.unlocked).length} / {stats.badgeStatuses.length} Unlocked
            </span>
          </div>

          <div className="relative">
            <div
              className="grid gap-3 sm:grid-cols-2 overflow-y-auto pr-1"
              style={{ maxHeight: '14.25rem', scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,0.1) transparent' }}
            >
              {stats.badgeStatuses.map(b => (
                <button
                  key={b.id}
                  onClick={() => setSelectedBadge(b)}
                  className={`w-full flex items-center justify-between rounded-xl px-4 py-3.5 text-left border ${
                    b.unlocked
                      ? 'bg-[#0e1626] border-amber-500/40 hover:border-amber-500/60 shadow-md shadow-amber-500/10'
                      : 'bg-[#0a101d]/60 border-white/[0.04] opacity-50 hover:opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <span className={`grid h-10 w-10 place-items-center rounded-xl text-xl shrink-0 ${
                      b.unlocked ? 'bg-amber-500/20' : 'bg-white/5 opacity-60'
                    }`}>
                      {b.icon}
                    </span>
                    <div>
                      <p className={`font-bold text-sm ${b.unlocked ? 'text-white' : 'text-slate-400'}`}>
                        {t(b.titleKey)}
                      </p>
                      <p className={`text-xs mt-0.5 ${b.unlocked ? 'font-bold text-amber-400' : 'text-slate-500'}`}>
                        {b.unlocked ? 'Unlocked ✨' : 'Locked'}
                      </p>
                    </div>
                  </div>
                  <Info className="h-4 w-4 text-slate-500 shrink-0" />
                </button>
              ))}
            </div>

          </div>
        </section>

        {/* 4. AI WORKOUT SUGGESTION CARD */}
        <section className="rounded-2xl bg-[#131b2e] p-6 sm:p-8 shadow-xl border border-white/5">
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5">
                <h3 className="text-xl font-extrabold text-white flex items-center gap-2">
                  <Bot className="h-5 w-5 text-blue-400" />
                  {t('exercise.aiTitle')}
                </h3>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/15 border border-blue-500/30 px-2.5 py-0.5 text-[11px] font-bold text-blue-300 shadow-sm">
                  <span className="hidden sm:inline">Table View 📊</span>
                  <span className="inline sm:hidden">Smart Cards ⚡</span>
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                Personalized AI workout routines tailored to your class schedule
              </p>
            </div>
          </div>

          {aiLoading ? (
            <div className="skeleton h-44 rounded-2xl" />
          ) : aiPlan ? (
            <div className="rounded-2xl bg-[#0e1626] p-5 sm:p-6 border border-white/5">
              <div
                className="text-xs sm:text-sm leading-relaxed text-slate-300"
                dangerouslySetInnerHTML={{ __html: renderedAiPlan }}
              />
              <div className="flex flex-wrap items-center justify-end gap-3 mt-4 pt-4 border-t border-white/5">
                <div className="flex gap-2">
                  <button
                    className="p-2 text-slate-400 hover:text-red-400 transition-colors rounded-lg hover:bg-white/5"
                    onClick={deleteAiSuggestion}
                    title={t('exercise.deletePlan')}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <button
                    className="flex items-center gap-1.5 rounded-xl bg-blue-500/15 border border-blue-500/30 px-3.5 py-1.5 text-xs font-bold text-blue-400 hover:bg-blue-500/25 transition-colors shadow-sm"
                    onClick={generateAiSuggestion}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{t('exercise.regeneratePlan')}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#0e1626] p-6 border border-white/5 text-center">
              <p className="text-xs sm:text-sm text-slate-400 mb-4">{t('exercise.aiDesc')}</p>
              <button
                className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-blue-600 transition-colors shadow-lg shadow-blue-500/20"
                onClick={generateAiSuggestion}
              >
                <Bot className="h-4 w-4" />
                <span>{t('exercise.generatePlan')}</span>
              </button>
            </div>
          )}
        </section>

        {/* 5. RECENT ACTIVITY / HISTORY CARD */}
        <section className="rounded-2xl bg-[#131b2e] p-6 sm:p-8 shadow-xl border border-white/5 mb-12">
          <div className="mb-5">
            <h3 className="text-xl font-extrabold text-white">
              {t('exercise.history')}
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Recent workouts and activity logs
            </p>
          </div>

          {logs.length === 0 ? (
            <EmptyState emoji="🏃" message={t('exercise.noHistory')} />
          ) : (
            <div className="divide-y divide-white/[0.06] rounded-xl bg-[#0e1626] overflow-hidden border border-white/5">
              {logs.slice(0, 10).map((item, idx) => (
                <div
                  key={item.id || idx}
                  className="flex items-center justify-between p-4"
                >
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-500/15 text-xl">
                      {ACTIVITY_ICONS[item.activity_type] || '⚡'}
                    </span>
                    <div>
                      <p className="font-bold text-sm text-white">{item.activity_type || 'Workout'}</p>
                      <p className="text-xs text-slate-400">{item.log_date}</p>
                    </div>
                  </div>
                  <span className="rounded-lg bg-blue-500/15 px-3 py-1 font-mono text-xs font-bold text-blue-400">
                    +{item.xp_earned || 20} XP
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Explicit bottom spacer ensuring full scroll clearance on mobile above floating check-in bar */}
        <div className="h-44 sm:h-24 w-full shrink-0 pointer-events-none" />
      </div>

      {/* STICKY BOTTOM CHECK-IN BAR (bottom-[108px] for iOS/default; bottom-[76px] for Android) */}
      {!celebrationModal && !showGoalSheet && !selectedBadge && (
        <div className={`fixed inset-x-0 ${isAndroid ? 'bottom-[76px]' : 'bottom-[108px]'} md:left-60 md:right-0 md:bottom-2 z-30 px-3 sm:px-4 pointer-events-none flex justify-center`}>
          <div className="w-full max-w-xl pointer-events-auto rounded-2xl border border-white/10 bg-[#131b2e] p-3 shadow-2xl">
            {/* Activity Tag Selector: exact original flex-wrap for iOS, single-row flex-1 for Android */}
            <div className={`mb-3.5 flex ${isAndroid ? 'items-center justify-between gap-1 sm:gap-1.5' : 'flex-wrap items-center justify-center gap-1.5'} w-full`}>
              {ACTIVITY_TYPES.map(type => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setSelectedTag(type)}
                  disabled={stats.isCheckedInToday}
                  className={
                    isAndroid
                      ? `flex-1 min-w-0 flex items-center justify-center gap-1 sm:gap-1.5 rounded-full px-1.5 sm:px-3 py-1.5 text-xs font-medium transition-all ${
                          selectedTag === type
                            ? 'bg-[#3B82F6]/25 text-[#38BDF8] border border-[#3B82F6]/50 shadow-sm'
                            : 'bg-[#192032] text-[#8E9BAE] border border-white/[0.05] hover:text-white'
                        }`
                      : `flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all ${
                          selectedTag === type
                            ? 'bg-[#3B82F6]/25 text-[#38BDF8] border border-[#3B82F6]/50 shadow-sm'
                            : 'bg-[#192032] text-[#8E9BAE] border border-white/[0.05] hover:text-white'
                        }`
                  }
                >
                  <span className={isAndroid ? 'shrink-0' : ''}>{ACTIVITY_ICONS[type]}</span>
                  <span className={isAndroid ? 'truncate' : ''}>{t(`exercise.activity.${type}`) || type}</span>
                </button>
              ))}
            </div>

            {/* Mark Today Done button */}
            <button
              onClick={handleCheckIn}
              disabled={stats.isCheckedInToday || checkingIn}
              className={`w-full min-h-[48px] rounded-full font-bold text-sm md:text-base transition-all flex items-center justify-center gap-2 ${
                stats.isCheckedInToday
                  ? 'bg-[#10B981] text-white cursor-default'
                  : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-lg shadow-blue-600/20'
              }`}
            >
              {stats.isCheckedInToday ? (
                <>
                  <Check className="h-5 w-5 stroke-[1.5]" />
                  {t('exercise.checkedInToday')}
                </>
              ) : (
                <>
                  <Flame className="h-5 w-5 stroke-[1.5]" />
                  {t('exercise.markTodayDone')} (+20 XP)
                </>
              )}
            </button>
          </div>
        </div>
      )}

        </>
      ) : (
        <DietNutritionTab
          userId={userId}
          goals={nutritionGoals}
          logs={nutritionLogs}
          hasSetGoals={hasSetNutritionGoals}
          onSaveGoals={handleSaveNutritionGoals}
          onSaveFood={handleSaveFood}
          onDeleteFood={handleDeleteFood}
        />
      )}

      {/* CELEBRATION MODAL */}
      <Modal isOpen={Boolean(celebrationModal)} onClose={() => setCelebrationModal(null)} title="Check-in Complete!">
        {celebrationModal && (
          <div className="text-center py-4 space-y-4">
            <div className="relative inline-block">
              <span className="text-6xl inline-block">🎉</span>
            </div>
            <h3 className="text-xl font-bold">{t('exercise.congratsTitle')}</h3>
            <div className="rounded-[16px] bg-purple-500/10 border border-purple-500/20 p-4 text-left">
              <p className="text-sm leading-relaxed text-purple-200 font-medium">
                "{celebrationModal.message}"
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 text-sm font-bold text-emerald-400">
              <Zap className="h-5 w-5 stroke-[1.5]" />
              <span>+{celebrationModal.xpEarned} XP earned today!</span>
            </div>
            {celebrationModal.weeklyChestUnlocked && (
              <div className="rounded-[16px] bg-amber-500/15 border border-amber-500/35 p-3.5 text-center space-y-1">
                <p className="text-xs font-bold text-amber-300 uppercase tracking-wider flex items-center justify-center gap-1.5">
                  <Trophy className="h-4 w-4" />
                  Weekly Target Chest Unlocked! 🏆
                </p>
                <p className="text-xs sm:text-sm font-medium text-amber-100">
                  You hit your weekly workout target! Earned +50 Bonus XP & +1 Streak Freeze (up to 5/5)!
                </p>
              </div>
            )}
            {celebrationModal.earnedMilestoneFreeze && (
              <div className="rounded-[16px] bg-cyan-500/15 border border-cyan-500/30 p-3.5 text-center space-y-1">
                <p className="text-xs font-bold text-cyan-400 uppercase tracking-wider flex items-center justify-center gap-1.5">
                  <Shield className="h-4 w-4" />
                  Streak Freeze Refilled! 🧊
                </p>
                <p className="text-xs sm:text-sm font-medium text-cyan-200">
                  You completed 5 check-ins and earned +1 Streak Freeze shield (up to 5/5)!
                </p>
              </div>
            )}
            {celebrationModal.unlockedBadges?.length > 0 && (
              <div className="rounded-[16px] bg-amber-500/10 border border-amber-500/25 p-3.5 text-center space-y-2">
                <p className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                  Milestone Badge{celebrationModal.unlockedBadges.length > 1 ? 's' : ''} Unlocked! ✨
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {celebrationModal.unlockedBadges.map(b => (
                    <span
                      key={b.id || b}
                      className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 border border-amber-500/40 px-3 py-1 text-xs font-bold text-amber-200"
                    >
                      <span>{b.icon || '🏅'}</span>
                      <span>{t(b.titleKey || b)}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
            <button
              className="w-full mt-4 min-h-[48px] rounded-full bg-blue-600 hover:bg-blue-700 font-semibold text-white transition-colors"
              onClick={() => setCelebrationModal(null)}
            >
              Continue
            </button>
          </div>
        )}
      </Modal>

      {/* EDIT WEEKLY GOAL MODAL */}
      <Modal isOpen={showGoalSheet} onClose={() => setShowGoalSheet(false)} title={t('exercise.editGoal')}>
        <form onSubmit={saveWeeklyGoal} className="space-y-5 py-2">
          <label className="block">
            <span className="text-xs font-medium muted block mb-2">{t('exercise.weeklyGoalLabel')}</span>
            <div className="grid grid-cols-7 gap-2">
              {[1, 2, 3, 4, 5, 6, 7].map(num => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setTempGoal(num)}
                  className={`h-11 rounded-full font-bold text-sm transition-all border ${
                    tempGoal === num
                      ? 'bg-blue-500 text-white shadow-md'
                      : 'bg-[#0e1626] text-slate-400 border-white/5 hover:text-white'
                  }`}
                >
                  {num}
                </button>
              ))}
            </div>
          </label>
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-blue-500 hover:bg-blue-600 font-bold text-white transition-colors shadow-md"
          >
            {t('exercise.saveGoal')}
          </button>
        </form>
      </Modal>

      {/* BADGE DETAIL MODAL */}
      <Modal isOpen={Boolean(selectedBadge)} onClose={() => setSelectedBadge(null)} title="Milestone Badge Details">
        {selectedBadge && (
          <div className="text-center py-4 space-y-5 relative overflow-hidden">
            {/* Inline confetti keyframes */}
            {selectedBadge.unlocked && (
              <style>{`
                @keyframes badge-confetti {
                  0% { transform: translateY(0) rotate(0deg); opacity: 1; }
                  100% { transform: translateY(180px) rotate(720deg); opacity: 0; }
                }
                @keyframes badge-glow-pulse {
                  0%, 100% { box-shadow: 0 0 20px rgba(245,158,11,0.3), 0 0 40px rgba(245,158,11,0.1); }
                  50% { box-shadow: 0 0 30px rgba(245,158,11,0.5), 0 0 60px rgba(245,158,11,0.2); }
                }
                @keyframes badge-icon-bounce {
                  0%, 100% { transform: scale(1); }
                  50% { transform: scale(1.1); }
                }
                @keyframes badge-shimmer {
                  0% { background-position: -200% center; }
                  100% { background-position: 200% center; }
                }
              `}</style>
            )}

            {/* Confetti particles for unlocked */}
            {selectedBadge.unlocked && (
              <div className="absolute inset-0 pointer-events-none overflow-hidden">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div
                    key={i}
                    className="absolute w-2 h-2 rounded-full"
                    style={{
                      left: `${8 + (i * 7.5)}%`,
                      top: '-8px',
                      backgroundColor: ['#F59E0B', '#3B82F6', '#10B981', '#A855F7', '#EF4444', '#EC4899'][i % 6],
                      animation: `badge-confetti ${1.5 + (i % 5) * 0.4}s ease-in ${i * 0.15}s both`,
                    }}
                  />
                ))}
              </div>
            )}

            {/* Badge Icon with glow */}
            <div className="relative inline-block">
              <div
                className="inline-flex items-center justify-center h-24 w-24 rounded-2xl mx-auto"
                style={selectedBadge.unlocked ? {
                  background: 'linear-gradient(135deg, rgba(245,158,11,0.15), rgba(245,158,11,0.05))',
                  animation: 'badge-glow-pulse 2s ease-in-out infinite',
                } : {
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.05)',
                }}
              >
                <span
                  className="text-6xl inline-block"
                  style={selectedBadge.unlocked ? { animation: 'badge-icon-bounce 2s ease-in-out infinite' } : { filter: 'grayscale(0.8) opacity(0.4)' }}
                >
                  {selectedBadge.icon}
                </span>
              </div>
            </div>

            {/* Title & Description */}
            <div>
              <h3 className="text-xl font-bold">{t(selectedBadge.titleKey)}</h3>
              <p className="text-sm text-slate-400 mt-1">{t(selectedBadge.descKey)}</p>
            </div>

            {/* Status badge with shimmer for unlocked */}
            <div className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-bold border ${
              selectedBadge.unlocked
                ? 'text-emerald-400 border-emerald-500/30'
                : 'bg-[#0e1626] text-slate-400 border-white/5'
            }`}
              style={selectedBadge.unlocked ? {
                background: 'linear-gradient(90deg, rgba(16,185,129,0.1), rgba(16,185,129,0.2), rgba(16,185,129,0.1))',
                backgroundSize: '200% 100%',
                animation: 'badge-shimmer 3s linear infinite',
              } : {}}
            >
              {selectedBadge.unlocked ? (
                <>
                  <Check className="h-4 w-4 stroke-[1.5]" />
                  <span>{t('exercise.badgeUnlocked')}</span>
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  <span>{t('exercise.badgeLocked')}</span>
                </>
              )}
            </div>

            {/* Motivational message */}
            {selectedBadge.unlocked ? (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 px-4 py-3">
                <p className="text-xs font-bold text-amber-400">🎉 Achievement Unlocked!</p>
                <p className="text-xs text-amber-200/70 mt-1">You earned this badge through dedication. Keep pushing!</p>
              </div>
            ) : (
              <div className="rounded-xl bg-slate-500/10 border border-white/5 px-4 py-3">
                <p className="text-xs font-bold text-slate-400">🔒 Keep Going!</p>
                <p className="text-xs text-slate-500 mt-1">Stay consistent and this badge will be yours soon.</p>
              </div>
            )}

            <button
              className={`w-full mt-2 min-h-[48px] rounded-xl font-bold transition-colors ${
                selectedBadge.unlocked
                  ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/30'
                  : 'bg-[#0e1626] hover:bg-white/[0.08] text-slate-300 border border-white/5'
              }`}
              onClick={() => setSelectedBadge(null)}
            >
              {selectedBadge.unlocked ? '✨ Awesome!' : 'Close'}
            </button>
          </div>
        )}
      </Modal>
      {ConfirmDialog}
    </main>
    </>
  )
}
