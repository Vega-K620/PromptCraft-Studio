<script setup lang="ts">
import { computed } from 'vue'
import { Cpu, Layers, ShieldCheck, Sparkles } from 'lucide-vue-next'
import EngineHealthCard from '@/components/EngineHealthCard.vue'
import {
  ILLUSTRIOUS_COMFYUI_PROFILE,
  createEmptyPromptDocument,
  estimateClipTokens,
  serializeDocument,
} from '@/core'
import { useAppStore } from '@/stores/app'

const appStore = useAppStore()

const samplePreview = computed(() => {
  const doc = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
  doc.tracks.quality.items.push(
    { id: 's1', kind: 'tag', raw: 'masterpiece', weight: 1.0, muted: false },
    { id: 's2', kind: 'tag', raw: 'best_quality', weight: 1.15, muted: false },
  )
  doc.tracks.character.items.push({
    id: 's3',
    kind: 'tag',
    raw: 'rem_(re:zero)',
    weight: 1.0,
    muted: false,
  })
  const output = serializeDocument(doc, ILLUSTRIOUS_COMFYUI_PROFILE)
  const estimate = estimateClipTokens(output.positive)
  return { output, estimate }
})

const modules = [
  {
    title: 'Domain Types & Profiles',
    modulePath: 'src/core/types/',
    summary: 'PromptProfile 解耦契约与内置 illustrious-comfyui 八大标准分区配置。',
  },
  {
    title: 'ComfyUI Syntax Engine',
    modulePath: 'src/core/syntax/',
    summary: '双向解析/序列化、括号转义、权重嵌套、空格/下划线切换、颜文字保护与扩展语法。',
  },
  {
    title: 'Conflict & Visibility Engine',
    modulePath: 'src/core/conflict/',
    summary: '规范化键比对、已选隐藏、mutexGroup 与双向显式冲突置灰、静音自动释放锁。',
  },
  {
    title: 'Static Prompt Linter',
    modulePath: 'src/core/linter/',
    summary: '重复词与正负面同词检测、括号/权重静态校验及 CLIP 75-Token 分块估算。',
  },
]
</script>

<template>
  <main class="min-h-screen bg-slate-950 px-6 py-12 text-slate-100">
    <div class="mx-auto max-w-4xl space-y-8">
      <header class="space-y-3 border-b border-slate-800 pb-6">
        <div class="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-300">
          <Sparkles class="h-3.5 w-3.5" />
          <span>Phase 1 Scaffold Ready</span>
        </div>
        <h1 class="text-3xl font-bold tracking-tight text-white">
          PromptCraft Studio
        </h1>
        <p class="max-w-2xl text-sm leading-relaxed text-slate-400">
          工程底座与纯 TypeScript 核心引擎已初始化完成。当前激活配置包：
          <span class="font-medium text-slate-200">{{ appStore.activeProfile.name }}</span>
          （{{ appStore.activeProfile.zones.length }} 个标准分区）。
        </p>
      </header>

      <section class="grid gap-4 sm:grid-cols-2">
        <EngineHealthCard
          v-for="item in modules"
          :key="item.modulePath"
          :title="item.title"
          :module-path="item.modulePath"
          :summary="item.summary"
        />
      </section>

      <section class="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
        <div class="flex items-center justify-between text-xs text-slate-400">
          <span class="inline-flex items-center gap-1.5 font-medium text-slate-200">
            <Cpu class="h-4 w-4 text-sky-400" />
            Core Syntax &amp; CLIP Estimator Smoke Output
          </span>
          <span class="inline-flex items-center gap-3">
            <span class="inline-flex items-center gap-1">
              <Layers class="h-3.5 w-3.5 text-amber-400" />
              {{ samplePreview.estimate.estimatedTokens }} / {{ samplePreview.estimate.chunkSize }} Tokens
            </span>
            <span class="inline-flex items-center gap-1 text-emerald-400">
              <ShieldCheck class="h-3.5 w-3.5" />
              Strict TS + Tailwind v4
            </span>
          </span>
        </div>
        <pre class="overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-emerald-300">{{ samplePreview.output.positive }}</pre>
      </section>
    </div>
  </main>
</template>
