#!/usr/bin/env node
/**
 * Compiles open-source Danbooru tag CSVs (`danbooru.csv` + `danbooru_zh_dict.csv`)
 * merged with PromptCraft Studio's handcrafted `curated-zones.json` and seed
 * `danbooru-index.json` into an ultra-compact gzipped TSV index:
 *   `public/data/danbooru-full.tsv.gz`
 *
 * Format (UTF-8 TSV, gzipped):
 *   Line 1: #v1\ttag\tzh\taliases\tcat\tzone\tfreq
 *   Rows:   tag\tzh\talias1|alias2\tcatCode\tzoneCode\tfreq
 *
 * Codes:
 *   catCode:  g=general, a=artist, c=character, p=copyright, m=meta, q=quality
 *   zoneCode: q=quality, s=subject, t=artist_style, c=character,
 *             p=appearance, e=action_expression, l=scene_lighting, n=negative
 *
 * Usage:
 *   node scripts/build-danbooru-index.mjs --danbooru <danbooru.csv> --zh <danbooru_zh_dict.csv> [--min-freq 50]
 */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT = path.resolve(__dirname, '..')

const CAT_TO_CODE = {
  general: 'g',
  artist: 'a',
  character: 'c',
  copyright: 'p',
  meta: 'm',
  quality: 'q',
}

const ZONE_TO_CODE = {
  quality: 'q',
  subject: 's',
  artist_style: 't',
  character: 'c',
  appearance: 'p',
  action_expression: 'e',
  scene_lighting: 'l',
  negative: 'n',
}

const NUM_TO_CAT = {
  '0': 'general',
  '1': 'artist',
  '3': 'copyright',
  '4': 'character',
  '5': 'meta',
}

const ZH_TO_CAT = {
  '通用': 'general',
  '画师': 'artist',
  '版权': 'copyright',
  '角色': 'character',
  '元标签': 'meta',
}

function parseArgs(argv) {
  const opts = {
    danbooru: '',
    zh: '',
    minFreq: 50,
    out: path.join(ROOT, 'public/data/danbooru-full.tsv.gz'),
    maxZhAliases: 6,
    maxEnAliases: 4,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--danbooru' && argv[i + 1]) opts.danbooru = argv[++i]
    else if (arg === '--zh' && argv[i + 1]) opts.zh = argv[++i]
    else if (arg === '--min-freq' && argv[i + 1]) opts.minFreq = Number(argv[++i])
    else if (arg === '--out' && argv[i + 1]) opts.out = path.resolve(argv[++i])
  }
  return opts
}

function parseCsvLine(line) {
  const out = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        cur += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      out.push(cur)
      cur = ''
    } else {
      cur += ch
    }
  }
  out.push(cur)
  return out
}

function sanitizeField(str) {
  if (!str) return ''
  return str.replace(/[\t\r\n]+/g, ' ').trim()
}

// Heuristic zone classifier aligned with src/core/png-parser/zoneClassifier.ts
const NEGATIVE_EXACT = new Set([
  'lowres',
  'worst_quality',
  'low_quality',
  'normal_quality',
  'bad_anatomy',
  'bad_hands',
  'bad_feet',
  'bad_proportions',
  'missing_fingers',
  'extra_digits',
  'fewer_digits',
  'extra_limbs',
  'malformed_limbs',
  'fused_fingers',
  'too_many_fingers',
  'mutated_hands',
  'poorly_drawn_hands',
  'poorly_drawn_face',
  'mutation',
  'deformed',
  'ugly',
  'blurry',
  'jpeg_artifacts',
  'signature',
  'watermark',
  'username',
  'artist_name',
  'text',
  'error',
  'cropped',
  'out_of_frame',
  'censored',
  'mosaic_censoring',
  'bar_censor',
])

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
  '4k',
  '8k',
  'hdr',
  'raw_photo',
])

const QUALITY_PATTERNS = [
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

const SUBJECT_PATTERNS = [
  /^\d+\+?(girl|girls|boy|boys|other|others)$/,
  /^(close|medium|wide|cowboy|extreme_close)_shot$/,
  /^from_(above|below|behind|side|outside|inside)$/,
  /_focus$/,
  /^(hetero|yuri|yaoi|bara|shounen-ai|shoujo-ai|threesome|foursome|group|crowd|everyone|no_humans|multiple_persona|facing_viewer|facing_away|facing_another|looking_down_at_viewer|dutch_angle|cowboy_shot|bust_shot|headshot|tachi-e|full-body_portrait|character_profile)$/,
]

const ARTIST_STYLE_PATTERNS = [
  /^artist:/,
  /^by_/,
  /^style:/,
  /_\(artist\)$/,
  /_\(style\)$/,
  /_\(medium\)$/,
  /_(artstyle|style|coloring|shading|painting|lineart|medium)$/,
  /^(watercolor|oil_painting|impasto|cel_shading|flat_color|sketch|lineart|monochrome|greyscale|grayscale|sepia|pixel_art|chibi|chibi_only|official_art|game_cg|anime_screenshot|painterly|realistic|photorealistic|traditional_media|digital_media|retro_artstyle|comic|4koma|manga|web_comic|cover|cover_page|magazine_cover|album_cover|doujin_cover|outside_border|border|white_border|black_border|letterboxed|pillarboxed|widescreen|split_screen|multiple_views|character_sheet|reference_sheet|concept_art|sketchbook)$/,
]

const ACTION_EXPRESSION_PATTERNS = [
  /^looking_(at|away|back|down|up|to_the_side|afar)/,
  /(^|_)(smile|smiling|grin|smirk|blush|blushing|crying|tears|tearing_up|frown|pout|wink|expressionless|serious|angry|surprised|embarrassed|shy|happy|sad|nervous|determined|smug|laughing|scowl|glare|staring|yawning|sleeping|sleepy|sweat|sweatdrop|sweating|drooling|saliva|nosebleed|ahegao|torogao|shaded_face|anger_vein|puffed_cheeks|drunk|bored|confused|annoyed|disgusted|fear|scared|panicking|shocked|flustered|nervous_smile|evil_smile|seductive_smile|light_smile|blank_stare|eye_contact|averting_eyes|sideways_glance)$/,
  /(^|_)(open_mouth|closed_mouth|closed_eyes|half-closed_eyes|wide-eyed|parted_lips|tongue_out|one_eye_closed|winking|wavy_mouth|dot_mouth|triangle_mouth|cat_mouth|chestnut_mouth|upper_teeth_only|clenched_teeth|biting_lip|licking_lips|mouth_hold|in_mouth|v-shaped_eyebrows|furrowed_brow|raised_eyebrow|eyelid_pull)$/,
  /^[:;=8xX><^][\-^']?[dDpPoO3vV\(\)\[\]\/\\<>|@*]+$/,
  /(^|_)(sitting|standing|lying|kneeling|crouching|squatting|leaning|running|walking|jumping|floating|flying|dancing|reaching|hugging|holding|waving|pointing|praying|saluting|stretching|turning|looking_back|eating|drinking|reading|writing|singing|fighting|casting|straddling|all_fours|knees_up|seiza|wariza|bent_over|arched_back|on_back|on_stomach|on_side|kiss|kissing|french_kiss|undressing|partially_undressed|clothes_lift|shirt_lift|skirt_lift|dress_lift|panty_pull|clothing_pull|adjusting_clothes|adjusting_eyewear|adjusting_hair|hair_tucking|tucking_hair|covering_mouth|covering_eyes|covering_chest|covering_breasts|covering_crotch|clenched_hand|clenched_hands|open_hand|index_finger_raised|finger_to_mouth|finger_in_mouth|hand_on_hip|hands_on_hips|hands_on_own_cheeks|hand_on_own_chest|hands_together|hands_clasped|own_hands_together|own_hands_clasped|crossed_legs|spread_legs|legs_up|legs_together|leg_lift|leg_up|arm_up|arms_up|arms_behind_back|arms_behind_head|hand_up|hands_up|head_tilt|head_rest|leaning_forward|leaning_back|looking_over_eyewear)$/,
  /^(holding|carrying|eating|drinking|reading|playing|drawing|riding|wielding|hugging|kissing|grabbing|touching|covering|adjusting|pulling|pushing|lifting|pointing|waving|reaching|resting|leaning|sitting_on|standing_on|lying_on)_/,
  /^(arms|arm|hands|hand|finger|fingers|legs|leg|knees|knee|head|body|torso|back|feet|foot)_(up|down|behind|crossed|together|on|in|out|tilted|raised|apart|spread|bent|folded|clenched|open|extended|outstretched|lifted)/,
  /(^|_)(peace_sign|v_sign|double_v|heart_hands|crossed_arms|dynamic_pose|fighting_stance|contrapposto|pose|gesture|salute|thumbs_up|middle_finger|beckoning|inviting|curtsy|bowing|handstand|splits|cartwheel)$/,
]

const SCENE_LIGHTING_PATTERNS = [
  /(^|_)(background|indoors|outdoors|sky|cloud|clouds|sunset|sunrise|twilight|dusk|dawn|night|midnight|moon|moonlight|starry_sky|stars|star_\(sky\)|milky_way|constellation|sun|sunlight|day|morning|afternoon|evening|golden_hour|blue_hour|overcast|rain|raining|snow|snowing|fog|mist|wind|windy|storm|lightning|rainbow|aurora|eclipse|winter|summer|autumn|spring)$/,
  /(^|_)(lighting|light|backlight|backlighting|rim_light|rim_lighting|volumetric_lighting|god_rays|sunbeam|sunbeams|tyndall|chiaroscuro|shadow|shadows|lens_flare|bokeh|depth_of_field|blurry_background|chromatic_aberration|bloom|glowing|glow|sparkle|sparkles|particles|floating_particles|light_particles|petals|cherry_blossoms|falling_petals|autumn_leaves|fireflies|bubbles|smoke|steam|fire|flames|magic|aura|vignette|film_grain|motion_blur|reflection|water_drop|caustics|neon_lights|spotlights|dramatic_shadows|dappled_sunlight|light_rays|crepuscular_rays|sunburst|lens_flare)$/,
  /(^|_)(forest|woods|beach|ocean|sea|shore|lake|river|water|waterfall|mountain|hill|field|meadow|flower_field|garden|park|city|cityscape|street|alley|bridge|rooftop|balcony|window|curtains|classroom|school|library|bedroom|bathroom|bathtub|kitchen|living_room|office|hotel_room|onsen|hot_spring|sauna|poolside|swimming_pool|room|cafe|restaurant|shop|train_interior|station|shrine|temple|church|cathedral|castle|palace|ruins|dungeon|cyberpunk|neon|sci-fi|scenery|landscape|nature|horizon|tree|trees|grass|building|architecture|underwater|outer_space|space|desert|snowfield|cave|cliff|island|harbor|pier|alleyway|hallway|corridor|stairs|staircase|balcony|porch|veranda|fence|railing|wall|floor|ceiling|wooden_floor|tatami|carpet|tile_floor|brick_wall)$/,
]

const NEGATIVE_EXTRA_PATTERNS = [
  /^(bad|worst|low|poorly_drawn|extra|missing|mutated|deformed|malformed)_/,
  /(^|_)(username|watermark|signature|artist_name|web_address|twitter_username|pixiv_id|patreon_username|instagram_username|weibo_username|dated|copyright_notice|english_text|japanese_text|chinese_text|korean_text|speech_bubble|censor|censoring|censored|jpeg_artifacts|compression_artifacts|lowres|blurry|out_of_frame|cropped)$/,
]

const ZH_SCENE_REGEX = /(背景|天空|云|日落|日出|夜景|夜晚|月光|星空|光影|光线|逆光|景深|虚化|雨|雪|雾|森林|海滩|大海|城市|街道|教室|房间|城堡|神社|风景|场景|光斑|樱花|花瓣|火焰|烟雾)/
const ZH_ACTION_REGEX = /(微笑|笑|哭|流泪|脸红|害羞|生气|惊讶|表情|看向|直视|注视|闭眼|张嘴|坐着|站着|躺着|跪着|奔跑|跳跃|飞翔|跳舞|拥抱|手持|拿着|举手|挥手|指着|姿势|动作)/
const ZH_STYLE_REGEX = /(画风|水彩|油画|厚涂|平涂|赛璐璐|线稿|素描|像素|官方图|插画风|媒介|黑白|灰度)/

function inferZoneHint(tag, category, zh) {
  const key = tag.toLowerCase()

  if (category === 'artist') return 'artist_style'
  if (category === 'character' || category === 'copyright') return 'character'
  if (category === 'quality') return 'quality'

  if (NEGATIVE_EXACT.has(key) || NEGATIVE_EXTRA_PATTERNS.some((p) => p.test(key))) {
    return 'negative'
  }

  if (category === 'meta') {
    if (/(watermark|text|signature|username|artifacts|censored|error|cropped|blurry)/.test(key)) {
      return 'negative'
    }
    return 'quality'
  }

  if (QUALITY_EXACT.has(key) || QUALITY_PATTERNS.some((p) => p.test(key))) return 'quality'
  if (ARTIST_STYLE_PATTERNS.some((p) => p.test(key))) return 'artist_style'
  if (SUBJECT_EXACT.has(key) || SUBJECT_PATTERNS.some((p) => p.test(key))) return 'subject'
  if (ACTION_EXPRESSION_PATTERNS.some((p) => p.test(key))) return 'action_expression'
  if (SCENE_LIGHTING_PATTERNS.some((p) => p.test(key))) return 'scene_lighting'

  if (zh) {
    if (ZH_STYLE_REGEX.test(zh)) return 'artist_style'
    if (ZH_SCENE_REGEX.test(zh)) return 'scene_lighting'
    if (ZH_ACTION_REGEX.test(zh)) return 'action_expression'
  }

  return 'appearance'
}

function cleanAliases(rawList, tag, zh, maxCount) {
  const out = []
  const seen = new Set([tag.toLowerCase(), tag.toLowerCase().replace(/_+/g, ' ')])
  if (zh) seen.add(zh.toLowerCase())

  for (const item of rawList) {
    const cleaned = sanitizeField(item).replace(/\|/g, '/')
    if (!cleaned || cleaned.length > 40) continue
    // Drop short tagcomplete slash macros like /lh, /b, /lav
    if (cleaned.startsWith('/')) continue
    const lower = cleaned.toLowerCase()
    if (seen.has(lower)) continue
    seen.add(lower)
    out.push(cleaned)
    if (out.length >= maxCount) break
  }
  return out
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (!opts.danbooru && !opts.zh) {
    console.error('Error: Provide at least --danbooru <path> or --zh <path>.')
    process.exit(1)
  }

  const curatedJson = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public/data/curated-zones.json'), 'utf8'),
  )
  const seedJson = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public/data/danbooru-index.json'), 'utf8'),
  )

  const curatedOverride = new Map()
  for (const e of curatedJson.entries) {
    curatedOverride.set(e.tag.toLowerCase(), e)
  }

  const seedOverride = new Map()
  for (const e of seedJson.entries) {
    seedOverride.set(e.tag.toLowerCase(), e)
  }

  // Master map keyed by canonical lowercase tag
  /** @type {Map<string, { tag: string, zh: string, zhAliases: string[], enAliases: string[], category: string, zoneHint: string, frequency: number, pinned: boolean }>} */
  const records = new Map()

  // 1. Ingest danbooru_zh_dict.csv (richest Chinese names + recent post counts)
  if (opts.zh && fs.existsSync(opts.zh)) {
    const raw = fs.readFileSync(opts.zh, 'utf8')
    const lines = raw.split(/\r?\n/)
    // Skip header row if Chinese header detected
    const startIdx = lines[0]?.startsWith('标签,') ? 1 : 0
    for (let i = startIdx; i < lines.length; i++) {
      const line = lines[i]
      if (!line) continue
      const cols = parseCsvLine(line)
      const tag = sanitizeField(cols[0])
      if (!tag) continue
      const key = tag.toLowerCase()
      const category = ZH_TO_CAT[sanitizeField(cols[2])] || NUM_TO_CAT[sanitizeField(cols[2])] || 'general'
      const freq = Math.max(0, Math.round(Number(cols[3]) || 0))
      const zh = sanitizeField(cols[4])
      const zhAliases = cols[5] ? cols[5].split('|') : []
      const enAliases = cols[6] ? cols[6].split('|') : []

      const existing = records.get(key)
      if (!existing) {
        records.set(key, {
          tag,
          zh,
          zhAliases,
          enAliases,
          category,
          zoneHint: '',
          frequency: freq,
          pinned: false,
        })
      } else {
        existing.frequency = Math.max(existing.frequency, freq)
        if (!existing.zh && zh) existing.zh = zh
        if (zhAliases.length) existing.zhAliases.push(...zhAliases)
        if (enAliases.length) existing.enAliases.push(...enAliases)
      }
    }
  }

  // 2. Ingest danbooru.csv (standard tagcomplete list: name,type,postCount,"aliases")
  if (opts.danbooru && fs.existsSync(opts.danbooru)) {
    const raw = fs.readFileSync(opts.danbooru, 'utf8')
    const lines = raw.split(/\r?\n/)
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (!line) continue
      const cols = parseCsvLine(line)
      const tag = sanitizeField(cols[0])
      if (!tag) continue
      const key = tag.toLowerCase()
      const category = NUM_TO_CAT[sanitizeField(cols[1])] || 'general'
      const freq = Math.max(0, Math.round(Number(cols[2]) || 0))
      const enAliases = cols[3] ? cols[3].split(',') : []

      const existing = records.get(key)
      if (!existing) {
        records.set(key, {
          tag,
          zh: '',
          zhAliases: [],
          enAliases,
          category,
          zoneHint: '',
          frequency: freq,
          pinned: false,
        })
      } else {
        existing.frequency = Math.max(existing.frequency, freq)
        if (existing.category === 'general' && category !== 'general') {
          existing.category = category
        }
        if (enAliases.length) existing.enAliases.push(...enAliases)
      }
    }
  }

  // 3. Apply seed overrides (guaranteed included & pinned)
  for (const seed of seedJson.entries) {
    const key = seed.tag.toLowerCase()
    const existing = records.get(key)
    if (!existing) {
      records.set(key, {
        tag: seed.tag,
        zh: sanitizeField(seed.zh),
        zhAliases: seed.aliases || [],
        enAliases: [],
        category: seed.category || 'general',
        zoneHint: seed.zoneHint,
        frequency: seed.frequency || 1000,
        pinned: true,
      })
    } else {
      existing.tag = seed.tag
      if (seed.zh) existing.zh = sanitizeField(seed.zh)
      if (seed.aliases?.length) existing.zhAliases.unshift(...seed.aliases)
      existing.zoneHint = seed.zoneHint
      existing.category = seed.category || existing.category
      existing.frequency = Math.max(existing.frequency, seed.frequency || 0)
      existing.pinned = true
    }
  }

  // 4. Apply curated overrides (highest priority for zh & zoneHint)
  for (const cur of curatedJson.entries) {
    const key = cur.tag.toLowerCase()
    const existing = records.get(key)
    if (!existing) {
      records.set(key, {
        tag: cur.tag,
        zh: sanitizeField(cur.zh),
        zhAliases: [],
        enAliases: [],
        category: cur.zoneId === 'quality' ? 'quality' : cur.zoneId === 'artist_style' ? 'artist' : cur.zoneId === 'character' ? 'character' : 'general',
        zoneHint: cur.zoneId,
        frequency: 10000,
        pinned: true,
      })
    } else {
      if (cur.zh) existing.zh = sanitizeField(cur.zh)
      existing.zoneHint = cur.zoneId
      existing.pinned = true
    }
  }

  // 5. Filter, finalize zoneHint & aliases, sort descending by frequency
  const finalRows = []
  const stats = {
    total: 0,
    withZh: 0,
    byCategory: {},
    byZone: {},
  }

  for (const rec of records.values()) {
    if (!rec.pinned && rec.frequency < opts.minFreq) continue
    if (!rec.tag || rec.tag.includes('\t')) continue

    const zoneHint = rec.zoneHint || inferZoneHint(rec.tag, rec.category, rec.zh)
    const zhAl = cleanAliases(rec.zhAliases, rec.tag, rec.zh, opts.maxZhAliases)
    const enAl = cleanAliases(rec.enAliases, rec.tag, rec.zh, opts.maxEnAliases)
    const aliases = [...zhAl, ...enAl]

    const catCode = CAT_TO_CODE[rec.category] || 'g'
    const zoneCode = ZONE_TO_CODE[zoneHint] || 'p'

    finalRows.push({
      tag: rec.tag,
      zh: rec.zh,
      aliases,
      catCode,
      zoneCode,
      category: rec.category,
      zoneHint,
      frequency: Math.max(1, rec.frequency),
    })
  }

  finalRows.sort((a, b) => b.frequency - a.frequency || a.tag.localeCompare(b.tag))

  const tsvLines = ['#v1\ttag\tzh\taliases\tcat\tzone\tfreq']
  for (const row of finalRows) {
    stats.total++
    if (row.zh) stats.withZh++
    stats.byCategory[row.category] = (stats.byCategory[row.category] || 0) + 1
    stats.byZone[row.zoneHint] = (stats.byZone[row.zoneHint] || 0) + 1

    tsvLines.push(
      `${row.tag}\t${row.zh}\t${row.aliases.join('|')}\t${row.catCode}\t${row.zoneCode}\t${row.frequency}`,
    )
  }

  const tsvText = tsvLines.join('\n')
  const rawBytes = Buffer.byteLength(tsvText, 'utf8')
  const gzBuffer = zlib.gzipSync(Buffer.from(tsvText, 'utf8'), { level: 9 })

  fs.mkdirSync(path.dirname(opts.out), { recursive: true })
  fs.writeFileSync(opts.out, gzBuffer)

  console.log('=== Danbooru Full Index Build Complete ===')
  console.log(`Output: ${opts.out}`)
  console.log(`Total tags: ${stats.total.toLocaleString()} (with zh: ${stats.withZh.toLocaleString()}, ${((stats.withZh / Math.max(1, stats.total)) * 100).toFixed(1)}%)`)
  console.log(`Raw TSV size: ${(rawBytes / 1024 / 1024).toFixed(2)} MB -> Gzipped: ${(gzBuffer.length / 1024 / 1024).toFixed(2)} MB`)
  console.log('By category:', stats.byCategory)
  console.log('By zoneHint:', stats.byZone)
}

main()
