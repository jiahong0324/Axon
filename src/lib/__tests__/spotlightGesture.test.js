import { describe, it, expect } from 'vitest'
import {
  computeRubberBand,
  computeTouchPullProgress,
  createWheelOverscrollState,
  noteScrolledAwayFromTop,
  processWheelOverscroll,
  SPOTLIGHT_MOMENTUM_PAUSE_MS,
  SPOTLIGHT_TOUCH_DEADZONE,
  SPOTLIGHT_TOUCH_THRESHOLD
} from '../spotlightGesture'

describe('Spotlight Pull-Down & Overscroll Gesture', () => {
  it('suppresses inertial momentum right after reaching the top until the user pauses', () => {
    const state = createWheelOverscrollState()

    // User scrolled back from mid-page to top at t = 1000
    noteScrolledAwayFromTop(state, 1000)

    // Continuous inertial wheel tail within momentum pause window must NOT pull or trigger
    const burst1 = processWheelOverscroll(state, { deltaY: -120, scrollTop: 0, now: 1080 })
    const burst2 = processWheelOverscroll(state, { deltaY: -120, scrollTop: 0, now: 1180 })
    const burst3 = processWheelOverscroll(state, { deltaY: -120, scrollTop: 0, now: 1280 })
    expect(burst1).toEqual({ progress: 0, triggered: false, active: false })
    expect(burst2).toEqual({ progress: 0, triggered: false, active: false })
    expect(burst3).toEqual({ progress: 0, triggered: false, active: false })

    // After pausing >= SPOTLIGHT_MOMENTUM_PAUSE_MS, deliberate upward scroll starts pulling
    const deliberate1 = processWheelOverscroll(state, {
      deltaY: -100,
      scrollTop: 0,
      now: 1280 + SPOTLIGHT_MOMENTUM_PAUSE_MS + 10
    })
    expect(deliberate1.active).toBe(true)
    expect(deliberate1.triggered).toBe(false)
    expect(deliberate1.progress).toBeGreaterThan(0.3)
    expect(deliberate1.progress).toBeLessThan(0.5)
  })

  it('requires ~3 deliberate mouse wheel ticks at top to trigger Spotlight', () => {
    const state = createWheelOverscrollState()

    const tick1 = processWheelOverscroll(state, { deltaY: -100, scrollTop: 0, now: 2000 })
    expect(tick1.triggered).toBe(false)
    expect(tick1.active).toBe(true)

    const tick2 = processWheelOverscroll(state, { deltaY: -100, scrollTop: 0, now: 2050 })
    expect(tick2.triggered).toBe(false)
    expect(tick2.progress).toBeGreaterThan(0.7)

    const tick3 = processWheelOverscroll(state, { deltaY: -100, scrollTop: 0, now: 2100 })
    expect(tick3.triggered).toBe(true)
    expect(tick3.progress).toBe(1)

    // Cooldown immediately after triggering prevents instant re-trigger
    const duringCooldown = processWheelOverscroll(state, { deltaY: -100, scrollTop: 0, now: 2200 })
    expect(duringCooldown).toEqual({ progress: 0, triggered: false, active: false })
  })

  it('cancels pull immediately when scrolling downward or ignoring horizontal swipes', () => {
    const state = createWheelOverscrollState()

    const pull = processWheelOverscroll(state, { deltaY: -100, scrollTop: 0, now: 3000 })
    expect(pull.progress).toBeGreaterThan(0)

    // Horizontal swipe keeps existing state without advancing
    const horiz = processWheelOverscroll(state, { deltaY: -10, deltaX: -60, scrollTop: 0, now: 3020 })
    expect(horiz.progress).toBe(pull.progress)

    // Downward scroll cancels pull
    const down = processWheelOverscroll(state, { deltaY: 40, scrollTop: 0, now: 3040 })
    expect(down).toEqual({ progress: 0, triggered: false, active: false })
  })

  it('computes monotonic bounded rubber-band offset and touch pull progress', () => {
    expect(computeRubberBand(0, 40)).toBe(0)
    const a = computeRubberBand(30, 40)
    const b = computeRubberBand(120, 40)
    const c = computeRubberBand(500, 40)
    expect(a).toBeGreaterThan(0)
    expect(b).toBeGreaterThan(a)
    expect(c).toBeLessThan(40)

    expect(computeTouchPullProgress(SPOTLIGHT_TOUCH_DEADZONE).engaged).toBe(false)
    const mid = computeTouchPullProgress(SPOTLIGHT_TOUCH_DEADZONE + SPOTLIGHT_TOUCH_THRESHOLD / 2)
    expect(mid.engaged).toBe(true)
    expect(mid.progress).toBeCloseTo(0.5, 2)
    const full = computeTouchPullProgress(SPOTLIGHT_TOUCH_DEADZONE + SPOTLIGHT_TOUCH_THRESHOLD + 20)
    expect(full.progress).toBe(1)
  })
})
