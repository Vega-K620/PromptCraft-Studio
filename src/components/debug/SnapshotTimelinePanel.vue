<script setup lang="ts">
import { ref } from 'vue'
import {
  Camera,
  Clock,
  Download,
  Pencil,
  RotateCcw,
  Trash2,
  Check,
  X,
} from 'lucide-vue-next'
import type { WorkspaceSnapshot, ZoneId } from '@/core'
import { useWorkspaceStore } from '@/stores/workspace'
import { downloadJsonFile } from '@/utils/storage'

const emit = defineEmits<{
  notify: [payload: { tone: 'success' | 'error' | 'info'; message: string }]
}>()

const workspace = useWorkspaceStore()

const nameDraft = ref('')
const noteDraft = ref('')

const editingId = ref<string | null>(null)
const editName = ref('')
const editNote = ref('')

const confirmDeleteId = ref<string | null>(null)
const confirmRollbackId = ref<string | null>(null)

function formatTimestamp(ts: number): string {
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function countSnapshotTokens(snap: WorkspaceSnapshot<ZoneId>): number {
  let count = 0
  for (const track of Object.values(snap.doc.tracks)) {
    if (track) count += track.items.length
  }
  return count
}

async function handleCreateSnapshot() {
  const snap = await workspace.createSnapshot(nameDraft.value, noteDraft.value)
  nameDraft.value = ''
  noteDraft.value = ''
  emit('notify', {
    tone: 'success',
    message: `已创建快照「${snap.name}」（含当前提示词与生图参数）`,
  })
}

function startEdit(snap: WorkspaceSnapshot<ZoneId>) {
  editingId.value = snap.id
  editName.value = snap.name
  editNote.value = snap.note ?? ''
}

async function commitEdit(id: string) {
  await workspace.updateSnapshotMeta(id, {
    name: editName.value,
    note: editNote.value,
  })
  editingId.value = null
}

function handleRollbackClick(snap: WorkspaceSnapshot<ZoneId>) {
  if (confirmRollbackId.value !== snap.id) {
    confirmRollbackId.value = snap.id
    setTimeout(() => {
      if (confirmRollbackId.value === snap.id) confirmRollbackId.value = null
    }, 3000)
    return
  }
  const ok = workspace.rollbackToSnapshot(snap.id)
  confirmRollbackId.value = null
  if (ok) {
    emit('notify', {
      tone: 'success',
      message: `已回滚至快照「${snap.name}」（提示词轨道、语法选项与生图参数均已同步恢复）`,
    })
  }
}

async function handleDeleteClick(snap: WorkspaceSnapshot<ZoneId>) {
  if (confirmDeleteId.value !== snap.id) {
    confirmDeleteId.value = snap.id
    setTimeout(() => {
      if (confirmDeleteId.value === snap.id) confirmDeleteId.value = null
    }, 3000)
    return
  }
  const ok = await workspace.deleteSnapshot(snap.id)
  confirmDeleteId.value = null
  if (ok) {
    emit('notify', {
      tone: 'info',
      message: `已删除快照「${snap.name}」`,
    })
  }
}

function handleExportSingle(snap: WorkspaceSnapshot<ZoneId>) {
  const payload = workspace.exportSnapshotPayload(snap.id)
  if (!payload) return
  const safeName = snap.name.replace(/[^\w\u4e00-\u9fa5-]+/g, '_').slice(0, 32)
  downloadJsonFile(`promptcraft-snapshot-${safeName || snap.id}.json`, payload)
  emit('notify', {
    tone: 'success',
    message: `已导出单项快照 JSON：「${snap.name}」`,
  })
}
</script>

<template>
  <aside
    class="flex h-full flex-col border-r border-slate-700/60 bg-[#131B2E] min-h-0"
    aria-label="历史快照管理列表"
  >
    <!-- Capture New Snapshot Form -->
    <div class="shrink-0 border-b border-slate-700/50 bg-[#161F34] p-3.5 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <Camera class="h-4 w-4 text-emerald-400 shrink-0" />
          <h2 class="text-xs font-semibold text-slate-100 truncate">
            捕获当前工作区快照
          </h2>
        </div>
        <span class="font-mono text-[10px] text-slate-400 shrink-0">
          共 {{ workspace.snapshots.length }} 版
        </span>
      </div>

      <div class="space-y-2">
        <input
          v-model="nameDraft"
          type="text"
          placeholder="快照名称（留空自动编号，如：调光影前基线）"
          class="w-full rounded-lg border border-slate-600/70 bg-[#0F172A] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
          @keydown.enter.prevent="handleCreateSnapshot"
        />
        <input
          v-model="noteDraft"
          type="text"
          placeholder="可选备注（记录本次调词或参数实验目的）"
          class="w-full rounded-lg border border-slate-700/70 bg-[#0F172A] px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
          @keydown.enter.prevent="handleCreateSnapshot"
        />
        <button
          type="button"
          class="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#22C55E] px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-emerald-400"
          @click="handleCreateSnapshot"
        >
          <Camera class="h-3.5 w-3.5 shrink-0" />
          <span>立即打快照（提示词 + 参数）</span>
        </button>
      </div>
    </div>

    <!-- Snapshot Timeline List -->
    <div class="flex-1 overflow-y-auto pc-scroll p-3 space-y-2.5">
      <div
        v-if="workspace.snapshots.length === 0"
        class="rounded-xl border border-dashed border-slate-700/70 bg-[#0F172A]/45 p-4 text-center space-y-1.5"
      >
        <p class="text-xs font-medium text-slate-300">尚无历史快照</p>
        <p class="text-[11px] text-slate-500 leading-relaxed">
          在调整词条权重、替换画师或修改 CFG/Sampler 前点击上方「立即打快照」，即可随时进行 A/B 差异高亮对比与一键回滚。
        </p>
      </div>

      <TransitionGroup v-else name="pc-card-list" tag="div" class="space-y-2.5">
        <article
          v-for="snap in workspace.snapshots"
        :key="snap.id"
        class="rounded-xl border bg-[#1B2336] p-3 space-y-2 transition-colors"
        :class="
          workspace.selectedDiffAId === snap.id && workspace.selectedDiffBId === snap.id
            ? 'border-emerald-400/65'
            : workspace.selectedDiffAId === snap.id
              ? 'border-sky-400/65'
              : workspace.selectedDiffBId === snap.id
                ? 'border-emerald-400/65'
                : 'border-slate-700/60 hover:border-slate-600'
        "
      >
        <!-- Title & Edit Mode -->
        <div v-if="editingId === snap.id" class="space-y-1.5">
          <input
            v-model="editName"
            type="text"
            class="w-full rounded border border-emerald-400/70 bg-[#0F172A] px-2 py-1 text-xs text-slate-100 focus:outline-none"
            @keydown.enter.prevent="commitEdit(snap.id)"
            @keydown.esc.prevent="editingId = null"
          />
          <input
            v-model="editNote"
            type="text"
            placeholder="备注..."
            class="w-full rounded border border-slate-700 bg-[#0F172A] px-2 py-1 text-[11px] text-slate-200 focus:outline-none"
            @keydown.enter.prevent="commitEdit(snap.id)"
          />
          <div class="flex items-center justify-end gap-1">
            <button
              type="button"
              class="inline-flex items-center gap-1 rounded bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[11px] text-emerald-300 hover:bg-emerald-500/30"
              @click="commitEdit(snap.id)"
            >
              <Check class="h-3 w-3" />
              <span>保存</span>
            </button>
            <button
              type="button"
              class="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400 hover:text-slate-200"
              @click="editingId = null"
            >
              <X class="h-3 w-3" />
              <span>取消</span>
            </button>
          </div>
        </div>

        <div v-else class="flex items-start justify-between gap-2">
          <div class="min-w-0 space-y-0.5">
            <div class="flex items-center gap-1.5 flex-wrap">
              <h3 class="text-xs font-semibold text-slate-100 truncate">
                {{ snap.name }}
              </h3>
              <span
                v-if="workspace.selectedDiffAId === snap.id"
                class="rounded bg-sky-500/20 border border-sky-400/50 px-1.5 py-0.2 font-mono text-[9px] font-semibold text-sky-300 shrink-0"
              >
                基准 A
              </span>
              <span
                v-if="workspace.selectedDiffBId === snap.id"
                class="rounded bg-emerald-500/20 border border-emerald-400/50 px-1.5 py-0.2 font-mono text-[9px] font-semibold text-emerald-300 shrink-0"
              >
                对比 B
              </span>
            </div>
            <p v-if="snap.note" class="text-[11px] text-slate-400 break-words">
              {{ snap.note }}
            </p>
            <div class="flex items-center gap-1 text-[10px] font-mono text-slate-500">
              <Clock class="h-2.5 w-2.5 shrink-0" />
              <span>{{ formatTimestamp(snap.createdAt) }}</span>
            </div>
          </div>

          <button
            type="button"
            class="rounded p-1 text-slate-500 hover:bg-slate-700/80 hover:text-slate-200 shrink-0"
            title="重命名或编辑备注"
            @click="startEdit(snap)"
          >
            <Pencil class="h-3 w-3" />
          </button>
        </div>

        <!-- Compact Metadata Strip -->
        <div
          class="flex flex-wrap items-center gap-1.5 rounded-md bg-[#0F172A]/75 border border-slate-700/40 px-2 py-1 font-mono text-[10px] text-slate-400"
        >
          <span class="text-slate-200">{{ countSnapshotTokens(snap) }} 词块</span>
          <span class="text-slate-600">·</span>
          <span>{{ snap.params.width }}×{{ snap.params.height }}</span>
          <span class="text-slate-600">·</span>
          <span>{{ snap.params.steps }}s / CFG {{ snap.params.cfg }}</span>
          <span class="text-slate-600">·</span>
          <span class="truncate text-sky-300/90">{{ snap.params.sampler }}</span>
        </div>

        <!-- Actions Row -->
        <div class="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
          <div class="flex items-center gap-1">
            <button
              type="button"
              class="rounded border px-2 py-0.5 font-mono text-[11px] font-medium transition-colors"
              :class="
                workspace.selectedDiffAId === snap.id
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : 'border-slate-700 bg-[#1E293B] text-slate-300 hover:border-sky-400/60 hover:text-sky-200'
              "
              @click="workspace.setDiffA(snap.id)"
            >
              设 A
            </button>
            <button
              type="button"
              class="rounded border px-2 py-0.5 font-mono text-[11px] font-medium transition-colors"
              :class="
                workspace.selectedDiffBId === snap.id
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-slate-700 bg-[#1E293B] text-slate-300 hover:border-emerald-400/60 hover:text-emerald-200'
              "
              @click="workspace.setDiffB(snap.id)"
            >
              设 B
            </button>
          </div>

          <div class="flex items-center gap-1">
            <button
              type="button"
              class="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium transition-colors"
              :class="
                confirmRollbackId === snap.id
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-slate-700 bg-[#1E293B] text-slate-300 hover:border-emerald-400/60 hover:text-emerald-300'
              "
              :title="
                confirmRollbackId === snap.id
                  ? '再次点击确认覆盖当前编辑区与参数面板'
                  : '一键回滚恢复到编辑区与参数面板'
              "
              @click="handleRollbackClick(snap)"
            >
              <RotateCcw class="h-3 w-3 shrink-0" />
              <span>{{ confirmRollbackId === snap.id ? '确认回滚' : '回滚' }}</span>
            </button>

            <button
              type="button"
              class="rounded border border-slate-700 bg-[#1E293B] p-1 text-slate-400 hover:border-slate-500 hover:text-slate-100"
              title="导出该快照为单项 JSON 文件"
              @click="handleExportSingle(snap)"
            >
              <Download class="h-3 w-3" />
            </button>

            <button
              type="button"
              class="rounded border p-1 transition-colors"
              :class="
                confirmDeleteId === snap.id
                  ? 'border-red-500 bg-red-500/20 text-red-200'
                  : 'border-slate-700 bg-[#1E293B] text-slate-400 hover:border-red-500/50 hover:text-red-300'
              "
              :title="confirmDeleteId === snap.id ? '再次点击确认删除' : '删除快照'"
              @click="handleDeleteClick(snap)"
            >
              <Trash2 class="h-3 w-3" />
            </button>
          </div>
        </div>
        </article>
      </TransitionGroup>
    </div>
  </aside>
</template>
