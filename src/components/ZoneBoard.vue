<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { ArrowUpDown, ShieldAlert } from 'lucide-vue-next'
import type { ZoneId } from '@/core'
import { useEditorStore } from '@/stores/editor'
import ZoneTrackCard from './ZoneTrackCard.vue'
import LinterStatusBar from './LinterStatusBar.vue'

const editor = useEditorStore()
const boardScrollRef = ref<HTMLElement | null>(null)

watch(
  () => editor.highlightedLocation,
  async (loc) => {
    if (!loc) return
    await nextTick()
    const el = boardScrollRef.value?.querySelector<HTMLElement>(
      `[data-token-id="${CSS.escape(loc.tokenId)}"]`,
    )
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  },
)

type DragPayload =
  | { type: 'token'; fromZoneId: ZoneId; tokenId: string }
  | { type: 'zone'; fromZoneId: ZoneId }

const activeDrag = ref<DragPayload | null>(null)
const hoveredZoneId = ref<ZoneId | null>(null)
const hoveredTokenId = ref<string | null>(null)

function clearDragState() {
  activeDrag.value = null
  hoveredZoneId.value = null
  hoveredTokenId.value = null
}

function handleZoneDragStart(zoneId: ZoneId, event: DragEvent) {
  // Ignore if dragging a child token (token stops propagation or sets activeDrag first)
  if (activeDrag.value?.type === 'token') return
  activeDrag.value = { type: 'zone', fromZoneId: zoneId }
  event.dataTransfer?.setData('application/x-promptcraft-zone', zoneId)
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
  }
}

function handleTokenDragStart(zoneId: ZoneId, tokenId: string, event: DragEvent) {
  event.stopPropagation()
  activeDrag.value = { type: 'token', fromZoneId: zoneId, tokenId }
  event.dataTransfer?.setData(
    'application/x-promptcraft-token',
    JSON.stringify({ fromZoneId: zoneId, tokenId }),
  )
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
  }
}

function handleZoneDragOver(targetZoneId: ZoneId, event: DragEvent) {
  if (!activeDrag.value) return
  if (activeDrag.value.type === 'zone') {
    if (targetZoneId !== 'negative' && activeDrag.value.fromZoneId !== targetZoneId) {
      hoveredZoneId.value = targetZoneId
      hoveredTokenId.value = null
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
    }
    return
  }

  // Token dragging: allow within same polarity
  const fromIsNeg = activeDrag.value.fromZoneId === 'negative'
  const toIsNeg = targetZoneId === 'negative'
  if (fromIsNeg === toIsNeg) {
    hoveredZoneId.value = targetZoneId
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  }
}

function handleTokenDragOver(targetZoneId: ZoneId, targetTokenId: string, event: DragEvent) {
  if (!activeDrag.value || activeDrag.value.type !== 'token') return
  const fromIsNeg = activeDrag.value.fromZoneId === 'negative'
  const toIsNeg = targetZoneId === 'negative'
  if (fromIsNeg !== toIsNeg) return
  hoveredZoneId.value = targetZoneId
  hoveredTokenId.value = targetTokenId === activeDrag.value.tokenId ? null : targetTokenId
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
}

function handleZoneDrop(targetZoneId: ZoneId) {
  const drag = activeDrag.value
  if (!drag) return
  if (drag.type === 'zone') {
    editor.reorderZones(drag.fromZoneId, targetZoneId)
  } else if (drag.type === 'token') {
    editor.moveToken(drag.fromZoneId, drag.tokenId, targetZoneId)
  }
  clearDragState()
}

function handleTokenDropOnToken(targetZoneId: ZoneId, targetIndex: number) {
  const drag = activeDrag.value
  if (!drag || drag.type !== 'token') {
    clearDragState()
    return
  }
  editor.moveToken(drag.fromZoneId, drag.tokenId, targetZoneId, targetIndex)
  clearDragState()
}
</script>

<template>
  <main
    class="flex h-full flex-col bg-[#0F172A] min-h-0"
    aria-label="八大标准分区已选轨道"
  >
    <!-- Subheader Strip -->
    <div
      class="shrink-0 flex items-center justify-between gap-2 border-b border-slate-800/90 bg-[#11192C] px-4 py-2 text-[11px] text-slate-400"
    >
      <div class="flex items-center gap-2 min-w-0">
        <ArrowUpDown class="h-3.5 w-3.5 text-emerald-400 shrink-0" />
        <span class="truncate">
          正面提示词轨道（7 大分区，支持拖拽分区调整输出语序、拖拽词块跨区重排、滚轮微调权重）
        </span>
      </div>
      <span class="hidden sm:inline font-mono text-[10px] text-slate-500 shrink-0">
        步进 ±0.05
      </span>
    </div>

    <!-- Scrollable Tracks Stack -->
    <div
      ref="boardScrollRef"
      data-zone-board-scroll
      class="flex-1 overflow-y-auto pc-scroll p-3.5 space-y-3"
    >
      <!-- Positive 7 Zones -->
      <TransitionGroup name="pc-card-list" tag="div" class="space-y-2.5">
        <ZoneTrackCard
          v-for="(zone, idx) in editor.positiveZoneDefs"
          :key="zone.id"
          :zone="zone"
          :track="editor.doc.tracks[zone.id]"
          :syntax-options="editor.syntaxOptions"
          :can-move-up="idx > 0"
          :can-move-down="idx < editor.positiveZoneDefs.length - 1"
          :is-catalog-active="editor.activeCatalogZoneId === zone.id"
          :is-zone-drop-target="activeDrag?.type === 'zone' && hoveredZoneId === zone.id"
          :is-token-drop-target-zone="activeDrag?.type === 'token' && hoveredZoneId === zone.id"
          :drop-target-token-id="hoveredZoneId === zone.id ? hoveredTokenId : null"
          :highlighted-token-id="
            editor.highlightedLocation?.zoneId === zone.id
              ? editor.highlightedLocation.tokenId
              : null
          "
          @select-catalog-zone="editor.activeCatalogZoneId = zone.id"
          @toggle-mute="editor.toggleZoneMute(zone.id)"
          @toggle-collapse="editor.toggleZoneCollapse(zone.id)"
          @clear-zone="editor.clearZone(zone.id)"
          @move-zone-up="editor.moveZoneByDelta(zone.id, -1)"
          @move-zone-down="editor.moveZoneByDelta(zone.id, 1)"
          @add-quick-tag="(raw) => editor.addTagToken(zone.id, { raw })"
          @add-dynamic="editor.addDynamicToken(zone.id)"
          @add-break="editor.addBreakToken(zone.id)"
          @add-lora="editor.addLoraToken(zone.id)"
          @remove-token="(tokenId) => editor.removeToken(zone.id, tokenId)"
          @toggle-token-mute="(tokenId) => editor.toggleTokenMute(zone.id, tokenId)"
          @step-token-weight="(tokenId, delta) => editor.stepTokenWeight(zone.id, tokenId, delta)"
          @set-token-weight="(tokenId, w) => editor.setTokenWeight(zone.id, tokenId, w)"
          @update-tag-raw="(tokenId, raw) => editor.updateTagRaw(zone.id, tokenId, raw)"
          @update-lora="(tokenId, patch) => editor.updateLoraToken(zone.id, tokenId, patch)"
          @add-dynamic-option="(tokenId, raw) => editor.addDynamicOption(zone.id, tokenId, raw)"
          @update-dynamic-option="
            (tokenId, optId, raw) => editor.updateDynamicOption(zone.id, tokenId, optId, raw)
          "
          @toggle-dynamic-option-mute="
            (tokenId, optId) => editor.toggleDynamicOptionMute(zone.id, tokenId, optId)
          "
          @remove-dynamic-option="
            (tokenId, optId) => editor.removeDynamicOption(zone.id, tokenId, optId)
          "
          @zone-drag-start="(e) => handleZoneDragStart(zone.id, e)"
          @zone-drag-end="clearDragState"
          @zone-drag-over="(e) => handleZoneDragOver(zone.id, e)"
          @zone-drop="handleZoneDrop(zone.id)"
          @token-drag-start="(tokenId, e) => handleTokenDragStart(zone.id, tokenId, e)"
          @token-drag-end="clearDragState"
          @token-drag-over="(tokenId, e) => handleTokenDragOver(zone.id, tokenId, e)"
          @token-drop-on-token="(targetIdx) => handleTokenDropOnToken(zone.id, targetIdx)"
          @token-drop-on-zone="handleZoneDrop(zone.id)"
        />
      </TransitionGroup>

      <!-- Negative Divider -->
      <div class="flex items-center gap-2 pt-2">
        <div class="h-px flex-1 bg-red-500/25" />
        <span
          class="inline-flex items-center gap-1.5 rounded-full border border-red-500/35 bg-red-500/10 px-2.5 py-0.5 text-[11px] font-medium text-red-300"
        >
          <ShieldAlert class="h-3 w-3" />
          <span>负面提示词轨道 (Negative)</span>
          <span
            v-if="!editor.profile.supportsNegative"
            class="rounded bg-slate-800/80 px-1.5 py-0.2 text-[10px] text-slate-300"
          >
            {{ editor.profile.shortName }} 默认不启用
          </span>
        </span>
        <div class="h-px flex-1 bg-red-500/25" />
      </div>

      <!-- Negative Zone(s) -->
      <div class="space-y-2.5 pb-4">
        <ZoneTrackCard
          v-for="zone in editor.negativeZoneDefs"
          :key="zone.id"
          :zone="zone"
          :track="editor.doc.tracks[zone.id]"
          :syntax-options="editor.syntaxOptions"
          :can-move-up="false"
          :can-move-down="false"
          :is-catalog-active="editor.activeCatalogZoneId === zone.id"
          :is-zone-drop-target="false"
          :is-token-drop-target-zone="activeDrag?.type === 'token' && hoveredZoneId === zone.id"
          :drop-target-token-id="hoveredZoneId === zone.id ? hoveredTokenId : null"
          :highlighted-token-id="
            editor.highlightedLocation?.zoneId === zone.id
              ? editor.highlightedLocation.tokenId
              : null
          "
          @select-catalog-zone="editor.activeCatalogZoneId = zone.id"
          @toggle-mute="editor.toggleZoneMute(zone.id)"
          @toggle-collapse="editor.toggleZoneCollapse(zone.id)"
          @clear-zone="editor.clearZone(zone.id)"
          @add-quick-tag="(raw) => editor.addTagToken(zone.id, { raw })"
          @add-dynamic="editor.addDynamicToken(zone.id)"
          @add-break="editor.addBreakToken(zone.id)"
          @add-lora="editor.addLoraToken(zone.id)"
          @remove-token="(tokenId) => editor.removeToken(zone.id, tokenId)"
          @toggle-token-mute="(tokenId) => editor.toggleTokenMute(zone.id, tokenId)"
          @step-token-weight="(tokenId, delta) => editor.stepTokenWeight(zone.id, tokenId, delta)"
          @set-token-weight="(tokenId, w) => editor.setTokenWeight(zone.id, tokenId, w)"
          @update-tag-raw="(tokenId, raw) => editor.updateTagRaw(zone.id, tokenId, raw)"
          @update-lora="(tokenId, patch) => editor.updateLoraToken(zone.id, tokenId, patch)"
          @add-dynamic-option="(tokenId, raw) => editor.addDynamicOption(zone.id, tokenId, raw)"
          @update-dynamic-option="
            (tokenId, optId, raw) => editor.updateDynamicOption(zone.id, tokenId, optId, raw)
          "
          @toggle-dynamic-option-mute="
            (tokenId, optId) => editor.toggleDynamicOptionMute(zone.id, tokenId, optId)
          "
          @remove-dynamic-option="
            (tokenId, optId) => editor.removeDynamicOption(zone.id, tokenId, optId)
          "
          @zone-drag-start="() => {}"
          @zone-drag-end="clearDragState"
          @zone-drag-over="(e) => handleZoneDragOver(zone.id, e)"
          @zone-drop="handleZoneDrop(zone.id)"
          @token-drag-start="(tokenId, e) => handleTokenDragStart(zone.id, tokenId, e)"
          @token-drag-end="clearDragState"
          @token-drag-over="(tokenId, e) => handleTokenDragOver(zone.id, tokenId, e)"
          @token-drop-on-token="(targetIdx) => handleTokenDropOnToken(zone.id, targetIdx)"
          @token-drop-on-zone="handleZoneDrop(zone.id)"
        />
      </div>
    </div>

    <!-- Real-time Static Linter Status Bar & Expandable Drawer -->
    <LinterStatusBar />
  </main>
</template>
