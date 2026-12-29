export const SPOTLIGHT_WHEEL_THRESHOLD = 145
export const SPOTLIGHT_WHEEL_MAX_STEP = 55
export const SPOTLIGHT_MOMENTUM_PAUSE_MS = 260
export const SPOTLIGHT_TOUCH_DEADZONE = 10
export const SPOTLIGHT_TOUCH_THRESHOLD = 86
export const SPOTLIGHT_REOPEN_COOLDOWN_MS = 480

/**
 * Smooth iOS-style rubber-band resistance curve: monotonic and asymptotically bounded by maxOffset.
 */
export function computeRubberBand(distance, maxOffset = 42) {
  if (distance <= 0) return 0
  return maxOffset * (1 - Math.exp(-distance / (maxOffset * 2.4)))
}

/**
 * Pure state machine for desktop mouse-wheel / trackpad overscroll at top.
 * Prevents inertial momentum from accidentally triggering Spotlight when scrolling fast back to top.
 */
export function createWheelOverscrollState() {
  return {
    pullValue: 0,
    momentumLocked: false,
    lastScrollActivityAt: 0,
    cooldownUntil: 0
  }
}

export function noteScrolledAwayFromTop(state, now) {
  state.pullValue = 0
  state.momentumLocked = true
  state.lastScrollActivityAt = now
}

export function processWheelOverscroll(state, { deltaY, deltaX = 0, scrollTop, now }) {
  if (now < state.cooldownUntil) {
    state.pullValue = 0
    return { progress: 0, triggered: false, active: false }
  }

  // If container is not at the very top, lock momentum and reset pull
  if (scrollTop > 1) {
    noteScrolledAwayFromTop(state, now)
    return { progress: 0, triggered: false, active: false }
  }

  // Ignore horizontal-dominant trackpad swipes
  if (Math.abs(deltaX) > Math.abs(deltaY)) {
    return {
      progress: Math.min(1, state.pullValue / SPOTLIGHT_WHEEL_THRESHOLD),
      triggered: false,
      active: state.pullValue > 0
    }
  }

  // Scrolling downward cancels any active pull immediately
  if (deltaY > 0) {
    state.pullValue = 0
    return { progress: 0, triggered: false, active: false }
  }

  if (deltaY === 0) {
    return {
      progress: Math.min(1, state.pullValue / SPOTLIGHT_WHEEL_THRESHOLD),
      triggered: false,
      active: state.pullValue > 0
    }
  }

  // Upward scroll at scrollTop <= 1: check inertial momentum lock
  if (state.momentumLocked) {
    if (now - state.lastScrollActivityAt < SPOTLIGHT_MOMENTUM_PAUSE_MS) {
      // Still part of the same inertial scroll burst — keep suppressing
      state.lastScrollActivityAt = now
      return { progress: 0, triggered: false, active: false }
    }
    // User paused deliberately at the top — unlock
    state.momentumLocked = false
  }

  const step = Math.min(Math.abs(deltaY), SPOTLIGHT_WHEEL_MAX_STEP)
  state.pullValue = Math.min(SPOTLIGHT_WHEEL_THRESHOLD, state.pullValue + step)
  const progress = Math.min(1, state.pullValue / SPOTLIGHT_WHEEL_THRESHOLD)

  if (progress >= 1) {
    state.pullValue = 0
    state.cooldownUntil = now + SPOTLIGHT_REOPEN_COOLDOWN_MS
    return { progress: 1, triggered: true, active: false }
  }

  return { progress, triggered: false, active: true }
}

export function computeTouchPullProgress(dy) {
  const effective = dy - SPOTLIGHT_TOUCH_DEADZONE
  if (effective <= 0) return { progress: 0, offset: 0, engaged: false }
  const progress = Math.min(1, effective / SPOTLIGHT_TOUCH_THRESHOLD)
  const offset = computeRubberBand(effective, 40)
  return { progress, offset, engaged: true }
}

/**
 * Returns true if the target lives inside a modal, AI chat area, or nested scrollable container
 * that should NOT trigger global Spotlight pull-down.
 */
export function isTargetExcludedFromSpotlight(target, mainEl) {
  if (!mainEl || !target || !(target instanceof Element)) return true
  if (!mainEl.contains(target)) return true

  if (document.body.classList.contains('modal-open')) return true
  if (document.querySelector('[role="dialog"][aria-modal="true"]')) return true

  if (target.closest('.ai-helper-shell, .ai-message-list, [data-spotlight-ignore], [role="dialog"], [aria-modal="true"]')) {
    return true
  }

  // Exclude nested scrollable ancestors between target and mainEl
  let el = target
  while (el && el !== mainEl) {
    const style = window.getComputedStyle(el)
    const overflowY = style.overflowY
    const isScrollableY = (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
      el.scrollHeight > el.clientHeight + 8
    if (isScrollableY) {
      return true
    }
    el = el.parentElement
  }

  return false
}
