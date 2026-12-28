<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import {
  GripVertical,
  ArrowUp,
  ArrowDown,
  ChevronRight,
  Volume2,
  VolumeX,
  Plus,
  Shuffle,
  Split,
  Puzzle,
  Trash2,
  CornerDownLeft,
} from 'lucide-vue-next'
import type { SyntaxOptions, ZoneDefinition, ZoneId, ZoneTrack } from '@/core'
import { getZoneAccent } from '@/utils/zoneTheme'
import CollapseTransition from './common/CollapseTransition.vue'
import TokenChip from './TokenChip.vue'

const props = defineProps<{
  zone: ZoneDefinition<ZoneId>
  track: ZoneTrack<ZoneId>
  syntaxOptions: SyntaxOptions
  canMoveUp: boolean
  canMoveDown: boolean
  isCatalogActive: boolean
  isZoneDropTarget: boolean
  isTokenDropTargetZone: boolean
  dropTargetTokenId: string | null
  highlightedTokenId?: string | null
}>()

const emit = defineEmits<{
  selectCatalogZone: []
  toggleMute: []
  toggleCollapse: []
  clearZone: []
  moveZoneUp: []
  moveZoneDown: []
  addQuickTag: [raw: string]
  addDynamic: []
  addBreak: []
  addLora: []
  removeToken: [tokenId: string]
  toggleTokenMute: [tokenId: string]
  stepTokenWeight: [tokenId: string, deltaSteps: number]
  setTokenWeight: [tokenId: string, weight: number]
  updateTagRaw: [tokenId: string, raw: string]
  updateLora: [tokenId: string, patch: { name?: string; weight?: number }]
  addDynamicOption: [tokenId: string, raw: string]
  updateDynamicOption: [tokenId: string, optionId: string, raw: string]
  toggleDynamicOptionMute: [tokenId: string, optionId: string]
  removeDynamicOption: [tokenId: string, optionId: string]
  zoneDragStart: [event: DragEvent]
  zoneDragEnd: [event: DragEvent]
  zoneDragOver: [event: DragEvent]
  zoneDrop: [event: DragEvent]
  tokenDragStart: [tokenId: string, event: DragEvent]
  tokenDragEnd: [event: DragEvent]
  tokenDragOver: [tokenId: string, event: DragEvent]
  tokenDropOnToken: [targetIndex: number, event: DragEvent]
  tokenDropOnZone: [event: DragEvent]
}>()

const accent = computed(() => getZoneAccent(props.zone.accentToken))

const activeCount = computed(() => {
  if (props.track.muted) return 0
  return props.track.items.filter((t) => !t.muted).length
})

const showQuickInput = ref(false)
const quickTagDraft = ref('')
const quickInputRef = ref<HTMLInputElement | null>(null)

async function openQuickInput() {
  if (props.track.collapsed) {
    emit('toggleCollapse')
    showQuickInput.value = true
  } else {
    showQuickInput.value = !showQuickInput.value
  }
  if (showQuickInput.value) {
    await nextTick()
    quickInputRef.value?.focus()
  }
}

function submitQuickTag() {
  const val = quickTagDraft.value.trim()
  if (!val) return
  emit('addQuickTag', val)
  quickTagDraft.value = ''
}
</script>

<template>
  <section
    :data-zone-card="props.zone.id"
    class="relative rounded-xl border bg-[#1B2336] transition-[border-color,background-color,box-shadow,opacity] duration-150 overflow-hidden"
    :class="[
      props.isZoneDropTarget
        ? 'border-emerald-400 ring-2 ring-emerald-400/50'
        : props.isTokenDropTargetZone
          ? 'border-emerald-400/80 bg-[#1D2840]'
          : props.isCatalogActive
            ? `${accent.border} shadow-sm`
            : 'border-slate-700/60',
      props.track.muted ? 'opacity-70' : '',
    ]"
    @dragover.prevent="emit('zoneDragOver', $event)"
    @drop.prevent="emit('zoneDrop', $event)"
  >
    <!-- Left Accent Stripe -->
    <div
      class="absolute inset-y-0 left-0 w-1"
      :class="props.track.muted ? 'bg-slate-600' : accent.leftStripe"
    />

    <!-- Header Bar -->
    <div
      class="flex flex-wrap items-center justify-between gap-2 border-b bg-[#171F31]/90 pl-3.5 pr-2.5 py-2 transition-colors duration-200"
      :class="props.track.collapsed ? 'border-transparent' : 'border-slate-700/50'"
      :draggable="props.zone.polarity === 'positive'"
      @dragstart="emit('zoneDragStart', $event)"
      @dragend="emit('zoneDragEnd', $event)"
    >
      <!-- Left: Drag Handle + Collapse + Title -->
      <div class="flex items-center gap-1.5 min-w-0">
        <span
          v-if="props.zone.polarity === 'positive'"
          class="rounded p-0.5 text-slate-500 hover:text-slate-200 cursor-grab active:cursor-grabbing shrink-0"
          title="拖拽调整该分区在 Positive 中的输出语序"
        >
          <GripVertical class="h-3.5 w-3.5" />
        </span>

        <button
          type="button"
          class="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 shrink-0"
          :title="props.track.collapsed ? '展开分区' : '折叠分区'"
          :aria-expanded="!props.track.collapsed"
          @click="emit('toggleCollapse')"
        >
          <ChevronRight
            class="h-4 w-4 transition-transform duration-200 ease-out"
            :class="{ 'rotate-90': !props.track.collapsed }"
          />
        </button>

        <button
          type="button"
          class="flex items-center gap-2 min-w-0 text-left group"
          title="点击切换左侧备选词库至该分区"
          @click="emit('selectCatalogZone')"
        >
          <span
            class="h-2 w-2 rounded-full shrink-0"
            :class="props.track.muted ? 'bg-slate-500' : accent.dot"
          />
          <h3
            class="text-xs font-semibold truncate transition-colors"
            :class="
              props.track.muted
                ? 'text-slate-400 line-through'
                : 'text-slate-100 group-hover:text-emerald-300'
            "
          >
            {{ props.zone.label }}
          </h3>
          <span class="hidden sm:inline font-mono text-[10px] text-slate-500 shrink-0">
            {{ props.zone.labelEn }}
          </span>
        </button>

        <span
          class="ml-1 rounded-full border px-1.5 py-0.2 font-mono text-[10px] shrink-0"
          :class="
            props.track.items.length > 0
              ? accent.badge
              : 'border-slate-700/70 bg-slate-800/60 text-slate-500'
          "
        >
          {{ activeCount }}/{{ props.track.items.length }}
        </span>

        <span
          v-if="props.track.muted"
          class="rounded bg-amber-500/15 border border-amber-500/35 px-1.5 py-0.2 text-[10px] font-medium text-amber-300 shrink-0"
        >
          整组静音
        </span>
      </div>

      <!-- Right: Quick Syntax Actions + Reorder + Mute + Clear -->
      <div class="flex items-center gap-1 shrink-0">
        <button
          type="button"
          class="inline-flex items-center gap-1 rounded border border-slate-700/70 bg-[#1E293B] px-1.5 py-1 text-[11px] text-slate-300 hover:border-emerald-500/60 hover:text-emerald-300 transition-colors"
          title="在此分区快速手写添加词条"
          @click="openQuickInput"
        >
          <Plus class="h-3 w-3 shrink-0" />
          <span class="hidden md:inline">词条</span>
        </button>

        <button
          type="button"
          class="inline-flex items-center gap-1 rounded border border-slate-700/70 bg-[#1E293B] px-1.5 py-1 text-[11px] text-slate-300 hover:border-violet-400/60 hover:text-violet-300 transition-colors"
          title="插入 ComfyUI 动态抽卡块 {a|b|c}"
          @click="emit('addDynamic')"
        >
          <Shuffle class="h-3 w-3 shrink-0" />
          <span class="hidden xl:inline font-mono text-[10px]">{a|b}</span>
        </button>

        <button
          v-if="props.zone.polarity === 'positive'"
          type="button"
          class="inline-flex items-center gap-1 rounded border border-slate-700/70 bg-[#1E293B] px-1.5 py-1 text-[11px] text-slate-300 hover:border-amber-400/60 hover:text-amber-300 transition-colors"
          title="插入 BREAK 扩展分段标记"
          @click="emit('addBreak')"
        >
          <Split class="h-3 w-3 shrink-0" />
          <span class="hidden xl:inline font-mono text-[10px]">BREAK</span>
        </button>

        <button
          v-if="props.zone.polarity === 'positive'"
          type="button"
          class="inline-flex items-center gap-1 rounded border border-slate-700/70 bg-[#1E293B] px-1.5 py-1 text-[11px] text-slate-300 hover:border-cyan-400/60 hover:text-cyan-300 transition-colors"
          title="插入 <lora:name:weight> 扩展语法块"
          @click="emit('addLora')"
        >
          <Puzzle class="h-3 w-3 shrink-0" />
          <span class="hidden xl:inline font-mono text-[10px]">LoRA</span>
        </button>

        <span class="mx-0.5 h-3.5 w-px bg-slate-700/70" />

        <!-- Accessible Up/Down Zone Reorder -->
        <template v-if="props.zone.polarity === 'positive'">
          <button
            type="button"
            :disabled="!props.canMoveUp"
            class="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30"
            title="上移分区输出顺序"
            @click="emit('moveZoneUp')"
          >
            <ArrowUp class="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            :disabled="!props.canMoveDown"
            class="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30"
            title="下移分区输出顺序"
            @click="emit('moveZoneDown')"
          >
            <ArrowDown class="h-3.5 w-3.5" />
          </button>
        </template>

        <!-- Whole-zone Mute -->
        <button
          type="button"
          class="rounded p-1 transition-colors"
          :class="
            props.track.muted
              ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
              : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
          "
          :title="props.track.muted ? '取消整组静音' : '整组静音（不输出并立即释放该区全部冲突锁）'"
          @click="emit('toggleMute')"
        >
          <VolumeX v-if="props.track.muted" class="h-3.5 w-3.5" />
          <Volume2 v-else class="h-3.5 w-3.5" />
        </button>

        <!-- Clear Zone -->
        <button
          v-if="props.track.items.length > 0"
          type="button"
          class="rounded p-1 text-slate-500 hover:bg-red-500/20 hover:text-red-300 transition-colors"
          title="清空本分区全部词条"
          @click="emit('clearZone')"
        >
          <Trash2 class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>

    <!-- Optional Quick Manual Tag Input -->
    <CollapseTransition :enter-duration="185" :leave-duration="150">
      <div v-if="showQuickInput && !props.track.collapsed">
        <div
          class="flex items-center gap-1.5 border-b border-slate-700/40 bg-[#131B2E]/90 pl-4 pr-3 py-2"
        >
          <input
            ref="quickInputRef"
            v-model="quickTagDraft"
            type="text"
            spellcheck="false"
            placeholder="输入任意 Danbooru Tag（如 rem_(re:zero) 或自定义词），回车添加"
            class="min-w-0 flex-1 rounded-md border border-slate-600/70 bg-[#0F172A] px-2.5 py-1 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            @keydown.enter.prevent="submitQuickTag"
            @keydown.esc.prevent="showQuickInput = false"
          />
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 shrink-0"
            @click="submitQuickTag"
          >
            <span>添加</span>
            <CornerDownLeft class="h-3 w-3" />
          </button>
        </div>
      </div>
    </CollapseTransition>

    <!-- Track Body (Token Drop Area) -->
    <CollapseTransition :enter-duration="230" :leave-duration="190">
      <div v-show="!props.track.collapsed">
        <div
          :data-zone-tokens="props.zone.id"
          class="min-h-14 pl-4 pr-3 py-2.5 transition-colors"
          @dragover.prevent="emit('zoneDragOver', $event)"
          @drop.prevent="emit('tokenDropOnZone', $event)"
        >
          <div
            v-if="props.track.items.length === 0"
            class="flex items-center justify-between gap-2 rounded-lg border border-dashed border-slate-700/70 bg-[#0F172A]/40 px-3 py-2.5 text-xs text-slate-500"
          >
            <span>
              从左侧「{{ props.zone.label }}」点选词条，或将其他正面分区词块拖入此处
            </span>
            <button
              type="button"
              class="text-[11px] font-medium text-emerald-400/90 hover:text-emerald-300 shrink-0"
              @click="emit('selectCatalogZone')"
            >
              去选词
            </button>
          </div>

          <TransitionGroup
            v-else
            name="pc-chip-list"
            tag="div"
            class="flex flex-wrap items-start gap-1.5"
          >
            <TokenChip
              v-for="(token, idx) in props.track.items"
              :key="token.id"
              :zone-id="props.zone.id"
              :token="token"
              :index="idx"
              :zone-muted="props.track.muted"
              :syntax-options="props.syntaxOptions"
              :is-drop-target="props.dropTargetTokenId === token.id"
              :is-highlighted="props.highlightedTokenId === token.id"
              @remove="emit('removeToken', token.id)"
              @toggle-mute="emit('toggleTokenMute', token.id)"
              @step-weight="(delta) => emit('stepTokenWeight', token.id, delta)"
              @set-weight="(w) => emit('setTokenWeight', token.id, w)"
              @update-tag-raw="(raw) => emit('updateTagRaw', token.id, raw)"
              @update-lora="(patch) => emit('updateLora', token.id, patch)"
              @add-dynamic-option="(raw) => emit('addDynamicOption', token.id, raw)"
              @update-dynamic-option="(optId, raw) => emit('updateDynamicOption', token.id, optId, raw)"
              @toggle-dynamic-option-mute="(optId) => emit('toggleDynamicOptionMute', token.id, optId)"
              @remove-dynamic-option="(optId) => emit('removeDynamicOption', token.id, optId)"
              @drag-start="(e) => emit('tokenDragStart', token.id, e)"
              @drag-end="(e) => emit('tokenDragEnd', e)"
              @drag-over="(e) => emit('tokenDragOver', token.id, e)"
              @drop="(e) => emit('tokenDropOnToken', idx, e)"
            />
          </TransitionGroup>
        </div>
      </div>
    </CollapseTransition>
  </section>
</template>
