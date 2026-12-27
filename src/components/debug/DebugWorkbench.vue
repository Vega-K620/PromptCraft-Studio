<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Bookmark,
  CheckCircle2,
  Database,
  Download,
  GitCompareArrows,
  Info,
  Upload,
  XCircle,
} from 'lucide-vue-next'
import { useWorkspaceStore } from '@/stores/workspace'
import { downloadJsonFile, readFileAsText } from '@/utils/storage'
import SnapshotTimelinePanel from './SnapshotTimelinePanel.vue'
import SnapshotDiffViewer from './SnapshotDiffViewer.vue'
import PresetLibraryPanel from './PresetLibraryPanel.vue'

const workspace = useWorkspaceStore()

const activeSubTab = ref<'snapshots' | 'presets'>('snapshots')
const mobileSnapshotPane = ref<'list' | 'diff'>('list')
const fileInputRef = ref<HTMLInputElement | null>(null)
const importMode = ref<'merge' | 'replace'>('merge')

const banner = ref<{ tone: 'success' | 'error' | 'info'; message: string } | null>(null)
let bannerTimer: ReturnType<typeof setTimeout> | null = null

function showBanner(payload: { tone: 'success' | 'error' | 'info'; message: string }) {
  banner.value = payload
  if (bannerTimer) clearTimeout(bannerTimer)
  bannerTimer = setTimeout(() => {
    banner.value = null
  }, 4200)
}

const storageLabel = computed(() => {
  if (workspace.storageBackend === 'indexeddb') return 'IndexedDB 自动持久化'
  if (workspace.storageBackend === 'localstorage') return 'localStorage 回退保存'
  return '内存临时模式'
})

const lastSavedText = computed(() => {
  if (!workspace.lastSavedAt) return '尚未写入'
  const d = new Date(workspace.lastSavedAt)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
})

function handleExportFullBackup() {
  const payload = workspace.exportFullWorkspacePayload()
  const stamp = new Date().toISOString().slice(0, 10)
  downloadJsonFile(`promptcraft-workspace-backup-${stamp}.json`, payload)
  showBanner({
    tone: 'success',
    message: `已导出全量工作区 JSON 备份（含草稿、${workspace.presets.length} 个预设、${workspace.snapshots.length} 个快照）`,
  })
}

function triggerImportClick() {
  fileInputRef.value?.click()
}

async function handleFileSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  try {
    const text = await readFileAsText(file)
    const result = await workspace.importBackupJson(text, {
      mergeStrategy: importMode.value,
    })
    showBanner({
      tone: result.ok ? 'success' : 'error',
      message: result.message,
    })
  } catch (err) {
    showBanner({
      tone: 'error',
      message: err instanceof Error ? err.message : '读取导入文件失败',
    })
  }
}
</script>

<template>
  <div class="flex flex-1 min-h-0 flex-col overflow-hidden bg-[#0F172A]">
    <!-- Top Sub-navigation & Local Persistence / Backup Toolbar -->
    <div
      class="shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-700/60 bg-[#131B2E] px-3.5 py-2"
    >
      <!-- Left: Sub-View Switcher -->
      <div
        class="flex items-center gap-1 rounded-lg border border-slate-700/60 bg-[#0F172A] p-0.5"
        role="tablist"
        aria-label="调试与预设子视图切换"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="activeSubTab === 'snapshots'"
          class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
          :class="
            activeSubTab === 'snapshots'
              ? 'bg-[#1E293B] text-slate-100 border border-slate-600/70'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          "
          @click="activeSubTab = 'snapshots'"
        >
          <GitCompareArrows
            class="h-3.5 w-3.5 shrink-0"
            :class="activeSubTab === 'snapshots' ? 'text-emerald-400' : 'text-slate-400'"
          />
          <span>历史快照 &amp; A/B Diff</span>
          <span
            class="rounded-full bg-slate-800 px-1.5 py-0.2 font-mono text-[10px] text-slate-300"
          >
            {{ workspace.snapshots.length }}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          :aria-selected="activeSubTab === 'presets'"
          class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
          :class="
            activeSubTab === 'presets'
              ? 'bg-[#1E293B] text-slate-100 border border-slate-600/70'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          "
          @click="activeSubTab = 'presets'"
        >
          <Bookmark
            class="h-3.5 w-3.5 shrink-0"
            :class="activeSubTab === 'presets' ? 'text-emerald-400' : 'text-slate-400'"
          />
          <span>预设配方库</span>
          <span
            class="rounded-full bg-slate-800 px-1.5 py-0.2 font-mono text-[10px] text-slate-300"
          >
            {{ workspace.presets.length }}
          </span>
        </button>
      </div>

      <!-- Right: Storage Health & JSON Backup Controls -->
      <div class="flex flex-wrap items-center gap-2">
        <div
          class="hidden xl:inline-flex items-center gap-1.5 rounded-md border border-slate-700/60 bg-[#0F172A]/80 px-2.5 py-1 text-[11px] text-slate-400"
          :title="`当前本地存储引擎：${storageLabel}`"
        >
          <Database class="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span>{{ storageLabel }}</span>
          <span class="text-slate-600">·</span>
          <span class="font-mono text-[10px] text-slate-300">
            上次保存 {{ lastSavedText }}
          </span>
        </div>

        <!-- Import Merge/Replace Mode Selector -->
        <select
          v-model="importMode"
          aria-label="全量 JSON 导入合并策略"
          class="hidden sm:block rounded-md border border-slate-700/70 bg-[#1B2336] px-2 py-1 text-[11px] text-slate-300 focus:border-emerald-400 focus:outline-none"
          title="全量备份导入时的预设与快照合并策略"
        >
          <option value="merge">导入策略：增量合并</option>
          <option value="replace">导入策略：完全覆盖</option>
        </select>

        <input
          ref="fileInputRef"
          type="file"
          accept=".json,application/json"
          class="hidden"
          @change="handleFileSelected"
        />

        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-slate-600/80 bg-[#1E293B] px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-emerald-400/60 hover:text-emerald-300 transition-colors"
          title="导入全量工作区备份、单项预设或单项快照 JSON 文件（自动校验结构）"
          @click="triggerImportClick"
        >
          <Upload class="h-3.5 w-3.5 shrink-0" />
          <span>导入 JSON</span>
        </button>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 transition-colors"
          title="导出完整工作区（草稿 + 全部预设 + 全部快照）为本地 JSON 备份"
          @click="handleExportFullBackup"
        >
          <Download class="h-3.5 w-3.5 shrink-0" />
          <span>全量备份</span>
        </button>
      </div>
    </div>

    <!-- Transient Operation Feedback Banner -->
    <div
      v-if="banner"
      class="shrink-0 flex items-center justify-between gap-2 border-b px-4 py-2 text-xs"
      :class="
        banner.tone === 'success'
          ? 'border-emerald-500/35 bg-emerald-950/40 text-emerald-200'
          : banner.tone === 'error'
            ? 'border-red-500/40 bg-red-950/45 text-red-200'
            : 'border-sky-500/35 bg-sky-950/40 text-sky-200'
      "
    >
      <div class="flex items-center gap-2 min-w-0">
        <CheckCircle2 v-if="banner.tone === 'success'" class="h-4 w-4 text-emerald-400 shrink-0" />
        <XCircle v-else-if="banner.tone === 'error'" class="h-4 w-4 text-red-400 shrink-0" />
        <Info v-else class="h-4 w-4 text-sky-400 shrink-0" />
        <span class="truncate">{{ banner.message }}</span>
      </div>
      <button
        type="button"
        class="text-[11px] opacity-75 hover:opacity-100 shrink-0"
        @click="banner = null"
      >
        关闭
      </button>
    </div>

    <!-- Sub-view 1: Snapshots & A/B Diff -->
    <div
      v-if="activeSubTab === 'snapshots'"
      class="flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      <!-- Mobile switcher (< lg) -->
      <div
        class="flex lg:hidden shrink-0 border-b border-slate-700/60 bg-[#131B2E] px-2 py-1.5 gap-1.5"
      >
        <button
          type="button"
          class="flex-1 rounded-md py-1 text-xs font-medium"
          :class="
            mobileSnapshotPane === 'list'
              ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
              : 'bg-[#1B2336] text-slate-400'
          "
          @click="mobileSnapshotPane = 'list'"
        >
          快照列表 ({{ workspace.snapshots.length }})
        </button>
        <button
          type="button"
          class="flex-1 rounded-md py-1 text-xs font-medium"
          :class="
            mobileSnapshotPane === 'diff'
              ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
              : 'bg-[#1B2336] text-slate-400'
          "
          @click="mobileSnapshotPane = 'diff'"
        >
          A/B 差异对比
        </button>
      </div>

      <div
        class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)] overflow-hidden"
      >
        <SnapshotTimelinePanel
          :class="mobileSnapshotPane === 'list' ? 'flex' : 'hidden lg:flex'"
          @notify="showBanner"
        />
        <SnapshotDiffViewer
          :class="mobileSnapshotPane === 'diff' ? 'flex' : 'hidden lg:flex'"
          @notify="showBanner"
        />
      </div>
    </div>

    <!-- Sub-view 2: Preset Library -->
    <PresetLibraryPanel v-else @notify="showBanner" />
  </div>
</template>
