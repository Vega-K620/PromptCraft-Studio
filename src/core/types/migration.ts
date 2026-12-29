import type { PromptDocument, PromptTokenItem, TagTokenItem, ZoneId } from './models'
import type { PromptProfile } from './profile'
import { createEmptyPromptDocument } from './profiles'

export interface MigratePromptResult {
  doc: PromptDocument<ZoneId>
  totalTokens: number
  adaptedCount: number
  notes: string[]
}

const PONY_SCORE_KEYS = new Set([
  'score_9',
  'score_8_up',
  'score_7_up',
  'score_6_up',
  'score_5_up',
  'score_4_up',
  'score_8',
  'score_7',
  'score_6',
  'score_5',
  'score_4',
  'score_3',
  'score_2',
  'score_1',
  'source_anime',
  'source_pony',
  'source_furry',
  'source_cartoon',
  'rating_safe',
  'rating_questionable',
  'rating_explicit',
])

const ANIME_META_QUALITY_KEYS = new Set([
  'masterpiece',
  'best_quality',
  'high_quality',
  'amazing_quality',
  'very_aesthetic',
  'aesthetic',
  'absurdres',
  'highres',
  'newest',
  'recent',
  'ultra-detailed',
  'highly_detailed',
])

function normalizeSimpleKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, '_')
}

function cloneTokenWithNewId(token: PromptTokenItem, seqRef: { n: number }): PromptTokenItem {
  seqRef.n += 1
  const newId = `mig_${Date.now().toString(36)}_${seqRef.n}`
  if (token.kind === 'tag') {
    return { ...token, id: newId }
  }
  if (token.kind === 'dynamic') {
    return {
      ...token,
      id: newId,
      options: token.options.map((o, idx) => ({ ...o, id: `${newId}_o${idx}` })),
    }
  }
  return { ...token, id: newId }
}

function adaptArtistPrefix(raw: string, targetMode: 'none' | 'at' | 'artist_colon'): { raw: string; changed: boolean } {
  const trimmed = raw.trim()
  const hadAt = trimmed.startsWith('@')
  const hadArtistColon = /^artist:\s*/i.test(trimmed)
  if (!hadAt && !hadArtistColon) {
    return { raw: trimmed, changed: false }
  }
  const base = hadAt
    ? trimmed.slice(1).trim()
    : trimmed.replace(/^artist:\s*/i, '').trim()
  if (!base) return { raw: trimmed, changed: false }

  const next =
    targetMode === 'at'
      ? `@${base}`
      : targetMode === 'artist_colon'
        ? `artist:${base}`
        : base
  return { raw: next, changed: next !== trimmed }
}

/**
 * Pure cross-model prompt document migrator.
 * - Preserves all 8-zone tokens and mutes while reordering zones to `targetProfile.defaultZoneOrder`.
 * - Intelligently adapts model-specific quality/score prefixes and artist tag prefixes (`@` <-> `artist:` <-> plain).
 */
export function migratePromptDocument(
  sourceDoc: PromptDocument<ZoneId>,
  _sourceProfile: PromptProfile<ZoneId>,
  targetProfile: PromptProfile<ZoneId>,
): MigratePromptResult {
  const targetDoc = createEmptyPromptDocument(targetProfile)
  const seqRef = { n: 0 }
  let adaptedCount = 0
  let totalTokens = 0
  const notes: string[] = []

  const targetArtistMode = targetProfile.defaultSyntaxOptions.artistPrefixMode ?? 'none'
  const isTargetNaturalOnly =
    targetProfile.modelFamily === 'flux' || targetProfile.modelFamily === 'sd35'
  const isTargetPony = targetProfile.modelFamily === 'pony'
  const isTargetAnima = targetProfile.modelFamily === 'anima'
  const isTargetAnimeStandard =
    targetProfile.modelFamily === 'illustrious' ||
    targetProfile.modelFamily === 'noobai' ||
    targetProfile.modelFamily === 'novelai' ||
    targetProfile.modelFamily === 'sd15'

  for (const zone of targetProfile.zones) {
    const srcTrack = sourceDoc.tracks[zone.id]
    if (!srcTrack) continue

    const dstTrack = targetDoc.tracks[zone.id]
    dstTrack.muted = srcTrack.muted
    dstTrack.collapsed = zone.id === 'negative' && !targetProfile.supportsNegative
      ? true
      : Boolean(srcTrack.collapsed)

    const migratedItems: PromptTokenItem[] = []
    for (const token of srcTrack.items) {
      const copy = cloneTokenWithNewId(token, seqRef)

      if (copy.kind === 'tag') {
        const key = normalizeSimpleKey(copy.raw)

        // 1. Quality zone prefix adaptation
        if (zone.id === 'quality') {
          if (isTargetNaturalOnly && (PONY_SCORE_KEYS.has(key) || ANIME_META_QUALITY_KEYS.has(key))) {
            adaptedCount += 1
            continue
          }
          if (isTargetPony && ANIME_META_QUALITY_KEYS.has(key)) {
            adaptedCount += 1
            continue
          }
          if (isTargetAnimeStandard && PONY_SCORE_KEYS.has(key)) {
            adaptedCount += 1
            continue
          }
          if (isTargetAnima && (key === 'score_8_up' || key === 'score_7_up' || key === 'score_6_up')) {
            adaptedCount += 1
            continue
          }
        }

        // 2. Artist prefix adaptation (`@artist` <-> `artist:name` <-> `name`)
        if (zone.id === 'artist_style') {
          const { raw: nextRaw, changed } = adaptArtistPrefix(copy.raw, targetArtistMode)
          if (changed) {
            copy.raw = nextRaw
            adaptedCount += 1
          }
        }
      }

      migratedItems.push(copy)
    }

    dstTrack.items = migratedItems
  }

  // Ensure target-specific quality prefix when migrating into Pony / Anima / Illustrious-family
  const ensureQualityTags = (tags: Array<{ raw: string; zh: string }>, reason: string) => {
    const qTrack = targetDoc.tracks.quality
    const existing = new Set(
      qTrack.items
        .filter((t): t is TagTokenItem => t.kind === 'tag')
        .map((t) => normalizeSimpleKey(t.raw)),
    )
    const toPrepend: TagTokenItem[] = []
    for (const item of tags) {
      if (!existing.has(normalizeSimpleKey(item.raw))) {
        seqRef.n += 1
        toPrepend.push({
          id: `mig_${Date.now().toString(36)}_${seqRef.n}`,
          kind: 'tag',
          raw: item.raw,
          zh: item.zh,
          weight: 1.0,
          muted: false,
        })
      }
    }
    if (toPrepend.length > 0) {
      qTrack.items = [...toPrepend, ...qTrack.items]
      adaptedCount += toPrepend.length
      notes.push(reason)
    }
  }

  const hasAnyPositiveToken = targetProfile.zones
    .filter((z) => z.polarity === 'positive')
    .some((z) => (sourceDoc.tracks[z.id]?.items.length ?? 0) > 0)

  if (hasAnyPositiveToken) {
    if (isTargetPony) {
      ensureQualityTags(
        [
          { raw: 'score_9', zh: '评分 9' },
          { raw: 'score_8_up', zh: '评分 8+' },
          { raw: 'score_7_up', zh: '评分 7+' },
          { raw: 'score_6_up', zh: '评分 6+' },
        ],
        '已自动适配 Pony 评分前缀 (score_9 ~ score_6_up)',
      )
    } else if (isTargetAnima) {
      ensureQualityTags(
        [
          { raw: 'masterpiece', zh: '杰作' },
          { raw: 'best_quality', zh: '最佳画质' },
          { raw: 'score_7', zh: '高评分 7' },
        ],
        '已自动适配 Anima 质量与 score_7 前缀',
      )
    } else if (isTargetAnimeStandard && targetDoc.tracks.quality.items.length === 0) {
      ensureQualityTags(
        [
          { raw: 'masterpiece', zh: '杰作' },
          { raw: 'best_quality', zh: '最佳画质' },
        ],
        '已自动补充标准质量起手词',
      )
    } else if (isTargetNaturalOnly && adaptedCount > 0) {
      notes.push('已清理不适用于自然语言 DiT 模型的 Danbooru 评分/质量标签')
    }
  }

  for (const zone of targetProfile.zones) {
    totalTokens += targetDoc.tracks[zone.id].items.length
  }

  return {
    doc: targetDoc,
    totalTokens,
    adaptedCount,
    notes,
  }
}
