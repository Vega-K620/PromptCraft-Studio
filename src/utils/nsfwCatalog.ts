import {
  normalizeTagKey,
  type DanbooruIndexEntry,
  type ZoneId,
} from '@/core'
import type { CatalogTreeFolder, CatalogTreeLeaf } from './catalogTree'

interface NsfwSeedTag {
  tag: string
  zh: string
  zoneId: ZoneId
  desc?: string
}

interface NsfwCategorySpec {
  id: string
  label: string
  labelEn: string
  summary: string
  defaultZoneId: ZoneId
  seeds: readonly NsfwSeedTag[]
  matchRegex: RegExp
}

/**
 * Strict safety exclusion filter applied before bucketing tags from the full
 * Danbooru dictionary into the 18+ adult illustration card.
 */
const BLOCKED_SAFETY_REGEX =
  /(^|_)(loli|shota|toddler|infant|baby|child|children|kid|kids|underage|minor|elementary|kindergarten|preschool|cub|rape|noncon|non-con|forced|assault|molest|bestiality|zoophilia|beast|gore|guro|ryona|snuff|necro|scat|coprophilia|vomit|amputee|decapitat|mutilat|incest)/i

const NSFW_CATEGORY_SPECS: readonly NsfwCategorySpec[] = [
  {
    id: 'rating',
    label: '分级与审查控制',
    labelEn: 'Rating & Censorship',
    summary: '正向控制成人分级与去码倾向，或在负面区屏蔽马赛克/圣光/黑条审查。',
    defaultZoneId: 'quality',
    seeds: [
      { tag: 'nsfw', zh: '成人向分级 (NSFW)', zoneId: 'quality', desc: '正向开启成人向内容倾向' },
      { tag: 'explicit', zh: '明确分级 (Explicit)', zoneId: 'quality', desc: '高尺度成人分级标签' },
      { tag: 'questionable', zh: '擦边分级 (Questionable)', zoneId: 'quality', desc: '轻度性感/擦边分级标签' },
      { tag: 'sensitive', zh: '敏感分级 (Sensitive)', zoneId: 'quality', desc: '泳装/轻度暴露分级' },
      { tag: 'uncensored', zh: '无码 / 无审查', zoneId: 'quality', desc: '正向去除马赛克与遮挡' },
      { tag: 'censored', zh: '有码审查（常放负面）', zoneId: 'negative', desc: '放入负面提示词避免打码' },
      { tag: 'mosaic_censoring', zh: '马赛克打码（常放负面）', zoneId: 'negative', desc: '放入负面避免马赛克' },
      { tag: 'bar_censor', zh: '黑条打码（常放负面）', zoneId: 'negative', desc: '放入负面避免黑条遮挡' },
      { tag: 'light_censor', zh: '圣光遮挡（常放负面）', zoneId: 'negative', desc: '放入负面避免白色圣光' },
      { tag: 'steam_censor', zh: '蒸汽遮挡', zoneId: 'scene_lighting', desc: '温泉/浴室常见蒸汽遮挡效果' },
    ],
    matchRegex:
      /(^|_)(uncensored|censored|censor|censoring|mosaic_censoring|bar_censor|convenient_censoring|novelty_censor|blur_censor|heart_censor|hair_censor|steam_censor|light_censor|nsfw|explicit|questionable)$/,
  },
  {
    id: 'lingerie',
    label: '内衣、泳装与贴身服饰',
    labelEn: 'Lingerie & Swimwear',
    summary: '涵盖情趣内衣、比基尼、丝袜吊带、透视材质与撩衣/半脱等服饰状态词。',
    defaultZoneId: 'appearance',
    seeds: [
      { tag: 'lingerie', zh: '情趣内衣', zoneId: 'appearance' },
      { tag: 'bikini', zh: '比基尼泳装', zoneId: 'appearance' },
      { tag: 'micro_bikini', zh: '微型比基尼', zoneId: 'appearance' },
      { tag: 'string_bikini', zh: '系带比基尼', zoneId: 'appearance' },
      { tag: 'slingshot_swimsuit', zh: 'V字高叉泳衣', zoneId: 'appearance' },
      { tag: 'bra', zh: '胸罩', zoneId: 'appearance' },
      { tag: 'panties', zh: '内裤', zoneId: 'appearance' },
      { tag: 'thong', zh: '丁字裤', zoneId: 'appearance' },
      { tag: 'lace_trim', zh: '蕾丝花边', zoneId: 'appearance' },
      { tag: 'garter_belt', zh: '吊袜带', zoneId: 'appearance' },
      { tag: 'garter_straps', zh: '吊袜带绳', zoneId: 'appearance' },
      { tag: 'babydoll', zh: '蕾丝睡裙 (Babydoll)', zoneId: 'appearance' },
      { tag: 'negligee', zh: '薄纱睡衣', zoneId: 'appearance' },
      { tag: 'playboy_bunny', zh: '兔女郎装', zoneId: 'appearance' },
      { tag: 'highleg_leotard', zh: '高叉紧身衣', zoneId: 'appearance' },
      { tag: 'fishnets', zh: '渔网袜', zoneId: 'appearance' },
      { tag: 'sheer_legwear', zh: '超薄透肉丝袜', zoneId: 'appearance' },
      { tag: 'see-through', zh: '透视材质', zoneId: 'appearance' },
      { tag: 'wet_clothes', zh: '湿透贴身衣物', zoneId: 'appearance' },
      { tag: 'clothes_lift', zh: '撩起衣物', zoneId: 'action_expression' },
      { tag: 'shirt_lift', zh: '掀起衬衫', zoneId: 'action_expression' },
      { tag: 'skirt_lift', zh: '掀起裙摆', zoneId: 'action_expression' },
      { tag: 'undressing', zh: '宽衣/脱衣中', zoneId: 'action_expression' },
      { tag: 'partially_undressed', zh: '半褪衣物', zoneId: 'appearance' },
      { tag: 'off-shoulder_shirt', zh: '滑落露肩衣', zoneId: 'appearance' },
      { tag: 'open_shirt', zh: '敞开衬衫', zoneId: 'appearance' },
      { tag: 'panty_pull', zh: '拉扯内裤边缘', zoneId: 'action_expression' },
    ],
    matchRegex:
      /(^|_)(lingerie|bikini|swimsuit|bra|panties|underwear|thong|g-string|garter_belt|garter_straps|babydoll|negligee|chemise|corset|bustier|fishnet|fishnets|see-through|see_through|transparent_clothes|wet_clothes|wet_shirt|clothes_lift|shirt_lift|skirt_lift|dress_lift|undressing|partially_undressed|no_bra|no_panties|pantyshot|panty_peek|bra_peek|playboy_bunny|reverse_bunnysuit|highleg|leotard_aside|bikini_aside|open_clothes|unbuttoned|wardrobe_malfunction|torn_clothes|shredded_clothes|bodystocking|teddy|pasties|nipple_covers)$/,
  },
  {
    id: 'nudity_body',
    label: '裸露程度与体态展现',
    labelEn: 'Nudity & Body Focus',
    summary: '区分局部露肤（露背/露肩/侧乳）到半裸/全裸以及肌肤质感与身材比例词。',
    defaultZoneId: 'appearance',
    seeds: [
      { tag: 'nude', zh: '裸体', zoneId: 'appearance' },
      { tag: 'completely_nude', zh: '全裸', zoneId: 'appearance' },
      { tag: 'topless', zh: '上半身裸露', zoneId: 'appearance' },
      { tag: 'bottomless', zh: '下半身裸露', zoneId: 'appearance' },
      { tag: 'naked_towel', zh: '仅裹浴巾', zoneId: 'appearance' },
      { tag: 'naked_shirt', zh: '裸体穿衬衫', zoneId: 'appearance' },
      { tag: 'naked_apron', zh: '裸体围裙', zoneId: 'appearance' },
      { tag: 'cleavage', zh: '乳沟', zoneId: 'appearance' },
      { tag: 'sideboob', zh: '侧乳', zoneId: 'appearance' },
      { tag: 'underboob', zh: '下乳', zoneId: 'appearance' },
      { tag: 'backless_outfit', zh: '大露背装', zoneId: 'appearance' },
      { tag: 'bare_back', zh: '裸背', zoneId: 'appearance' },
      { tag: 'bare_shoulders', zh: '香肩外露', zoneId: 'appearance' },
      { tag: 'midriff', zh: '露腰腹', zoneId: 'appearance' },
      { tag: 'navel', zh: '肚脐', zoneId: 'appearance' },
      { tag: 'zettai_ryouiki', zh: '绝对领域', zoneId: 'appearance' },
      { tag: 'thigh_gap', zh: '大腿缝隙', zoneId: 'appearance' },
      { tag: 'curvy', zh: '丰腴曲线', zoneId: 'appearance' },
      { tag: 'voluptuous', zh: '丰满性感体型', zoneId: 'appearance' },
      { tag: 'large_breasts', zh: '丰满胸部', zoneId: 'appearance' },
      { tag: 'huge_breasts', zh: '极丰满胸部', zoneId: 'appearance' },
      { tag: 'medium_breasts', zh: '中等胸部', zoneId: 'appearance' },
      { tag: 'small_breasts', zh: '纤细小胸', zoneId: 'appearance' },
      { tag: 'shiny_skin', zh: '光泽肌肤', zoneId: 'appearance' },
      { tag: 'oiled', zh: '油亮肌理', zoneId: 'appearance' },
      { tag: 'tanlines', zh: '泳衣晒痕', zoneId: 'appearance' },
    ],
    matchRegex:
      /(^|_)(nude|naked|topless|bottomless|cleavage|sideboob|underboob|backboob|bare_back|bare_shoulders|backless|midriff|navel|thigh_gap|thick_thighs|wide_hips|curvy|voluptuous|breasts|nipples|areolae|shiny_skin|oiled|tanlines|sweaty_skin|wet_skin|naked_towel|naked_shirt|naked_apron|naked_ribbon|naked_coat|naked_sweater|ass|butt_crack|buttocks|hip_bones|pelvic_curtain|pubic_hair|navel_cutout|cleavage_cutout|breast_cutout|hip_vent)$/,
  },
  {
    id: 'mood_pose',
    label: '神态、姿势与氛围张力',
    labelEn: 'Mood & Sensual Poses',
    summary: '塑造魅惑眼神、脸红出汗、微张唇齿、回眸躺卧与舒展体态的动作表情词。',
    defaultZoneId: 'action_expression',
    seeds: [
      { tag: 'seductive_smile', zh: '魅惑微笑', zoneId: 'action_expression' },
      { tag: 'half-closed_eyes', zh: '迷离半眯眼', zoneId: 'action_expression' },
      { tag: 'heavy_blush', zh: '深度潮红', zoneId: 'action_expression' },
      { tag: 'full-face_blush', zh: '满脸通红', zoneId: 'action_expression' },
      { tag: 'sweat', zh: '微汗水珠', zoneId: 'action_expression' },
      { tag: 'parted_lips', zh: '微启双唇', zoneId: 'action_expression' },
      { tag: 'biting_lip', zh: '轻咬嘴唇', zoneId: 'action_expression' },
      { tag: 'tongue_out', zh: '吐舌', zoneId: 'action_expression' },
      { tag: 'looking_back', zh: '回眸注视', zoneId: 'action_expression' },
      { tag: 'lying', zh: '躺卧姿势', zoneId: 'action_expression' },
      { tag: 'on_back', zh: '仰卧', zoneId: 'action_expression' },
      { tag: 'on_stomach', zh: '俯卧', zoneId: 'action_expression' },
      { tag: 'on_side', zh: '侧卧', zoneId: 'action_expression' },
      { tag: 'arched_back', zh: '微弓脊背', zoneId: 'action_expression' },
      { tag: 'arms_behind_head', zh: '双手枕头/抬臂', zoneId: 'action_expression' },
      { tag: 'stretching', zh: '慵懒舒展', zoneId: 'action_expression' },
      { tag: 'kneeling', zh: '跪坐姿势', zoneId: 'action_expression' },
      { tag: 'all_fours', zh: '四肢着地伏姿', zoneId: 'action_expression' },
      { tag: 'straddling', zh: '跨坐姿势', zoneId: 'action_expression' },
      { tag: 'leaning_forward', zh: '前倾身体', zoneId: 'action_expression' },
      { tag: 'finger_to_mouth', zh: '手指轻触唇边', zoneId: 'action_expression' },
      { tag: 'covering_chest', zh: '手遮胸口', zoneId: 'action_expression' },
    ],
    matchRegex:
      /(^|_)(seductive|bedroom_eyes|half-closed_eyes|heavy_blush|full-face_blush|blush_stickers|flushed|sweat|sweating|steaming_body|parted_lips|biting_lip|licking_lips|saliva|arched_back|on_back|on_stomach|on_side|lying|all_fours|straddling|presenting|spread_legs|bent_over|leaning_forward|arms_behind_head|covering_breasts|covering_chest|breast_hold|breast_press|hand_on_hip|inviting|beckoning|eyelid_pull|finger_in_mouth|ahegao|torogao|embarrassed)$/,
  },
  {
    id: 'scene',
    label: '私密场景与光影布景',
    labelEn: 'Intimate Scenes & Lighting',
    summary: '卧室床榻、温泉蒸汽、浴室水汽、柔暖暗光与水珠反光等高频氛围环境词。',
    defaultZoneId: 'scene_lighting',
    seeds: [
      { tag: 'bedroom', zh: '卧室场景', zoneId: 'scene_lighting' },
      { tag: 'bed', zh: '床榻', zoneId: 'scene_lighting' },
      { tag: 'bed_sheet', zh: '凌乱床单', zoneId: 'scene_lighting' },
      { tag: 'on_bed', zh: '在床上', zoneId: 'scene_lighting' },
      { tag: 'pillow', zh: '枕头/靠枕', zoneId: 'scene_lighting' },
      { tag: 'bathroom', zh: '浴室', zoneId: 'scene_lighting' },
      { tag: 'bathtub', zh: '浴缸', zoneId: 'scene_lighting' },
      { tag: 'shower_(place)', zh: '淋浴间', zoneId: 'scene_lighting' },
      { tag: 'onsen', zh: '日式温泉', zoneId: 'scene_lighting' },
      { tag: 'hot_spring', zh: '露天温泉', zoneId: 'scene_lighting' },
      { tag: 'steam', zh: '缭绕水汽/蒸汽', zoneId: 'scene_lighting' },
      { tag: 'wet', zh: '湿润水珠质感', zoneId: 'scene_lighting' },
      { tag: 'water_drop', zh: '水滴反光', zoneId: 'scene_lighting' },
      { tag: 'poolside', zh: '泳池边', zoneId: 'scene_lighting' },
      { tag: 'hotel_room', zh: '酒店房间', zoneId: 'scene_lighting' },
      { tag: 'dim_lighting', zh: '昏暗柔光', zoneId: 'scene_lighting' },
      { tag: 'warm_lighting', zh: '暖调氛围光', zoneId: 'scene_lighting' },
      { tag: 'rim_lighting', zh: '轮廓边缘光', zoneId: 'scene_lighting' },
      { tag: 'backlight', zh: '柔焦逆光', zoneId: 'scene_lighting' },
      { tag: 'candlelight', zh: '烛光氛围', zoneId: 'scene_lighting' },
    ],
    matchRegex:
      /(^|_)(bedroom|bed|bed_sheet|on_bed|messy_bed|pillow|pillow_grab|bathroom|bathtub|bath|shower|onsen|hot_spring|sauna|steam|poolside|swimming_pool|hotel|love_hotel|jacuzzi|changing_room|locker_room|dim_lighting|candlelight|curtains|sheets|blanket|futon|under_covers|water_drop|wet_hair|dripping)$/,
  },
]

export interface NsfwSummaryItem {
  id: string
  label: string
  count: number
  summary: string
}

/**
 * Builds the categorized 18+ NSFW option card folder tree, combining curated
 * summary seeds with safe adult Danbooru tags extracted from the full index.
 */
export function buildNsfwCatalogFolder(
  danbooruIndex: readonly DanbooruIndexEntry<ZoneId>[],
): CatalogTreeFolder {
  // Fast lookup map for enriching seed tags with real post frequency & zh fallback
  const freqByKey = new Map<string, DanbooruIndexEntry<ZoneId>>()
  for (let i = 0; i < danbooruIndex.length; i++) {
    const e = danbooruIndex[i]!
    const k = normalizeTagKey(e.tag)
    if (k && !freqByKey.has(k)) {
      freqByKey.set(k, e)
    }
  }

  const children: CatalogTreeFolder[] = []
  let grandTotal = 0

  for (const spec of NSFW_CATEGORY_SPECS) {
    const leaves: CatalogTreeLeaf[] = []
    const seenKeys = new Set<string>()

    // 1. Pinned curated summary seeds first
    for (const seed of spec.seeds) {
      const nk = normalizeTagKey(seed.tag)
      if (!nk || seenKeys.has(nk)) continue
      seenKeys.add(nk)
      const matched = freqByKey.get(nk)
      leaves.push({
        key: `nsfw:${spec.id}:${seed.tag}`,
        tag: seed.tag,
        normalizedKey: nk,
        zh: seed.zh,
        zoneId: seed.zoneId,
        category: matched?.category ?? 'general',
        frequency: matched?.frequency ?? 50000,
        desc: seed.desc,
      })
    }

    // 2. Auto-bucket safe adult general/meta tags from the 129k Danbooru index
    for (let i = 0; i < danbooruIndex.length; i++) {
      const e = danbooruIndex[i]!
      if (e.category === 'artist' || e.category === 'character' || e.category === 'copyright') {
        continue
      }
      if (BLOCKED_SAFETY_REGEX.test(e.tag)) continue
      if (!spec.matchRegex.test(e.tag.toLowerCase())) continue

      const nk = normalizeTagKey(e.tag)
      if (!nk || seenKeys.has(nk)) continue
      seenKeys.add(nk)

      leaves.push({
        key: `nsfw:${spec.id}:${e.tag}`,
        tag: e.tag,
        normalizedKey: nk,
        zh: e.zh,
        zoneId: e.zoneHint === 'negative' && spec.id !== 'rating' ? spec.defaultZoneId : e.zoneHint,
        category: e.category,
        frequency: e.frequency,
      })
    }

    grandTotal += leaves.length
    children.push({
      id: `nsfw:${spec.id}`,
      label: spec.label,
      labelEn: spec.labelEn,
      summary: spec.summary,
      zoneId: spec.defaultZoneId,
      accentToken: 'rose',
      kind: 'nsfw_group',
      totalCount: leaves.length,
      leaves,
    })
  }

  return {
    id: 'nsfw:root',
    label: 'NSFW / 18+ 专项分类',
    labelEn: 'NSFW (18+)',
    summary: '已汇总分级审查、内衣泳装、裸露体态、神态姿势与私密光影 5 大类词条；点击词条将自动归入对应标准分区。',
    zoneId: 'appearance',
    accentToken: 'rose',
    kind: 'nsfw_group',
    totalCount: grandTotal,
    children,
  }
}
