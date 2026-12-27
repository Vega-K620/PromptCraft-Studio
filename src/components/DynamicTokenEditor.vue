<script setup lang="ts">
import { ref } from 'vue'
import { Eye, EyeOff, Plus, Trash2 } from 'lucide-vue-next'
import type { DynamicTokenItem, ZoneId } from '@/core'

const props = defineProps<{
  zoneId: ZoneId
  token: DynamicTokenItem
}>()

const emit = defineEmits<{
  addOption: [raw: string]
  updateOption: [optionId: string, raw: string]
  toggleOptionMute: [optionId: string]
  removeOption: [optionId: string]
}>()

const newOptionInput = ref('')

function handleAddOption() {
  const val = newOptionInput.value.trim()
  if (!val) return
  emit('addOption', val)
  newOptionInput.value = ''
}

function handleBlurUpdate(optionId: string, event: Event) {
  const target = event.target as HTMLInputElement
  const val = target.value.trim()
  if (val) {
    emit('updateOption', optionId, val)
  }
}
</script>

<template>
  <div
    class="mt-2 rounded-md border border-slate-700/70 bg-[#0F172A]/85 p-2 space-y-1.5"
    @click.stop
  >
    <div class="flex items-center justify-between text-[10px] text-slate-400">
      <span>动态抽卡分支 <code class="font-mono text-violet-300">{a|b|c}</code></span>
      <span class="font-mono">
        激活 {{ props.token.options.filter((o) => !o.muted).length }}/{{ props.token.options.length }}
      </span>
    </div>

    <div class="space-y-1">
      <div
        v-for="opt in props.token.options"
        :key="opt.id"
        class="flex items-center gap-1.5 rounded border px-1.5 py-1 transition-colors"
        :class="
          opt.muted
            ? 'border-slate-800 bg-slate-900/60 opacity-55'
            : 'border-slate-700/70 bg-[#1B2336]'
        "
      >
        <input
          type="text"
          :value="opt.raw"
          spellcheck="false"
          class="min-w-0 flex-1 bg-transparent font-mono text-[11px] text-slate-100 focus:outline-none"
          :class="opt.muted ? 'line-through text-slate-400' : ''"
          @change="handleBlurUpdate(opt.id, $event)"
        />
        <span
          v-if="opt.zh"
          class="hidden sm:inline text-[10px] text-slate-400 truncate max-w-20 shrink-0"
        >
          {{ opt.zh }}
        </span>
        <button
          type="button"
          class="rounded p-0.5 text-slate-400 hover:bg-slate-700/70 hover:text-slate-100 shrink-0"
          :title="opt.muted ? '取消静音此分支' : '静音此分支（保留但不参与抽卡）'"
          @click="emit('toggleOptionMute', opt.id)"
        >
          <EyeOff v-if="opt.muted" class="h-3 w-3 text-amber-400" />
          <Eye v-else class="h-3 w-3" />
        </button>
        <button
          type="button"
          class="rounded p-0.5 text-slate-500 hover:bg-red-500/20 hover:text-red-300 shrink-0"
          title="删除此分支"
          @click="emit('removeOption', opt.id)"
        >
          <Trash2 class="h-3 w-3" />
        </button>
      </div>
    </div>

    <!-- Add new branch -->
    <div class="flex items-center gap-1.5 pt-0.5">
      <input
        v-model="newOptionInput"
        type="text"
        spellcheck="false"
        placeholder="输入新分支 tag（回车添加）"
        class="min-w-0 flex-1 rounded border border-slate-700/80 bg-[#1B2336] px-2 py-1 font-mono text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
        @keydown.enter.prevent="handleAddOption"
      />
      <button
        type="button"
        class="inline-flex items-center gap-1 rounded border border-violet-500/40 bg-violet-500/15 px-2 py-1 text-[11px] font-medium text-violet-200 hover:bg-violet-500/25 shrink-0"
        @click="handleAddOption"
      >
        <Plus class="h-3 w-3" />
        <span>分支</span>
      </button>
    </div>
  </div>
</template>
