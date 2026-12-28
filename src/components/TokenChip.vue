<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import {
  GripVertical,
  Minus,
  Plus,
  Eye,
  EyeOff,
  X,
  Shuffle,
  ChevronDown,
  Split,
  Puzzle,
} from 'lucide-vue-next'
import {
  formatTagText,
  formatWeight,
  isDefaultWeight,
  normalizeTagKey,
  type PromptTokenItem,
  type SyntaxOptions,
  type ZoneId,
} from '@/core'
import CollapseTransition from './common/CollapseTransition.vue'
import DynamicTokenEditor from './DynamicTokenEditor.vue'

const props = defineProps<{
  zoneId: ZoneId
  token: PromptTokenItem
  index: number
  zoneMuted: boolean
  syntaxOptions: SyntaxOptions
  isDropTarget?: boolean
  isHighlighted?: boolean
}>()

const emit = defineEmits<{
  remove: []
  toggleMute: []
  stepWeight: [deltaSteps: number]
  setWeight: [weight: number]
  updateTagRaw: [raw: string]
  updateLora: [patch: { name?: string; weight?: number }]
  addDynamicOption: [raw: string]
  updateDynamicOption: [optionId: string, raw: string]
  toggleDynamicOptionMute: [optionId: string]
  removeDynamicOption: [optionId: string]
  dragStart: [event: DragEvent]
  dragEnd: [event: DragEvent]
  dragOver: [event: DragEvent]
  drop: [event: DragEvent]
}>()

const isEffectivelyMuted = computed(() => props.zoneMuted || props.token.muted)

const editingWeight = ref(false)
const weightDraft = ref('')
const weightInputRef = ref<HTMLInputElement | null>(null)

const editingRaw = ref(false)
const rawDraft = ref('')
const rawInputRef = ref<HTMLInputElement | null>(null)

const dynamicExpanded = ref(false)

const normalizedTokenKey = computed(() => {
  if (props.token.kind !== 'tag') return undefined
  return normalizeTagKey(
    props.token.raw,
    props.syntaxOptions.preserveUnderscoreWhitelist,
  )
})

const formattedTagLabel = computed(() => {
  if (props.token.kind !== 'tag') return ''
  return formatTagText(props.token.raw, {
    formatMode: props.syntaxOptions.formatMode,
    escapeParentheses: false,
    preserveUnderscoreWhitelist: props.syntaxOptions.preserveUnderscoreWhitelist,
  })
})

const dynamicPreviewText = computed(() => {
  if (props.token.kind !== 'dynamic') return ''
  const active = props.token.options
    .filter((o) => !o.muted)
    .map((o) =>
      formatTagText(o.raw, {
        formatMode: props.syntaxOptions.formatMode,
        escapeParentheses: false,
        preserveUnderscoreWhitelist: props.syntaxOptions.preserveUnderscoreWhitelist,
      }),
    )
    .filter(Boolean)
  if (active.length === 0) return '{空}'
  return `{${active.join(' | ')}}`
})

const weightDisplay = computed(() => {
  if (props.token.kind === 'break') return ''
  return formatWeight(props.token.weight)
})

const isWeighted = computed(() => {
  if (props.token.kind === 'break') return false
  if (props.token.kind === 'lora') return true
  return !isDefaultWeight(props.token.weight)
})

function handleWheelWeight(event: WheelEvent) {
  if (props.token.kind === 'break') return
  const delta = event.deltaY < 0 ? 1 : -1
  emit('stepWeight', delta)
}

async function openWeightEdit() {
  if (props.token.kind === 'break') return
  weightDraft.value = formatWeight(props.token.weight)
  editingWeight.value = true
  await nextTick()
  weightInputRef.value?.focus()
  weightInputRef.value?.select()
}

function commitWeightEdit() {
  if (!editingWeight.value) return
  const parsed = Number.parseFloat(weightDraft.value)
  if (Number.isFinite(parsed)) {
    emit('setWeight', parsed)
  }
  editingWeight.value = false
}

async function openRawEdit() {
  if (props.token.kind !== 'tag') return
  rawDraft.value = props.token.raw
  editingRaw.value = true
  await nextTick()
  rawInputRef.value?.focus()
  rawInputRef.value?.select()
}

function commitRawEdit() {
  if (!editingRaw.value) return
  const trimmed = rawDraft.value.trim()
  if (trimmed) {
    emit('updateTagRaw', trimmed)
  }
  editingRaw.value = false
}

function handleLoraNameChange(event: Event) {
  const input = event.target as HTMLInputElement
  emit('updateLora', { name: input.value })
}
</script>

<template>
  <div
    draggable="true"
    :data-token-id="props.token.id"
    :data-token-key="normalizedTokenKey"
    :data-zone-id="props.zoneId"
    class="group relative rounded-lg border transition-[border-color,background-color,box-shadow,opacity] duration-150 select-none"
    :class="[
      props.isHighlighted
        ? 'ring-2 ring-amber-400 border-amber-400 bg-amber-500/15 shadow-md'
        : props.isDropTarget
          ? 'ring-2 ring-emerald-400 border-emerald-400 bg-emerald-500/10'
          : '',
      props.token.kind === 'dynamic'
        ? 'w-full sm:w-auto max-w-full border-violet-500/45 bg-violet-950/25 px-2 py-1.5'
        : props.token.kind === 'break'
          ? 'inline-flex items-center gap-1.5 border-amber-500/45 bg-amber-950/25 px-2 py-1'
          : props.token.kind === 'lora'
            ? 'inline-flex items-center gap-1.5 border-cyan-500/45 bg-cyan-950/25 px-2 py-1 max-w-full'
            : 'inline-flex items-center gap-1 border-slate-600/70 bg-[#1E293B] px-1.5 py-1 hover:border-slate-500 max-w-full',
      isEffectivelyMuted ? 'opacity-45 border-dashed' : '',
    ]"
    @dragstart="emit('dragStart', $event)"
    @dragend="emit('dragEnd', $event)"
    @dragover.prevent="emit('dragOver', $event)"
    @drop.prevent.stop="emit('drop', $event)"
  >
    <!-- TAG TOKEN -->
    <template v-if="props.token.kind === 'tag'">
      <GripVertical
        class="h-3.5 w-3.5 shrink-0 text-slate-500 cursor-grab active:cursor-grabbing group-hover:text-slate-300"
      />

      <input
        v-if="editingRaw"
        ref="rawInputRef"
        v-model="rawDraft"
        type="text"
        spellcheck="false"
        class="w-36 rounded bg-[#0F172A] px-1.5 py-0.5 font-mono text-xs text-slate-100 border border-emerald-400/70 focus:outline-none"
        @blur="commitRawEdit"
        @keydown.enter.prevent="commitRawEdit"
        @keydown.esc.prevent="editingRaw = false"
      />
      <div
        v-else
        class="flex items-baseline gap-1.5 min-w-0 cursor-text"
        title="双击可直接编辑原始 Tag"
        @dblclick="openRawEdit"
      >
        <span
          class="font-mono text-xs font-medium min-w-0 whitespace-nowrap truncate"
          :class="isEffectivelyMuted ? 'line-through text-slate-400' : 'text-slate-100'"
        >
          {{ formattedTagLabel }}
        </span>
        <span
          v-if="props.token.zh"
          class="text-[10px] text-slate-400 min-w-0 whitespace-nowrap truncate max-w-28"
        >
          {{ props.token.zh }}
        </span>
      </div>

      <!-- Weight ±0.05 controls -->
      <div
        class="ml-1 flex items-center rounded border border-slate-700/80 bg-[#0F172A]/80 shrink-0"
        title="点击 -/+ 或在权重数字上滚动鼠标滚轮以 ±0.05 步进，点击数字可直接输入"
        @wheel.prevent="handleWheelWeight"
      >
        <button
          type="button"
          class="px-1 py-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 rounded-l"
          aria-label="减少权重 0.05"
          @click.stop="emit('stepWeight', -1)"
        >
          <Minus class="h-2.5 w-2.5" />
        </button>

        <input
          v-if="editingWeight"
          ref="weightInputRef"
          v-model="weightDraft"
          type="text"
          inputmode="decimal"
          class="w-10 bg-transparent text-center font-mono text-[10px] text-emerald-300 focus:outline-none"
          @blur="commitWeightEdit"
          @keydown.enter.prevent="commitWeightEdit"
          @keydown.esc.prevent="editingWeight = false"
        />
        <button
          v-else
          type="button"
          class="px-1 font-mono text-[10px] tabular-nums transition-colors"
          :class="
            isWeighted
              ? props.token.weight > 1
                ? 'text-emerald-400 font-semibold'
                : 'text-amber-400 font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          "
          @click.stop="openWeightEdit"
        >
          {{ weightDisplay }}
        </button>

        <button
          type="button"
          class="px-1 py-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 rounded-r"
          aria-label="增加权重 0.05"
          @click.stop="emit('stepWeight', 1)"
        >
          <Plus class="h-2.5 w-2.5" />
        </button>
      </div>

      <!-- Mute & Delete -->
      <button
        type="button"
        class="rounded p-0.5 transition-colors shrink-0"
        :class="
          props.token.muted
            ? 'text-amber-400 bg-amber-500/15 hover:bg-amber-500/25'
            : 'text-slate-400 hover:bg-slate-700/80 hover:text-slate-100'
        "
        :title="props.token.muted ? '取消静音（重新输出并恢复冲突锁）' : '静音此词（临时不输出并释放冲突锁）'"
        @click.stop="emit('toggleMute')"
      >
        <EyeOff v-if="props.token.muted" class="h-3.5 w-3.5" />
        <Eye v-else class="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        class="rounded p-0.5 text-slate-500 hover:bg-red-500/20 hover:text-red-300 transition-colors shrink-0"
        title="删除此词条（备选词库将自动恢复显示）"
        @click.stop="emit('remove')"
      >
        <X class="h-3.5 w-3.5" />
      </button>
    </template>

    <!-- DYNAMIC `{a|b|c}` TOKEN -->
    <template v-else-if="props.token.kind === 'dynamic'">
      <div class="flex items-center gap-1.5 min-w-0">
        <GripVertical
          class="h-3.5 w-3.5 shrink-0 text-violet-400/70 cursor-grab active:cursor-grabbing"
        />
        <Shuffle class="h-3.5 w-3.5 shrink-0 text-violet-400" />
        <button
          type="button"
          class="flex items-center gap-1 min-w-0 text-left"
          title="点击展开/收起动态抽卡分支编辑器"
          @click.stop="dynamicExpanded = !dynamicExpanded"
        >
          <span
            class="font-mono text-xs text-violet-100 min-w-0 whitespace-nowrap truncate max-w-64"
            :class="isEffectivelyMuted ? 'line-through text-slate-400' : ''"
          >
            {{ dynamicPreviewText }}
          </span>
          <ChevronDown
            class="h-3.5 w-3.5 text-violet-300 shrink-0 transition-transform duration-200 ease-out"
            :class="{ 'rotate-180': dynamicExpanded }"
          />
        </button>

        <!-- Weight controls -->
        <div
          class="ml-auto flex items-center rounded border border-violet-500/35 bg-[#0F172A]/80 shrink-0"
          @wheel.prevent="handleWheelWeight"
        >
          <button
            type="button"
            class="px-1 py-0.5 text-slate-400 hover:text-slate-100"
            @click.stop="emit('stepWeight', -1)"
          >
            <Minus class="h-2.5 w-2.5" />
          </button>
          <span
            class="px-1 font-mono text-[10px] tabular-nums"
            :class="isWeighted ? 'text-violet-300 font-semibold' : 'text-slate-400'"
          >
            {{ weightDisplay }}
          </span>
          <button
            type="button"
            class="px-1 py-0.5 text-slate-400 hover:text-slate-100"
            @click.stop="emit('stepWeight', 1)"
          >
            <Plus class="h-2.5 w-2.5" />
          </button>
        </div>

        <button
          type="button"
          class="rounded p-0.5 text-slate-400 hover:text-slate-100 shrink-0"
          :title="props.token.muted ? '取消静音动态块' : '静音动态块'"
          @click.stop="emit('toggleMute')"
        >
          <EyeOff v-if="props.token.muted" class="h-3.5 w-3.5 text-amber-400" />
          <Eye v-else class="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          class="rounded p-0.5 text-slate-500 hover:bg-red-500/20 hover:text-red-300 shrink-0"
          title="删除动态抽卡块"
          @click.stop="emit('remove')"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>

      <CollapseTransition :enter-duration="200" :leave-duration="165">
        <div v-if="dynamicExpanded">
          <div class="pt-2">
            <DynamicTokenEditor
              :zone-id="props.zoneId"
              :token="props.token"
              @add-option="(raw) => emit('addDynamicOption', raw)"
              @update-option="(optId, raw) => emit('updateDynamicOption', optId, raw)"
              @toggle-option-mute="(optId) => emit('toggleDynamicOptionMute', optId)"
              @remove-option="(optId) => emit('removeDynamicOption', optId)"
            />
          </div>
        </div>
      </CollapseTransition>
    </template>

    <!-- BREAK TOKEN -->
    <template v-else-if="props.token.kind === 'break'">
      <GripVertical class="h-3.5 w-3.5 shrink-0 text-amber-400/70 cursor-grab" />
      <Split class="h-3.5 w-3.5 shrink-0 text-amber-400" />
      <span
        class="font-mono text-xs font-semibold tracking-wider text-amber-200"
        :class="isEffectivelyMuted || !props.syntaxOptions.enableBreak ? 'line-through opacity-60' : ''"
      >
        BREAK
      </span>
      <span
        v-if="!props.syntaxOptions.enableBreak"
        class="rounded bg-slate-800 px-1 text-[9px] text-slate-400"
      >
        语法已关
      </span>
      <button
        type="button"
        class="rounded p-0.5 text-slate-400 hover:text-slate-100 shrink-0"
        :title="props.token.muted ? '取消静音 BREAK' : '静音 BREAK'"
        @click.stop="emit('toggleMute')"
      >
        <EyeOff v-if="props.token.muted" class="h-3.5 w-3.5 text-amber-400" />
        <Eye v-else class="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        class="rounded p-0.5 text-slate-500 hover:bg-red-500/20 hover:text-red-300 shrink-0"
        title="删除 BREAK"
        @click.stop="emit('remove')"
      >
        <X class="h-3.5 w-3.5" />
      </button>
    </template>

    <!-- LORA TOKEN -->
    <template v-else-if="props.token.kind === 'lora'">
      <GripVertical class="h-3.5 w-3.5 shrink-0 text-cyan-400/70 cursor-grab" />
      <Puzzle class="h-3.5 w-3.5 shrink-0 text-cyan-400" />
      <span class="font-mono text-[11px] text-cyan-400/80 shrink-0">&lt;lora:</span>
      <input
        type="text"
        :value="props.token.name"
        spellcheck="false"
        aria-label="LoRA 名称"
        class="w-28 rounded bg-[#0F172A]/80 px-1.5 py-0.5 font-mono text-xs text-cyan-100 border border-cyan-500/30 focus:border-cyan-400 focus:outline-none"
        :class="isEffectivelyMuted || !props.syntaxOptions.enableLora ? 'line-through opacity-60' : ''"
        @change="handleLoraNameChange"
        @click.stop
      />
      <div
        class="flex items-center rounded border border-cyan-500/35 bg-[#0F172A]/80 shrink-0"
        @wheel.prevent="handleWheelWeight"
      >
        <button
          type="button"
          class="px-1 py-0.5 text-slate-400 hover:text-slate-100"
          @click.stop="emit('stepWeight', -1)"
        >
          <Minus class="h-2.5 w-2.5" />
        </button>
        <span class="px-1 font-mono text-[10px] text-cyan-300 font-semibold tabular-nums">
          {{ weightDisplay }}
        </span>
        <button
          type="button"
          class="px-1 py-0.5 text-slate-400 hover:text-slate-100"
          @click.stop="emit('stepWeight', 1)"
        >
          <Plus class="h-2.5 w-2.5" />
        </button>
      </div>
      <span class="font-mono text-[11px] text-cyan-400/80 shrink-0">&gt;</span>
      <span
        v-if="!props.syntaxOptions.enableLora"
        class="rounded bg-slate-800 px-1 text-[9px] text-slate-400 shrink-0"
      >
        语法已关
      </span>
      <button
        type="button"
        class="rounded p-0.5 text-slate-400 hover:text-slate-100 shrink-0"
        :title="props.token.muted ? '取消静音 LoRA' : '静音 LoRA'"
        @click.stop="emit('toggleMute')"
      >
        <EyeOff v-if="props.token.muted" class="h-3.5 w-3.5 text-amber-400" />
        <Eye v-else class="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        class="rounded p-0.5 text-slate-500 hover:bg-red-500/20 hover:text-red-300 shrink-0"
        title="删除 LoRA 块"
        @click.stop="emit('remove')"
      >
        <X class="h-3.5 w-3.5" />
      </button>
    </template>
  </div>
</template>
