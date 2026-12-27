<script setup lang="ts">
import { CheckCircle2 } from 'lucide-vue-next'

defineProps<{
  title: string
  modulePath: string
  summary: string
}>()
</script>

<template>
  <div
    class="rounded-xl border border-slate-800 bg-slate-900/70 p-4 transition-colors hover:border-slate-700"
  >
    <div class="flex items-start justify-between gap-3">
      <div>
        <h3 class="text-sm font-semibold text-slate-100">{{ title }}</h3>
        <code class="mt-1 inline-block text-xs text-sky-400">{{ modulePath }}</code>
      </div>
      <CheckCircle2 class="h-4 w-4 shrink-0 text-emerald-400" />
    </div>
    <p class="mt-2 text-xs leading-relaxed text-slate-400">
      {{ summary }}
    </p>
  </div>
</template>
