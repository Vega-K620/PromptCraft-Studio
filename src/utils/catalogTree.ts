import {
  ILLUSTRIOUS_COMFYUI_PROFILE,
  normalizeTagKey,
  type CuratedTagEntry,
  type DanbooruIndexEntry,
  type PromptProfile,
  type ZoneId,
} from '@/core'

export interface CatalogTreeLeaf {
  /** Unique stable key within its folder */
  key: string
  tag: string
  normalizedKey: string
  zh: string
  zoneId: ZoneId
  category: DanbooruIndexEntry<ZoneId>['category']
  frequency: number
  desc?: string
  /** Set when this leaf originates from `curated-zones.json` */
  curatedEntry?: CuratedTagEntry<ZoneId>
}

export interface CatalogTreeFolder {
  id: string
  label: string
  labelEn?: string
  /** Optional concise 1-line summary shown when this folder is expanded */
  summary?: string
  zoneId: ZoneId
  /** Accent token inherited from its root zone */
  accentToken: string
  kind: 'zone' | 'curated_root' | 'curated_group' | 'danbooru_group' | 'alpha_group' | 'nsfw_group'
  /** Total leaves under this folder (including nested children) */
  totalCount: number
  /** Direct child folders (if this is a branch node) */
  children?: CatalogTreeFolder[]
  /** Direct tag leaves (if this is a leaf folder) */
  leaves?: CatalogTreeLeaf[]
}

const HAIR_REGEX =
  /(^|_)(hair|bangs|braid|braids|ponytail|twintails|ahoge|sidelocks|bun|buns|bob_cut|hair_bun|hair_over|drill_hair|ringlets|hime_cut|pixie_cut|mullet|dreadlocks|hairband|hairpin|hair_ornament|hair_ribbon|hair_flower|hair_bow|hairclip|scrunchie|hair_bobbles)$/
const EYES_FACE_REGEX =
  /(^|_)(eyes|eye|pupils|eyelashes|eyebrows|iris|sclera|ears|ear|tail|wings|horns|horn|halo|fang|fangs|teeth|lips|tongue|nose|freckles|mole|scar|tattoo|skin|tan|blush|makeup|lipstick|eyeshadow|pointy_ears|elf_ears|cat_ears|fox_ears|animal_ears|dog_ears|rabbit_ears|wolf_ears|demon_horns|angel_wings|bat_wings|feathers)$/
const TOPS_OUTER_REGEX =
  /(^|_)(shirt|blouse|jacket|coat|hoodie|sweater|cardigan|vest|suit|uniform|school_uniform|sailor_collar|serafuku|blazer|kimono|yukata|hanfu|cheongsam|china_dress|cape|cloak|poncho|robe|tunic|t-shirt|tank_top|crop_top|camisole|corset|bustier|armor|breastplate|pauldron|apron|maid|sleeves|off_shoulder|collar|necktie|bowtie|tie|ascot|cravat|capelet|shawl|haori|hakama)$/
const BOTTOMS_DRESS_REGEX =
  /(^|_)(dress|skirt|miniskirt|pleated_skirt|shorts|pants|trousers|jeans|leggings|bikini|swimsuit|one-piece_swimsuit|leotard|bodysuit|jumpsuit|romper|overalls|bloomers|panties|underwear|lingerie|bra|sarong|loincloth|tutu|petticoat|gothic_lolita|lolita_fashion|wedding_dress|sundress|evening_gown|gown)$/
const FOOTWEAR_LEG_REGEX =
  /(^|_)(thighhighs|stockings|pantyhose|tights|socks|kneehighs|loose_socks|garter_straps|garter_belt|legwear|leg_warmers|boots|shoes|heels|high_heels|sandals|sneakers|loafers|slippers|mary_janes|barefoot|footwear|anklet|thigh_strap)$/
const ACCESSORY_REGEX =
  /(^|_)(hat|beret|cap|hood|crown|tiara|veil|helmet|headband|headphones|glasses|eyewear|sunglasses|monocle|eyepatch|mask|choker|necklace|pendant|earrings|bracelet|ring|watch|gloves|fingerless_gloves|elbow_gloves|mittens|gauntlets|wristband|scarf|ribbon|bow|belt|sash|bag|backpack|handbag|purse|brooch|pin|badge|bell|collar|leash|piercing|jewelry)$/
const BODY_REGEX =
  /(^|_)(breasts|chest|cleavage|collarbone|bare_shoulders|midriff|navel|stomach|waist|hips|thighs|legs|arms|hands|fingers|feet|toes|back|neck|petite|slender|tall|curvy|muscular|abs|armpits|plump|chubby|flat_chest|skinny|nude|topless|bottomless)$/
const PROP_ITEM_REGEX =
  /(^|_)(sword|katana|blade|weapon|knife|dagger|spear|lance|axe|bow_\(weapon\)|arrow|gun|rifle|pistol|staff|wand|shield|book|scroll|letter|paper|pen|brush|umbrella|parasol|fan|folding_fan|phone|smartphone|camera|guitar|violin|piano|microphone|instrument|cup|mug|glass|bottle|tea|coffee|food|cake|candy|ice_cream|fruit|apple|flower|rose|bouquet|plush|doll|stuffed_toy|cat|dog|bird|butterfly|dragon|fox|wolf|rabbit|horse|fish|pet|lantern|candle|lamp|key|clock|mirror|chair|bed|table|desk|car|bicycle|motorcycle|boat|ship|train|airplane)$/

const ZH_HAIR_REGEX = /(发|刘海|马尾|双马尾|辫|呆毛|发饰|发卡|发带)/
const ZH_EYES_REGEX = /(眼|瞳|耳|尾|翼|翅膀|角|光环|尖牙|雀斑|皮肤|眉|睫毛)/
const ZH_TOPS_REGEX = /(衬衫|上衣|外套|夹克|大衣|卫衣|毛衣|制服|校服|和服|浴衣|汉服|旗袍|披风|斗篷|铠甲|盔甲|围裙|女仆|袖|领带|领结|西装)/
const ZH_BOTTOMS_REGEX = /(裙|连衣裙|短裤|长裤|牛仔裤|泳装|比基尼|紧身衣|连体衣|内衣|婚纱|礼服|哥特|洛丽塔)/
const ZH_FOOTWEAR_REGEX = /(袜|丝袜|过膝袜|连裤袜|靴|鞋|高跟|凉鞋|赤脚|吊带袜|腿环)/
const ZH_ACCESSORY_REGEX = /(帽|贝雷帽|王冠|头纱|头盔|耳机|眼镜|墨镜|眼罩|面具|颈圈|项链|耳环|手链|戒指|手套|围巾|丝带|蝴蝶结|腰带|包|背包|饰品|胸针)/
const ZH_BODY_REGEX = /(胸|乳|锁骨|露肩|露脐|肚脐|腰|大腿|手臂|体型|娇小|纤细|丰满|肌肉|腹肌|腋下)/
const ZH_PROP_REGEX = /(剑|刀|武器|枪|法杖|魔杖|盾|书|伞|扇|手机|相机|吉他|钢琴|麦克风|乐器|杯|茶|咖啡|食物|蛋糕|花|玫瑰|玩偶|猫|狗|鸟|蝴蝶|龙|狐|灯笼|蜡烛|镜子|椅子|床|车)/

const EXPRESSION_REGEX =
  /(^|_)(smile|smiling|grin|smirk|blush|blushing|crying|tears|frown|pout|wink|expressionless|serious|angry|surprised|embarrassed|shy|happy|sad|nervous|determined|smug|laughing|scowl|glare|staring|yawning|sleeping|sweat|sweatdrop|annoyed|bored|confused|fear|panicking|shocked|v-shaped_eyebrows|raised_eyebrow|furrowed_brow|nosebleed|ahegao|seductive|evil_smile|closed_eyes|half-closed_eyes|wide-eyed|one_eye_closed|winking|open_mouth|closed_mouth|parted_lips|tongue_out|licking|biting|puffed_cheeks|drunk|sleepy|tired|blushing|shaded_face|blank_eyes|empty_eyes|heart-shaped_pupils)$/
const GAZE_REGEX = /^looking_|_view$|eye_contact|averting_eyes|sideways_glance|glancing|staring/

const TIME_WEATHER_REGEX =
  /(^|_)(sky|cloud|clouds|sunset|sunrise|twilight|dusk|dawn|night|midnight|moon|moonlight|starry_sky|stars|milky_way|sun|sunlight|day|morning|afternoon|evening|golden_hour|blue_hour|overcast|rain|raining|snow|snowing|fog|mist|wind|windy|storm|lightning|rainbow|aurora|eclipse|cloudy_sky|blue_sky|night_sky|orange_sky|purple_sky|red_sky|winter|summer|autumn|spring)$/
const LIGHTING_FX_REGEX =
  /(^|_)(lighting|light|backlight|backlighting|rim_light|rim_lighting|volumetric_lighting|god_rays|sunbeam|tyndall|chiaroscuro|shadow|shadows|lens_flare|bokeh|depth_of_field|blurry_background|chromatic_aberration|bloom|glowing|glow|sparkle|sparkles|particles|floating_particles|light_particles|petals|cherry_blossoms|falling_petals|autumn_leaves|fireflies|bubbles|smoke|steam|fire|flames|magic|aura|vignette|film_grain|motion_blur|reflection|water_drop|diffraction|caustics|neon_lights|spotlights|dramatic_shadows|ray_tracing|blurry_foreground|blurry|dappled_sunlight|sunbeams|light_rays|crepuscular_rays|glare|sparkling)$/

const QUALITY_RES_REGEX = /(^|_)(quality|res|highres|absurdres|4k|8k|hdr|detailed|aesthetic|masterpiece|sharp|focus)/
const QUALITY_YEAR_REGEX = /^year_|^score_|^(newest|recent|mid|early|oldest|retro)/

function classifyAppearanceBucket(tag: string, zh: string): string {
  const k = tag.toLowerCase()
  if (HAIR_REGEX.test(k) || (zh && ZH_HAIR_REGEX.test(zh))) return 'hair'
  if (EYES_FACE_REGEX.test(k) || (zh && ZH_EYES_REGEX.test(zh))) return 'eyes_face'
  if (FOOTWEAR_LEG_REGEX.test(k) || (zh && ZH_FOOTWEAR_REGEX.test(zh))) return 'footwear'
  if (TOPS_OUTER_REGEX.test(k) || (zh && ZH_TOPS_REGEX.test(zh))) return 'tops'
  if (BOTTOMS_DRESS_REGEX.test(k) || (zh && ZH_BOTTOMS_REGEX.test(zh))) return 'bottoms'
  if (ACCESSORY_REGEX.test(k) || (zh && ZH_ACCESSORY_REGEX.test(zh))) return 'accessories'
  if (BODY_REGEX.test(k) || (zh && ZH_BODY_REGEX.test(zh))) return 'body'
  if (PROP_ITEM_REGEX.test(k) || (zh && ZH_PROP_REGEX.test(zh))) return 'props'
  return 'other'
}

function getAlphaBucketKey(tag: string): string {
  const ch = tag.charAt(0).toUpperCase()
  if (ch >= 'A' && ch <= 'Z') return ch
  return '#'
}

function buildAlphaSubfolders(
  parentId: string,
  zoneId: ZoneId,
  accentToken: string,
  leaves: CatalogTreeLeaf[],
): CatalogTreeFolder[] {
  const groups = new Map<string, CatalogTreeLeaf[]>()
  for (let i = 0; i < leaves.length; i++) {
    const leaf = leaves[i]!
    const bucket = getAlphaBucketKey(leaf.tag)
    let list = groups.get(bucket)
    if (!list) {
      list = []
      groups.set(bucket, list)
    }
    list.push(leaf)
  }

  const keys = Array.from(groups.keys()).sort((a, b) => {
    if (a === '#') return 1
    if (b === '#') return -1
    return a.localeCompare(b)
  })

  return keys.map((letter) => {
    const items = groups.get(letter)!
    return {
      id: `${parentId}:alpha:${letter}`,
      label: letter === '#' ? '0-9 / 符号' : `${letter}`,
      zoneId,
      accentToken,
      kind: 'alpha_group' as const,
      totalCount: items.length,
      leaves: items,
    }
  })
}

function toLeaf(entry: DanbooruIndexEntry<ZoneId>, zoneId: ZoneId): CatalogTreeLeaf {
  return {
    key: `db:${zoneId}:${entry.tag}`,
    tag: entry.tag,
    normalizedKey: normalizeTagKey(entry.tag),
    zh: entry.zh,
    zoneId,
    category: entry.category,
    frequency: entry.frequency,
  }
}

function toCuratedLeaf(entry: CuratedTagEntry<ZoneId>): CatalogTreeLeaf {
  return {
    key: `cur:${entry.id}`,
    tag: entry.tag,
    normalizedKey: normalizeTagKey(entry.tag),
    zh: entry.zh,
    zoneId: entry.zoneId,
    category:
      entry.zoneId === 'artist_style'
        ? 'artist'
        : entry.zoneId === 'character'
          ? 'character'
          : entry.zoneId === 'quality'
            ? 'quality'
            : 'general',
    frequency: 0,
    desc: entry.desc,
    curatedEntry: entry,
  }
}

/**
 * Builds the 8-zone collapsible file-tree structure combining handcrafted
 * curated mutex subgroups and the full 129k+ Danbooru dictionary.
 * Runs once on catalog load (~35ms for 129k entries).
 */
export function buildCatalogTree(
  curatedEntries: readonly CuratedTagEntry<ZoneId>[],
  danbooruIndex: readonly DanbooruIndexEntry<ZoneId>[],
  profile: PromptProfile<ZoneId> = ILLUSTRIOUS_COMFYUI_PROFILE,
): CatalogTreeFolder[] {
  // 1. Group curated entries by zoneId -> subGroupId
  const curatedByZone = new Map<
    ZoneId,
    Map<string, { label: string; leaves: CatalogTreeLeaf[] }>
  >()
  for (const entry of curatedEntries) {
    let zoneMap = curatedByZone.get(entry.zoneId)
    if (!zoneMap) {
      zoneMap = new Map()
      curatedByZone.set(entry.zoneId, zoneMap)
    }
    let sg = zoneMap.get(entry.subGroupId)
    if (!sg) {
      sg = { label: entry.subGroupLabel, leaves: [] }
      zoneMap.set(entry.subGroupId, sg)
    }
    sg.leaves.push(toCuratedLeaf(entry))
  }

  // 2. Bucket full Danbooru entries by zoneHint (already sorted by frequency descending)
  const dbByZone = new Map<ZoneId, DanbooruIndexEntry<ZoneId>[]>()
  for (const z of profile.zones) {
    dbByZone.set(z.id, [])
  }
  for (let i = 0; i < danbooruIndex.length; i++) {
    const entry = danbooruIndex[i]!
    const list = dbByZone.get(entry.zoneHint)
    if (list) list.push(entry)
  }

  // 3. Assemble tree folders for each of the 8 standard zones
  const roots: CatalogTreeFolder[] = []

  for (const zone of profile.zones) {
    const zoneId = zone.id
    const accentToken = zone.accentToken
    const children: CatalogTreeFolder[] = []

    // 3a. Curated mutex folder pinned first
    const curatedMap = curatedByZone.get(zoneId)
    let curatedCount = 0
    if (curatedMap && curatedMap.size > 0) {
      const subFolders: CatalogTreeFolder[] = []
      for (const [sgId, sg] of curatedMap.entries()) {
        curatedCount += sg.leaves.length
        subFolders.push({
          id: `cur:${zoneId}:${sgId}`,
          label: sg.label,
          zoneId,
          accentToken,
          kind: 'curated_group',
          totalCount: sg.leaves.length,
          leaves: sg.leaves,
        })
      }
      children.push({
        id: `cur_root:${zoneId}`,
        label: '精选互斥词库',
        labelEn: 'Curated',
        zoneId,
        accentToken,
        kind: 'curated_root',
        totalCount: curatedCount,
        children: subFolders,
      })
    }

    // 3b. Full Danbooru subfolders tailored semantically to each zone
    const entries = dbByZone.get(zoneId) ?? []
    const fullCount = entries.length

    if (entries.length > 0) {
      if (zoneId === 'artist_style') {
        const styles: CatalogTreeLeaf[] = []
        const artists: CatalogTreeLeaf[] = []
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i]!
          if (e.category === 'artist') artists.push(toLeaf(e, zoneId))
          else styles.push(toLeaf(e, zoneId))
        }
        if (styles.length > 0) {
          children.push({
            id: `db:${zoneId}:styles`,
            label: '画风与媒介',
            labelEn: 'Styles & Medium',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: styles.length,
            leaves: styles,
          })
        }
        if (artists.length > 0) {
          const top500 = artists.slice(0, 500)
          children.push({
            id: `db:${zoneId}:top_artists`,
            label: '热门画师 Top 500',
            labelEn: 'Top Artists',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: top500.length,
            leaves: top500,
          })
          children.push({
            id: `db:${zoneId}:artists_az`,
            label: '全部画师 (A-Z 目录)',
            labelEn: 'All Artists A-Z',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: artists.length,
            children: buildAlphaSubfolders(`db:${zoneId}:artists_az`, zoneId, accentToken, artists),
          })
        }
      } else if (zoneId === 'character') {
        const copyrights: CatalogTreeLeaf[] = []
        const characters: CatalogTreeLeaf[] = []
        const others: CatalogTreeLeaf[] = []
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i]!
          if (e.category === 'copyright') copyrights.push(toLeaf(e, zoneId))
          else if (e.category === 'character') characters.push(toLeaf(e, zoneId))
          else others.push(toLeaf(e, zoneId))
        }

        if (characters.length > 0) {
          const topChars = characters.slice(0, 500)
          children.push({
            id: `db:${zoneId}:top_characters`,
            label: '热门角色 Top 500',
            labelEn: 'Top Characters',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: topChars.length,
            leaves: topChars,
          })
          children.push({
            id: `db:${zoneId}:characters_az`,
            label: '全部角色 (A-Z 目录)',
            labelEn: 'Characters A-Z',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: characters.length,
            children: buildAlphaSubfolders(`db:${zoneId}:characters_az`, zoneId, accentToken, characters),
          })
        }

        if (copyrights.length > 0) {
          const topWorks = copyrights.slice(0, 300)
          children.push({
            id: `db:${zoneId}:top_copyrights`,
            label: '热门作品 / IP Top 300',
            labelEn: 'Top Series',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: topWorks.length,
            leaves: topWorks,
          })
          children.push({
            id: `db:${zoneId}:copyrights_az`,
            label: '全部作品 / IP (A-Z 目录)',
            labelEn: 'Series A-Z',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: copyrights.length,
            children: buildAlphaSubfolders(`db:${zoneId}:copyrights_az`, zoneId, accentToken, copyrights),
          })
        }

        if (others.length > 0) {
          children.push({
            id: `db:${zoneId}:other`,
            label: '原创与角色通用标识',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: others.length,
            leaves: others,
          })
        }
      } else if (zoneId === 'appearance') {
        const buckets: Record<string, CatalogTreeLeaf[]> = {
          hair: [],
          eyes_face: [],
          tops: [],
          bottoms: [],
          footwear: [],
          accessories: [],
          body: [],
          props: [],
          other: [],
        }
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i]!
          const b = classifyAppearanceBucket(e.tag, e.zh)
          buckets[b]!.push(toLeaf(e, zoneId))
        }

        const bucketDefs: readonly [string, string, string][] = [
          ['hair', '发型与发色', 'Hair'],
          ['eyes_face', '瞳色、五官与兽耳翼', 'Eyes & Features'],
          ['tops', '上衣、制服与外套', 'Tops & Outerwear'],
          ['bottoms', '裙装、裤装与泳装', 'Dresses & Bottoms'],
          ['footwear', '鞋袜与腿部装饰', 'Footwear & Legwear'],
          ['accessories', '头饰、眼镜与配饰', 'Accessories'],
          ['body', '体型与体态特征', 'Body'],
          ['props', '物品、武器与道具', 'Props & Items'],
          ['other', '其他通用外貌/物件', 'General'],
        ]

        for (const [key, label, labelEn] of bucketDefs) {
          const list = buckets[key]!
          if (list.length === 0) continue
          children.push({
            id: `db:${zoneId}:${key}`,
            label,
            labelEn,
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: list.length,
            leaves: list,
          })
        }
      } else if (zoneId === 'action_expression') {
        const expressions: CatalogTreeLeaf[] = []
        const gaze: CatalogTreeLeaf[] = []
        const poses: CatalogTreeLeaf[] = []
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i]!
          const k = e.tag.toLowerCase()
          if (GAZE_REGEX.test(k)) gaze.push(toLeaf(e, zoneId))
          else if (EXPRESSION_REGEX.test(k)) expressions.push(toLeaf(e, zoneId))
          else poses.push(toLeaf(e, zoneId))
        }
        if (expressions.length > 0) {
          children.push({
            id: `db:${zoneId}:expressions`,
            label: '表情与神态',
            labelEn: 'Expressions',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: expressions.length,
            leaves: expressions,
          })
        }
        if (gaze.length > 0) {
          children.push({
            id: `db:${zoneId}:gaze`,
            label: '视线与镜头互动',
            labelEn: 'Gaze',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: gaze.length,
            leaves: gaze,
          })
        }
        if (poses.length > 0) {
          children.push({
            id: `db:${zoneId}:poses`,
            label: '姿势与肢体动作',
            labelEn: 'Poses & Actions',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: poses.length,
            leaves: poses,
          })
        }
      } else if (zoneId === 'scene_lighting') {
        const timeWeather: CatalogTreeLeaf[] = []
        const lightingFx: CatalogTreeLeaf[] = []
        const places: CatalogTreeLeaf[] = []
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i]!
          const k = e.tag.toLowerCase()
          if (TIME_WEATHER_REGEX.test(k)) timeWeather.push(toLeaf(e, zoneId))
          else if (LIGHTING_FX_REGEX.test(k)) lightingFx.push(toLeaf(e, zoneId))
          else places.push(toLeaf(e, zoneId))
        }
        if (timeWeather.length > 0) {
          children.push({
            id: `db:${zoneId}:time_weather`,
            label: '时段、天空与天气',
            labelEn: 'Sky & Weather',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: timeWeather.length,
            leaves: timeWeather,
          })
        }
        if (lightingFx.length > 0) {
          children.push({
            id: `db:${zoneId}:lighting_fx`,
            label: '光影、粒子与镜头特效',
            labelEn: 'Lighting & FX',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: lightingFx.length,
            leaves: lightingFx,
          })
        }
        if (places.length > 0) {
          children.push({
            id: `db:${zoneId}:places`,
            label: '室内外环境与背景',
            labelEn: 'Environments',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: places.length,
            leaves: places,
          })
        }
      } else if (zoneId === 'quality') {
        const qualityRes: CatalogTreeLeaf[] = []
        const yearsScores: CatalogTreeLeaf[] = []
        const metaOther: CatalogTreeLeaf[] = []
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i]!
          const k = e.tag.toLowerCase()
          if (QUALITY_YEAR_REGEX.test(k)) yearsScores.push(toLeaf(e, zoneId))
          else if (QUALITY_RES_REGEX.test(k)) qualityRes.push(toLeaf(e, zoneId))
          else metaOther.push(toLeaf(e, zoneId))
        }
        if (qualityRes.length > 0) {
          children.push({
            id: `db:${zoneId}:quality_res`,
            label: '画质与分辨率',
            labelEn: 'Quality & Res',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: qualityRes.length,
            leaves: qualityRes,
          })
        }
        if (yearsScores.length > 0) {
          children.push({
            id: `db:${zoneId}:years`,
            label: '年代与评分标签',
            labelEn: 'Years & Scores',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: yearsScores.length,
            leaves: yearsScores,
          })
        }
        if (metaOther.length > 0) {
          children.push({
            id: `db:${zoneId}:meta`,
            label: '其他元标签',
            labelEn: 'Meta',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: metaOther.length,
            leaves: metaOther,
          })
        }
      } else {
        // subject & negative: clean single full-dictionary folder alongside curated folder
        children.push({
          id: `db:${zoneId}:all`,
          label: zoneId === 'negative' ? '全量负面与伪影词条' : '全量人数与镜头词条',
          labelEn: 'Full Dictionary',
          zoneId,
          accentToken,
          kind: 'danbooru_group',
          totalCount: entries.length,
          leaves: entries.map((e) => toLeaf(e, zoneId)),
        })
      }
    }

    roots.push({
      id: `zone:${zoneId}`,
      label: zone.label,
      labelEn: zone.labelEn,
      zoneId,
      accentToken,
      kind: 'zone',
      totalCount: fullCount > 0 ? fullCount : curatedCount,
      children,
    })
  }

  return roots
}
