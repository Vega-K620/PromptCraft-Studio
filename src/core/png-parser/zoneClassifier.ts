import {
  ILLUSTRIOUS_COMFYUI_PROFILE,
  createEmptyPromptDocument,
  getZonePolarity,
  type CuratedTagEntry,
  type DanbooruIndexEntry,
  type PromptDocument,
  type PromptProfile,
  type ZoneId,
  type ZonePolarity,
} from '../types'
import {
  isUnderscoreProtectedTag,
  normalizeTagKey,
  parseComfyPrompt,
} from '../syntax'
import type {
  ClassificationConfidence,
  ClassificationSource,
  ClassifiedPromptResult,
  ClassifiedTokenItem,
  ClassifyCatalogSource,
  ClassifyPromptsOptions,
} from './types'

type PositiveZoneId = Exclude<ZoneId, 'negative'>

interface HeuristicMatch {
  zoneId: PositiveZoneId
  reason: string
}

const QUALITY_EXACT = new Set([
  'masterpiece',
  'best_quality',
  'high_quality',
  'amazing_quality',
  'great_quality',
  'very_aesthetic',
  'aesthetic',
  'absurdres',
  'highres',
  'incredibly_absurdres',
  'newest',
  'recent',
  'mid',
  'early',
  'oldest',
  'retro_artstyle',
  'highly_detailed',
  'ultra_detailed',
  'intricate_details',
  'source_anime',
  'source_cartoon',
  'score_9',
  'score_8_up',
  'score_7_up',
  'score_6_up',
  'score_5_up',
  '4k',
  '8k',
  'hdr',
  'raw_photo',
])

const QUALITY_PATTERNS: readonly RegExp[] = [
  /^score_\d(_up)?$/,
  /^year_(19|20)\d{2}$/,
  /(^|_)quality$/,
  /^(very_)?aesthetic$/,
  /^(absurd|high|ultra)res$/,
  /^(highly|ultra|extremely)_detailed$/,
]

const SUBJECT_EXACT = new Set([
  'solo',
  'solo_focus',
  'duo',
  'trio',
  'couple',
  'multiple_girls',
  'multiple_boys',
  'multiple_others',
  'portrait',
  'upper_body',
  'lower_body',
  'full_body',
  'cowboy_shot',
  'close-up',
  'close_up',
  'face_focus',
  'head_out_of_frame',
  'feet_out_of_frame',
  'wide_shot',
  'very_wide_shot',
  'establishing_shot',
  'dutch_angle',
  'from_above',
  'from_below',
  'from_behind',
  'from_side',
  'profile',
  'pov',
  'fisheye',
  'foreshortening',
  'perspective',
  'dynamic_angle',
  'cinematic_angle',
  'back_view',
  'three-quarter_view',
  'front_view',
])

const SUBJECT_PATTERNS: readonly RegExp[] = [
  /^\d+\+?(girl|girls|boy|boys|other|others)$/,
  /^(close|medium|wide|cowboy)_shot$/,
  /^from_(above|below|behind|side|outside|inside)$/,
  /_focus$/,
]

const ARTIST_STYLE_EXACT = new Set([
  'anime_coloring',
  'cel_shading',
  'flat_color',
  'impasto',
  'watercolor',
  'watercolor_(medium)',
  'oil_painting',
  'oil_painting_(medium)',
  'acrylic_paint_(medium)',
  'gouache_(medium)',
  'sketch',
  'lineart',
  'monochrome',
  'greyscale',
  'grayscale',
  'pixel_art',
  'chibi',
  'official_art',
  'game_cg',
  'anime_screenshot',
  'light_novel_illustration',
  'thick_outline',
  'colored_lineart',
  'painterly',
  'semi-realistic',
  'realistic',
  'photorealistic',
  '2.5d',
  '3d',
  'ink_(medium)',
  'pastel_(medium)',
])

const ARTIST_STYLE_PATTERNS: readonly RegExp[] = [
  /^artist:/,
  /^by_/,
  /^style:/,
  /_\(artist\)$/,
  /_\(style\)$/,
  /_\(medium\)$/,
  /_(artstyle|style|coloring|shading|painting|lineart)$/,
]

const CHARACTER_EXACT = new Set([
  'original',
  'original_character',
  'oc',
  'crossover',
  'cosplay',
])

const NON_CHARACTER_PAREN_SUFFIXES = new Set([
  'medium',
  'style',
  'artist',
  'cosplay',
  'object',
  'color',
  'anatomy',
  'clothing',
  'pose',
  'gesture',
  'expression',
  'lighting',
  'weather',
  'background',
])

const ACTION_EXPRESSION_PATTERNS: readonly RegExp[] = [
  /^looking_(at|away|back|down|up|to_the_side|afar)/,
  /(^|_)(smile|smiling|grin|smirk|blush|blushing|crying|tears|frown|pout|wink|expressionless|serious|angry|surprised|embarrassed|shy|happy|sad|nervous|determined|smug)$/,
  /(^|_)(open_mouth|closed_mouth|closed_eyes|half-closed_eyes|wide-eyed|parted_lips|tongue_out)$/,
  /(^|_)(sitting|standing|lying|kneeling|crouching|squatting|leaning|running|walking|jumping|floating|flying|dancing|reaching|hugging|holding|waving|pointing|praying|saluting|stretching|turning|looking_back)$/,
  /^(holding|carrying|eating|drinking|reading|playing|drawing|riding|wielding)_/,
  /^(arms|hands|hand|finger|legs|head)_(up|down|behind|crossed|together|on|in|out|tilted|raised)/,
  /(^|_)(peace_sign|v_sign|heart_hands|crossed_arms|dynamic_pose|fighting_stance|contrapposto)$/,
]

const APPEARANCE_PATTERNS: readonly RegExp[] = [
  /_(hair|eyes|ears|tail|wings|horns|bangs|braid|braids|bun|buns|ponytail|twintails|ahoge|sidelocks|eyelashes|eyebrows|pupils|skin|nails|lips)$/,
  /^(long|short|medium|very_long|absurdly_long|messy|wavy|curly|straight|spiky|floating|gradient|multicolored|streaked)_hair$/,
  /(^|_)(dress|skirt|shirt|blouse|jacket|coat|hoodie|sweater|cardigan|vest|suit|uniform|kimono|yukata|hanfu|cheongsam|bikini|swimsuit|leotard|bodysuit|armor|cape|cloak|scarf|tie|necktie|bowtie|ribbon|bow|choker|necklace|earrings|glasses|eyewear|hat|beret|cap|hood|crown|tiara|hairpin|hairband|headphones|gloves|fingerless_gloves|thighhighs|stockings|pantyhose|socks|kneehighs|boots|shoes|heels|sandals|sneakers|shorts|pants|jeans|leggings|apron|maid|gothic|lolita|frills|lace|sleeves|off_shoulder|cleavage|collarbone|bare_shoulders|breasts|petite|slender|tall|curvy|cat_ears|fox_ears|elf_ears|pointy_ears|halo|horns|wings)$/,
]

const SCENE_LIGHTING_PATTERNS: readonly RegExp[] = [
  /(^|_)(background|indoors|outdoors|sky|cloud|clouds|sunset|sunrise|twilight|dusk|dawn|night|midnight|moon|moonlight|starry_sky|stars|milky_way|sun|sunlight|day|morning|afternoon|evening|golden_hour|blue_hour|overcast|rain|raining|snow|snowing|fog|mist|wind|windy|storm|lightning)$/,
  /(^|_)(lighting|light|backlight|backlighting|rim_light|rim_lighting|volumetric_lighting|god_rays|sunbeam|tyndall|chiaroscuro|shadow|shadows|lens_flare|bokeh|depth_of_field|blurry_background|chromatic_aberration|bloom|glowing|glow|sparkle|sparkles|particles|floating_particles|light_particles|petals|cherry_blossoms|falling_petals|autumn_leaves|fireflies|bubbles|smoke|steam|fire|flames|magic|aura|vignette|film_grain|motion_blur)$/,
  /(^|_)(forest|woods|beach|ocean|sea|shore|lake|river|water|waterfall|mountain|hill|field|meadow|flower_field|garden|park|city|cityscape|street|alley|bridge|rooftop|balcony|window|classroom|school|library|bedroom|room|cafe|restaurant|shop|train|station|shrine|temple|church|cathedral|castle|palace|ruins|dungeon|cyberpunk|neon|sci-fi|fantasy_background|scenery|landscape)$/,
]

function classifyByHeuristics(
  normalizedKey: string,
  raw: string,
): HeuristicMatch | null {
  if (QUALITY_EXACT.has(normalizedKey) || QUALITY_PATTERNS.some((p) => p.test(normalizedKey))) {
    return { zoneId: 'quality', reason: '画质/年代关键词启发式归类' }
  }

  if (
    ARTIST_STYLE_EXACT.has(normalizedKey) ||
    ARTIST_STYLE_PATTERNS.some((p) => p.test(normalizedKey))
  ) {
    return { zoneId: 'artist_style', reason: '画师/画风媒介启发式归类' }
  }

  if (SUBJECT_EXACT.has(normalizedKey) || SUBJECT_PATTERNS.some((p) => p.test(normalizedKey))) {
    return { zoneId: 'subject', reason: '人数/镜头景别启发式归类' }
  }

  if (CHARACTER_EXACT.has(normalizedKey)) {
    return { zoneId: 'character', reason: '角色/作品标识启发式归类' }
  }

  // Danbooru character/copyright parenthetical convention: e.g. `rem_(re:zero)`
  const parenMatch = /^[^()]+\(([^()]+)\)$/.exec(normalizedKey)
  if (parenMatch) {
    const suffix = parenMatch[1]!.trim()
    if (!NON_CHARACTER_PAREN_SUFFIXES.has(suffix)) {
      return { zoneId: 'character', reason: 'Danbooru 角色/作品括号格式启发式归类' }
    }
  }

  // Kaomoji expressions -> action_expression
  if (isUnderscoreProtectedTag(raw)) {
    return { zoneId: 'action_expression', reason: '颜文字表情启发式归类' }
  }

  if (ACTION_EXPRESSION_PATTERNS.some((p) => p.test(normalizedKey))) {
    return { zoneId: 'action_expression', reason: '动作/表情/视线启发式归类' }
  }

  if (SCENE_LIGHTING_PATTERNS.some((p) => p.test(normalizedKey))) {
    return { zoneId: 'scene_lighting', reason: '场景/光影/氛围启发式归类' }
  }

  if (APPEARANCE_PATTERNS.some((p) => p.test(normalizedKey))) {
    return { zoneId: 'appearance', reason: '外貌/服饰特征启发式归类' }
  }

  return null
}

function buildLookupMaps(
  catalog: ClassifyCatalogSource<ZoneId>,
  whitelist?: readonly string[],
) {
  const curatedMap = new Map<string, CuratedTagEntry<ZoneId>>()
  for (const entry of catalog.curatedEntries) {
    const key = normalizeTagKey(entry.tag, whitelist)
    if (key && !curatedMap.has(key)) {
      curatedMap.set(key, entry)
    }
  }

  const danbooruMap = new Map<string, DanbooruIndexEntry<ZoneId>>()
  for (const entry of catalog.danbooruIndex) {
    const key = normalizeTagKey(entry.tag, whitelist)
    if (key && !danbooruMap.has(key)) {
      danbooruMap.set(key, entry)
    }
  }

  return { curatedMap, danbooruMap }
}

function classifySingleTagRaw(
  raw: string,
  curatedMap: Map<string, CuratedTagEntry<ZoneId>>,
  danbooruMap: Map<string, DanbooruIndexEntry<ZoneId>>,
  fallbackPositiveZone: PositiveZoneId,
  whitelist?: readonly string[],
): {
  zoneId: PositiveZoneId
  source: ClassificationSource
  confidence: ClassificationConfidence
  reason: string
  zh?: string
  catalogId?: string
} {
  const key = normalizeTagKey(raw, whitelist)

  const curated = curatedMap.get(key)
  if (curated && curated.zoneId !== 'negative') {
    return {
      zoneId: curated.zoneId,
      source: 'curated',
      confidence: 'exact',
      reason: `精选词库精确匹配 (${curated.subGroupLabel})`,
      zh: curated.zh,
      catalogId: curated.id,
    }
  }

  const danbooru = danbooruMap.get(key)
  if (danbooru && danbooru.zoneHint !== 'negative') {
    return {
      zoneId: danbooru.zoneHint,
      source: 'danbooru',
      confidence: 'exact',
      reason: `Danbooru 词典索引匹配 (${danbooru.category})`,
      zh: danbooru.zh || undefined,
    }
  }

  const heuristic = classifyByHeuristics(key, raw)
  if (heuristic) {
    return {
      zoneId: heuristic.zoneId,
      source: 'heuristic',
      confidence: 'heuristic',
      reason: heuristic.reason,
      zh: curated?.zh || danbooru?.zh || undefined,
    }
  }

  return {
    zoneId: fallbackPositiveZone,
    source: 'fallback',
    confidence: 'fallback',
    reason: '未精确命中词库，暂归入默认分区（可在下方手动微调）',
    zh: curated?.zh || danbooru?.zh || undefined,
  }
}

/**
 * Parses and classifies ComfyUI Positive and/or Negative prompt text into
 * PromptCraft Studio's 8 standard zones using `parseComfyPrompt`, curated/Danbooru
 * catalogs, and objective Danbooru heuristics.
 */
export function classifyComfyPrompts(
  input: { positiveText?: string; negativeText?: string },
  catalog: ClassifyCatalogSource<ZoneId>,
  options?: ClassifyPromptsOptions,
): ClassifiedPromptResult<ZoneId> {
  const whitelist = options?.syntaxOptions?.preserveUnderscoreWhitelist
  const fallbackPositiveZone: PositiveZoneId =
    options?.fallbackPositiveZone && options.fallbackPositiveZone !== 'negative'
      ? options.fallbackPositiveZone
      : 'appearance'

  let seq = 0
  const createId =
    options?.createId ??
    (() => {
      seq += 1
      return `imp_${seq}`
    })

  const { curatedMap, danbooruMap } = buildLookupMaps(catalog, whitelist)
  const items: ClassifiedTokenItem<ZoneId>[] = []

  // 1. Positive prompt parsing & 7-zone classification
  if (input.positiveText && input.positiveText.trim()) {
    const parsedPos = parseComfyPrompt(input.positiveText, { createId })
    let lastPositiveZone: PositiveZoneId = 'quality'

    for (const token of parsedPos.tokens) {
      if (token.kind === 'lora') {
        lastPositiveZone = 'artist_style'
        items.push({
          id: createId(),
          token,
          polarity: 'positive',
          zoneId: 'artist_style',
          source: 'heuristic',
          confidence: 'heuristic',
          reason: 'LoRA 扩展块归入画师与画风',
        })
        continue
      }

      if (token.kind === 'break') {
        items.push({
          id: createId(),
          token,
          polarity: 'positive',
          zoneId: lastPositiveZone,
          source: 'heuristic',
          confidence: 'heuristic',
          reason: 'BREAK 分段符跟随相邻前序分区',
        })
        continue
      }

      if (token.kind === 'dynamic') {
        // Enrich option zh labels and vote on target zone
        const votes = new Map<PositiveZoneId, number>()
        let bestConfidence: ClassificationConfidence = 'fallback'
        let bestSource: ClassificationSource = 'fallback'

        for (const opt of token.options) {
          const match = classifySingleTagRaw(
            opt.raw,
            curatedMap,
            danbooruMap,
            fallbackPositiveZone,
            whitelist,
          )
          if (!opt.zh && match.zh) opt.zh = match.zh
          const weight = match.confidence === 'exact' ? 3 : match.confidence === 'heuristic' ? 2 : 1
          votes.set(match.zoneId, (votes.get(match.zoneId) ?? 0) + weight)
          if (match.confidence === 'exact') {
            bestConfidence = 'exact'
            bestSource = match.source
          } else if (match.confidence === 'heuristic' && bestConfidence === 'fallback') {
            bestConfidence = 'heuristic'
            bestSource = 'heuristic'
          }
        }

        let winningZone: PositiveZoneId = fallbackPositiveZone
        let bestScore = -1
        for (const [z, score] of votes.entries()) {
          if (score > bestScore) {
            bestScore = score
            winningZone = z
          }
        }
        lastPositiveZone = winningZone
        items.push({
          id: createId(),
          token,
          polarity: 'positive',
          zoneId: winningZone,
          source: bestSource,
          confidence: bestConfidence,
          reason:
            bestConfidence === 'exact'
              ? '动态语法分支命中词库归类'
              : bestConfidence === 'heuristic'
                ? '动态语法分支启发式归类'
                : '动态语法默认回落归类',
        })
        continue
      }

      // Standard tag token
      const match = classifySingleTagRaw(
        token.raw,
        curatedMap,
        danbooruMap,
        fallbackPositiveZone,
        whitelist,
      )
      if (!token.zh && match.zh) token.zh = match.zh
      if (!token.catalogId && match.catalogId) token.catalogId = match.catalogId
      lastPositiveZone = match.zoneId

      items.push({
        id: createId(),
        token,
        polarity: 'positive',
        zoneId: match.zoneId,
        source: match.source,
        confidence: match.confidence,
        reason: match.reason,
      })
    }
  }

  // 2. Negative prompt parsing -> directly into `negative` zone with zh enrichment
  if (input.negativeText && input.negativeText.trim()) {
    const parsedNeg = parseComfyPrompt(input.negativeText, { createId })

    for (const token of parsedNeg.tokens) {
      if (token.kind === 'tag') {
        const key = normalizeTagKey(token.raw, whitelist)
        const curated = curatedMap.get(key)
        const danbooru = danbooruMap.get(key)
        if (!token.zh) token.zh = curated?.zh ?? danbooru?.zh
        if (!token.catalogId && curated?.zoneId === 'negative') {
          token.catalogId = curated.id
        }
      } else if (token.kind === 'dynamic') {
        for (const opt of token.options) {
          const key = normalizeTagKey(opt.raw, whitelist)
          if (!opt.zh) {
            opt.zh = curatedMap.get(key)?.zh ?? danbooruMap.get(key)?.zh
          }
        }
      }

      items.push({
        id: createId(),
        token,
        polarity: 'negative',
        zoneId: 'negative',
        source: 'negative_polarity',
        confidence: 'exact',
        reason: '负面提示词直接归入负面分区',
      })
    }
  }

  let positiveCount = 0
  let negativeCount = 0
  let exactCount = 0
  let heuristicCount = 0
  let fallbackCount = 0

  for (const item of items) {
    if (item.polarity === 'negative') negativeCount += 1
    else positiveCount += 1

    if (item.confidence === 'exact') exactCount += 1
    else if (item.confidence === 'heuristic') heuristicCount += 1
    else fallbackCount += 1
  }

  return {
    items,
    summary: {
      total: items.length,
      positiveCount,
      negativeCount,
      exactCount,
      heuristicCount,
      fallbackCount,
    },
  }
}

/**
 * Builds a structured `PromptDocument<ZoneId>` from classified items
 * (respecting any user manual zone overrides made in the import preview).
 */
export function buildDocumentFromClassifiedItems(
  items: readonly ClassifiedTokenItem<ZoneId>[],
  profile: PromptProfile<ZoneId> = ILLUSTRIOUS_COMFYUI_PROFILE,
): PromptDocument<ZoneId> {
  const doc = createEmptyPromptDocument(profile)
  for (const item of items) {
    const targetZone = item.zoneId
    const track = doc.tracks[targetZone]
    if (!track) continue
    // Ensure polarity safety if a caller overrides zoneId
    const targetPolarity: ZonePolarity | undefined = getZonePolarity(
      profile,
      targetZone,
    )
    if (!targetPolarity) continue
    track.items.push(item.token)
  }
  return doc
}
