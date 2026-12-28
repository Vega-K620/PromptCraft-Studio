import { nextTick } from 'vue'
import type { ZoneId } from '@/core'

export interface TagFlightOptions {
  label: string
  subLabel?: string
  direction: 'to-zone' | 'to-catalog'
}

function prefersReducedMotion(): boolean {
  return (
    typeof window === 'undefined' ||
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  )
}

function escapeAttr(val: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(val)
  }
  return val.replace(/["\\]/g, '\\$&')
}

function isRectVisibleInContainer(rect: DOMRect, containerRect: DOMRect): boolean {
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.bottom > containerRect.top + 8 &&
    rect.top < containerRect.bottom - 8
  )
}

function clampRectToContainer(rect: DOMRect, containerRect: DOMRect): DOMRect {
  const clampedTop = Math.min(
    Math.max(rect.top, containerRect.top + 12),
    containerRect.bottom - Math.max(rect.height, 26) - 12,
  )
  const clampedLeft = Math.min(
    Math.max(rect.left, containerRect.left + 12),
    containerRect.right - Math.min(rect.width || 96, 140) - 12,
  )
  return new DOMRect(
    clampedLeft,
    clampedTop,
    Math.max(rect.width, 48),
    Math.max(rect.height, 24),
  )
}

function spawnFlyingPill(
  fromRect: DOMRect,
  toRect: DOMRect,
  options: TagFlightOptions,
  onArrive?: () => void,
): void {
  if (
    prefersReducedMotion() ||
    typeof document === 'undefined' ||
    !document.body
  ) {
    onArrive?.()
    return
  }

  const ghost = document.createElement('div')
  ghost.className =
    options.direction === 'to-zone'
      ? 'pc-flying-tag pc-flying-tag--select'
      : 'pc-flying-tag pc-flying-tag--recall'

  const labelEl = document.createElement('span')
  labelEl.className = 'pc-flying-tag__label'
  labelEl.textContent = options.label
  ghost.appendChild(labelEl)

  if (options.subLabel && options.subLabel !== options.label) {
    const subEl = document.createElement('span')
    subEl.className = 'pc-flying-tag__sub'
    subEl.textContent = options.subLabel
    ghost.appendChild(subEl)
  }

  const startX = fromRect.left + fromRect.width / 2
  const startY = fromRect.top + fromRect.height / 2
  const endX = toRect.left + toRect.width / 2
  const endY = toRect.top + toRect.height / 2

  const dx = endX - startX
  const dy = endY - startY
  const dist = Math.hypot(dx, dy)

  // Gentle organic upward arc proportional to flight distance (capped cleanly)
  const arcLift = Math.min(34, Math.max(10, dist * 0.08))
  const midX = dx * 0.5
  const midY = dy * 0.5 - arcLift

  ghost.style.left = `${Math.round(startX)}px`
  ghost.style.top = `${Math.round(startY)}px`
  document.body.appendChild(ghost)

  if (typeof ghost.animate !== 'function') {
    ghost.remove()
    onArrive?.()
    return
  }

  const duration =
    options.direction === 'to-zone'
      ? Math.min(360, Math.max(240, Math.round(210 + dist * 0.16)))
      : Math.min(300, Math.max(210, Math.round(180 + dist * 0.14)))

  const animation = ghost.animate(
    [
      {
        transform: 'translate3d(-50%, -50%, 0) scale(0.94)',
        opacity: 0.96,
      },
      {
        transform: `translate3d(calc(-50% + ${midX.toFixed(1)}px), calc(-50% + ${midY.toFixed(1)}px), 0) scale(1.06)`,
        opacity: 1,
        offset: 0.48,
      },
      {
        transform: `translate3d(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px), 0) scale(0.96)`,
        opacity: 0.88,
      },
    ],
    {
      duration,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'forwards',
    },
  )

  let cleaned = false
  const finish = () => {
    if (cleaned) return
    cleaned = true
    ghost.remove()
    onArrive?.()
  }

  animation.onfinish = finish
  animation.oncancel = finish
  window.setTimeout(finish, duration + 90)
}

function pulseElement(el: HTMLElement | null, className: string, durationMs = 460): void {
  if (!el || prefersReducedMotion()) return
  el.classList.remove(className)
  // Force reflow so re-triggering the same pulse works smoothly
  void el.offsetWidth
  el.classList.add(className)
  window.setTimeout(() => {
    el.classList.remove(className)
  }, durationMs)
}

/**
 * Flies a tag pill from the clicked catalog button to the newly created TokenChip
 * inside the target ZoneTrackCard. Automatically scrolls the target into view if needed.
 */
export async function animateTagSelectFlight(
  sourceEl: HTMLElement | null,
  tokenId: string,
  targetZoneId: ZoneId,
  label: string,
  subLabel?: string,
): Promise<void> {
  if (!sourceEl || prefersReducedMotion() || typeof document === 'undefined') {
    return
  }

  const fromRect = sourceEl.getBoundingClientRect()
  if (fromRect.width === 0 && fromRect.height === 0) return

  await nextTick()

  const tokenEl = document.querySelector<HTMLElement>(
    `[data-token-id="${escapeAttr(tokenId)}"]`,
  )
  const zoneCardEl = document.querySelector<HTMLElement>(
    `[data-zone-card="${escapeAttr(targetZoneId)}"]`,
  )
  const boardScrollEl = document.querySelector<HTMLElement>(
    '[data-zone-board-scroll]',
  )

  const landingEl = tokenEl ?? zoneCardEl
  if (!landingEl) return

  // Ensure the landing chip is visible inside the board viewport before measuring
  if (boardScrollEl) {
    const boardRect = boardScrollEl.getBoundingClientRect()
    const currentRect = landingEl.getBoundingClientRect()
    if (!isRectVisibleInContainer(currentRect, boardRect)) {
      landingEl.scrollIntoView({ behavior: 'instant', block: 'nearest' })
    }
  }

  const toRect = landingEl.getBoundingClientRect()
  if (toRect.width === 0 && toRect.height === 0) return

  if (tokenEl) {
    tokenEl.style.opacity = '0'
    tokenEl.style.transition = 'opacity 140ms ease-out'
  }

  spawnFlyingPill(
    fromRect,
    toRect,
    { label, subLabel, direction: 'to-zone' },
    () => {
      if (tokenEl) {
        tokenEl.style.opacity = '1'
        pulseElement(tokenEl, 'pc-tag-arrival-pulse', 460)
        window.setTimeout(() => {
          tokenEl.style.opacity = ''
          tokenEl.style.transition = ''
        }, 180)
      } else if (zoneCardEl) {
        pulseElement(zoneCardEl, 'pc-tag-arrival-pulse', 460)
      }
    },
  )
}

/**
 * Captures the current screen rect of an active TokenChip (or its zone card fallback)
 * right BEFORE removing it from the store, so reverse flight starts from its exact position.
 */
export function captureTokenOriginRect(
  tokenId: string | null,
  zoneId: ZoneId | null,
): DOMRect | null {
  if (prefersReducedMotion() || typeof document === 'undefined') return null

  const tokenEl = tokenId
    ? document.querySelector<HTMLElement>(`[data-token-id="${escapeAttr(tokenId)}"]`)
    : null
  const zoneCardEl = zoneId
    ? document.querySelector<HTMLElement>(`[data-zone-card="${escapeAttr(zoneId)}"]`)
    : null
  const boardScrollEl = document.querySelector<HTMLElement>(
    '[data-zone-board-scroll]',
  )

  const anchorEl =
    tokenEl && tokenEl.getBoundingClientRect().height > 0 ? tokenEl : zoneCardEl
  if (!anchorEl) return null

  const rect = anchorEl.getBoundingClientRect()
  if (rect.width === 0 && rect.height === 0) return null

  if (boardScrollEl) {
    const boardRect = boardScrollEl.getBoundingClientRect()
    if (!isRectVisibleInContainer(rect, boardRect)) {
      return clampRectToContainer(rect, boardRect)
    }
  }

  return rect
}

/**
 * Flies a recalled tag pill from its previous position on the ZoneBoard
 * back to the grayed-out catalog button, pulsing the button upon restoration.
 */
export function animateTagRecallFlight(
  fromRect: DOMRect | null,
  destCatalogEl: HTMLElement | null,
  label: string,
  subLabel?: string,
): void {
  if (!fromRect || !destCatalogEl || prefersReducedMotion()) return

  const toRect = destCatalogEl.getBoundingClientRect()
  if (toRect.width === 0 && toRect.height === 0) return

  spawnFlyingPill(
    fromRect,
    toRect,
    { label, subLabel, direction: 'to-catalog' },
    () => {
      pulseElement(destCatalogEl, 'pc-tag-recall-pulse', 420)
    },
  )
}
