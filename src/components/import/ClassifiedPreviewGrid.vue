<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  CheckCircle2,
  Sparkles,
  HelpCircle,
  X,
  Filter,
  Layers,
} from 'lucide-vue-next'
import {
  ILLUSTRIOUS_ZONES,
  formatWeight,
  isDefaultWeight,
  type ClassifiedTokenItem,
  type ClassificationSummary,
  type PromptTokenItem,
  type ZoneId,
} from '@/core'
import { getZoneAccent } from '@/utils/zoneTheme'

const props = defineProps<{
  items: ClassifiedTokenItem<ZoneId>[]
  summary: ClassificationSummary
}>()

const emit = defineEmits<{
  (e: 'change-zone', itemId: string, nextZoneId: ZoneId): void
  (e: 'remove-item', itemId: string): void
}>()

const showFallbackOnly = ref(false)

const SHORT_ZONE_LABELS: Record<ZoneId, string> = {
  quality: '质量年代',
  subject: '人数景别',
  artist_style: '画师画风',
  character: '角色作品',
  appearance: '外貌服饰',
  action_expression: '动作表情',
  scene_lighting: '场景光影',
  negative: '负面提示',
}

const filteredItems = computed(() => {
  if (!showFallbackOnly.value) return props.items
  return props.items.filter((i) => i.confidence !== 'exact')
})

const groupedZones = computed(() => {
  const map = new Map<ZoneId, ClassifiedTokenItem<ZoneId>[]>()
  for (const zone of ILLUSTRIOUS_ZONES) {
    map.set(zone.id, [])
  }
  for (const item of filteredItems.value) {
    const bucket = map.get(item.zoneId)
    if (bucket) bucket.push(item)
  }

  return ILLUSTRIOUS_ZONES.map((zone) => ({
    zone,
    items: map.get(zone.id) ?? [],
  })).filter((g) => g.items.length > 0)
})

function formatTokenLabel(token: PromptTokenItem): string {
  if (token.kind === 'tag') return token.raw
  if (token.kind === 'dynamic') {
    return `{${token.options.map((o) => o.raw).join('|')}}`
  }
  if (token.kind === 'break') return 'BREAK'
  return `<lora:${token.name}:${formatWeight(token.weight)}>`
}

function getTokenZh(token: PromptTokenItem): string | undefined {
  if (token.kind === 'tag') return token.zh
  return undefined
}

function getTokenWeightLabel(token: PromptTokenItem): string | null {
  if (token.kind === 'break' || token.kind === 'lora') return null
  if (isDefaultWeight(token.weight)) return null
  return formatWeight(token.weight)
}

function onZoneSelect(itemId: string, event: Event) {
  const select = event.target as HTMLSelectElement
  emit('change-zone', itemId, select.value as ZoneId)
}
</script>

<template>
  <div class="space-y-3">
    <!-- Summary & Filter Bar -->
    <div
      class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-700/60 bg-[#0F172A]/85 px-3 py-2 text-xs"
    >
      <div class="flex flex-wrap items-center gap-2 font-mono text-[11px]">
        <span class="inline-flex items-center gap-1 text-slate-200 font-semibold">
          <Layers class="h-3.5 w-3.5 text-emerald-400" />
          共 {{ summary.total }} 词条
        </span>
        <span class="text-slate-600">|</span>
        <span
          class="inline-flex items-center gap-1 rounded bg-emerald-500/12 border border-emerald-500/30 px-1.5 py-0.5 text-emerald-300"
          title="命中精选词库 / Danbooru 词典 / 负面极性直归"
        >
          <CheckCircle2 class="h-3 w-3" />
          精确 {{ summary.exactCount }}
        </span>
        <span
          v-if="summary.heuristicCount > 0"
          class="inline-flex items-center gap-1 rounded bg-sky-500/12 border border-sky-500/30 px-1.5 py-0.5 text-sky-300"
          title="按 Danbooru 语法及词尾特征自动启发式归类"
        >
          <Sparkles class="h-3 w-3" />
          启发式 {{ summary.heuristicCount }}
        </span>
        <span
          v-if="summary.fallbackCount > 0"
          class="inline-flex items-center gap-1 rounded bg-amber-500/12 border border-amber-500/35 px-1.5 py-0.5 text-amber-300"
          title="未精确命中词库的词条，暂归默认分区，可在下方下拉调整"
        >
          <HelpCircle class="h-3 w-3" />
          回落 {{ summary.fallbackCount }}
        </span>
      </div>

      <button
        v-if="summary.heuristicCount + summary.fallbackCount > 0"
        type="button"
        class="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors"
        :class="
          showFallbackOnly
            ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
            : 'border-slate-700 bg-[#1B2336] text-slate-300 hover:border-slate-500 hover:text-slate-100'
        "
        @click="showFallbackOnly = !showFallbackOnly"
      >
        <Filter class="h-3 w-3" />
        <span>{{ showFallbackOnly ? '显示全部词条' : '仅看启发式/回落' }}</span>
      </button>
    </div>

    <!-- Empty State -->
    <div
      v-if="groupedZones.length === 0"
      class="rounded-xl border border-dashed border-slate-700/70 bg-[#0F172A]/40 px-4 py-6 text-center text-xs text-slate-400"
    >
      {{
        items.length === 0
          ? '尚未解析出有效提示词词条。请在上方选择 PNG 文本节点或粘贴 ComfyUI 提示词。'
          : '当前筛选条件下没有待调整词条，点击「显示全部词条」可查看完整归类预览。'
      }}
    </div>

    <!-- 8-Zone Grouped Cards -->
    <div v-else class="space-y-2.5">
      <div
        v-for="group in groupedZones"
        :key="group.zone.id"
        class="rounded-lg border border-slate-700/60 bg-[#1B2336]/90 overflow-hidden"
      >
        <div
          class="flex items-center justify-between gap-2 border-b border-slate-700/50 bg-[#161F34] px-3 py-1.5"
        >
          <div class="flex items-center gap-2 min-w-0">
            <span
              class="h-2 w-2 rounded-full shrink-0"
              :class="getZoneAccent(group.zone.accentToken).dot"
            />
            <span class="text-xs font-semibold text-slate-100 truncate">
              {{ group.zone.label }}
            </span>
            <span class="font-mono text-[10px] text-slate-400">
              {{ group.zone.id }}
            </span>
          </div>
          <span
            class="rounded-full border px-1.5 py-0.5 font-mono text-[10px] shrink-0"
            :class="getZoneAccent(group.zone.accentToken).badge"
          >
            {{ group.items.length }}
          </span>
        </div>

        <div class="flex flex-wrap gap-1.5 p-2.5">
          <div
            v-for="item in group.items"
            :key="item.id"
            class="inline-flex max-w-full items-center gap-1 rounded-md border px-2 py-1 text-xs transition-colors"
            :class="
              item.confidence === 'fallback'
                ? 'border-amber-500/45 bg-amber-500/10 text-amber-100'
                : item.confidence === 'heuristic'
                  ? 'border-sky-500/35 bg-sky-500/10 text-slate-100'
                  : 'border-slate-700/80 bg-[#0F172A]/85 text-slate-100'
            "
            :title="item.reason"
          >
            <span
              class="h-1.5 w-1.5 rounded-full shrink-0"
              :class="
                item.confidence === 'fallback'
                  ? 'bg-amber-400'
                  : item.confidence === 'heuristic'
                    ? 'bg-sky-400'
                    : 'bg-emerald-400'
              "
            />

            <span class="font-mono text-[11px] truncate max-w-[200px]">
              {{ formatTokenLabel(item.token) }}
            </span>

            <span
              v-if="getTokenZh(item.token)"
              class="text-[10px] text-slate-400 truncate max-w-[88px]"
            >
              {{ getTokenZh(item.token) }}
            </span>

            <span
              v-if="getTokenWeightLabel(item.token)"
              class="rounded bg-emerald-500/20 px-1 py-0.2 font-mono text-[10px] text-emerald-300 shrink-0"
            >
              ×{{ getTokenWeightLabel(item.token) }}
            </span>

            <select
              :value="item.zoneId"
              :aria-label="`调整 ${formatTokenLabel(item.token)} 的目标分区`"
              class="ml-0.5 rounded border border-slate-700/80 bg-[#1E293B] px-1 py-0.5 text-[10px] text-slate-300 focus:border-emerald-400 focus:outline-none shrink-0"
              @change="onZoneSelect(item.id, $event)"
            >
              <option
                v-for="z in ILLUSTRIOUS_ZONES"
                :key="z.id"
                :value="z.id"
              >
                {{ SHORT_ZONE_LABELS[z.id] }}
              </option>
            </select>

            <button
              type="button"
              class="rounded p-0.5 text-slate-400 hover:bg-red-500/15 hover:text-red-300 shrink-0"
              :aria-label="`移除 ${formatTokenLabel(item.token)}`"
              title="从导入列表移除"
              @click="emit('remove-item', item.id)"
            >
              <X class="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
