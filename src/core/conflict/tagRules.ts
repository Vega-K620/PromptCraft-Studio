/**
 * Deterministic O(1) full-catalog semantic conflict classifier.
 *
 * Pure TypeScript — zero Vue / DOM coupling.
 * Covers all 129k+ Danbooru tags, NSFW card entries, and hand-typed tags
 * using strictly objective physical / logical mutual exclusions:
 * - `mutexGroups`: tags sharing the same group are mutually exclusive (e.g. `hair_color`, `breast_size`, `girl_count`).
 * - `roles`: semantic traits evaluated against symmetric `CONFLICTING_ROLE_PAIRS` (e.g. `barefoot` <-> `wears_shoes`/`wears_socks`, `no_panties` <-> `wears_panties`, `topless` <-> `wears_upper_clothes`).
 * - `conflicts`: direct tag-to-tag explicit exclusions.
 */

export interface InferredTagConflictProfile {
  mutexGroups: string[]
  roles: string[]
  conflicts: string[]
}

/**
 * Symmetric incompatible semantic role pairs.
 * If an active tag has role A and a candidate tag has role B (or vice versa),
 * the candidate is marked `conflicted_disabled` with `reasonType: 'explicit'`.
 */
export const CONFLICTING_ROLE_PAIRS: readonly (readonly [string, string])[] = [
  ['solo_only', 'multiple_subjects'],
  ['bald_head', 'has_hair'],
  ['very_short_hair_len', 'long_hair_binding'],
  ['short_hair_len', 'twintail_long_binding'],
  ['long_hair_len', 'short_cut_binding'],
  ['completely_nude_state', 'wears_upper_clothes'],
  ['completely_nude_state', 'wears_lower_clothes'],
  ['completely_nude_state', 'wears_bra'],
  ['completely_nude_state', 'wears_panties'],
  ['completely_nude_state', 'wears_full_outfit'],
  ['nude_state', 'wears_full_outfit'],
  ['nude_state', 'fully_clothed_state'],
  ['topless_state', 'wears_upper_clothes'],
  ['topless_state', 'wears_bra'],
  ['topless_state', 'wears_full_outfit'],
  ['bottomless_state', 'wears_lower_clothes'],
  ['bottomless_state', 'wears_panties'],
  ['no_bra_state', 'wears_bra'],
  ['no_panties_state', 'wears_panties'],
  ['no_shoes_state', 'wears_shoes'],
  ['no_socks_state', 'wears_socks'],
  ['barefoot_state', 'wears_shoes'],
  ['barefoot_state', 'wears_socks'],
  ['flat_chest_state', 'cleavage_feature'],
  ['closed_eyes_state', 'open_eye_gaze'],
  ['closed_mouth_state', 'open_mouth_action'],
  ['lying_orientation_pose', 'upright_pose'],
  ['indoor_scene', 'outdoor_sky_scene'],
  ['daytime_light', 'nighttime_light'],
  ['monochrome_mode', 'colorful_mode'],
  ['simple_bg', 'detailed_bg'],
  ['censored_mode', 'uncensored_mode'],
  ['nsfw_rating', 'sfw_rating'],
  ['winter_snow_scene', 'summer_beach_scene'],
]

const ROLE_INCOMPATIBLE_MAP = new Map<string, Set<string>>()
for (const [a, b] of CONFLICTING_ROLE_PAIRS) {
  let setA = ROLE_INCOMPATIBLE_MAP.get(a)
  if (!setA) {
    setA = new Set<string>()
    ROLE_INCOMPATIBLE_MAP.set(a, setA)
  }
  setA.add(b)

  let setB = ROLE_INCOMPATIBLE_MAP.get(b)
  if (!setB) {
    setB = new Set<string>()
    ROLE_INCOMPATIBLE_MAP.set(b, setB)
  }
  setB.add(a)
}

export function getIncompatibleRoles(role: string): ReadonlySet<string> | undefined {
  return ROLE_INCOMPATIBLE_MAP.get(role)
}

// ---------------------------------------------------------------------------
// Exact lookup sets aligned with curated-zones.json mutexGroup names
// ---------------------------------------------------------------------------

const ERA_TAGS = new Set(['newest', 'recent', 'mid', 'early', 'oldest'])
const YEAR_TAG_REGEX = /^year_(19|20)\d{2}$/

const GIRL_COUNT_TAGS = new Set([
  '1girl',
  '2girls',
  '3girls',
  '4girls',
  '5girls',
  '6+girls',
  'multiple_girls',
])
const MULTI_GIRL_TAGS = new Set([
  '2girls',
  '3girls',
  '4girls',
  '5girls',
  '6+girls',
  'multiple_girls',
])

const BOY_COUNT_TAGS = new Set([
  '1boy',
  '2boys',
  '3boys',
  '4boys',
  '5boys',
  '6+boys',
  'multiple_boys',
])
const MULTI_BOY_TAGS = new Set([
  '2boys',
  '3boys',
  '4boys',
  '5boys',
  '6+boys',
  'multiple_boys',
])

const OTHER_COUNT_TAGS = new Set([
  '1other',
  '2others',
  '3others',
  '4others',
  '5others',
  '6+others',
  'multiple_others',
])
const MULTI_OTHER_TAGS = new Set([
  '2others',
  '3others',
  '4others',
  '5others',
  '6+others',
  'multiple_others',
])

const SOLO_MODE_TAGS = new Set([
  'solo',
  'solo_focus',
  'duo',
  'trio',
  'couple',
  'group_shot',
  'crowd',
])
const MULTI_SOLO_MODE_TAGS = new Set(['duo', 'trio', 'couple', 'group_shot', 'crowd'])

const SHOT_FRAMING_TAGS = new Set([
  'extreme_close-up',
  'close-up',
  'close_up',
  'portrait',
  'headshot',
  'upper_body',
  'cowboy_shot',
  'full_body',
  'wide_shot',
  'very_wide_shot',
  'establishing_shot',
])

const CAMERA_ANGLE_TAGS = new Set([
  'straight-on',
  'front_view',
  'from_above',
  'from_below',
  'from_side',
  'from_behind',
  'back_view',
  'side_view',
  'dutch_angle',
  'pov',
  'fisheye',
  'birds-eye_view',
  'worms-eye_view',
])

const COLORING_STYLE_TAGS = new Set([
  'anime_coloring',
  'cel_shading',
  'painterly',
  'impasto',
  'watercolor_(medium)',
  'watercolor',
  'flat_color',
  'oil_painting_(medium)',
  'oil_painting',
  'sketch',
  'monochrome',
  'greyscale',
  'grayscale',
  'sepia',
  'pixel_art',
  'colored_pencil_(medium)',
  'ink_(medium)',
  'pastel_(medium)',
  'acrylic_paint_(medium)',
])

const LINE_FINISH_TAGS = new Set([
  'clean_lineart',
  'sketchy_lineart',
  'no_lineart',
  'lineless',
  'thick_outline',
])

const HAIR_LENGTH_TAGS = new Set([
  'bald',
  'buzz_cut',
  'very_short_hair',
  'short_hair',
  'medium_hair',
  'shoulder-length_hair',
  'long_hair',
  'very_long_hair',
  'waist-length_hair',
  'thigh-length_hair',
  'knee-length_hair',
  'ankle-length_hair',
  'floor-length_hair',
  'absurdly_long_hair',
])

const LONG_HAIR_LENGTH_TAGS = new Set([
  'long_hair',
  'very_long_hair',
  'waist-length_hair',
  'thigh-length_hair',
  'knee-length_hair',
  'ankle-length_hair',
  'floor-length_hair',
  'absurdly_long_hair',
])

const HAIR_BINDING_TAGS = new Set([
  'twintails',
  'low_twintails',
  'short_twintails',
  'ponytail',
  'high_ponytail',
  'low_ponytail',
  'side_ponytail',
  'folded_ponytail',
  'bob_cut',
  'pixie_cut',
  'bowl_cut',
  'twin_braids',
  'single_braid',
  'side_braid',
  'french_braid',
  'hair_bun',
  'single_hair_bun',
  'double_bun',
  'triple_bun',
  'drill_hair',
  'twin_drills',
  'hime_cut',
  'half_updo',
  'updo',
  'dreadlocks',
  'afro',
  'mohawk',
])

const LONG_HAIR_BINDINGS = new Set([
  'twintails',
  'low_twintails',
  'short_twintails',
  'ponytail',
  'high_ponytail',
  'low_ponytail',
  'side_ponytail',
  'braid',
  'twin_braids',
  'single_braid',
  'side_braid',
  'french_braid',
  'hair_bun',
  'single_hair_bun',
  'double_bun',
  'triple_bun',
  'drill_hair',
  'twin_drills',
  'hime_cut',
])

const TWINTAIL_LONG_BINDINGS = new Set([
  'twintails',
  'low_twintails',
  'high_ponytail',
  'twin_braids',
  'french_braid',
  'hime_cut',
])

const SHORT_CUT_BINDINGS = new Set(['bob_cut', 'pixie_cut', 'bowl_cut', 'buzz_cut'])

// Single solid hair color matcher (excludes multicolored/gradient/two-tone/streaked/glowing/wet/etc.)
const SINGLE_HAIR_COLOR_REGEX =
  /^(?:(?:light|dark|pale|bright|deep|pastel|neon|platinum|strawberry|dirty|ash|honey|golden|warm|cool|navy|sky|baby|royal|midnight|forest|olive|mint|lime|emerald|jade|seafoam|crimson|scarlet|wine|ruby|rose|hot|magenta|lavender|lilac|violet|indigo|plum|chestnut|chocolate|caramel|auburn|ginger|copper|bronze|peach|coral|salmon|cream|ivory|beige|charcoal|jet|snow)_)?(?:black|white|silver|blonde|blond|brown|pink|blue|red|purple|green|grey|gray|orange|yellow|aqua|cyan|teal|turquoise|gold|golden|lavender|violet|magenta|indigo|crimson|scarlet|auburn|ginger|chestnut|beige|peach|mint|coral)_hair$/

// Single solid eye color matcher (excludes glowing/closed/empty/sparkling/wide/etc.)
const SINGLE_EYE_COLOR_REGEX =
  /^(?:(?:light|dark|pale|bright|deep|pastel|neon|golden|amber|crimson|scarlet|ruby|emerald|jade|sapphire|cobalt|ice|sky|aqua|cyan|teal|turquoise|violet|lavender|indigo|magenta|hazel|ochre|copper|silver|gold|orange|yellow|blue|red|green|purple|pink|brown|black|white|grey|gray)_)?(?:blue|red|green|yellow|purple|pink|brown|aqua|cyan|teal|orange|amber|gold|golden|silver|grey|gray|black|white|violet|lavender|magenta|hazel|crimson|emerald|turquoise|indigo)_eyes$/

const BREAST_SIZE_TAGS = new Set([
  'flat_chest',
  'small_breasts',
  'medium_breasts',
  'large_breasts',
  'huge_breasts',
  'gigantic_breasts',
  'hyper_breasts',
])

const CLEAVAGE_FEATURES = new Set([
  'cleavage',
  'sideboob',
  'underboob',
  'paizuri',
  'breast_press',
  'bouncing_breasts',
  'breast_curtains',
  'cleavage_cutout',
])

const SKIN_TONE_TAGS = new Set([
  'pale_skin',
  'fair_skin',
  'light_skin',
  'tan',
  'tanned',
  'dark_skin',
  'dark-skinned_female',
  'dark-skinned_male',
  'very_dark_skin',
  'blue_skin',
  'red_skin',
  'green_skin',
  'purple_skin',
  'grey_skin',
  'gray_skin',
  'black_skin',
  'white_skin',
  'pink_skin',
  'yellow_skin',
  'orange_skin',
])

const NUDITY_STATE_TAGS = new Set([
  'completely_nude',
  'nude',
  'topless',
  'topless_female',
  'topless_male',
  'bottomless',
  'fully_clothed',
  'clothed',
])

const OUTFIT_MAIN_TAGS = new Set([
  'school_uniform',
  'serafuku',
  'white_dress',
  'black_dress',
  'red_dress',
  'blue_dress',
  'pink_dress',
  'wedding_dress',
  'evening_gown',
  'sundress',
  'hoodie',
  'sweater',
  'kimono',
  'yukata',
  'hanfu',
  'china_dress',
  'cheongsam',
  'gothic_lolita',
  'lolita_fashion',
  'armor',
  'full_armor',
  'business_suit',
  'suit',
  'swimsuit',
  'one-piece_swimsuit',
  'school_swimsuit',
  'competition_swimsuit',
  'bikini',
  'micro_bikini',
  'string_bikini',
  'slingshot_swimsuit',
  'leotard',
  'highleg_leotard',
  'bodysuit',
  'plugsuit',
  'playboy_bunny',
  'bunnysuit',
  'military_uniform',
  'police_uniform',
  'gym_uniform',
  'track_suit',
  'pajamas',
  'babydoll',
  'negligee',
  'miko',
  'nun',
  'naked_apron',
  'naked_towel',
  'naked_shirt',
  'naked_coat',
  'naked_sweater',
])

const GAZE_DIRECTION_TAGS = new Set([
  'looking_at_viewer',
  'looking_away',
  'looking_back',
  'looking_up',
  'looking_down',
  'looking_to_the_side',
  'looking_afar',
  'looking_at_another',
  'looking_at_object',
  'closed_eyes',
])

const OPEN_EYE_GAZE_TAGS = new Set([
  'looking_at_viewer',
  'looking_away',
  'looking_up',
  'looking_down',
  'looking_to_the_side',
  'looking_at_another',
  'looking_afar',
  'eye_contact',
  'staring',
  'glare',
  'wide-eyed',
  'sparkling_eyes',
])

const EYE_OPEN_STATE_TAGS = new Set([
  'closed_eyes',
  'one_eye_closed',
  'half-closed_eyes',
  'wide-eyed',
])

const EXPRESSION_MOOD_TAGS = new Set([
  'smile',
  'light_smile',
  'grin',
  'evil_smile',
  'seductive_smile',
  'smirk',
  'laughing',
  'happy',
  'expressionless',
  'blank_stare',
  'serious',
  'sad',
  'crying',
  'sobbing',
  'angry',
  'furious',
  'scowl',
  'annoyed',
  'surprised',
  'shocked',
  'scared',
  'fear',
  'panicking',
  'smug',
  'embarrassed',
  'shy',
  'pout',
  'bored',
  'disgusted',
  'ahegao',
  'torogao',
  'sleepy',
  'sleeping',
])

const MOUTH_STATE_TAGS = new Set([
  'open_mouth',
  'closed_mouth',
  'parted_lips',
  'wide_open_mouth',
  'clenched_teeth',
])

const OPEN_MOUTH_ACTIONS = new Set([
  'open_mouth',
  'wide_open_mouth',
  'grin',
  'laughing',
  'screaming',
  'yelling',
  'yawning',
  'tongue_out',
  'licking',
  'licking_lips',
  'drooling',
  'saliva',
  'ahegao',
])

const BODY_POSE_TAGS = new Set([
  'standing',
  'sitting',
  'seiza',
  'wariza',
  'indian_style',
  'lotus_position',
  'lying',
  'kneeling',
  'on_one_knee',
  'all_fours',
  'crouching',
  'squatting',
  'walking',
  'running',
  'sprinting',
  'jumping',
  'leaping',
  'floating',
  'flying',
  'leaning_forward',
  'leaning_back',
  'straddling',
  'crawling',
  'handstand',
])

const LYING_ORIENTATION_TAGS = new Set(['on_back', 'on_stomach', 'on_side'])
const UPRIGHT_POSE_TAGS = new Set([
  'standing',
  'walking',
  'running',
  'sprinting',
  'jumping',
  'leaping',
  'squatting',
  'crouching',
  'kneeling',
  'on_one_knee',
  'handstand',
])

const SCENE_SETTING_TAGS = new Set([
  'indoors',
  'outdoors',
  'simple_background',
  'white_background',
  'black_background',
  'grey_background',
  'gray_background',
  'gradient_background',
  'transparent_background',
  'blue_background',
  'pink_background',
  'red_background',
  'yellow_background',
  'green_background',
  'purple_background',
  'orange_background',
  'brown_background',
  'aqua_background',
  'beige_background',
])

const SIMPLE_BG_REGEX =
  /^(?:simple|white|black|grey|gray|gradient|transparent|blue|pink|red|yellow|green|purple|orange|brown|aqua|beige|tan|light_blue|dark_blue|light_green|dark_green|light_purple|dark_purple|colored|monochrome|plain)_background$/

const DETAILED_BG_TAGS = new Set([
  'detailed_background',
  'scenery',
  'landscape',
  'cityscape',
  'forest',
  'woods',
  'beach',
  'mountain',
  'flower_field',
])

const INDOOR_LOCATION_TAGS = new Set([
  'indoors',
  'classroom',
  'bedroom',
  'bathroom',
  'kitchen',
  'library',
  'living_room',
  'office',
  'hotel_room',
  'love_hotel',
  'locker_room',
  'changing_room',
  'bathtub',
  'shower_(place)',
  'on_bed',
  'train_interior',
])

const OUTDOOR_SKY_TAGS = new Set([
  'outdoors',
  'sky',
  'blue_sky',
  'cloudy_sky',
  'starry_sky',
  'night_sky',
  'sunset_sky',
  'orange_sky',
  'purple_sky',
  'red_sky',
  'clouds',
  'rain',
  'raining',
  'heavy_rain',
  'snowing',
  'blizzard',
  'beach',
  'ocean',
  'sea',
  'forest',
  'woods',
  'mountain',
  'flower_field',
  'meadow',
  'cityscape',
  'street',
  'rooftop',
  'park',
  'garden',
  'river',
  'lake',
  'waterfall',
])

const LOCATION_TAGS = new Set([
  'classroom',
  'bedroom',
  'bathroom',
  'kitchen',
  'library',
  'cafe',
  'restaurant',
  'office',
  'hotel_room',
  'onsen',
  'hot_spring',
  'cityscape',
  'street',
  'alley',
  'rooftop',
  'beach',
  'ocean',
  'underwater',
  'forest',
  'woods',
  'flower_field',
  'meadow',
  'mountain',
  'desert',
  'shrine',
  'temple',
  'church',
  'cathedral',
  'castle',
  'dungeon',
  'ruins',
  'space',
  'outer_space',
  'poolside',
  'swimming_pool',
  'train_interior',
  'station',
])

const TIME_OF_DAY_TAGS = new Set([
  'dawn',
  'sunrise',
  'morning',
  'day',
  'daytime',
  'noon',
  'afternoon',
  'golden_hour',
  'sunset',
  'dusk',
  'twilight',
  'evening',
  'blue_hour',
  'night',
  'midnight',
])

const DAYTIME_LIGHT_TAGS = new Set([
  'morning',
  'day',
  'daytime',
  'noon',
  'afternoon',
  'sunlight',
  'dappled_sunlight',
  'sunbeam',
  'sunbeams',
  'blue_sky',
  'bright_sunlight',
])

const NIGHTTIME_LIGHT_TAGS = new Set([
  'night',
  'midnight',
  'night_sky',
  'starry_sky',
  'moonlight',
  'full_moon',
  'milky_way',
  'aurora',
])

const WEATHER_TAGS = new Set([
  'clear_sky',
  'sunny',
  'cloudy',
  'overcast',
  'rain',
  'raining',
  'heavy_rain',
  'drizzle',
  'snow',
  'snowing',
  'blizzard',
  'fog',
  'mist',
  'storm',
  'thunderstorm',
  'sandstorm',
])

const SEASON_TAGS = new Set(['spring', 'summer', 'autumn', 'fall', 'winter'])

const RATING_LEVEL_TAGS = new Set([
  'sfw',
  'safe',
  'general',
  'sensitive',
  'questionable',
  'explicit',
])

const MONOCHROME_TAGS = new Set(['monochrome', 'greyscale', 'grayscale', 'sepia', 'black_and_white'])
const COLORFUL_TAGS = new Set(['colorful', 'full_color', 'vibrant_colors', 'rainbow'])

// ---------------------------------------------------------------------------
// Pattern helpers for clothing / footwear / censorship across 129k tags
// ---------------------------------------------------------------------------

const EXCLUDE_NON_WEARING_PREFIX =
  /^(?:no_|removed_|discarded_|holding_|carrying_|unused_|empty_|broken_|torn_off_|taking_off_|unworn_|extra_|floating_|hanging_|folded_|pile_of_|rack_of_|store_|shop_|naked_)/

const BRA_REGEX = /(?:^|_)bra$/
const PANTIES_REGEX = /(?:^|_)(?:panties|thong|g-string|bloomers|boxers|briefs|lingerie|underwear)$/
const SHOES_REGEX =
  /(?:^|_)(?:shoes|boots|heels|high_heels|sandals|sneakers|loafers|slippers|mary_janes|pumps|clogs|geta|zori|waraji|uwabaki|footwear|stiletto_heels|platform_heels|combat_boots|knee_boots|thigh_boots|ankle_boots|lace-up_boots|rain_boots)$/
const SOCKS_REGEX =
  /(?:^|_)(?:socks|thighhighs|stockings|pantyhose|tights|kneehighs|loose_socks|legwear|fishnets|bodystocking|tabi|anklet_socks|crew_socks|bobby_socks|tube_socks|stirrup_legwear|toeless_legwear)$/
const UPPER_CLOTHES_REGEX =
  /(?:^|_)(?:shirt|blouse|t-shirt|tank_top|crop_top|camisole|hoodie|sweater|cardigan|jacket|coat|blazer|vest|tunic|corset|bustier|bodysuit|leotard|swimsuit|bikini|dress|sundress|gown|kimono|yukata|hanfu|cheongsam|china_dress|serafuku|school_uniform|uniform|armor|breastplate|robe|turtleneck|pullover|sweatshirt|parka|trench_coat|overcoat|cloak|poncho|pajamas|babydoll|negligee)$/
const LOWER_CLOTHES_REGEX =
  /(?:^|_)(?:skirt|miniskirt|pleated_skirt|pencil_skirt|long_skirt|pants|trousers|jeans|shorts|hotpants|denim_shorts|bike_shorts|dolphin_shorts|leggings|hakama|sarong|loincloth|dress|sundress|gown|jumpsuit|romper|overalls|leotard|bodysuit|one-piece_swimsuit|school_swimsuit|bikini|swimsuit|pantyhose|tights)$/
const CENSOR_REGEX =
  /^(?:censored|mosaic_censoring|bar_censor|light_censor|blur_censor|convenient_censoring|novelty_censor|heart_censor|steam_censor|hair_censor|silhouette_censor|black_bar_censor)$|_(?:censor|censoring)$/

const STRIP_QUALIFIER_REGEX = /(?:_\([^)]+\))+$/

const EMPTY_PROFILE: InferredTagConflictProfile = Object.freeze({
  mutexGroups: [],
  roles: [],
  conflicts: [],
})

const profileCache = new Map<string, InferredTagConflictProfile>()
const MAX_CACHE_SIZE = 16_384

/**
 * Infers objective semantic mutex groups, incompatibility roles, and explicit conflicts
 * for ANY normalized Danbooru tag key in O(1) time (memoized).
 */
export function inferTagConflictProfile(normalizedKey: string): InferredTagConflictProfile {
  if (!normalizedKey) return EMPTY_PROFILE

  const cached = profileCache.get(normalizedKey)
  if (cached) return cached

  const k = normalizedKey.toLowerCase()
  const base = k.indexOf('_(') !== -1 ? k.replace(STRIP_QUALIFIER_REGEX, '') : k

  const mutexGroups: string[] = []
  const roles: string[] = []
  const conflicts: string[] = []

  // 1. Era & Year
  if (ERA_TAGS.has(k)) {
    mutexGroups.push('era_tag')
    if (k === 'newest') conflicts.push('retro_artstyle')
  } else if (k === 'retro_artstyle') {
    conflicts.push('newest')
  } else if (YEAR_TAG_REGEX.test(k)) {
    mutexGroups.push('era_year')
  }

  // 2. Subject Counts & Solo Mode
  if (GIRL_COUNT_TAGS.has(k)) {
    mutexGroups.push('girl_count')
    if (MULTI_GIRL_TAGS.has(k)) roles.push('multiple_subjects')
  }
  if (BOY_COUNT_TAGS.has(k)) {
    mutexGroups.push('boy_count')
    if (MULTI_BOY_TAGS.has(k)) roles.push('multiple_subjects')
  }
  if (OTHER_COUNT_TAGS.has(k)) {
    mutexGroups.push('other_count')
    if (MULTI_OTHER_TAGS.has(k)) roles.push('multiple_subjects')
  }
  if (SOLO_MODE_TAGS.has(k)) {
    mutexGroups.push('solo_mode')
    if (k === 'solo') roles.push('solo_only')
    if (MULTI_SOLO_MODE_TAGS.has(k)) roles.push('multiple_subjects')
  }

  // 3. Framing & Camera Angle
  if (SHOT_FRAMING_TAGS.has(k)) mutexGroups.push('shot_framing')
  if (CAMERA_ANGLE_TAGS.has(k)) mutexGroups.push('camera_angle')

  // 4. Art / Color Style & Lineart
  if (COLORING_STYLE_TAGS.has(k)) mutexGroups.push('coloring_style')
  if (LINE_FINISH_TAGS.has(k)) mutexGroups.push('line_finish')
  if (MONOCHROME_TAGS.has(k)) roles.push('monochrome_mode')
  if (COLORFUL_TAGS.has(k)) roles.push('colorful_mode')
  if (k === 'semi-realistic') {
    conflicts.push('chibi', 'pixel_art')
  } else if (k === 'chibi' || k === 'pixel_art') {
    conflicts.push('semi-realistic')
  }

  // 5. Hair Length, Color & Binding
  if (HAIR_LENGTH_TAGS.has(k)) {
    mutexGroups.push('hair_length')
    if (k === 'bald') {
      roles.push('bald_head')
    } else {
      roles.push('has_hair')
      if (k === 'very_short_hair' || k === 'buzz_cut') roles.push('very_short_hair_len')
      else if (k === 'short_hair') roles.push('short_hair_len')
      else if (LONG_HAIR_LENGTH_TAGS.has(k)) roles.push('long_hair_len')
    }
  }
  if (k === 'multicolored_hair' || SINGLE_HAIR_COLOR_REGEX.test(k)) {
    mutexGroups.push('hair_color')
    roles.push('has_hair')
  }
  if (HAIR_BINDING_TAGS.has(k)) {
    mutexGroups.push('hair_binding')
    roles.push('has_hair')
    if (LONG_HAIR_BINDINGS.has(k)) roles.push('long_hair_binding')
    if (TWINTAIL_LONG_BINDINGS.has(k)) roles.push('twintail_long_binding')
    if (SHORT_CUT_BINDINGS.has(k)) roles.push('short_cut_binding')
  } else if (k === 'braid') {
    roles.push('has_hair', 'long_hair_binding')
  } else if (k === 'bangs' || k.endsWith('_bangs') || k === 'ahoge' || k === 'sidelocks') {
    roles.push('has_hair')
  }

  // 6. Eyes & Gaze
  if (k === 'heterochromia' || k === 'multicolored_eyes' || SINGLE_EYE_COLOR_REGEX.test(k)) {
    mutexGroups.push('eye_color')
  }
  if (GAZE_DIRECTION_TAGS.has(k)) mutexGroups.push('gaze_direction')
  if (EYE_OPEN_STATE_TAGS.has(k)) mutexGroups.push('eye_open_state')
  if (k === 'closed_eyes') roles.push('closed_eyes_state')
  if (OPEN_EYE_GAZE_TAGS.has(k)) roles.push('open_eye_gaze')

  // 7. Body: Breast Size & Skin Tone
  if (BREAST_SIZE_TAGS.has(k)) {
    mutexGroups.push('breast_size')
    if (k === 'flat_chest') roles.push('flat_chest_state')
  }
  if (CLEAVAGE_FEATURES.has(k)) roles.push('cleavage_feature')
  if (SKIN_TONE_TAGS.has(k)) mutexGroups.push('skin_tone')

  // 8. Nudity, Clothing, Underwear & Footwear
  if (NUDITY_STATE_TAGS.has(k)) {
    mutexGroups.push('nudity_state')
    if (k === 'completely_nude') roles.push('completely_nude_state', 'nude_state')
    else if (k === 'nude') roles.push('nude_state')
    else if (k === 'topless' || k === 'topless_female' || k === 'topless_male') {
      roles.push('topless_state')
    } else if (k === 'bottomless') {
      roles.push('bottomless_state')
    } else if (k === 'fully_clothed' || k === 'clothed') {
      roles.push('fully_clothed_state')
    }
  }

  if (OUTFIT_MAIN_TAGS.has(k)) {
    mutexGroups.push('outfit_main')
    if (!k.startsWith('naked_')) {
      roles.push('wears_full_outfit')
    }
  }

  if (k === 'no_bra') roles.push('no_bra_state')
  if (k === 'no_panties' || k === 'no_underwear') roles.push('no_panties_state')
  if (k === 'no_shoes' || k === 'no_footwear') roles.push('no_shoes_state')
  if (k === 'no_socks' || k === 'no_legwear') roles.push('no_socks_state')
  if (k === 'barefoot') roles.push('barefoot_state')

  if (!EXCLUDE_NON_WEARING_PREFIX.test(base)) {
    if (BRA_REGEX.test(base)) roles.push('wears_bra')
    if (PANTIES_REGEX.test(base)) roles.push('wears_panties')
    if (SHOES_REGEX.test(base)) roles.push('wears_shoes')
    if (SOCKS_REGEX.test(base)) roles.push('wears_socks')
    if (UPPER_CLOTHES_REGEX.test(base)) roles.push('wears_upper_clothes')
    if (LOWER_CLOTHES_REGEX.test(base)) roles.push('wears_lower_clothes')
  }

  // 9. Expression, Mouth & Body Pose
  if (EXPRESSION_MOOD_TAGS.has(k)) mutexGroups.push('expression_mood')
  if (MOUTH_STATE_TAGS.has(k)) mutexGroups.push('mouth_state')
  if (k === 'closed_mouth') roles.push('closed_mouth_state')
  if (OPEN_MOUTH_ACTIONS.has(k)) roles.push('open_mouth_action')

  if (BODY_POSE_TAGS.has(k)) {
    mutexGroups.push('body_pose')
    if (UPRIGHT_POSE_TAGS.has(k)) roles.push('upright_pose')
  }
  if (LYING_ORIENTATION_TAGS.has(k)) {
    mutexGroups.push('lying_orientation')
    roles.push('lying_orientation_pose')
  }

  // 10. Scene, Location, Time of Day, Weather & Season
  if (SCENE_SETTING_TAGS.has(k) || SIMPLE_BG_REGEX.test(k)) {
    mutexGroups.push('scene_setting')
    if (k !== 'indoors' && k !== 'outdoors') {
      roles.push('simple_bg')
    }
  }
  if (DETAILED_BG_TAGS.has(k)) roles.push('detailed_bg')
  if (INDOOR_LOCATION_TAGS.has(k)) roles.push('indoor_scene')
  if (OUTDOOR_SKY_TAGS.has(k)) roles.push('outdoor_sky_scene')
  if (LOCATION_TAGS.has(k)) mutexGroups.push('location')

  if (TIME_OF_DAY_TAGS.has(k)) mutexGroups.push('time_of_day')
  if (DAYTIME_LIGHT_TAGS.has(k)) roles.push('daytime_light')
  if (NIGHTTIME_LIGHT_TAGS.has(k)) roles.push('nighttime_light')

  if (WEATHER_TAGS.has(k)) mutexGroups.push('weather')
  if (SEASON_TAGS.has(k)) mutexGroups.push('season')
  if (k === 'winter' || k === 'snow' || k === 'snowing' || k === 'blizzard') {
    roles.push('winter_snow_scene')
  } else if (k === 'summer' || k === 'beach' || k === 'sunbathing') {
    roles.push('summer_beach_scene')
  }

  // 11. Rating & Censorship (NSFW 18+ Card & Rating Tags)
  if (CENSOR_REGEX.test(k)) {
    mutexGroups.push('censor_mode')
    roles.push('censored_mode')
  } else if (k === 'uncensored') {
    mutexGroups.push('censor_mode')
    roles.push('uncensored_mode')
  }

  if (RATING_LEVEL_TAGS.has(k)) {
    mutexGroups.push('rating_level')
    if (k === 'sfw' || k === 'safe') roles.push('sfw_rating')
    if (k === 'explicit' || k === 'questionable') roles.push('nsfw_rating')
  } else if (k === 'nsfw') {
    roles.push('nsfw_rating')
  }

  const profile: InferredTagConflictProfile =
    mutexGroups.length === 0 && roles.length === 0 && conflicts.length === 0
      ? EMPTY_PROFILE
      : { mutexGroups, roles, conflicts }

  if (profileCache.size >= MAX_CACHE_SIZE) {
    profileCache.clear()
  }
  profileCache.set(normalizedKey, profile)
  return profile
}
