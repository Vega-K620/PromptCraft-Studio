<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Filter,
  GitCompareArrows,
  RotateCcw,
  SlidersHorizontal,
  Terminal,
  VolumeX,
} from 'lucide-vue-next'
import { formatWeight, type ZoneId } from '@/core'
import { useWorkspaceStore } from '@/stores/workspace'
import { useEditorStore } from '@/stores/editor'
import { getZoneAccent } from '@/utils/zoneTheme'
import CollapseTransition from '@/components/common/CollapseTransition.vue'

const emit = defineEmits<{
  notify: [payload: { tone: 'success' | 'error' | 'info'; message: string }]
}>()

const workspace = useWorkspaceStore()
const editor = useEditorStore()

const onlyChanges = ref(true)
const showCompiledPreview = ref(false)

const report = computed(() => workspace.activeDiffReport)

const zoneAccentMap = computed(() => {
  const map = new Map<ZoneId, string>()
  for (const z of editor.profile.zones) {
    map.set(z.id, z.accentToken)
  }
  return map
})

const visibleZoneDiffs = computed(() => {
  if (!report.value) return []
  if (!onlyChanges.value) return report.value.zoneDiffs
  return report.value.zoneDiffs.filter((z) => z.hasChanges)
})

const visibleParamDiffs = computed(() => {
  if (!report.value) return []
  if (!onlyChanges.value) return report.value.paramDiffs
  return report.value.paramDiffs.filter((p) => p.changed)
})

const visibleSyntaxDiffs = computed(() => {
  if (!report.value) return []
  if (!onlyChanges.value) return report.value.syntaxDiffs
  return report.value.syntaxDiffs.filter((s) => s.changed)
})

function formatValue(val: unknown): string {
  if (val === undefined || val === null || val === '') return '—'
  if (typeof val === 'boolean') return val ? '开启' : '关闭'
  if (Array.isArray(val)) return val.length > 0 ? val.join(', ') : '默认'
  return String(val)
}

function formatSignedDelta(delta: number): string {
  return delta > 0 ? `+${delta}` : String(delta)
}

function handleRollback(targetId: string, label: string) {
  const ok = workspace.rollbackToSnapshot(targetId)
  if (ok) {
    emit('notify', {
      tone: 'success',
      message: `已回滚至「${label}」（提示词与生图参数已同步还原）`,
    })
  }
}
</script>

<template>
  <main
    class="flex flex-1 flex-col min-h-0 bg-[#0F172A] overflow-hidden"
    aria-label="快照 A/B 差异对比视图"
  >
    <!-- Top A/B Selector Bar -->
    <div
      class="shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-700/60 bg-[#11192C] px-4 py-2.5"
    >
      <div class="flex flex-wrap items-center gap-2 min-w-0">
        <GitCompareArrows class="h-4 w-4 text-emerald-400 shrink-0" />

        <div class="flex items-center gap-1.5">
          <label
            for="diff-select-a"
            class="rounded bg-sky-500/20 border border-sky-400/50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300 shrink-0"
          >
            基准 A
          </label>
          <select
            id="diff-select-a"
            :value="workspace.selectedDiffAId ?? ''"
            :disabled="workspace.snapshots.length === 0"
            class="max-w-44 rounded-md border border-slate-600/80 bg-[#1B2336] px-2 py-1 text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
            @change="workspace.setDiffA(($event.target as HTMLSelectElement).value)"
          >
            <option v-if="workspace.snapshots.length === 0" value="">
              暂无快照
            </option>
            <option
              v-for="snap in workspace.snapshots"
              :key="snap.id"
              :value="snap.id"
            >
              {{ snap.name }}
            </option>
          </select>
        </div>

        <button
          type="button"
          :disabled="workspace.snapshots.length < 2"
          class="rounded-md border border-slate-700 bg-[#1E293B] p-1 text-slate-300 hover:border-emerald-400/60 hover:text-emerald-300 disabled:opacity-35"
          title="互换 A / B 基准方向"
          @click="workspace.swapDiffPair()"
        >
          <ArrowLeftRight class="h-3.5 w-3.5" />
        </button>

        <div class="flex items-center gap-1.5">
          <label
            for="diff-select-b"
            class="rounded bg-emerald-500/20 border border-emerald-400/50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 shrink-0"
          >
            对比 B
          </label>
          <select
            id="diff-select-b"
            :value="workspace.selectedDiffBId ?? ''"
            :disabled="workspace.snapshots.length === 0"
            class="max-w-44 rounded-md border border-slate-600/80 bg-[#1B2336] px-2 py-1 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
            @change="workspace.setDiffB(($event.target as HTMLSelectElement).value)"
          >
            <option v-if="workspace.snapshots.length === 0" value="">
              暂无快照
            </option>
            <option
              v-for="snap in workspace.snapshots"
              :key="snap.id"
              :value="snap.id"
            >
              {{ snap.name }}
            </option>
          </select>
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <button
          type="button"
          class="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors"
          :class="
            onlyChanges
              ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
              : 'border-slate-700 bg-[#1B2336] text-slate-400 hover:text-slate-200'
          "
          @click="onlyChanges = !onlyChanges"
        >
          <Filter class="h-3 w-3 shrink-0" />
          <span>{{ onlyChanges ? '仅看差异项' : '显示全部项' }}</span>
        </button>

        <button
          v-if="workspace.snapshotA"
          type="button"
          class="hidden sm:inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/10 px-2 py-1 text-[11px] font-medium text-sky-300 hover:bg-sky-500/20"
          @click="handleRollback(workspace.snapshotA.id, workspace.snapshotA.name)"
        >
          <RotateCcw class="h-3 w-3" />
          <span>回滚 A</span>
        </button>

        <button
          v-if="workspace.snapshotB && workspace.snapshotB.id !== workspace.snapshotA?.id"
          type="button"
          class="hidden sm:inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/20"
          @click="handleRollback(workspace.snapshotB.id, workspace.snapshotB.name)"
        >
          <RotateCcw class="h-3 w-3" />
          <span>回滚 B</span>
        </button>
      </div>
    </div>

    <!-- Scrollable Diff Body -->
    <div class="flex-1 overflow-y-auto pc-scroll p-4 space-y-4">
      <!-- Empty State -->
      <div
        v-if="!report"
        class="rounded-xl border border-dashed border-slate-700/70 bg-[#1B2336]/50 p-8 text-center space-y-2"
      >
        <GitCompareArrows class="h-8 w-8 text-slate-500 mx-auto" />
        <h3 class="text-sm font-semibold text-slate-200">
          捕获至少两版快照即可进行 A/B 差异对比
        </h3>
        <p class="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
          在左侧栏记录当前提示词与 ComfyUI 参数，调整词条权重、静音测试或切换采样参数后再打一版快照，此处将客观高亮展示 8 大分区词条增删、权重差值、语序变动与全部参数差异。
        </p>
      </div>

      <template v-else>
        <!-- Summary KPI Strip -->
        <section class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5">
          <div class="rounded-lg border border-slate-700/60 bg-[#1B2336] px-3 py-2">
            <div class="text-[10px] text-slate-400">总变更数</div>
            <div class="mt-0.5 font-mono text-base font-semibold text-slate-100 tabular-nums">
              {{ report.summary.totalChanges }}
            </div>
          </div>
          <div class="rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-3 py-2">
            <div class="text-[10px] text-emerald-300/80">新增词块</div>
            <div class="mt-0.5 font-mono text-base font-semibold text-emerald-300 tabular-nums">
              +{{ report.summary.addedTokens }}
            </div>
          </div>
          <div class="rounded-lg border border-red-500/30 bg-red-950/20 px-3 py-2">
            <div class="text-[10px] text-red-300/80">移除词块</div>
            <div class="mt-0.5 font-mono text-base font-semibold text-red-300 tabular-nums">
              -{{ report.summary.removedTokens }}
            </div>
          </div>
          <div class="rounded-lg border border-amber-500/30 bg-amber-950/20 px-3 py-2">
            <div class="text-[10px] text-amber-300/80">权重 / 状态变动</div>
            <div class="mt-0.5 font-mono text-base font-semibold text-amber-300 tabular-nums">
              ~{{ report.summary.modifiedTokens }}
            </div>
          </div>
          <div class="rounded-lg border border-sky-500/30 bg-sky-950/20 px-3 py-2">
            <div class="text-[10px] text-sky-300/80">生图参数差异</div>
            <div class="mt-0.5 font-mono text-base font-semibold text-sky-300 tabular-nums">
              {{ report.summary.paramChanges }}
            </div>
          </div>
          <div class="rounded-lg border border-violet-500/30 bg-violet-950/20 px-3 py-2">
            <div class="text-[10px] text-violet-300/80">语序 / 语法变动</div>
            <div class="mt-0.5 font-mono text-base font-semibold text-violet-300 tabular-nums">
              {{
                (report.summary.zoneOrderChanged ? 1 : 0) +
                report.summary.zoneMuteChanges +
                report.summary.syntaxChanges
              }}
            </div>
          </div>
        </section>

        <!-- Identical Banner -->
        <div
          v-if="report.summary.isIdentical"
          class="flex items-center gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200"
        >
          <CheckCircle2 class="h-4 w-4 text-emerald-400 shrink-0" />
          <span>
            「{{ report.snapshotAName }}」与「{{ report.snapshotBName }}」在 8 大分区词条、权重、静音状态、语序、语法选项及生图参数上完全一致。
          </span>
        </div>

        <!-- Zone Ordering Diff -->
        <section
          v-if="report.zoneOrderDiff.changed"
          class="rounded-xl border border-violet-500/40 bg-[#1B2336] p-3.5 space-y-2"
        >
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-xs font-semibold text-violet-200">
              分区输出语序变化
            </h3>
            <span class="font-mono text-[10px] text-violet-300">
              {{ report.zoneOrderDiff.movedZones.length }} 个分区位次变动
            </span>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <span
              v-for="mv in report.zoneOrderDiff.movedZones"
              :key="mv.zoneId"
              class="inline-flex items-center gap-1 rounded-md border border-violet-500/35 bg-violet-950/35 px-2 py-0.5 text-[11px] text-violet-200"
            >
              <span>{{ mv.zoneLabel }}</span>
              <span class="font-mono text-[10px] text-violet-300">
                #{{ mv.indexA + 1 }} → #{{ mv.indexB + 1 }}
              </span>
            </span>
          </div>
        </section>

        <!-- Per-Zone Token & Weight Diffs -->
        <section class="space-y-2.5">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-semibold text-slate-200">
              8 大分区词条 / 权重 / 静音差异
            </h3>
            <span class="font-mono text-[10px] text-slate-500">
              显示 {{ visibleZoneDiffs.length }} / {{ report.zoneDiffs.length }} 个分区
            </span>
          </div>

          <div
            v-if="visibleZoneDiffs.length === 0"
            class="rounded-lg border border-slate-700/50 bg-[#1B2336]/60 px-3.5 py-2.5 text-xs text-slate-400"
          >
            8 大分区词条与权重均无差异。
          </div>

          <div
            v-for="zDiff in visibleZoneDiffs"
            :key="zDiff.zoneId"
            class="rounded-xl border bg-[#1B2336] overflow-hidden"
            :class="zDiff.hasChanges ? 'border-slate-600/80' : 'border-slate-800/80 opacity-75'"
          >
            <div
              class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/50 bg-[#171F31] px-3 py-2"
            >
              <div class="flex items-center gap-2 min-w-0">
                <span
                  class="h-2 w-2 rounded-full shrink-0"
                  :class="getZoneAccent(zoneAccentMap.get(zDiff.zoneId)).dot"
                />
                <span class="text-xs font-semibold text-slate-100">
                  {{ zDiff.zoneLabel }}
                </span>
                <span
                  v-if="zDiff.trackMutedChanged"
                  class="inline-flex items-center gap-1 rounded border border-amber-500/45 bg-amber-500/15 px-1.5 py-0.2 text-[10px] font-medium text-amber-300"
                >
                  <VolumeX class="h-3 w-3" />
                  <span>
                    整组状态：{{ zDiff.trackMutedA ? '静音' : '激活' }} →
                    {{ zDiff.trackMutedB ? '静音' : '激活' }}
                  </span>
                </span>
              </div>

              <div class="flex items-center gap-1.5 font-mono text-[10px]">
                <span
                  v-if="zDiff.addedCount > 0"
                  class="rounded bg-emerald-500/15 border border-emerald-500/35 px-1.5 py-0.2 text-emerald-300"
                >
                  +{{ zDiff.addedCount }}
                </span>
                <span
                  v-if="zDiff.removedCount > 0"
                  class="rounded bg-red-500/15 border border-red-500/35 px-1.5 py-0.2 text-red-300"
                >
                  -{{ zDiff.removedCount }}
                </span>
                <span
                  v-if="zDiff.modifiedCount > 0"
                  class="rounded bg-amber-500/15 border border-amber-500/35 px-1.5 py-0.2 text-amber-300"
                >
                  ~{{ zDiff.modifiedCount }}
                </span>
                <span
                  v-if="!zDiff.hasChanges"
                  class="text-slate-500"
                >
                  无变更 ({{ zDiff.unchangedCount }})
                </span>
              </div>
            </div>

            <div class="p-2.5 space-y-1.5">
              <div
                v-for="tok in onlyChanges
                  ? zDiff.tokens.filter((t) => t.status !== 'unchanged')
                  : zDiff.tokens"
                :key="tok.key"
                class="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
                :class="
                  tok.status === 'added'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                    : tok.status === 'removed'
                      ? 'border-red-500/40 bg-red-500/10 text-red-100'
                      : tok.status === 'modified'
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-100'
                        : 'border-slate-700/50 bg-[#0F172A]/45 text-slate-400'
                "
              >
                <div class="flex items-center gap-2 min-w-0">
                  <span
                    class="inline-flex h-4 w-4 items-center justify-center rounded font-mono text-[11px] font-bold shrink-0"
                    :class="
                      tok.status === 'added'
                        ? 'bg-emerald-500/25 text-emerald-300'
                        : tok.status === 'removed'
                          ? 'bg-red-500/25 text-red-300'
                          : tok.status === 'modified'
                            ? 'bg-amber-500/25 text-amber-300'
                            : 'bg-slate-800 text-slate-500'
                    "
                  >
                    {{
                      tok.status === 'added'
                        ? '+'
                        : tok.status === 'removed'
                          ? '-'
                          : tok.status === 'modified'
                            ? '~'
                            : '='
                    }}
                  </span>

                  <span
                    class="font-mono text-xs break-all"
                    :class="tok.status === 'removed' ? 'line-through opacity-85' : ''"
                  >
                    {{ tok.label }}
                  </span>

                  <span v-if="tok.zh" class="text-[11px] text-slate-400 shrink-0">
                    {{ tok.zh }}
                  </span>
                </div>

                <!-- Diff Badges (Weight / Mute / Order / Details) -->
                <div class="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                  <span
                    v-if="tok.status === 'added' && tok.weightB !== undefined && tok.weightB !== 1"
                    class="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-300"
                  >
                    权重 {{ formatWeight(tok.weightB) }}
                  </span>
                  <span
                    v-if="tok.status === 'added' && tok.mutedB"
                    class="rounded bg-slate-800 px-1.5 py-0.5 text-amber-300"
                  >
                    已静音
                  </span>
                  <span
                    v-if="tok.status === 'removed' && tok.weightA !== undefined && tok.weightA !== 1"
                    class="rounded bg-red-500/20 px-1.5 py-0.5 text-red-300"
                  >
                    原权重 {{ formatWeight(tok.weightA) }}
                  </span>
                  <span
                    v-if="tok.weightChanged && tok.weightA !== undefined && tok.weightB !== undefined"
                    class="inline-flex items-center gap-1 rounded bg-amber-500/20 border border-amber-500/35 px-1.5 py-0.5 text-amber-200"
                  >
                    <span>权重 {{ formatWeight(tok.weightA) }}</span>
                    <ArrowRight class="h-2.5 w-2.5" />
                    <span>{{ formatWeight(tok.weightB) }}</span>
                    <span v-if="tok.weightDelta !== undefined" class="text-amber-300">
                      ({{ formatSignedDelta(tok.weightDelta) }})
                    </span>
                  </span>
                  <span
                    v-if="tok.mutedChanged"
                    class="rounded bg-violet-500/20 border border-violet-500/35 px-1.5 py-0.5 text-violet-200"
                  >
                    {{ tok.mutedA ? '静音' : '激活' }} → {{ tok.mutedB ? '静音' : '激活' }}
                  </span>
                  <span
                    v-if="tok.orderChanged && tok.indexA !== undefined && tok.indexB !== undefined"
                    class="rounded bg-sky-500/20 border border-sky-500/35 px-1.5 py-0.5 text-sky-200"
                  >
                    位置 #{{ tok.indexA + 1 }} → #{{ tok.indexB + 1 }}
                  </span>
                  <span
                    v-for="(detail, dIdx) in tok.detailChanges"
                    :key="dIdx"
                    class="rounded bg-slate-800 border border-slate-600/60 px-1.5 py-0.5 text-slate-200"
                  >
                    {{ detail }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- ComfyGenParams Diff Table -->
        <section class="rounded-xl border border-slate-700/60 bg-[#1B2336] overflow-hidden">
          <div
            class="flex items-center justify-between gap-2 border-b border-slate-700/50 bg-[#171F31] px-3.5 py-2"
          >
            <div class="flex items-center gap-2">
              <SlidersHorizontal class="h-3.5 w-3.5 text-sky-400" />
              <h3 class="text-xs font-semibold text-slate-100">
                ComfyUI 生图参数差异（ComfyGenParams）
              </h3>
            </div>
            <span class="font-mono text-[10px] text-slate-400">
              {{ report.summary.paramChanges }} 项变动
            </span>
          </div>

          <div
            v-if="visibleParamDiffs.length === 0"
            class="px-3.5 py-3 text-xs text-slate-400"
          >
            两版快照的 ComfyUI 生图参数完全一致。
          </div>

          <div v-else class="overflow-x-auto">
            <table class="w-full text-left text-xs border-collapse">
              <thead>
                <tr class="border-b border-slate-700/50 bg-[#0F172A]/60 text-[11px] text-slate-400">
                  <th class="px-3.5 py-2 font-medium">参数项</th>
                  <th class="px-3.5 py-2 font-medium text-sky-300">基准 A</th>
                  <th class="px-3.5 py-2 font-medium text-emerald-300">对比 B</th>
                  <th class="px-3.5 py-2 font-medium text-right">差值</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/80 font-mono">
                <tr
                  v-for="p in visibleParamDiffs"
                  :key="p.key"
                  :class="p.changed ? 'bg-sky-500/8' : 'opacity-65'"
                >
                  <td class="px-3.5 py-2 font-sans text-slate-200">
                    {{ p.label }}
                  </td>
                  <td
                    class="px-3.5 py-2"
                    :class="p.changed ? 'text-sky-200' : 'text-slate-400'"
                  >
                    {{ formatValue(p.valueA) }}
                  </td>
                  <td
                    class="px-3.5 py-2"
                    :class="p.changed ? 'text-emerald-300 font-semibold' : 'text-slate-400'"
                  >
                    {{ formatValue(p.valueB) }}
                  </td>
                  <td class="px-3.5 py-2 text-right">
                    <span
                      v-if="p.changed && p.numericDelta !== undefined"
                      class="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                      :class="
                        p.numericDelta > 0
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-amber-500/15 text-amber-300'
                      "
                    >
                      {{ formatSignedDelta(p.numericDelta) }}
                    </span>
                    <span
                      v-else-if="p.changed"
                      class="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-300"
                    >
                      已修改
                    </span>
                    <span v-else class="text-slate-600">—</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- SyntaxOptions Diff -->
        <section
          v-if="visibleSyntaxDiffs.length > 0"
          class="rounded-xl border border-slate-700/60 bg-[#1B2336] overflow-hidden"
        >
          <div
            class="flex items-center justify-between gap-2 border-b border-slate-700/50 bg-[#171F31] px-3.5 py-2"
          >
            <h3 class="text-xs font-semibold text-slate-100">
              输出语法选项差异（SyntaxOptions）
            </h3>
            <span class="font-mono text-[10px] text-slate-400">
              {{ report.summary.syntaxChanges }} 项变动
            </span>
          </div>
          <div class="divide-y divide-slate-800/80 text-xs">
            <div
              v-for="s in visibleSyntaxDiffs"
              :key="s.key"
              class="flex items-center justify-between gap-3 px-3.5 py-2"
              :class="s.changed ? 'bg-cyan-500/8' : 'opacity-65'"
            >
              <span class="text-slate-200">{{ s.label }}</span>
              <div class="flex items-center gap-2 font-mono text-[11px]">
                <span class="text-sky-300">{{ formatValue(s.valueA) }}</span>
                <ArrowRight class="h-3 w-3 text-slate-500" />
                <span class="text-emerald-300 font-semibold">{{ formatValue(s.valueB) }}</span>
              </div>
            </div>
          </div>
        </section>

        <!-- Collapsible Compiled String Comparison -->
        <section class="rounded-xl border border-slate-700/60 bg-[#1B2336] overflow-hidden">
          <button
            type="button"
            class="w-full flex items-center justify-between gap-2 bg-[#171F31] px-3.5 py-2 text-left hover:bg-[#1C263B] transition-colors"
            @click="showCompiledPreview = !showCompiledPreview"
          >
            <div class="flex items-center gap-2">
              <Terminal class="h-3.5 w-3.5 text-emerald-400" />
              <span class="text-xs font-semibold text-slate-100">
                编译后 ComfyUI 文本对照预览
              </span>
              <span
                v-if="report.compiled.positiveChanged || report.compiled.negativeChanged"
                class="rounded bg-amber-500/15 border border-amber-500/35 px-1.5 py-0.2 text-[10px] text-amber-300"
              >
                输出文本已变化
              </span>
            </div>
            <ChevronRight
              class="h-4 w-4 text-slate-400 transition-transform duration-200 ease-out"
              :class="{ 'rotate-90': showCompiledPreview }"
            />
          </button>

          <CollapseTransition :enter-duration="220" :leave-duration="185">
            <div v-if="showCompiledPreview">
              <div
                class="grid grid-cols-1 xl:grid-cols-2 gap-3 p-3.5 border-t border-slate-700/50"
              >
              <div class="space-y-2 rounded-lg border border-sky-500/30 bg-[#0F172A]/80 p-3">
                <div class="text-[11px] font-semibold text-sky-300">
                  基准 A：{{ report.snapshotAName }}
                </div>
                <div>
                  <div class="font-mono text-[10px] text-emerald-400 mb-1">Positive</div>
                  <pre class="whitespace-pre-wrap break-words font-mono text-[11px] text-slate-200 leading-relaxed">{{ report.compiled.positiveA || '// 空' }}</pre>
                </div>
                <div class="border-t border-slate-800 pt-2">
                  <div class="font-mono text-[10px] text-red-400 mb-1">Negative</div>
                  <pre class="whitespace-pre-wrap break-words font-mono text-[11px] text-slate-300 leading-relaxed">{{ report.compiled.negativeA || '// 空' }}</pre>
                </div>
              </div>

              <div class="space-y-2 rounded-lg border border-emerald-500/30 bg-[#0F172A]/80 p-3">
                <div class="text-[11px] font-semibold text-emerald-300">
                  对比 B：{{ report.snapshotBName }}
                </div>
                <div>
                  <div class="font-mono text-[10px] text-emerald-400 mb-1">Positive</div>
                  <pre class="whitespace-pre-wrap break-words font-mono text-[11px] text-slate-200 leading-relaxed">{{ report.compiled.positiveB || '// 空' }}</pre>
                </div>
                <div class="border-t border-slate-800 pt-2">
                  <div class="font-mono text-[10px] text-red-400 mb-1">Negative</div>
                  <pre class="whitespace-pre-wrap break-words font-mono text-[11px] text-slate-300 leading-relaxed">{{ report.compiled.negativeB || '// 空' }}</pre>
                </div>
              </div>
              </div>
            </div>
          </CollapseTransition>
        </section>
      </template>
    </div>
  </main>
</template>
