<script setup lang="ts">
/**
 * Reusable smooth vertical accordion expand/collapse transition.
 * - Compatible with both `v-if` and `v-show` (including `mode="out-in"`).
 * - Measures real rendered height via `getBoundingClientRect()` (respecting inner `max-h-*`).
 * - Handles rapid mid-flight toggle interruptions cleanly without snapping or stale `done()` callbacks.
 * - Respects `prefers-reduced-motion` and cleans up all inline styles after completion.
 */
const props = withDefaults(
  defineProps<{
    enterDuration?: number
    leaveDuration?: number
    mode?: 'default' | 'out-in' | 'in-out'
  }>(),
  {
    enterDuration: 220,
    leaveDuration: 185,
    mode: 'default',
  },
)

const ENTER_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
const LEAVE_EASE = 'cubic-bezier(0.4, 0, 0.2, 1)'

interface InterruptedSnapshot {
  height: number
  opacity: number
  marginTop: string
  marginBottom: string
}

const activeCancelFns = new WeakMap<Element, () => void>()
const interruptedSnapshots = new WeakMap<Element, InterruptedSnapshot>()

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function cancelActiveTransition(el: Element) {
  const cancel = activeCancelFns.get(el)
  if (cancel) {
    cancel()
    activeCancelFns.delete(el)
  }
}

function captureSnapshot(el: HTMLElement): InterruptedSnapshot {
  const cs = window.getComputedStyle(el)
  const opacity = Number.parseFloat(cs.opacity)
  return {
    height: el.getBoundingClientRect().height,
    opacity: Number.isFinite(opacity) ? opacity : 1,
    marginTop: cs.marginTop || '0px',
    marginBottom: cs.marginBottom || '0px',
  }
}

function resetStyles(el: HTMLElement) {
  el.style.height = ''
  el.style.minHeight = ''
  el.style.opacity = ''
  el.style.overflow = ''
  el.style.marginTop = ''
  el.style.marginBottom = ''
  el.style.transition = ''
  el.style.willChange = ''
}

function onBeforeEnter(node: Element) {
  const el = node as HTMLElement
  if (prefersReducedMotion()) return
  cancelActiveTransition(el)

  const snap = interruptedSnapshots.get(el)
  el.style.transition = 'none'
  el.style.overflow = 'hidden'
  el.style.minHeight = '0px'
  if (snap) {
    el.style.height = `${snap.height}px`
    el.style.opacity = `${snap.opacity}`
    el.style.marginTop = snap.marginTop
    el.style.marginBottom = snap.marginBottom
  } else {
    el.style.height = '0px'
    el.style.opacity = '0'
    el.style.marginTop = '0px'
    el.style.marginBottom = '0px'
  }
}

function onEnter(node: Element, done: () => void) {
  const el = node as HTMLElement
  if (prefersReducedMotion()) {
    interruptedSnapshots.delete(el)
    resetStyles(el)
    done()
    return
  }

  cancelActiveTransition(el)
  const snap = interruptedSnapshots.get(el)
  interruptedSnapshots.delete(el)

  const startHeight = snap ? snap.height : 0
  const startOpacity = snap ? snap.opacity : 0
  const startMT = snap ? snap.marginTop : '0px'
  const startMB = snap ? snap.marginBottom : '0px'

  // Measure natural rendered height & stylesheet margins (respects inner padding/min-h/max-h)
  el.style.transition = 'none'
  el.style.height = 'auto'
  el.style.marginTop = ''
  el.style.marginBottom = ''
  const targetHeight = el.getBoundingClientRect().height
  const targetCS = window.getComputedStyle(el)
  const targetMT = targetCS.marginTop || '0px'
  const targetMB = targetCS.marginBottom || '0px'

  if (targetHeight <= 0.5) {
    resetStyles(el)
    done()
    return
  }

  // Commit exact starting frame synchronously (never paints `height: auto`)
  el.style.overflow = 'hidden'
  el.style.minHeight = '0px'
  el.style.height = `${startHeight}px`
  el.style.opacity = `${startOpacity}`
  el.style.marginTop = startMT
  el.style.marginBottom = startMB
  el.style.willChange = 'height, opacity'
  void el.offsetHeight

  const dur = props.enterDuration
  const opDur = Math.max(120, Math.round(dur * 0.78))
  const parts = [
    `height ${dur}ms ${ENTER_EASE}`,
    `opacity ${opDur}ms ease-out`,
  ]
  if (startMT !== targetMT) parts.push(`margin-top ${dur}ms ${ENTER_EASE}`)
  if (startMB !== targetMB) parts.push(`margin-bottom ${dur}ms ${ENTER_EASE}`)

  let settled = false
  let rafId = 0
  let timer = 0

  const cleanup = () => {
    if (rafId) {
      window.cancelAnimationFrame(rafId)
      rafId = 0
    }
    el.removeEventListener('transitionend', onEnd)
    window.clearTimeout(timer)
    activeCancelFns.delete(el)
  }

  const finish = () => {
    if (settled) return
    settled = true
    cleanup()
    done()
  }

  const onEnd = (e: TransitionEvent) => {
    if (e.target === el && e.propertyName === 'height') {
      finish()
    }
  }

  el.addEventListener('transitionend', onEnd)
  timer = window.setTimeout(finish, dur + 100)
  activeCancelFns.set(el, () => {
    settled = true
    cleanup()
  })

  // Arm transition on next animation frame so Chromium reliably establishes
  // the starting box even immediately after `display: none -> block` (`v-show`).
  rafId = window.requestAnimationFrame(() => {
    rafId = 0
    if (settled) return
    void el.offsetHeight
    el.style.transition = parts.join(', ')
    el.style.height = `${targetHeight}px`
    el.style.opacity = '1'
    el.style.marginTop = targetMT
    el.style.marginBottom = targetMB
  })
}

function onAfterEnter(node: Element) {
  const el = node as HTMLElement
  cancelActiveTransition(el)
  interruptedSnapshots.delete(el)
  resetStyles(el)
}

function onEnterCancelled(node: Element) {
  const el = node as HTMLElement
  cancelActiveTransition(el)
  if (!prefersReducedMotion()) {
    interruptedSnapshots.set(el, captureSnapshot(el))
  } else {
    resetStyles(el)
  }
}

function onBeforeLeave(node: Element) {
  const el = node as HTMLElement
  if (prefersReducedMotion()) return
  cancelActiveTransition(el)

  const snap = interruptedSnapshots.get(el) ?? captureSnapshot(el)
  interruptedSnapshots.delete(el)

  el.style.transition = 'none'
  el.style.overflow = 'hidden'
  el.style.minHeight = '0px'
  el.style.height = `${snap.height}px`
  el.style.opacity = `${snap.opacity}`
  el.style.marginTop = snap.marginTop
  el.style.marginBottom = snap.marginBottom
}

function onLeave(node: Element, done: () => void) {
  const el = node as HTMLElement
  if (prefersReducedMotion()) {
    interruptedSnapshots.delete(el)
    resetStyles(el)
    done()
    return
  }

  cancelActiveTransition(el)
  const startHeight = el.getBoundingClientRect().height
  if (startHeight <= 0.5) {
    resetStyles(el)
    done()
    return
  }

  const cs = window.getComputedStyle(el)
  const startMT = cs.marginTop || '0px'
  const startMB = cs.marginBottom || '0px'

  el.style.willChange = 'height, opacity'
  void el.offsetHeight

  const dur = props.leaveDuration
  const opDur = Math.max(100, Math.round(dur * 0.72))
  const parts = [
    `height ${dur}ms ${LEAVE_EASE}`,
    `opacity ${opDur}ms ease-out`,
  ]
  if (startMT !== '0px') parts.push(`margin-top ${dur}ms ${LEAVE_EASE}`)
  if (startMB !== '0px') parts.push(`margin-bottom ${dur}ms ${LEAVE_EASE}`)

  let settled = false
  let rafId = 0
  let timer = 0

  const cleanup = () => {
    if (rafId) {
      window.cancelAnimationFrame(rafId)
      rafId = 0
    }
    el.removeEventListener('transitionend', onEnd)
    window.clearTimeout(timer)
    activeCancelFns.delete(el)
  }

  const finish = () => {
    if (settled) return
    settled = true
    cleanup()
    done()
  }

  const onEnd = (e: TransitionEvent) => {
    if (e.target === el && e.propertyName === 'height') {
      finish()
    }
  }

  el.addEventListener('transitionend', onEnd)
  timer = window.setTimeout(finish, dur + 100)
  activeCancelFns.set(el, () => {
    settled = true
    cleanup()
  })

  rafId = window.requestAnimationFrame(() => {
    rafId = 0
    if (settled) return
    void el.offsetHeight
    el.style.transition = parts.join(', ')
    el.style.height = '0px'
    el.style.opacity = '0'
    el.style.marginTop = '0px'
    el.style.marginBottom = '0px'
  })
}

function onAfterLeave(node: Element) {
  const el = node as HTMLElement
  cancelActiveTransition(el)
  interruptedSnapshots.delete(el)
  resetStyles(el)
}

function onLeaveCancelled(node: Element) {
  const el = node as HTMLElement
  cancelActiveTransition(el)
  if (!prefersReducedMotion()) {
    interruptedSnapshots.set(el, captureSnapshot(el))
  } else {
    resetStyles(el)
  }
}
</script>

<template>
  <Transition
    :css="false"
    :mode="props.mode"
    @before-enter="onBeforeEnter"
    @enter="onEnter"
    @after-enter="onAfterEnter"
    @enter-cancelled="onEnterCancelled"
    @before-leave="onBeforeLeave"
    @leave="onLeave"
    @after-leave="onAfterLeave"
    @leave-cancelled="onLeaveCancelled"
  >
    <slot />
  </Transition>
</template>
