import { normalizeTagKey, serializeDocument } from '../syntax'
import {
  ILLUSTRIOUS_COMFYUI_PROFILE,
  type ComfyGenParams,
  type DynamicTokenItem,
  type PromptProfile,
  type PromptTokenItem,
  type SyntaxOptions,
  type ZoneId,
} from '../types'
import type {
  ParamFieldDiff,
  SnapshotDiffReport,
  SyntaxFieldDiff,
  TokenDiffEntry,
  WorkspaceSnapshot,
  ZoneDiffResult,
  ZoneOrderDiff,
} from './types'

const SYNTAX_FIELD_LABELS: ReadonlyArray<{
  key: keyof SyntaxOptions
  label: string
}> = [
  { key: 'formatMode', label: '词条分隔格式' },
  { key: 'escapeParentheses', label: '内部括号转义' },
  { key: 'enableBreak', label: '启用 BREAK 分段' },
  { key: 'enableLora', label: '启用 LoRA 语法' },
  { key: 'simplifySingleDynamicOption', label: '单分支动态简写' },
  { key: 'separator', label: '词条连接符' },
  { key: 'preserveUnderscoreWhitelist', label: '下划线保护白名单' },
]

const PARAM_FIELD_META: ReadonlyArray<{
  key: keyof ComfyGenParams
  label: string
  isNumeric?: boolean
}> = [
  { key: 'width', label: '宽度 (Width)', isNumeric: true },
  { key: 'height', label: '高度 (Height)', isNumeric: true },
  { key: 'steps', label: '迭代步数 (Steps)', isNumeric: true },
  { key: 'cfg', label: '引导系数 (CFG)', isNumeric: true },
  { key: 'sampler', label: '采样器 (Sampler)' },
  { key: 'scheduler', label: '调度器 (Scheduler)' },
  { key: 'denoise', label: '去噪幅度 (Denoise)', isNumeric: true },
  { key: 'sNoise', label: '采样噪声系数 (s_noise)', isNumeric: true },
  { key: 'stylePresetId', label: '绑定画风套餐' },
  { key: 'notes', label: '参数备注' },
]

function roundDelta(val: number): number {
  return Math.round(val * 1000) / 1000
}

function getTokenLabel(token: PromptTokenItem): string {
  switch (token.kind) {
    case 'tag':
      return token.raw
    case 'lora':
      return `<lora:${token.name}:${token.weight}>`
    case 'break':
      return 'BREAK'
    case 'dynamic': {
      const parts = token.options.map((o) => (o.muted ? `~${o.raw}` : o.raw))
      return `{${parts.join('|')}}`
    }
  }
}

function getTokenBaseSignature(
  token: PromptTokenItem,
  whitelist?: readonly string[],
): string {
  switch (token.kind) {
    case 'tag':
      return `tag:${normalizeTagKey(token.raw, whitelist)}`
    case 'lora':
      return `lora:${token.name.trim().toLowerCase()}`
    case 'break':
      return 'break'
    case 'dynamic': {
      const sig = token.options
        .map((o) => normalizeTagKey(o.raw, whitelist))
        .filter(Boolean)
        .sort()
        .join('|')
      return `dynamic:${sig}`
    }
  }
}

interface IndexedToken {
  key: string
  token: PromptTokenItem
  index: number
}

function buildIndexedTokens(
  items: readonly PromptTokenItem[],
  whitelist?: readonly string[],
): IndexedToken[] {
  const occurrences = new Map<string, number>()
  return items.map((token, index) => {
    const base = getTokenBaseSignature(token, whitelist)
    const count = occurrences.get(base) ?? 0
    occurrences.set(base, count + 1)
    return {
      key: `${base}#${count}`,
      token,
      index,
    }
  })
}

function describeDynamicOptionDiff(
  a: DynamicTokenItem,
  b: DynamicTokenItem,
  whitelist?: readonly string[],
): string[] {
  const changes: string[] = []
  const mapA = new Map<string, { raw: string; muted: boolean }>()
  for (const opt of a.options) {
    mapA.set(normalizeTagKey(opt.raw, whitelist) || opt.id, {
      raw: opt.raw,
      muted: opt.muted,
    })
  }
  const mapB = new Map<string, { raw: string; muted: boolean }>()
  for (const opt of b.options) {
    mapB.set(normalizeTagKey(opt.raw, whitelist) || opt.id, {
      raw: opt.raw,
      muted: opt.muted,
    })
  }

  for (const [k, optB] of mapB.entries()) {
    const optA = mapA.get(k)
    if (!optA) {
      changes.push(`新增分支 "${optB.raw}"`)
    } else if (optA.muted !== optB.muted) {
      changes.push(
        `分支 "${optB.raw}" ${optB.muted ? '已静音' : '已取消静音'}`,
      )
    }
  }
  for (const [k, optA] of mapA.entries()) {
    if (!mapB.has(k)) {
      changes.push(`移除分支 "${optA.raw}"`)
    }
  }

  if (
    changes.length === 0 &&
    a.options.map((o) => o.raw).join('|') !== b.options.map((o) => o.raw).join('|')
  ) {
    changes.push('动态分支顺序已调整')
  }

  return changes
}

function diffZoneTokens(
  itemsA: readonly PromptTokenItem[],
  itemsB: readonly PromptTokenItem[],
  whitelist?: readonly string[],
): TokenDiffEntry[] {
  const indexedA = buildIndexedTokens(itemsA, whitelist)
  const indexedB = buildIndexedTokens(itemsB, whitelist)

  // Secondary matching by token.id for dynamic blocks whose options changed in place
  const byKeyB = new Map<string, IndexedToken>()
  const byIdB = new Map<string, IndexedToken>()
  for (const entry of indexedB) {
    byKeyB.set(entry.key, entry)
    byIdB.set(entry.token.id, entry)
  }

  const matchedBKeys = new Set<string>()
  const results: TokenDiffEntry[] = []

  // Preserve A order for matched/removed tokens, then append purely added tokens from B
  for (const entryA of indexedA) {
    let matchB = byKeyB.get(entryA.key)
    if (!matchB && entryA.token.kind === 'dynamic') {
      const idMatch = byIdB.get(entryA.token.id)
      if (idMatch && idMatch.token.kind === 'dynamic' && !matchedBKeys.has(idMatch.key)) {
        matchB = idMatch
      }
    }

    if (!matchB) {
      const weightA = entryA.token.kind === 'break' ? undefined : entryA.token.weight
      results.push({
        key: entryA.key,
        status: 'removed',
        kind: entryA.token.kind,
        label: getTokenLabel(entryA.token),
        zh: entryA.token.kind === 'tag' ? entryA.token.zh : undefined,
        tokenA: entryA.token,
        indexA: entryA.index,
        weightA,
        weightChanged: false,
        mutedA: entryA.token.muted,
        mutedChanged: false,
        orderChanged: false,
        detailChanges: [],
      })
      continue
    }

    matchedBKeys.add(matchB.key)

    const tokenA = entryA.token
    const tokenB = matchB.token
    const weightA = tokenA.kind === 'break' ? undefined : tokenA.weight
    const weightB = tokenB.kind === 'break' ? undefined : tokenB.weight
    const weightDelta =
      weightA !== undefined && weightB !== undefined
        ? roundDelta(weightB - weightA)
        : undefined
    const weightChanged =
      weightDelta !== undefined ? Math.abs(weightDelta) > 1e-6 : false

    const mutedChanged = tokenA.muted !== tokenB.muted
    const orderChanged = entryA.index !== matchB.index

    const detailChanges: string[] = []
    if (tokenA.kind === 'tag' && tokenB.kind === 'tag' && tokenA.raw !== tokenB.raw) {
      detailChanges.push(`原词格式 "${tokenA.raw}" → "${tokenB.raw}"`)
    }
    if (tokenA.kind === 'lora' && tokenB.kind === 'lora' && tokenA.name !== tokenB.name) {
      detailChanges.push(`LoRA 名称 "${tokenA.name}" → "${tokenB.name}"`)
    }
    if (tokenA.kind === 'dynamic' && tokenB.kind === 'dynamic') {
      detailChanges.push(...describeDynamicOptionDiff(tokenA, tokenB, whitelist))
    }

    const isModified =
      weightChanged || mutedChanged || orderChanged || detailChanges.length > 0

    results.push({
      key: matchB.key,
      status: isModified ? 'modified' : 'unchanged',
      kind: tokenB.kind,
      label: getTokenLabel(tokenB),
      zh:
        tokenB.kind === 'tag'
          ? (tokenB.zh ?? (tokenA.kind === 'tag' ? tokenA.zh : undefined))
          : undefined,
      tokenA,
      tokenB,
      indexA: entryA.index,
      indexB: matchB.index,
      weightA,
      weightB,
      weightDelta,
      weightChanged,
      mutedA: tokenA.muted,
      mutedB: tokenB.muted,
      mutedChanged,
      orderChanged,
      detailChanges,
    })
  }

  for (const entryB of indexedB) {
    if (matchedBKeys.has(entryB.key)) continue
    const weightB = entryB.token.kind === 'break' ? undefined : entryB.token.weight
    results.push({
      key: entryB.key,
      status: 'added',
      kind: entryB.token.kind,
      label: getTokenLabel(entryB.token),
      zh: entryB.token.kind === 'tag' ? entryB.token.zh : undefined,
      tokenB: entryB.token,
      indexB: entryB.index,
      weightB,
      weightChanged: false,
      mutedB: entryB.token.muted,
      mutedChanged: false,
      orderChanged: false,
      detailChanges: [],
    })
  }

  return results
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false
    return a.every((v, i) => v === b[i])
  }
  return false
}

function diffSyntaxOptions(
  a: SyntaxOptions,
  b: SyntaxOptions,
): SyntaxFieldDiff[] {
  return SYNTAX_FIELD_LABELS.map(({ key, label }) => {
    const valueA = a[key]
    const valueB = b[key]
    return {
      key,
      label,
      valueA,
      valueB,
      changed: !valuesEqual(valueA, valueB),
    }
  })
}

function diffComfyParams(
  a: ComfyGenParams,
  b: ComfyGenParams,
): ParamFieldDiff[] {
  return PARAM_FIELD_META.map(({ key, label, isNumeric }) => {
    const rawA = a[key]
    const rawB = b[key]
    const normA = typeof rawA === 'string' ? rawA.trim() : rawA
    const normB = typeof rawB === 'string' ? rawB.trim() : rawB

    const changed =
      isNumeric && typeof normA === 'number' && typeof normB === 'number'
        ? Math.abs(normB - normA) > 1e-6
        : (normA ?? '') !== (normB ?? '')

    const numericDelta =
      isNumeric && typeof normA === 'number' && typeof normB === 'number'
        ? roundDelta(normB - normA)
        : undefined

    return {
      key,
      label,
      valueA: rawA,
      valueB: rawB,
      numericDelta: changed ? numericDelta : undefined,
      changed,
    }
  })
}

/**
 * Pure TypeScript A/B diff engine for two `WorkspaceSnapshot` versions.
 * Objectively compares:
 * - Zone output ordering changes
 * - Per-zone track mute toggles and token additions / removals / weight / mute / order / detail changes
 * - SyntaxOptions changes
 * - ComfyGenParams changes
 * - Compiled Positive & Negative string changes
 */
export function diffSnapshots<TZoneId extends string = ZoneId>(
  snapshotA: WorkspaceSnapshot<TZoneId>,
  snapshotB: WorkspaceSnapshot<TZoneId>,
  profile?: PromptProfile<TZoneId>,
): SnapshotDiffReport<TZoneId> {
  const effectiveProfile =
    profile ?? (ILLUSTRIOUS_COMFYUI_PROFILE as unknown as PromptProfile<TZoneId>)

  const zoneLabelMap = new Map<TZoneId, string>()
  for (const z of effectiveProfile.zones) {
    zoneLabelMap.set(z.id, z.label)
  }

  const getZoneLabel = (zoneId: TZoneId): string =>
    zoneLabelMap.get(zoneId) ?? zoneId

  // 1. Zone ordering diff
  const orderA = [...snapshotA.doc.zoneOrder]
  const orderB = [...snapshotB.doc.zoneOrder]
  const orderChanged =
    orderA.length !== orderB.length ||
    orderA.some((zoneId, idx) => orderB[idx] !== zoneId)

  const movedZones: ZoneOrderDiff<TZoneId>['movedZones'] = []
  if (orderChanged) {
    for (let indexB = 0; indexB < orderB.length; indexB += 1) {
      const zoneId = orderB[indexB]!
      const indexA = orderA.indexOf(zoneId)
      if (indexA !== indexB) {
        movedZones.push({
          zoneId,
          zoneLabel: getZoneLabel(zoneId),
          indexA,
          indexB,
        })
      }
    }
  }

  const zoneOrderDiff: ZoneOrderDiff<TZoneId> = {
    changed: orderChanged,
    orderA,
    orderB,
    movedZones,
  }

  // 2. Per-zone token & mute diffs (ordered by B's zoneOrder, plus any extra zones from A/profile)
  const visitedZones = new Set<TZoneId>()
  const allZoneIds: TZoneId[] = []
  for (const id of [...orderB, ...orderA, ...effectiveProfile.defaultZoneOrder]) {
    if (!visitedZones.has(id)) {
      visitedZones.add(id)
      allZoneIds.push(id)
    }
  }

  const mergedWhitelist = Array.from(
    new Set([
      ...(snapshotA.syntaxOptions.preserveUnderscoreWhitelist ?? []),
      ...(snapshotB.syntaxOptions.preserveUnderscoreWhitelist ?? []),
    ]),
  )

  let addedTokens = 0
  let removedTokens = 0
  let modifiedTokens = 0
  let zoneMuteChanges = 0

  const zoneDiffs: ZoneDiffResult<TZoneId>[] = allZoneIds.map((zoneId) => {
    const trackA = snapshotA.doc.tracks[zoneId]
    const trackB = snapshotB.doc.tracks[zoneId]
    const trackMutedA = trackA?.muted ?? false
    const trackMutedB = trackB?.muted ?? false
    const trackMutedChanged = trackMutedA !== trackMutedB
    if (trackMutedChanged) zoneMuteChanges += 1

    const tokens = diffZoneTokens(
      trackA?.items ?? [],
      trackB?.items ?? [],
      mergedWhitelist.length > 0 ? mergedWhitelist : undefined,
    )

    let addedCount = 0
    let removedCount = 0
    let modifiedCount = 0
    let unchangedCount = 0

    for (const t of tokens) {
      if (t.status === 'added') addedCount += 1
      else if (t.status === 'removed') removedCount += 1
      else if (t.status === 'modified') modifiedCount += 1
      else unchangedCount += 1
    }

    addedTokens += addedCount
    removedTokens += removedCount
    modifiedTokens += modifiedCount

    return {
      zoneId,
      zoneLabel: getZoneLabel(zoneId),
      trackMutedA,
      trackMutedB,
      trackMutedChanged,
      tokens,
      addedCount,
      removedCount,
      modifiedCount,
      unchangedCount,
      hasChanges:
        trackMutedChanged ||
        addedCount > 0 ||
        removedCount > 0 ||
        modifiedCount > 0,
    }
  })

  // 3. SyntaxOptions & ComfyGenParams diffs
  const syntaxDiffs = diffSyntaxOptions(
    snapshotA.syntaxOptions,
    snapshotB.syntaxOptions,
  )
  const paramDiffs = diffComfyParams(snapshotA.params, snapshotB.params)

  const syntaxChanges = syntaxDiffs.filter((d) => d.changed).length
  const paramChanges = paramDiffs.filter((d) => d.changed).length

  // 4. Compiled prompt comparison
  const compiledA = serializeDocument(
    snapshotA.doc,
    effectiveProfile,
    snapshotA.syntaxOptions,
  )
  const compiledB = serializeDocument(
    snapshotB.doc,
    effectiveProfile,
    snapshotB.syntaxOptions,
  )

  const totalChanges =
    addedTokens +
    removedTokens +
    modifiedTokens +
    zoneMuteChanges +
    (orderChanged ? 1 : 0) +
    syntaxChanges +
    paramChanges

  return {
    snapshotAId: snapshotA.id,
    snapshotBId: snapshotB.id,
    snapshotAName: snapshotA.name,
    snapshotBName: snapshotB.name,
    zoneOrderDiff,
    zoneDiffs,
    syntaxDiffs,
    paramDiffs,
    compiled: {
      positiveA: compiledA.positive,
      positiveB: compiledB.positive,
      positiveChanged: compiledA.positive !== compiledB.positive,
      negativeA: compiledA.negative,
      negativeB: compiledB.negative,
      negativeChanged: compiledA.negative !== compiledB.negative,
    },
    summary: {
      isIdentical: totalChanges === 0,
      totalChanges,
      addedTokens,
      removedTokens,
      modifiedTokens,
      zoneMuteChanges,
      zoneOrderChanged: orderChanged,
      syntaxChanges,
      paramChanges,
    },
  }
}
