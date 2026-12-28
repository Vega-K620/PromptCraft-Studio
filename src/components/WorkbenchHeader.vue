<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  Layers,
  Sparkles,
  ChevronsUpDown,
  RotateCcw,
  Trash2,
  SlidersHorizontal,
  History,
  FileCode2,
  Camera,
  Check,
  ImageUp,
  Sun,
  Moon,
  Keyboard,
} from 'lucide-vue-next'
import { useAppStore } from '@/stores/app'
import { useEditorStore } from '@/stores/editor'
import { useCatalogStore } from '@/stores/catalog'
import { useParamsStore } from '@/stores/params'
import { useWorkspaceStore } from '@/stores/workspace'

const app = useAppStore()
const editor = useEditorStore()
const catalog = useCatalogStore()
const paramsStore = useParamsStore()
const workspace = useWorkspaceStore()

const confirmClear = ref(false)
let clearTimer: ReturnType<typeof setTimeout> | null = null

const quickSnapSaved = ref(false)
let quickSnapTimer: ReturnType<typeof setTimeout> | null = null

const allCollapsed = ref(false)

// Header & Morphing Box Animation References
const headerRef = ref<HTMLElement | null>(null)
const morphLayerRef = ref<HTMLElement | null>(null)
const rightToolbarRef = ref<HTMLElement | null>(null)

// Sliding active pill indicator for center workspace nav (100% GPU transform)
const navRef = ref<HTMLElement | null>(null)
const navBtnPrompt = ref<HTMLButtonElement | null>(null)
const navBtnParams = ref<HTMLButtonElement | null>(null)
const navBtnDebug = ref<HTMLButtonElement | null>(null)
const navPillStyle = ref<{ transform: string; opacity: string }>({
  transform: 'translate3d(0px, 0, 0) scaleX(0)',
  opacity: '0',
})

interface CapturedBox {
  el: HTMLElement
  role: string
  left: number
  top: number
  width: number
  height: number
  bg: string
  borderColor: string
  borderWidth: string
  borderStyle: string
  borderRadius: string
  clone: HTMLElement
}

let morphGeneration = 0
let activeAnimations: Animation[] = []
let activeGhosts: HTMLElement[] = []

function clearActiveMorphs() {
  for (const anim of activeAnimations) {
    try {
      anim.cancel()
    } catch {
      // ignore already-finished animations
    }
  }
  activeAnimations = []
  for (const ghost of activeGhosts) {
    ghost.remove()
  }
  activeGhosts = []
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function captureToolbarBoxes(container: HTMLElement, headerRect: DOMRect): CapturedBox[] {
  const nodes = Array.from(container.querySelectorAll<HTMLElement>('[data-header-box]'))
  const captured: CapturedBox[] = []
  for (const el of nodes) {
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) continue
    const cs = window.getComputedStyle(el)
    const clone = el.cloneNode(true) as HTMLElement
    clone.removeAttribute('id')
    clone.removeAttribute('data-header-box')
    captured.push({
      el,
      role: el.dataset.boxRole ?? '',
      left: rect.left - headerRect.left,
      top: rect.top - headerRect.top,
      width: rect.width,
      height: rect.height,
      bg: cs.backgroundColor,
      borderColor: cs.borderColor,
      borderWidth: cs.borderTopWidth,
      borderStyle: cs.borderTopStyle,
      borderRadius: cs.borderRadius,
      clone,
    })
  }
  return captured
}

function trackAnim(anim: Animation, onDone?: () => void) {
  activeAnimations.push(anim)
  const cleanup = () => {
    const idx = activeAnimations.indexOf(anim)
    if (idx !== -1) activeAnimations.splice(idx, 1)
    onDone?.()
  }
  anim.addEventListener('finish', cleanup, { once: true })
  anim.addEventListener('cancel', cleanup, { once: true })
}

function syncNavPill() {
  const target =
    app.activeView === 'prompt'
      ? navBtnPrompt.value
      : app.activeView === 'params'
        ? navBtnParams.value
        : navBtnDebug.value
  if (!target || target.offsetWidth === 0) return
  navPillStyle.value = {
    transform: `translate3d(${target.offsetLeft}px, 0, 0) scaleX(${target.offsetWidth / 100})`,
    opacity: '1',
  }
}

// Header Box Morphing / Expand / Collapse Choreography on view switch
watch(
  () => app.activeView,
  async (nextView, prevView) => {
    if (!prevView || nextView === prevView) return

    const headerEl = headerRef.value
    const toolbarEl = rightToolbarRef.value
    const layerEl = morphLayerRef.value
    const reduced = prefersReducedMotion()

    clearActiveMorphs()
    const gen = ++morphGeneration

    const oldHeaderRect = headerEl?.getBoundingClientRect()
    const oldNavLeft = navRef.value?.getBoundingClientRect().left ?? null
    const oldBoxes =
      !reduced && headerEl && toolbarEl && oldHeaderRect
        ? captureToolbarBoxes(toolbarEl, oldHeaderRect)
        : []

    await nextTick()
    syncNavPill()

    if (reduced || gen !== morphGeneration || !headerEl || !toolbarEl || !layerEl) {
      return
    }

    const newHeaderRect = headerEl.getBoundingClientRect()

    // 1. Smoothly FLIP center nav bar when right toolbar width changes
    if (navRef.value && oldNavLeft !== null) {
      const newNavLeft = navRef.value.getBoundingClientRect().left
      const navDx = oldNavLeft - newNavLeft
      if (Math.abs(navDx) >= 0.75) {
        const anim = navRef.value.animate(
          [
            { transform: `translate3d(${navDx}px, 0, 0)` },
            { transform: 'translate3d(0, 0, 0)' },
          ],
          { duration: 290, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        )
        trackAnim(anim)
      }
    }

    const newBoxes = captureToolbarBoxes(toolbarEl, newHeaderRect)
    if (oldBoxes.length === 0 || newBoxes.length === 0) return

    // 2. Pair old boxes <-> new boxes: semantic role first, then positional fallback
    const usedOld = new Set<number>()
    const usedNew = new Set<number>()
    const pairs: Array<{ oldBox: CapturedBox; newBox: CapturedBox }> = []

    for (let ni = 0; ni < newBoxes.length; ni++) {
      const nb = newBoxes[ni]!
      if (!nb.role) continue
      const oi = oldBoxes.findIndex((ob, idx) => !usedOld.has(idx) && ob.role === nb.role)
      if (oi !== -1) {
        usedOld.add(oi)
        usedNew.add(ni)
        pairs.push({ oldBox: oldBoxes[oi]!, newBox: nb })
      }
    }

    const leftoverOldIdx = oldBoxes
      .map((_, i) => i)
      .filter((i) => !usedOld.has(i))
    const leftoverNewIdx = newBoxes
      .map((_, i) => i)
      .filter((i) => !usedNew.has(i))

    const fallbackCount = Math.min(leftoverOldIdx.length, leftoverNewIdx.length)
    for (let k = 0; k < fallbackCount; k++) {
      const oi = leftoverOldIdx[k]!
      const ni = leftoverNewIdx[k]!
      usedOld.add(oi)
      usedNew.add(ni)
      pairs.push({ oldBox: oldBoxes[oi]!, newBox: newBoxes[ni]! })
    }

    const surplusOld = oldBoxes.filter((_, i) => !usedOld.has(i))
    const extraNew = newBoxes.filter((_, i) => !usedNew.has(i))

    // 3A. Paired boxes: translate + morph outer frame to fit new dimensions/style without squashing text
    for (const { oldBox, newBox } of pairs) {
      const dx = oldBox.left - newBox.left
      const dy = oldBox.top - newBox.top
      const dw = Math.abs(oldBox.width - newBox.width)
      const dh = Math.abs(oldBox.height - newBox.height)

      // Persistent identical button (e.g. global Import button): clean GPU translate only
      if (oldBox.role === 'import' && newBox.role === 'import') {
        if (Math.abs(dx) >= 0.5 || Math.abs(dy) >= 0.5) {
          const anim = newBox.el.animate(
            [
              { transform: `translate3d(${dx}px, ${dy}px, 0)` },
              { transform: 'translate3d(0, 0, 0)' },
            ],
            { duration: 290, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          )
          trackAnim(anim)
        }
        continue
      }

      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && dw < 1 && dh < 1 && oldBox.bg === newBox.bg) {
        continue
      }

      // 100% GPU-composited morph shell: positioned statically at final rect,
      // animated purely via transform (translate3d + scale) and stacked opacity skins
      // so the browser performs ZERO layout and ZERO paint during the morph!
      const sx = oldBox.width / newBox.width
      const sy = oldBox.height / newBox.height

      const frame = document.createElement('div')
      frame.style.position = 'absolute'
      frame.style.left = `${newBox.left}px`
      frame.style.top = `${newBox.top}px`
      frame.style.width = `${newBox.width}px`
      frame.style.height = `${newBox.height}px`
      frame.style.boxSizing = 'border-box'
      frame.style.borderRadius = newBox.borderRadius
      frame.style.transformOrigin = '0 0'
      frame.style.willChange = 'transform, opacity'
      frame.style.pointerEvents = 'none'

      const oldSkin = document.createElement('div')
      oldSkin.style.position = 'absolute'
      oldSkin.style.inset = '0'
      oldSkin.style.boxSizing = 'border-box'
      oldSkin.style.borderRadius = oldBox.borderRadius
      oldSkin.style.backgroundColor = oldBox.bg
      oldSkin.style.borderStyle = oldBox.borderStyle === 'none' ? 'solid' : oldBox.borderStyle
      oldSkin.style.borderWidth = oldBox.borderWidth
      oldSkin.style.borderColor = oldBox.borderColor

      const newSkin = document.createElement('div')
      newSkin.style.position = 'absolute'
      newSkin.style.inset = '0'
      newSkin.style.boxSizing = 'border-box'
      newSkin.style.borderRadius = newBox.borderRadius
      newSkin.style.backgroundColor = newBox.bg
      newSkin.style.borderStyle = newBox.borderStyle === 'none' ? 'solid' : newBox.borderStyle
      newSkin.style.borderWidth = newBox.borderWidth
      newSkin.style.borderColor = newBox.borderColor
      newSkin.style.opacity = '0'

      frame.appendChild(oldSkin)
      frame.appendChild(newSkin)

      // Separate unscaled text/icon ghost fades out quickly without horizontal squashing
      const labelGhost = oldBox.clone
      labelGhost.style.position = 'absolute'
      labelGhost.style.left = `${oldBox.left}px`
      labelGhost.style.top = `${oldBox.top}px`
      labelGhost.style.width = `${oldBox.width}px`
      labelGhost.style.height = `${oldBox.height}px`
      labelGhost.style.margin = '0'
      labelGhost.style.borderColor = 'transparent'
      labelGhost.style.backgroundColor = 'transparent'
      labelGhost.style.boxShadow = 'none'
      labelGhost.style.willChange = 'transform, opacity'
      labelGhost.style.pointerEvents = 'none'

      layerEl.appendChild(frame)
      layerEl.appendChild(labelGhost)
      activeGhosts.push(frame, labelGhost)

      const labelFade = labelGhost.animate(
        [
          { opacity: 1, transform: 'translate3d(0, 0, 0)' },
          { opacity: 0, transform: `translate3d(${-dx * 0.25}px, 0, 0)` },
        ],
        {
          duration: 105,
          easing: 'ease-out',
          fill: 'forwards',
        },
      )
      trackAnim(labelFade, () => {
        labelGhost.remove()
        const idx = activeGhosts.indexOf(labelGhost)
        if (idx !== -1) activeGhosts.splice(idx, 1)
      })

      const frameMorph = frame.animate(
        [
          { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})` },
          { transform: 'translate3d(0, 0, 0) scale(1, 1)' },
        ],
        {
          duration: 275,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'forwards',
        },
      )
      trackAnim(frameMorph)

      if (oldBox.bg !== newBox.bg || oldBox.borderColor !== newBox.borderColor) {
        trackAnim(
          oldSkin.animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: 210,
            easing: 'ease-out',
            fill: 'forwards',
          }),
        )
        trackAnim(
          newSkin.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 210,
            easing: 'ease-out',
            fill: 'forwards',
          }),
        )
      }

      const frameDissolve = frame.animate([{ opacity: 1 }, { opacity: 0 }], {
        delay: 210,
        duration: 90,
        easing: 'ease-out',
        fill: 'forwards',
      })
      trackAnim(frameDissolve, () => {
        frame.remove()
        const idx = activeGhosts.indexOf(frame)
        if (idx !== -1) activeGhosts.splice(idx, 1)
      })

      const targetReveal = newBox.el.animate(
        [{ opacity: 0 }, { opacity: 0, offset: 0.42 }, { opacity: 1 }],
        {
          duration: 280,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'backwards',
        },
      )
      trackAnim(targetReveal)
    }

    // 3B. Insufficient boxes (new > old): expand extra boxes smoothly at their target positions
    extraNew.forEach((nb, idx) => {
      const anim = nb.el.animate(
        [
          { opacity: 0, transform: 'scaleX(0.36) scaleY(0.78)' },
          { opacity: 1, transform: 'scaleX(1) scaleY(1)' },
        ],
        {
          duration: 270,
          delay: 75 + idx * 24,
          easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
          fill: 'backwards',
        },
      )
      trackAnim(anim)
    })

    // 3C. Excess boxes (old > new): converge / shrink and vanish smoothly in place
    surplusOld.forEach((ob, idx) => {
      const ghost = ob.clone
      ghost.style.position = 'absolute'
      ghost.style.left = `${ob.left}px`
      ghost.style.top = `${ob.top}px`
      ghost.style.width = `${ob.width}px`
      ghost.style.height = `${ob.height}px`
      ghost.style.margin = '0'
      ghost.style.boxSizing = 'border-box'
      ghost.style.transformOrigin = 'center center'
      ghost.style.pointerEvents = 'none'
      layerEl.appendChild(ghost)
      activeGhosts.push(ghost)

      const anim = ghost.animate(
        [
          { opacity: 1, transform: 'scaleX(1) scaleY(1)' },
          { opacity: 0, transform: 'scaleX(0.3) scaleY(0.72)' },
        ],
        {
          duration: 205,
          delay: idx * 18,
          easing: 'cubic-bezier(0.4, 0, 1, 1)',
          fill: 'forwards',
        },
      )
      trackAnim(anim, () => {
        ghost.remove()
        const gIdx = activeGhosts.indexOf(ghost)
        if (gIdx !== -1) activeGhosts.splice(gIdx, 1)
      })
    })
  },
  { flush: 'pre' },
)

watch(
  () => workspace.snapshots.length,
  async () => {
    await nextTick()
    syncNavPill()
  },
)

onMounted(async () => {
  await nextTick()
  syncNavPill()
  window.addEventListener('resize', syncNavPill)
})

onBeforeUnmount(() => {
  clearActiveMorphs()
  window.removeEventListener('resize', syncNavPill)
})

async function handleQuickSnapshot() {
  const snap = await workspace.createSnapshot()
  quickSnapSaved.value = true
  app.showToast(`已保存快照「${snap.name}」`, 'success')
  if (quickSnapTimer) clearTimeout(quickSnapTimer)
  quickSnapTimer = setTimeout(() => {
    quickSnapSaved.value = false
  }, 1800)
}

function handleToggleTheme() {
  app.toggleTheme()
  app.showToast(
    app.theme === 'dark' ? '已切换至 OLED 暗色工作台主题' : '已切换至明亮高对比工作台主题',
    'info',
    1800,
  )
}

function handleToggleCollapseAll() {
  allCollapsed.value = !allCollapsed.value
  editor.setAllZonesCollapsed(allCollapsed.value)
}

function handleClearClick() {
  if (!confirmClear.value) {
    confirmClear.value = true
    if (clearTimer) clearTimeout(clearTimer)
    clearTimer = setTimeout(() => {
      confirmClear.value = false
    }, 3000)
    return
  }
  editor.clearDocument()
  confirmClear.value = false
  if (clearTimer) clearTimeout(clearTimer)
}
</script>

<template>
  <header
    ref="headerRef"
    class="pc-titlebar-drag relative h-13 shrink-0 border-b border-slate-700/60 bg-[#131B2E] px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-3 select-none [contain:layout_style]"
  >
    <!-- GPU Morphing Overlay for Header Action Boxes (Translate/Morph & Collapse Ghosts) -->
    <div
      ref="morphLayerRef"
      aria-hidden="true"
      class="pointer-events-none absolute inset-0 z-30 overflow-hidden"
    />
    <!-- Left: Brand + Profile -->
    <div class="flex items-center gap-2.5 sm:gap-3 min-w-0">
      <div
        class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-400"
      >
        <Layers class="h-4 w-4" />
      </div>
      <div class="min-w-0">
        <div class="flex items-center gap-2">
          <h1 class="text-sm font-semibold tracking-tight text-slate-50 truncate">
            PromptCraft Studio
          </h1>
          <span
            class="hidden sm:inline-flex items-center rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-300 shrink-0"
          >
            {{ editor.profile.id }}
          </span>
        </div>
        <p class="text-[11px] text-slate-400 truncate hidden md:block">
          结构化分区编排 · ComfyUI 生图参数向导 · 无损实时编译
        </p>
      </div>
    </div>

    <!-- Center: Workspace Navigation with Smooth Sliding Active Pill -->
    <nav
      ref="navRef"
      aria-label="工作区模块导航"
      class="relative flex items-center gap-1 rounded-lg bg-[#0F172A] p-1 border border-slate-700/50 shrink-0"
    >
      <!-- Sliding Highlight Pill -->
      <span
        aria-hidden="true"
        class="pc-nav-pill pointer-events-none absolute top-1 bottom-1 left-0 rounded-md bg-[#1E293B] border border-slate-600/60 shadow-xs"
        :style="navPillStyle"
      />

      <button
        ref="navBtnPrompt"
        type="button"
        :aria-current="app.activeView === 'prompt' ? 'page' : undefined"
        class="relative z-10 inline-flex items-center gap-1.5 rounded-md px-2 sm:px-2.5 py-1 text-xs font-medium transition-colors duration-200 border border-transparent"
        :class="
          app.activeView === 'prompt'
            ? 'text-slate-100'
            : 'text-slate-400 hover:text-slate-200'
        "
        @click="app.setActiveView('prompt')"
      >
        <FileCode2
          class="h-3.5 w-3.5 shrink-0 transition-colors duration-200"
          :class="app.activeView === 'prompt' ? 'text-emerald-400' : 'text-slate-400'"
        />
        <span>提示词编排</span>
      </button>

      <button
        ref="navBtnParams"
        type="button"
        :aria-current="app.activeView === 'params' ? 'page' : undefined"
        class="relative z-10 inline-flex items-center gap-1.5 rounded-md px-2 sm:px-2.5 py-1 text-xs font-medium transition-colors duration-200 border border-transparent"
        :class="
          app.activeView === 'params'
            ? 'text-slate-100'
            : 'text-slate-400 hover:text-slate-200'
        "
        @click="app.setActiveView('params')"
      >
        <SlidersHorizontal
          class="h-3.5 w-3.5 shrink-0 transition-colors duration-200"
          :class="app.activeView === 'params' ? 'text-emerald-400' : 'text-slate-400'"
        />
        <span>生图参数</span>
      </button>

      <button
        ref="navBtnDebug"
        type="button"
        :aria-current="app.activeView === 'debug' ? 'page' : undefined"
        class="relative z-10 inline-flex items-center gap-1.5 rounded-md px-2 sm:px-2.5 py-1 text-xs font-medium transition-colors duration-200 border border-transparent"
        :class="
          app.activeView === 'debug'
            ? 'text-slate-100'
            : 'text-slate-400 hover:text-slate-200'
        "
        @click="app.setActiveView('debug')"
      >
        <History
          class="h-3.5 w-3.5 shrink-0 transition-colors duration-200"
          :class="app.activeView === 'debug' ? 'text-emerald-400' : 'text-slate-400'"
        />
        <span>调试与快照</span>
        <span
          v-if="workspace.snapshots.length > 0"
          class="hidden sm:inline font-mono text-[10px] rounded bg-slate-800 px-1 py-0.2 text-slate-300"
        >
          {{ workspace.snapshots.length }}
        </span>
      </button>
    </nav>

    <!-- Right: Contextual Stats + Quick Actions -->
    <div ref="rightToolbarRef" class="flex items-center gap-1.5 sm:gap-2 shrink-0">
      <!-- Global Import PNG / Smart Text Button -->
      <button
        type="button"
        data-header-box
        data-box-role="import"
        class="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/12 px-2 sm:px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition-colors duration-150 hover:bg-emerald-500/20 hover:text-emerald-200"
        title="导入 ComfyUI PNG 元数据或外部纯文本智能拆块 (Ctrl+I)"
        aria-label="导入 PNG 或文本"
        @click="app.openImportModal('png')"
      >
        <ImageUp class="h-3.5 w-3.5 shrink-0" />
        <span class="hidden md:inline">导入 PNG/文本</span>
      </button>

      <div
        v-if="app.activeView === 'prompt'"
        key="prompt-actions"
        class="flex items-center gap-1.5 sm:gap-2"
      >
        <div
          data-header-box
          data-box-role="stats"
          class="hidden 2xl:flex items-center gap-2 rounded-md border border-slate-700/50 bg-[#0F172A]/80 px-2.5 py-1 text-[11px] text-slate-400 font-mono"
        >
          <span>
            词库 <strong class="text-slate-200">{{ catalog.danbooruIndex.length.toLocaleString() }}</strong>
          </span>
          <span class="text-slate-600">|</span>
          <span>
            激活 <strong class="text-emerald-400">{{ editor.documentStats.activeTokens }}</strong>
          </span>
          <span v-if="editor.documentStats.mutedTokens > 0">
            静音 <strong class="text-amber-400">{{ editor.documentStats.mutedTokens }}</strong>
          </span>
        </div>

        <button
          type="button"
          data-header-box
          data-box-role="snapshot"
          class="inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium transition-colors duration-150"
          :class="
            quickSnapSaved
              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
              : 'border-slate-700/70 bg-[#1E293B] text-slate-300 hover:border-emerald-500/60 hover:text-emerald-300'
          "
          title="快速保存当前提示词与参数为一版历史快照 (Ctrl+Shift+S)"
          aria-label="快速打快照"
          @click="handleQuickSnapshot"
        >
          <Check v-if="quickSnapSaved" class="h-3.5 w-3.5 shrink-0" />
          <Camera v-else class="h-3.5 w-3.5 shrink-0" />
          <span class="hidden xl:inline">{{ quickSnapSaved ? '已快照' : '打快照' }}</span>
        </button>

        <button
          type="button"
          data-header-box
          data-box-role="starter"
          class="inline-flex items-center gap-1.5 rounded-md border border-slate-700/70 bg-[#1E293B] px-2 py-1.5 text-xs font-medium text-slate-200 transition-colors duration-150 hover:border-emerald-500/50 hover:text-emerald-300"
          title="载入一组标准 Illustrious 正负面起手词，快速体验选词、冲突与输出"
          aria-label="载入起手模板"
          @click="editor.loadStarterTemplate()"
        >
          <Sparkles class="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span class="hidden lg:inline">起手模板</span>
        </button>

        <button
          type="button"
          data-header-box
          data-box-role="collapse"
          class="hidden sm:inline-flex items-center gap-1 rounded-md border border-slate-700/70 bg-[#1E293B] px-2 py-1.5 text-xs text-slate-300 transition-colors duration-150 hover:border-slate-500 hover:text-slate-100"
          title="折叠或展开全部分区"
          aria-label="折叠或展开全部分区"
          @click="handleToggleCollapseAll"
        >
          <ChevronsUpDown class="h-3.5 w-3.5 shrink-0" />
        </button>

        <button
          type="button"
          data-header-box
          data-box-role="reset"
          class="hidden sm:inline-flex items-center gap-1 rounded-md border border-slate-700/70 bg-[#1E293B] px-2 py-1.5 text-xs text-slate-300 transition-colors duration-150 hover:border-slate-500 hover:text-slate-100"
          title="恢复默认 8 大分区输出语序"
          aria-label="恢复默认分区语序"
          @click="editor.resetZoneOrder()"
        >
          <RotateCcw class="h-3.5 w-3.5 shrink-0" />
        </button>

        <button
          type="button"
          data-header-box
          data-box-role="clear"
          class="inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium transition-colors duration-150"
          :class="
            confirmClear
              ? 'border-red-500 bg-red-500/20 text-red-200'
              : 'border-slate-700/70 bg-[#1E293B] text-slate-300 hover:border-red-500/50 hover:text-red-300'
          "
          :title="confirmClear ? '再次点击确认清空全部已选词条' : '清空全部已选词条'"
          :aria-label="confirmClear ? '再次点击确认清空全部已选词条' : '清空全部已选词条'"
          @click="handleClearClick"
        >
          <Trash2 class="h-3.5 w-3.5 shrink-0" />
          <span class="hidden lg:inline">{{ confirmClear ? '确认清空' : '清空' }}</span>
        </button>
      </div>

      <div
        v-else-if="app.activeView === 'params'"
        key="params-actions"
        class="flex items-center gap-1.5 sm:gap-2"
      >
        <div
          data-header-box
          data-box-role="stats"
          class="hidden 2xl:flex items-center gap-2 rounded-md border border-slate-700/50 bg-[#0F172A]/80 px-2.5 py-1 text-[11px] text-slate-400 font-mono"
        >
          <span class="text-emerald-300">
            {{ paramsStore.params.width }}×{{ paramsStore.params.height }}
          </span>
          <span class="text-slate-600">|</span>
          <span>{{ paramsStore.params.steps }}s</span>
          <span class="text-slate-600">|</span>
          <span>CFG {{ paramsStore.params.cfg.toFixed(1) }}</span>
          <span class="text-slate-600">|</span>
          <span class="text-sky-300">{{ paramsStore.params.sampler }}</span>
        </div>

        <button
          type="button"
          data-header-box
          data-box-role="snapshot"
          class="inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium transition-colors duration-150"
          :class="
            quickSnapSaved
              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
              : 'border-slate-700/70 bg-[#1E293B] text-slate-300 hover:border-emerald-500/60 hover:text-emerald-300'
          "
          title="快速保存当前提示词与参数为一版历史快照 (Ctrl+Shift+S)"
          aria-label="快速打快照"
          @click="handleQuickSnapshot"
        >
          <Check v-if="quickSnapSaved" class="h-3.5 w-3.5 shrink-0" />
          <Camera v-else class="h-3.5 w-3.5 shrink-0" />
          <span class="hidden lg:inline">{{ quickSnapSaved ? '已快照' : '打快照' }}</span>
        </button>

        <button
          type="button"
          data-header-box
          data-box-role="reset"
          class="inline-flex items-center gap-1.5 rounded-md border border-slate-700/70 bg-[#1E293B] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors duration-150 hover:border-emerald-500/50 hover:text-emerald-300"
          title="恢复 Illustrious 默认 ComfyUI 采样参数"
          aria-label="恢复默认参数"
          @click="paramsStore.resetToDefaults()"
        >
          <RotateCcw class="h-3.5 w-3.5 shrink-0" />
          <span class="hidden lg:inline">恢复默认参数</span>
        </button>
      </div>

      <div
        v-else
        key="debug-actions"
        class="flex items-center gap-1.5 sm:gap-2"
      >
        <div
          data-header-box
          data-box-role="stats"
          class="hidden 2xl:flex items-center gap-2 rounded-md border border-slate-700/50 bg-[#0F172A]/80 px-2.5 py-1 text-[11px] text-slate-400 font-mono"
        >
          <span>
            快照 <strong class="text-emerald-400">{{ workspace.snapshots.length }}</strong>
          </span>
          <span class="text-slate-600">|</span>
          <span>
            预设 <strong class="text-sky-300">{{ workspace.presets.length }}</strong>
          </span>
        </div>

        <button
          type="button"
          data-header-box
          data-box-role="snapshot"
          class="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/60 bg-[#22C55E] px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-emerald-400"
          title="快速捕获当前工作区快照 (Ctrl+Shift+S)"
          aria-label="立即打快照"
          @click="handleQuickSnapshot"
        >
          <Check v-if="quickSnapSaved" class="h-3.5 w-3.5 shrink-0" />
          <Camera v-else class="h-3.5 w-3.5 shrink-0" />
          <span class="hidden sm:inline">{{ quickSnapSaved ? '已捕获' : '立即打快照' }}</span>
        </button>
      </div>

      <!-- Global Shortcuts & Theme Toggle -->
      <button
        type="button"
        class="hidden sm:inline-flex items-center justify-center rounded-md border border-slate-700/70 bg-[#1E293B] p-1.5 text-slate-300 transition-colors duration-150 hover:border-slate-500 hover:text-slate-100"
        title="快捷键与高效操作指南 (?)"
        aria-label="快捷键指南"
        @click="app.openShortcutsModal()"
      >
        <Keyboard class="h-3.5 w-3.5 shrink-0" />
      </button>

      <button
        type="button"
        class="inline-flex items-center justify-center rounded-md border border-slate-700/70 bg-[#1E293B] p-1.5 text-slate-300 transition-colors duration-150 hover:border-emerald-500/60 hover:text-emerald-300"
        :title="app.theme === 'dark' ? '切换至明亮主题' : '切换至 OLED 暗色主题'"
        :aria-label="app.theme === 'dark' ? '切换至明亮主题' : '切换至 OLED 暗色主题'"
        @click="handleToggleTheme"
      >
        <Sun v-if="app.theme === 'dark'" class="h-3.5 w-3.5 shrink-0" />
        <Moon v-else class="h-3.5 w-3.5 shrink-0" />
      </button>
    </div>
  </header>
</template>
