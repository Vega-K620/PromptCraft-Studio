<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import {
  X,
  ImageUp,
  FileText,
  Upload,
  AlertTriangle,
  CheckCircle2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Cpu,
  ArrowRight,
  Info,
} from 'lucide-vue-next'
import {
  classifyComfyPrompts,
  parseComfyPng,
  type ClassificationSummary,
  type ClassifiedTokenItem,
  type ComfyTextNodeCandidate,
  type PngImportParseResult,
  type ZoneId,
} from '@/core'
import { useAppStore } from '@/stores/app'
import { useCatalogStore } from '@/stores/catalog'
import { useEditorStore } from '@/stores/editor'
import { useParamsStore } from '@/stores/params'
import { useWorkspaceStore } from '@/stores/workspace'
import { getFocusableElements, trapFocusKeydown } from '@/utils/focusTrap'
import ClassifiedPreviewGrid from './ClassifiedPreviewGrid.vue'

const app = useAppStore()
const catalog = useCatalogStore()
const editor = useEditorStore()
const paramsStore = useParamsStore()
const workspace = useWorkspaceStore()

const dialogRef = ref<HTMLElement | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
let previouslyFocused: HTMLElement | null = null

// Shared import options
const importMode = ref<'replace' | 'append'>('replace')
const syncParams = ref(true)

// PNG tab state
const dragOver = ref(false)
const pngFileName = ref<string>('')
const pngPreviewUrl = ref<string | null>(null)
const pngParsing = ref(false)
const pngResult = ref<PngImportParseResult | null>(null)
const selectedPositiveNodeId = ref<string>('')
const selectedNegativeNodeId = ref<string>('')
const pngClassifiedItems = ref<ClassifiedTokenItem<ZoneId>[]>([])

// Smart Text Split tab state
const rawPositiveText = ref('')
const rawNegativeText = ref('')
const textClassifiedItems = ref<ClassifiedTokenItem<ZoneId>[]>([])

const SAMPLE_POSITIVE =
  'masterpiece, best quality, very aesthetic, newest, 1girl, solo, upper body, (ask_\\(askzy\\):1.1), rem_\\(re:zero\\), long silver hair, blue eyes, {white dress|maid outfit}, looking at viewer, light smile, golden hour, (cinematic lighting:1.15), depth of field, <lora:illustrious_detailer:0.7>'
const SAMPLE_NEGATIVE =
  'worst quality, low quality, lowres, bad anatomy, bad hands, extra digits, watermark, signature, blurry'

function revokePreviewUrl() {
  if (pngPreviewUrl.value) {
    URL.revokeObjectURL(pngPreviewUrl.value)
    pngPreviewUrl.value = null
  }
}

onBeforeUnmount(() => {
  revokePreviewUrl()
})

// Focus management & pending dropped file intake when modal opens/closes
watch(
  () => app.importModalOpen,
  async (open) => {
    if (open) {
      previouslyFocused =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null

      const pendingFile = app.consumePendingDroppedPng()
      if (pendingFile) {
        void handlePngFile(pendingFile)
      }

      await nextTick()
      if (dialogRef.value) {
        const focusables = getFocusableElements(dialogRef.value)
        if (focusables.length > 0) {
          focusables[0]!.focus()
        } else {
          dialogRef.value.focus()
        }
      }
    } else if (previouslyFocused) {
      const target = previouslyFocused
      previouslyFocused = null
      await nextTick()
      if (document.contains(target)) {
        target.focus()
      }
    }
  },
  { immediate: true },
)

// Also watch pendingDroppedPngFile while modal is already open
watch(
  () => app.pendingDroppedPngFile,
  (file) => {
    if (file && app.importModalOpen) {
      const consumed = app.consumePendingDroppedPng()
      if (consumed) {
        app.importModalTab = 'png'
        void handlePngFile(consumed)
      }
    }
  },
)

function buildSummary(
  items: readonly ClassifiedTokenItem<ZoneId>[],
): ClassificationSummary {
  let positiveCount = 0
  let negativeCount = 0
  let exactCount = 0
  let heuristicCount = 0
  let fallbackCount = 0

  for (const item of items) {
    if (item.zoneId === 'negative') negativeCount += 1
    else positiveCount += 1

    if (item.confidence === 'exact') exactCount += 1
    else if (item.confidence === 'heuristic') heuristicCount += 1
    else fallbackCount += 1
  }

  return {
    total: items.length,
    positiveCount,
    negativeCount,
    exactCount,
    heuristicCount,
    fallbackCount,
  }
}

const pngSummary = computed(() => buildSummary(pngClassifiedItems.value))
const textSummary = computed(() => buildSummary(textClassifiedItems.value))

const selectedPositiveCandidate = computed<ComfyTextNodeCandidate | null>(() => {
  if (!pngResult.value || !selectedPositiveNodeId.value) return null
  return (
    pngResult.value.textNodes.find(
      (n) => n.id === selectedPositiveNodeId.value,
    ) ?? null
  )
})

const selectedNegativeCandidate = computed<ComfyTextNodeCandidate | null>(() => {
  if (!pngResult.value || !selectedNegativeNodeId.value) return null
  return (
    pngResult.value.textNodes.find(
      (n) => n.id === selectedNegativeNodeId.value,
    ) ?? null
  )
})

const hasExtractedParams = computed(() => {
  const p = pngResult.value?.extractedParams
  return Boolean(p && Object.keys(p).length > 0)
})

function recomputePngClassification() {
  const posText = selectedPositiveCandidate.value?.text ?? ''
  const negText = selectedNegativeCandidate.value?.text ?? ''
  if (!posText.trim() && !negText.trim()) {
    pngClassifiedItems.value = []
    return
  }
  const classified = classifyComfyPrompts(
    { positiveText: posText, negativeText: negText },
    {
      curatedEntries: catalog.curatedEntries,
      danbooruIndex: catalog.danbooruIndex,
    },
    { syntaxOptions: editor.syntaxOptions },
  )
  pngClassifiedItems.value = classified.items
}

watch([selectedPositiveNodeId, selectedNegativeNodeId], () => {
  recomputePngClassification()
})

function recomputeTextClassification() {
  if (!rawPositiveText.value.trim() && !rawNegativeText.value.trim()) {
    textClassifiedItems.value = []
    return
  }
  const classified = classifyComfyPrompts(
    {
      positiveText: rawPositiveText.value,
      negativeText: rawNegativeText.value,
    },
    {
      curatedEntries: catalog.curatedEntries,
      danbooruIndex: catalog.danbooruIndex,
    },
    { syntaxOptions: editor.syntaxOptions },
  )
  textClassifiedItems.value = classified.items
}

watch([rawPositiveText, rawNegativeText], () => {
  recomputeTextClassification()
})

async function handlePngFile(file: File) {
  if (!file) return
  pngParsing.value = true
  pngFileName.value = file.name
  revokePreviewUrl()
  pngPreviewUrl.value = URL.createObjectURL(file)

  try {
    const buffer = await file.arrayBuffer()
    const parsed = parseComfyPng(buffer)
    pngResult.value = parsed

    if (parsed.ok) {
      selectedPositiveNodeId.value = parsed.suggestedPositiveNodeId ?? ''
      selectedNegativeNodeId.value = parsed.suggestedNegativeNodeId ?? ''
      syncParams.value = Object.keys(parsed.extractedParams).length > 0
      recomputePngClassification()
    } else {
      selectedPositiveNodeId.value = ''
      selectedNegativeNodeId.value = ''
      pngClassifiedItems.value = []
    }
  } catch (err) {
    pngResult.value = {
      ok: false,
      error: err instanceof Error ? err.message : '读取 PNG 文件失败',
      hasPromptMetadata: false,
      hasWorkflowMetadata: false,
      textNodes: [],
      suggestedPositiveNodeId: null,
      suggestedNegativeNodeId: null,
      extractedParams: {},
      extractedParamSources: {},
      metaInfo: { nodeCount: 0 },
      warnings: [],
    }
    pngClassifiedItems.value = []
  } finally {
    pngParsing.value = false
  }
}

function handleFileInputChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) {
    void handlePngFile(file)
  }
  input.value = ''
}

function handleDropZoneDrop(event: DragEvent) {
  dragOver.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) {
    void handlePngFile(file)
  }
}

function resetPngState() {
  revokePreviewUrl()
  pngFileName.value = ''
  pngResult.value = null
  selectedPositiveNodeId.value = ''
  selectedNegativeNodeId.value = ''
  pngClassifiedItems.value = []
}

function updateItemZone(
  targetList: 'png' | 'text',
  itemId: string,
  nextZoneId: ZoneId,
) {
  const list = targetList === 'png' ? pngClassifiedItems.value : textClassifiedItems.value
  const item = list.find((i) => i.id === itemId)
  if (!item) return
  item.zoneId = nextZoneId
  item.polarity = nextZoneId === 'negative' ? 'negative' : 'positive'
  item.confidence = 'exact'
  item.reason = '已手动调整目标分区'
}

function removeClassifiedItem(targetList: 'png' | 'text', itemId: string) {
  if (targetList === 'png') {
    pngClassifiedItems.value = pngClassifiedItems.value.filter(
      (i) => i.id !== itemId,
    )
  } else {
    textClassifiedItems.value = textClassifiedItems.value.filter(
      (i) => i.id !== itemId,
    )
  }
}

function loadSampleText() {
  rawPositiveText.value = SAMPLE_POSITIVE
  rawNegativeText.value = SAMPLE_NEGATIVE
}

function clearRawTexts() {
  rawPositiveText.value = ''
  rawNegativeText.value = ''
}

const activeItems = computed(() =>
  app.importModalTab === 'png'
    ? pngClassifiedItems.value
    : textClassifiedItems.value,
)

const canConfirmImport = computed(() => {
  if (app.importModalTab === 'png') {
    return (
      Boolean(pngResult.value?.ok) &&
      (pngClassifiedItems.value.length > 0 ||
        (syncParams.value && hasExtractedParams.value))
    )
  }
  return textClassifiedItems.value.length > 0
})

function handleConfirmImport() {
  if (!canConfirmImport.value) return

  let appliedTokens = 0
  let appliedParams = false

  if (app.importModalTab === 'png') {
    if (pngClassifiedItems.value.length > 0) {
      const res = editor.importClassifiedItems(
        pngClassifiedItems.value,
        importMode.value,
        {
          replacePositive: Boolean(selectedPositiveCandidate.value),
          replaceNegative: Boolean(selectedNegativeCandidate.value),
        },
      )
      appliedTokens = res.appliedTokens
    }

    if (syncParams.value && pngResult.value && hasExtractedParams.value) {
      paramsStore.setParams({
        ...paramsStore.params,
        ...pngResult.value.extractedParams,
      })
      appliedParams = true
    }

    void workspace.saveDraftNow()
    app.setActiveView('prompt')
    app.closeImportModal()

    const parts: string[] = []
    if (appliedTokens > 0) {
      parts.push(
        `${importMode.value === 'replace' ? '覆盖' : '合并'}导入 ${appliedTokens} 个词条`,
      )
    }
    if (appliedParams) parts.push('已同步还原生图参数')
    app.showToast(`PNG 解析导入完成：${parts.join('，')}`, 'success')
  } else {
    const res = editor.importClassifiedItems(
      textClassifiedItems.value,
      importMode.value,
      {
        replacePositive: rawPositiveText.value.trim().length > 0,
        replaceNegative: rawNegativeText.value.trim().length > 0,
      },
    )
    appliedTokens = res.appliedTokens
    void workspace.saveDraftNow()
    app.setActiveView('prompt')
    app.closeImportModal()

    app.showToast(
      `外部文本拆块完成：${importMode.value === 'replace' ? '覆盖' : '合并'}导入 ${appliedTokens} 个词条`,
      'success',
    )
  }
}

function handleDialogKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    app.closeImportModal()
    return
  }
  trapFocusKeydown(event, dialogRef.value)
}

function roleBadgeText(role: ComfyTextNodeCandidate['roleHint']): string {
  if (role === 'positive') return 'Positive'
  if (role === 'negative') return 'Negative'
  return '候选文本'
}
</script>

<template>
  <Teleport to="body">
    <Transition name="pc-modal" appear>
      <div
        v-if="app.importModalOpen"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5 backdrop-blur-xs"
        @mousedown.self="app.closeImportModal()"
      >
      <div
        ref="dialogRef"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-modal-title"
        tabindex="-1"
        class="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#131B2E] text-slate-100 shadow-2xl"
        @keydown="handleDialogKeydown"
      >
        <!-- Modal Header -->
        <div
          class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-700/70 bg-[#161F34] px-4 py-3"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <div
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-400"
            >
              <Upload class="h-4 w-4" />
            </div>
            <div class="min-w-0">
              <h2
                id="import-modal-title"
                class="text-sm font-semibold text-slate-50 truncate"
              >
                导入 ComfyUI PNG 元数据 / 外部纯文本智能拆块
              </h2>
              <p class="text-[11px] text-slate-400 truncate">
                纯浏览器本地解析 · 零后端耦合 · 自动归类至 8 大标准分区（支持导入前微调）
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <!-- Tab Switcher -->
            <div
              role="tablist"
              aria-label="导入方式切换"
              class="inline-flex rounded-lg border border-slate-700/70 bg-[#0F172A] p-0.5"
            >
              <button
                type="button"
                role="tab"
                :aria-selected="app.importModalTab === 'png'"
                class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
                :class="
                  app.importModalTab === 'png'
                    ? 'bg-[#1E293B] text-emerald-300 border border-slate-600/60'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                "
                @click="app.importModalTab = 'png'"
              >
                <ImageUp class="h-3.5 w-3.5" />
                <span>PNG 反解析导入</span>
              </button>
              <button
                type="button"
                role="tab"
                :aria-selected="app.importModalTab === 'text'"
                class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
                :class="
                  app.importModalTab === 'text'
                    ? 'bg-[#1E293B] text-emerald-300 border border-slate-600/60'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                "
                @click="app.importModalTab = 'text'"
              >
                <FileText class="h-3.5 w-3.5" />
                <span>外部文本智能拆块</span>
              </button>
            </div>

            <button
              type="button"
              class="rounded-lg border border-slate-700/70 bg-[#1E293B] p-1.5 text-slate-400 hover:border-slate-500 hover:text-slate-100"
              aria-label="关闭导入弹窗"
              title="关闭 (Esc)"
              @click="app.closeImportModal()"
            >
              <X class="h-4 w-4" />
            </button>
          </div>
        </div>

        <!-- Modal Body -->
        <div class="flex-1 min-h-0 overflow-y-auto pc-scroll p-4 space-y-4">
          <Transition name="pc-tab-swap" mode="out-in">
          <!-- ==================== TAB 1: PNG IMPORT ==================== -->
          <div v-if="app.importModalTab === 'png'" key="png" class="space-y-4">
            <input
              ref="fileInputRef"
              type="file"
              accept="image/png,.png"
              class="hidden"
              @change="handleFileInputChange"
            />

            <!-- Dropzone (compact when file already loaded) -->
            <div
              class="rounded-xl border-2 border-dashed transition-colors"
              :class="
                dragOver
                  ? 'border-emerald-400 bg-emerald-500/12'
                  : 'border-slate-700/80 bg-[#0F172A]/65 hover:border-slate-500'
              "
              @dragover.prevent="dragOver = true"
              @dragleave.prevent="dragOver = false"
              @drop.prevent="handleDropZoneDrop"
            >
              <div
                v-if="!pngResult"
                class="flex flex-col items-center justify-center px-6 py-10 text-center space-y-3"
              >
                <div
                  class="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-emerald-400"
                >
                  <ImageUp class="h-6 w-6" />
                </div>
                <div class="space-y-1">
                  <p class="text-sm font-medium text-slate-100">
                    将 ComfyUI 生成的 <code class="font-mono text-emerald-300">.png</code> 图片拖拽至此处
                  </p>
                  <p class="text-xs text-slate-400">
                    支持解析 <code class="font-mono">tEXt</code> / <code class="font-mono">iTXt</code>（含 zlib 压缩）内嵌的 <code class="font-mono">prompt</code> 与 <code class="font-mono">workflow</code> 节点图
                  </p>
                </div>
                <button
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-lg bg-[#22C55E] px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-emerald-400 transition-colors"
                  @click="fileInputRef?.click()"
                >
                  <Upload class="h-3.5 w-3.5" />
                  <span>选择本地 PNG 文件</span>
                </button>
              </div>

              <!-- Loaded File Summary Strip -->
              <div
                v-else
                class="flex flex-wrap items-center justify-between gap-3 p-3"
              >
                <div class="flex items-center gap-3 min-w-0">
                  <img
                    v-if="pngPreviewUrl"
                    :src="pngPreviewUrl"
                    :alt="pngFileName"
                    class="h-14 w-14 rounded-lg border border-slate-700 object-cover shrink-0 bg-[#0F172A]"
                  />
                  <div class="min-w-0 space-y-1">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="text-xs font-semibold text-slate-100 truncate max-w-[260px]">
                        {{ pngFileName }}
                      </span>
                      <span
                        v-if="pngResult.imageWidth && pngResult.imageHeight"
                        class="rounded bg-[#1E293B] border border-slate-700 px-1.5 py-0.5 font-mono text-[10px] text-slate-300"
                      >
                        {{ pngResult.imageWidth }}×{{ pngResult.imageHeight }}
                      </span>
                      <span
                        v-if="pngResult.hasPromptMetadata"
                        class="rounded bg-emerald-500/15 border border-emerald-500/35 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300"
                      >
                        prompt API
                      </span>
                      <span
                        v-if="pngResult.hasWorkflowMetadata"
                        class="rounded bg-sky-500/15 border border-sky-500/35 px-1.5 py-0.5 font-mono text-[10px] text-sky-300"
                      >
                        workflow UI
                      </span>
                    </div>

                    <div
                      v-if="pngResult.ok"
                      class="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 font-mono"
                    >
                      <span>节点数 {{ pngResult.metaInfo.nodeCount }}</span>
                      <span v-if="pngResult.metaInfo.checkpoint" class="truncate max-w-[260px]">
                        · 模型 {{ pngResult.metaInfo.checkpoint }}
                      </span>
                      <span v-if="pngResult.metaInfo.seed !== undefined">
                        · Seed {{ pngResult.metaInfo.seed }}
                      </span>
                    </div>
                  </div>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    class="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#1E293B] px-2.5 py-1.5 text-xs text-slate-200 hover:border-emerald-400/60 hover:text-emerald-300"
                    @click="fileInputRef?.click()"
                  >
                    <Upload class="h-3.5 w-3.5" />
                    <span>更换 PNG</span>
                  </button>
                  <button
                    type="button"
                    class="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#1E293B] px-2 py-1.5 text-xs text-slate-400 hover:border-red-500/50 hover:text-red-300"
                    aria-label="清除当前 PNG"
                    @click="resetPngState"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <!-- Parse Error -->
            <div
              v-if="pngResult && !pngResult.ok"
              class="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-200"
            >
              <AlertTriangle class="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
              <div class="space-y-1">
                <p class="font-semibold">无法提取 ComfyUI 元数据</p>
                <p class="text-red-200/85">{{ pngResult.error }}</p>
              </div>
            </div>

            <!-- Parse Warnings (factual only) -->
            <div
              v-if="pngResult?.ok && pngResult.warnings.length > 0"
              class="flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200"
            >
              <Info class="h-3.5 w-3.5 shrink-0 text-amber-400 mt-0.5" />
              <ul class="space-y-0.5">
                <li v-for="(w, idx) in pngResult.warnings" :key="idx">{{ w }}</li>
              </ul>
            </div>

            <!-- Parsed Details -->
            <template v-if="pngResult?.ok">
              <!-- Multi-Node Text Selector + Extracted Params Grid -->
              <div class="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                <!-- Left (7 cols): Text Node Selection -->
                <section
                  class="lg:col-span-7 rounded-xl border border-slate-700/60 bg-[#1B2336] p-3.5 space-y-3"
                >
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5">
                      <Cpu class="h-4 w-4 text-emerald-400" />
                      <h3 class="text-xs font-semibold text-slate-100">
                        检测到的文本节点（共 {{ pngResult.textNodes.length }} 个）
                      </h3>
                    </div>
                    <span class="text-[11px] text-slate-400">
                      多节点工作流可自由指定正/负面来源
                    </span>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label class="block space-y-1">
                      <span class="text-[11px] font-medium text-emerald-300">
                        正面提示词节点 (Positive)
                      </span>
                      <select
                        v-model="selectedPositiveNodeId"
                        class="w-full rounded-lg border border-slate-600/80 bg-[#0F172A] px-2.5 py-1.5 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
                      >
                        <option value="">（不导入正面提示词）</option>
                        <option
                          v-for="node in pngResult.textNodes"
                          :key="`pos-${node.id}`"
                          :value="node.id"
                        >
                          #{{ node.nodeId }} {{ node.title }} [{{ roleBadgeText(node.roleHint) }}]
                        </option>
                      </select>
                    </label>

                    <label class="block space-y-1">
                      <span class="text-[11px] font-medium text-red-300">
                        负面提示词节点 (Negative)
                      </span>
                      <select
                        v-model="selectedNegativeNodeId"
                        class="w-full rounded-lg border border-slate-600/80 bg-[#0F172A] px-2.5 py-1.5 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
                      >
                        <option value="">（不导入负面提示词）</option>
                        <option
                          v-for="node in pngResult.textNodes"
                          :key="`neg-${node.id}`"
                          :value="node.id"
                        >
                          #{{ node.nodeId }} {{ node.title }} [{{ roleBadgeText(node.roleHint) }}]
                        </option>
                      </select>
                    </label>
                  </div>

                  <!-- Candidate Cards for quick visual inspection -->
                  <div
                    v-if="pngResult.textNodes.length > 0"
                    class="max-h-40 overflow-y-auto pc-scroll space-y-1.5 pr-0.5"
                  >
                    <div
                      v-for="node in pngResult.textNodes"
                      :key="node.id"
                      class="rounded-lg border px-2.5 py-2 text-[11px] transition-colors"
                      :class="
                        selectedPositiveNodeId === node.id
                          ? 'border-emerald-500/50 bg-emerald-500/10'
                          : selectedNegativeNodeId === node.id
                            ? 'border-red-500/50 bg-red-500/10'
                            : 'border-slate-700/60 bg-[#0F172A]/70'
                      "
                    >
                      <div class="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span class="font-mono font-semibold text-slate-200">
                            #{{ node.nodeId }}
                          </span>
                          <span class="text-slate-100 font-medium truncate">
                            {{ node.title }}
                          </span>
                          <span class="font-mono text-[10px] text-slate-400">
                            {{ node.classType }}
                          </span>
                          <span
                            v-if="node.connectedSamplers.length > 0"
                            class="rounded bg-slate-800 px-1.5 py-0.2 font-mono text-[10px] text-sky-300"
                          >
                            {{ node.connectedSamplers[0] }}
                          </span>
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            class="rounded px-1.5 py-0.5 text-[10px] font-medium border transition-colors"
                            :class="
                              selectedPositiveNodeId === node.id
                                ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                                : 'border-slate-700 bg-[#1E293B] text-slate-300 hover:border-emerald-400/60'
                            "
                            @click="selectedPositiveNodeId = node.id"
                          >
                            设为正面
                          </button>
                          <button
                            type="button"
                            class="rounded px-1.5 py-0.5 text-[10px] font-medium border transition-colors"
                            :class="
                              selectedNegativeNodeId === node.id
                                ? 'border-red-400 bg-red-500/25 text-red-200'
                                : 'border-slate-700 bg-[#1E293B] text-slate-300 hover:border-red-400/60'
                            "
                            @click="selectedNegativeNodeId = node.id"
                          >
                            设为负面
                          </button>
                        </div>
                      </div>
                      <p class="font-mono text-[11px] text-slate-300 line-clamp-2 break-all">
                        {{ node.text }}
                      </p>
                    </div>
                  </div>
                </section>

                <!-- Right (5 cols): Extracted ComfyGenParams Preview -->
                <section
                  class="lg:col-span-5 rounded-xl border border-slate-700/60 bg-[#1B2336] p-3.5 flex flex-col justify-between gap-3"
                >
                  <div class="space-y-2.5">
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex items-center gap-1.5">
                        <SlidersHorizontal class="h-4 w-4 text-sky-400" />
                        <h3 class="text-xs font-semibold text-slate-100">
                          提取到的生图参数
                        </h3>
                      </div>
                      <span
                        v-if="pngResult.metaInfo.samplerNodeTitle"
                        class="font-mono text-[10px] text-slate-400 truncate max-w-[140px]"
                      >
                        {{ pngResult.metaInfo.samplerNodeTitle }}
                      </span>
                    </div>

                    <div
                      v-if="hasExtractedParams"
                      class="grid grid-cols-2 gap-2 font-mono text-[11px]"
                    >
                      <div
                        v-if="pngResult.extractedParams.width && pngResult.extractedParams.height"
                        class="rounded-lg border border-slate-700/70 bg-[#0F172A]/85 px-2.5 py-1.5"
                      >
                        <div class="text-[10px] text-slate-400">分辨率</div>
                        <div class="text-emerald-300 font-semibold">
                          {{ pngResult.extractedParams.width }}×{{ pngResult.extractedParams.height }}
                        </div>
                      </div>
                      <div
                        v-if="pngResult.extractedParams.steps !== undefined"
                        class="rounded-lg border border-slate-700/70 bg-[#0F172A]/85 px-2.5 py-1.5"
                      >
                        <div class="text-[10px] text-slate-400">Steps</div>
                        <div class="text-slate-100 font-semibold">
                          {{ pngResult.extractedParams.steps }}
                        </div>
                      </div>
                      <div
                        v-if="pngResult.extractedParams.cfg !== undefined"
                        class="rounded-lg border border-slate-700/70 bg-[#0F172A]/85 px-2.5 py-1.5"
                      >
                        <div class="text-[10px] text-slate-400">CFG</div>
                        <div class="text-slate-100 font-semibold">
                          {{ pngResult.extractedParams.cfg.toFixed(1) }}
                        </div>
                      </div>
                      <div
                        v-if="pngResult.extractedParams.denoise !== undefined"
                        class="rounded-lg border border-slate-700/70 bg-[#0F172A]/85 px-2.5 py-1.5"
                      >
                        <div class="text-[10px] text-slate-400">Denoise</div>
                        <div class="text-slate-100 font-semibold">
                          {{ pngResult.extractedParams.denoise.toFixed(2) }}
                        </div>
                      </div>
                      <div
                        v-if="pngResult.extractedParams.sampler"
                        class="rounded-lg border border-slate-700/70 bg-[#0F172A]/85 px-2.5 py-1.5"
                      >
                        <div class="text-[10px] text-slate-400">Sampler</div>
                        <div class="text-sky-300 font-semibold truncate">
                          {{ pngResult.extractedParams.sampler }}
                        </div>
                      </div>
                      <div
                        v-if="pngResult.extractedParams.scheduler"
                        class="rounded-lg border border-slate-700/70 bg-[#0F172A]/85 px-2.5 py-1.5"
                      >
                        <div class="text-[10px] text-slate-400">Scheduler</div>
                        <div class="text-sky-300 font-semibold truncate">
                          {{ pngResult.extractedParams.scheduler }}
                        </div>
                      </div>
                    </div>

                    <div
                      v-else
                      class="rounded-lg border border-dashed border-slate-700/70 bg-[#0F172A]/50 p-3 text-xs text-slate-400"
                    >
                      未从该 PNG 节点图中提取到生图采样参数。
                    </div>
                  </div>

                  <label
                    v-if="hasExtractedParams"
                    class="flex items-center gap-2 rounded-lg border border-slate-700/70 bg-[#0F172A]/80 px-2.5 py-2 text-xs text-slate-200 cursor-pointer select-none"
                  >
                    <input
                      v-model="syncParams"
                      type="checkbox"
                      class="h-3.5 w-3.5 rounded accent-emerald-500"
                    />
                    <span>导入时同步覆盖「生图参数」面板数值</span>
                  </label>
                </section>
              </div>

              <!-- 8-Zone Classification Preview -->
              <section class="space-y-2">
                <div class="flex items-center justify-between">
                  <h3 class="text-xs font-semibold text-slate-200">
                    8 大标准分区智能归类预览（导入前可逐词微调分区）
                  </h3>
                </div>
                <ClassifiedPreviewGrid
                  :items="pngClassifiedItems"
                  :summary="pngSummary"
                  @change-zone="(id, zone) => updateItemZone('png', id, zone)"
                  @remove-item="(id) => removeClassifiedItem('png', id)"
                />
              </section>
            </template>
          </div>

          <!-- ==================== TAB 2: SMART TEXT SPLIT ==================== -->
          <div v-else key="text" class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs text-slate-300">
                粘贴任意外部 ComfyUI 提示词，自动解析权重 <code class="font-mono text-emerald-300">(tag:1.15)</code>、转义括号 <code class="font-mono text-emerald-300">\( \)</code>、动态 <code class="font-mono text-emerald-300">{a|b}</code>、<code class="font-mono text-emerald-300">BREAK</code> 与 <code class="font-mono text-emerald-300">&lt;lora:...&gt;</code>，并按词库拆块归类。
              </p>
              <div class="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                  @click="loadSampleText"
                >
                  <Sparkles class="h-3.5 w-3.5" />
                  <span>填入示例文本</span>
                </button>
                <button
                  v-if="rawPositiveText || rawNegativeText"
                  type="button"
                  class="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#1E293B] px-2 py-1 text-xs text-slate-300 hover:border-red-500/50 hover:text-red-300"
                  @click="clearRawTexts"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                  <span>清空</span>
                </button>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label class="block space-y-1.5">
                <span class="flex items-center justify-between text-xs font-medium text-emerald-300">
                  <span>Positive 正面提示词</span>
                  <span class="font-mono text-[10px] text-slate-400">
                    {{ textSummary.positiveCount }} 词条
                  </span>
                </span>
                <textarea
                  v-model="rawPositiveText"
                  rows="5"
                  spellcheck="false"
                  placeholder="粘贴 ComfyUI 正面提示词，例如：masterpiece, best quality, 1girl, rem_\(re:zero\), (cinematic lighting:1.15), {sunset|night}..."
                  class="w-full rounded-xl border border-slate-600/75 bg-[#0F172A] p-3 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none resize-y"
                />
              </label>

              <label class="block space-y-1.5">
                <span class="flex items-center justify-between text-xs font-medium text-red-300">
                  <span>Negative 负面提示词（可选）</span>
                  <span class="font-mono text-[10px] text-slate-400">
                    {{ textSummary.negativeCount }} 词条
                  </span>
                </span>
                <textarea
                  v-model="rawNegativeText"
                  rows="5"
                  spellcheck="false"
                  placeholder="粘贴 ComfyUI 负面提示词（留空则覆盖导入时保留工作台现有负面词）..."
                  class="w-full rounded-xl border border-slate-600/75 bg-[#0F172A] p-3 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-red-400/70 focus:outline-none resize-y"
                />
              </label>
            </div>

            <section class="space-y-2">
              <h3 class="text-xs font-semibold text-slate-200">
                实时 8 大分区拆块预览（导入前可逐词调整目标分区）
              </h3>
              <ClassifiedPreviewGrid
                :items="textClassifiedItems"
                :summary="textSummary"
                @change-zone="(id, zone) => updateItemZone('text', id, zone)"
                @remove-item="(id) => removeClassifiedItem('text', id)"
              />
            </section>
          </div>
          </Transition>
        </div>

        <!-- Modal Footer -->
        <div
          class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-700/70 bg-[#161F34] px-4 py-3"
        >
          <!-- Replace vs Append Toggle -->
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-xs text-slate-400">导入模式：</span>
            <div
              class="inline-flex rounded-lg border border-slate-700/70 bg-[#0F172A] p-0.5 text-xs"
            >
              <button
                type="button"
                class="rounded-md px-2.5 py-1 font-medium transition-colors"
                :class="
                  importMode === 'replace'
                    ? 'bg-[#1E293B] text-slate-100 border border-slate-600/60'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                "
                @click="importMode = 'replace'"
              >
                覆盖导入
              </button>
              <button
                type="button"
                class="rounded-md px-2.5 py-1 font-medium transition-colors"
                :class="
                  importMode === 'append'
                    ? 'bg-[#1E293B] text-slate-100 border border-slate-600/60'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                "
                @click="importMode = 'append'"
              >
                追加合并（自动去重）
              </button>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <button
              type="button"
              class="rounded-lg border border-slate-700 bg-[#1E293B] px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-slate-100"
              @click="app.closeImportModal()"
            >
              取消
            </button>
            <button
              type="button"
              :disabled="!canConfirmImport"
              class="inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors"
              :class="
                canConfirmImport
                  ? 'bg-[#22C55E] text-[#0F172A] hover:bg-emerald-400'
                  : 'bg-slate-700/60 text-slate-500'
              "
              @click="handleConfirmImport"
            >
              <CheckCircle2 class="h-3.5 w-3.5" />
              <span>
                {{
                  app.importModalTab === 'png'
                    ? `确认导入 (${activeItems.length} 词条)`
                    : `一键拆块导入 (${activeItems.length} 词条)`
                }}
              </span>
              <ArrowRight class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
      </div>
    </Transition>
  </Teleport>
</template>
