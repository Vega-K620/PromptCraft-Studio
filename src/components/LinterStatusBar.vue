<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronUp,
  Crosshair,
  EyeOff,
  Info,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-vue-next'
import type { LintIssue, LintTokenLocation, ZoneId } from '@/core'
import { useEditorStore } from '@/stores/editor'
import CollapseTransition from './common/CollapseTransition.vue'
import ClipTokenMeter from './ClipTokenMeter.vue'

const editor = useEditorStore()

const expanded = ref(false)
const activeFilter = ref<'all' | 'error' | 'warning' | 'info'>('all')
const lastActionNote = ref<string | null>(null)
let noteTimer: ReturnType<typeof setTimeout> | null = null

const report = computed(() => editor.lintReport)

const duplicateIssues = computed(() =>
  report.value.issues.filter((issue) => issue.code === 'duplicate_tag'),
)

const filteredIssues = computed(() => {
  if (activeFilter.value === 'all') return report.value.issues
  return report.value.issues.filter((i) => i.severity === activeFilter.value)
})

const zoneLabelMap = computed(() => {
  const map = new Map<string, string>()
  for (const z of editor.profile.zones) {
    map.set(z.id, z.label)
  }
  return map
})

function getZoneLabel(zoneId: string): string {
  return zoneLabelMap.value.get(zoneId) ?? zoneId
}

function showNote(msg: string) {
  lastActionNote.value = msg
  if (noteTimer) clearTimeout(noteTimer)
  noteTimer = setTimeout(() => {
    lastActionNote.value = null
  }, 2400)
}

function handleDeduplicateAll() {
  const removed = editor.deduplicateAllTags()
  if (removed > 0) {
    showNote(`已去重 ${removed} 处重复词条`)
  }
}

function handleDeduplicateIssue(issue: LintIssue) {
  const firstLoc = issue.locations[0]
  if (!firstLoc || !issue.subject) return
  const removed = editor.deduplicateTag(firstLoc.polarity, issue.subject)
  if (removed > 0) {
    showNote(`已保留首个 "${issue.subject}"，移除 ${removed} 处重复`)
  }
}

function handleJumpTo(loc: LintTokenLocation) {
  editor.focusTokenLocation(loc.zoneId as ZoneId, loc.tokenId)
}

function handleMuteLocation(loc: LintTokenLocation) {
  const ok = editor.toggleTokenMute(loc.zoneId as ZoneId, loc.tokenId)
  if (ok) {
    showNote(`已切换静音：${loc.raw}`)
  }
}

function handleRemoveLocation(loc: LintTokenLocation) {
  const ok = editor.removeToken(loc.zoneId as ZoneId, loc.tokenId)
  if (ok) {
    showNote(`已移除词条：${loc.raw}`)
  }
}
</script>

<template>
  <section
    class="shrink-0 border-t border-slate-700/70 bg-[#131B2E]"
    aria-label="纯提示词静态检查与 CLIP Token 分块面板"
  >
    <!-- Expandable Diagnostic Drawer -->
    <CollapseTransition :enter-duration="220" :leave-duration="180">
      <div v-if="expanded">
        <div
          class="border-b border-slate-700/60 bg-[#0F172A]/95 max-h-64 overflow-y-auto pc-scroll"
        >
      <!-- Drawer Header & CLIP 75/150/225 Meters -->
      <div class="sticky top-0 z-10 border-b border-slate-800 bg-[#131B2E] px-3.5 py-2 space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <span class="text-xs font-semibold text-slate-100">
              静态提示词检查（Linter）
            </span>
            <span class="hidden sm:inline text-[10px] text-slate-500">
              仅检查客观重复词、正负冲突、语法闭合与 CLIP 75-Token 边界
            </span>
          </div>

          <div class="flex items-center gap-1">
            <button
              v-for="tab in [
                { id: 'all', label: `全部 (${report.issues.length})` },
                { id: 'error', label: `错误 (${report.errorCount})` },
                { id: 'warning', label: `警告 (${report.warningCount})` },
                { id: 'info', label: `Token (${report.infoCount})` },
              ] as const"
              :key="tab.id"
              type="button"
              class="rounded px-2 py-0.5 text-[11px] font-medium transition-colors"
              :class="
                activeFilter === tab.id
                  ? 'bg-[#1E293B] text-slate-100 border border-slate-600/70'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              "
              @click="activeFilter = tab.id"
            >
              {{ tab.label }}
            </button>
          </div>
        </div>

        <!-- Detailed CLIP 75 / 150 / 225 Token Bars -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-lg border border-slate-800 bg-[#1B2336]/70 p-2.5">
          <ClipTokenMeter
            label="Positive CLIP 75 / 150 / 225"
            :estimate="report.positiveTokens"
            polarity="positive"
          />
          <ClipTokenMeter
            label="Negative CLIP 75 / 150 / 225"
            :estimate="report.negativeTokens"
            polarity="negative"
          />
        </div>
      </div>

      <!-- Issue List -->
      <div class="p-3 space-y-2">
        <div
          v-if="filteredIssues.length === 0"
          class="flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/8 px-3 py-2.5 text-xs text-emerald-300"
        >
          <CheckCircle2 class="h-4 w-4 shrink-0" />
          <span>当前筛选条件下未检测到静态提示词问题。</span>
        </div>

        <TransitionGroup v-else name="pc-card-list" tag="div" class="space-y-2">
          <article
            v-for="issue in filteredIssues"
          :key="issue.id"
          class="rounded-lg border px-3 py-2 space-y-2 transition-colors"
          :class="
            issue.severity === 'error'
              ? 'border-red-500/40 bg-red-950/20'
              : issue.severity === 'warning'
                ? 'border-amber-500/35 bg-amber-950/15'
                : 'border-sky-500/30 bg-sky-950/15'
          "
        >
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="flex items-start gap-2 min-w-0">
              <XCircle
                v-if="issue.severity === 'error'"
                class="h-4 w-4 text-red-400 shrink-0 mt-0.5"
              />
              <AlertTriangle
                v-else-if="issue.severity === 'warning'"
                class="h-4 w-4 text-amber-400 shrink-0 mt-0.5"
              />
              <Info
                v-else
                class="h-4 w-4 text-sky-400 shrink-0 mt-0.5"
              />
              <div class="min-w-0 space-y-0.5">
                <p class="text-xs text-slate-100 leading-snug">
                  {{ issue.message }}
                </p>
                <span class="inline-block font-mono text-[10px] text-slate-500">
                  {{ issue.code }}
                </span>
              </div>
            </div>

            <!-- One-click Deduplicate for duplicate_tag -->
            <button
              v-if="issue.code === 'duplicate_tag'"
              type="button"
              class="inline-flex items-center gap-1 rounded-md border border-emerald-500/45 bg-emerald-500/15 px-2 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25 shrink-0"
              @click="handleDeduplicateIssue(issue)"
            >
              <Sparkles class="h-3 w-3 shrink-0" />
              <span>一键去重（留首个）</span>
            </button>
          </div>

          <!-- Interactive Locations for Jump / Mute / Remove -->
          <div
            v-if="issue.locations.length > 0"
            class="flex flex-wrap items-center gap-1.5 pl-6"
          >
            <div
              v-for="(loc, idx) in issue.locations"
              :key="`${loc.zoneId}-${loc.tokenId}-${idx}`"
              class="inline-flex items-center gap-1 rounded-md border border-slate-700/70 bg-[#1B2336] px-1.5 py-0.5 text-[11px]"
            >
              <span
                class="rounded px-1 py-0.2 text-[10px] font-medium"
                :class="
                  loc.polarity === 'negative'
                    ? 'bg-red-500/15 text-red-300'
                    : 'bg-emerald-500/15 text-emerald-300'
                "
              >
                {{ getZoneLabel(loc.zoneId) }}
              </span>
              <span class="font-mono text-slate-200 max-w-36 truncate">
                {{ loc.raw }}
              </span>

              <button
                type="button"
                class="rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-emerald-300"
                title="定位并高亮该词条"
                @click="handleJumpTo(loc)"
              >
                <Crosshair class="h-3 w-3" />
              </button>

              <button
                v-if="issue.code === 'polarity_conflict' || issue.code === 'duplicate_tag'"
                type="button"
                class="rounded p-0.5 text-slate-400 hover:bg-amber-500/20 hover:text-amber-300"
                title="快捷静音该处词条"
                @click="handleMuteLocation(loc)"
              >
                <EyeOff class="h-3 w-3" />
              </button>

              <button
                v-if="issue.code === 'polarity_conflict' || issue.code === 'duplicate_tag'"
                type="button"
                class="rounded p-0.5 text-slate-400 hover:bg-red-500/20 hover:text-red-300"
                title="快捷删除该处词条"
                @click="handleRemoveLocation(loc)"
              >
                <Trash2 class="h-3 w-3" />
              </button>
            </div>
          </div>
          </article>
        </TransitionGroup>
      </div>
        </div>
      </div>
    </CollapseTransition>

    <!-- Compact Always-Visible Status Bar -->
    <div class="flex flex-wrap items-center justify-between gap-2 px-3.5 py-1.5">
      <!-- Left: Status Summary Pills -->
      <div class="flex items-center gap-2 min-w-0">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors shrink-0"
          :class="
            report.errorCount > 0
              ? 'border-red-500/45 bg-red-500/15 text-red-300 hover:bg-red-500/25'
              : report.warningCount > 0
                ? 'border-amber-500/45 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
          "
          :aria-expanded="expanded"
          @click="expanded = !expanded"
        >
          <XCircle v-if="report.errorCount > 0" class="h-3.5 w-3.5 shrink-0" />
          <AlertTriangle
            v-else-if="report.warningCount > 0"
            class="h-3.5 w-3.5 shrink-0"
          />
          <CheckCircle2 v-else class="h-3.5 w-3.5 shrink-0" />

          <span v-if="report.errorCount === 0 && report.warningCount === 0">
            Linter 正常
          </span>
          <span v-else class="font-mono">
            <template v-if="report.errorCount > 0">{{ report.errorCount }} 错</template>
            <template v-if="report.errorCount > 0 && report.warningCount > 0"> · </template>
            <template v-if="report.warningCount > 0">{{ report.warningCount }} 警</template>
          </span>

          <ChevronUp
            class="h-3 w-3 shrink-0 transition-transform duration-200 ease-out"
            :class="{ 'rotate-180': expanded }"
          />
        </button>

        <span
          v-if="lastActionNote"
          class="hidden sm:inline text-[11px] text-emerald-300 truncate"
        >
          {{ lastActionNote }}
        </span>
      </div>

      <!-- Center/Right: Compact CLIP Token Meters + Quick Dedupe -->
      <div class="flex items-center gap-3 shrink-0">
        <div class="hidden md:flex items-center gap-3">
          <ClipTokenMeter
            label="POS"
            :estimate="report.positiveTokens"
            polarity="positive"
            compact
          />
          <span class="h-3 w-px bg-slate-700/70" />
          <ClipTokenMeter
            label="NEG"
            :estimate="report.negativeTokens"
            polarity="negative"
            compact
          />
        </div>

        <button
          v-if="duplicateIssues.length > 0"
          type="button"
          class="inline-flex items-center gap-1 rounded-md border border-emerald-500/45 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25 transition-colors"
          title="一键移除同极性跨分区/区内重复词条（保留首个）"
          @click="handleDeduplicateAll"
        >
          <Sparkles class="h-3 w-3 shrink-0" />
          <span>全部去重 ({{ duplicateIssues.length }})</span>
        </button>

        <button
          type="button"
          class="inline-flex items-center gap-1 rounded border border-slate-700/70 bg-[#1B2336] px-2 py-0.5 text-[11px] text-slate-300 hover:border-slate-500 hover:text-slate-100"
          @click="expanded = !expanded"
        >
          <span>{{ expanded ? '收起检查' : '展开详情' }}</span>
        </button>
      </div>
    </div>
  </section>
</template>
