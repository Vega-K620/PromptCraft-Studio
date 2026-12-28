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

// =============================================================================
// O(1) Hash-Map Multi-Level Taxonomy Classifier
// =============================================================================
// Instead of scanning dozens of backtracking regexes per tag across 30k tags,
// we compile exact 1/2/3-word head-noun suffixes into a single O(1) Map plus a
// single-pass interior token Map (~5x-8x faster: ~80-120ms for all 129k tags).

const STRIP_QUALIFIER_REGEX = /(?:_\([^)]+\))+$/
const EXTRACT_QUALIFIER_REGEX = /_\(([^)]+)\)$/
const COSPLAY_QUALIFIER_REGEX = /_\(cosplay\)$/

const SUFFIX_TO_PATH = new Map<string, string>()
const TOKEN_TO_PATH = new Map<string, string>()

function registerSuffixes(dest: string, words: string): void {
  const parts = words.trim().split(/\s+/)
  for (let i = 0; i < parts.length; i++) {
    const w = parts[i]!
    if (w && !SUFFIX_TO_PATH.has(w)) {
      SUFFIX_TO_PATH.set(w, dest)
    }
  }
}

function registerTokens(dest: string, words: string): void {
  const parts = words.trim().split(/\s+/)
  for (let i = 0; i < parts.length; i++) {
    const w = parts[i]!
    if (w && !TOKEN_TO_PATH.has(w)) {
      TOKEN_TO_PATH.set(w, dest)
    }
  }
}

// --- 1. Adult / Intimate (highest precedence so explicit adult tags stay cleanly separated) ---
registerSuffixes(
  'adult_intimate:all',
  `penis pussy vagina vaginal vulva clitoris labia anus anal testicles scrotum
   crotch_bulge erection ejaculation cum cumshot bukkake creampie precum
   female_ejaculation squirting sex intercourse paizuri fellatio cunnilingus
   irrumatio footjob handjob titjob thighjob grinding frottage tribadism
   fingering fisting masturbation orgasm ahegao torogao sex_from_behind
   doggystyle missionary cowgirl_position girl_on_top reverse_cowgirl
   spooning_sex standing_sex suspended_congress mating_press amazon_position
   piledriver sixty-nine spitroast gangbang group_sex threesome_sex orgy
   double_penetration triple_penetration all_the_way_through stomach_deformation
   x-ray cross-section internal_cumshot cervical_penetration bdsm bondage
   shibari kinbaku tied_up bound restrained hogtie suspension_bondage spanking
   whipping wax_play gagged collar_and_leash pet_play femdom maledom dominatrix
   submissive humiliation exhibitionism voyeurism public_use glory_hole sex_toy
   vibrator dildo butt_plug anal_beads hitachi_magic_wand egg_vibrator cock_ring
   fleshlight onahole sybian fucking_machine condom used_condom condom_wrapper
   lube lubricant aphrodisiac tentacle_sex tentacle_pit monster_sex
   interspecies_sex impregnation lactation breast_milk milking milking_machine
   breast_grab breast_squeeze breast_sucking nipple_tweak nipple_pinch
   nipple_pull nipple_slip pussy_juice wet_pussy spreading_pussy spread_ass
   spread_anus panty_shot pantyshot upskirt downblouse wardrobe_malfunction
   clothed_sex nude_male nude_female erotic lewd hentai ecchi r-18 nsfw
   cameltoe mound_of_venus pubes genitals genitalia futanari hermaphrodite
   shemale castration chastity_cage cock_bulge penis_awe after_sex
   after_masturbation after_vaginal after_anal after_oral imminent_sex
   imminent_penetration imminent_vaginal imminent_fellatio implied_sex groping
   fondling molestation peeping flasher flashing streaking stripper stripping
   pole_dancing lap_dance erotic_massage oil_massage nuru soapland brothel
   prostitution escort love_hotel gloryhole peep_show boudoir pinup pin-up
   gravure object_insertion rape noncon non-con guro cleft_of_venus bulge
   incest uncensored`,
)

// --- 2. Head & Face ---
registerSuffixes(
  'head:hair_ornament',
  `hair_ornament hair_ornaments hairpin hairpins hairclip hairclips hairband
   hair_ribbon hair_bow hair_flower hair_bobbles hair_rings hair_bell hair_beads
   hair_tie hair_tubes hair_bun_cover scrunchie kanzashi barrette hair_scrunchie
   head_wreath flower_crown tiara diadem circlet forehead_protector hair_stick
   hair_sticks hair_clip hair_comb hair_ring hair_beads`,
)
registerSuffixes(
  'head:hair_style',
  `hairstyle alternate_hairstyle official_alternate_hairstyle bangs braid braids
   ponytail ponytails twintails ahoge sidelocks bun buns hair_bun bob_cut
   pixie_cut bowl_cut hime_cut mullet drill_hair drills ringlets dreadlocks
   cornrows afro mohawk pompadour undercut updo half_updo hair_flaps
   hair_intakes hair_vents cowlick antenna_hair spiked_hair messy_hair wavy_hair
   curly_hair straight_hair flipped_hair floating_hair flowing_hair parted_hair
   slicked_back hair_over_one_eye hair_over_eyes hair_between_eyes
   hair_over_shoulder hair_tucking curtained_hair blunt_bangs parted_bangs
   swept_bangs crossed_bangs asymmetrical_bangs wispy_bangs double_bun
   single_braid twin_braids side_braid french_braid crown_braid braided_bangs
   braided_ponytail high_ponytail low_ponytail side_ponytail short_ponytail
   folded_ponytail low_twintails short_twintails one_side_up two_side_up topknot
   chignon odango dango_hair tentacle_hair leaf_hair fire_hair`,
)
registerSuffixes(
  'head:hair_color_len',
  `hair hairs hair_color hair_colour hair_gradient hair_streaks inner_hair
   hair_tips colored_tips bald buzz_cut pubic_hair body_hair armpit_hair
   chest_hair facial_hair`,
)
registerSuffixes(
  'head:eyebrows_lashes',
  `eyebrow eyebrows brow brows eyelash eyelashes lashes unibrow thick_eyebrows
   thin_eyebrows short_eyebrows v-shaped_eyebrows furrowed_brow raised_eyebrow
   hikimayu`,
)
registerSuffixes(
  'head:eyes',
  `eye eyes pupil pupils iris irises sclera heterochromia tareme tsurime sanpaku
   jitome eyeshadow eyeliner mascara eye_bags bags_under_eyes dark_circles
   eye_trail eye_reflection eye_sparkle glowing_eyes empty_eyes blank_eyes
   ringed_eyes symbol-shaped_pupils slit_pupils constricted_pupils
   dilated_pupils no_pupils button_eyes x_eyes spiral_eyes heart-shaped_pupils
   star-shaped_pupils cross-shaped_pupils diamond-shaped_pupils
   flower-shaped_pupils horizontal_pupils mismatched_sclera colored_sclera
   black_sclera third_eye extra_eyes solid_circle_eyes solid_oval_eyes dot_eyes
   dashed_eyes crazy_eyes`,
)
registerSuffixes(
  'head:mouth_teeth',
  `mouth lips lip lipstick lipgloss teeth tooth fang fangs skin_fang sharp_teeth
   shark_teeth round_teeth tongue long_tongue forked_tongue uvula gum gums
   braces mouth_mask mouth_veil drool saliva saliva_trail chin jaw jawline
   breath heavy_breathing licking`,
)
registerSuffixes(
  'head:nose_ears',
  `nose noses nostril nostrils nose_blush nose_ring nose_piercing snout muzzle
   beak ear ears pointy_ears long_pointy_ears elf_ears animal_ears cat_ears
   fox_ears dog_ears wolf_ears rabbit_ears bunny_ears mouse_ears bear_ears
   horse_ears cow_ears sheep_ears goat_ears deer_ears lion_ears tiger_ears
   bat_ears dragon_ears kemonomimi fake_animal_ears floppy_ears droopy_ears
   ear_blush ear_fluff ear_piercing ear_tag ear_bow ear_ribbon ear_covers
   ear_clip ear_cuff fin_ears mechanical_ears`,
)
registerSuffixes(
  'head:face_skin',
  `face faces head cheek cheeks forehead temple freckles mole beauty_mark scar
   scars tattoo tattoos facepaint face_paint war_paint makeup rouge blush
   blush_stickers skin tan tanned tanlines sunburn pale_skin dark_skin
   colored_skin beard mustache moustache goatee stubble sideburns whiskers
   forehead_mark cheek_mark face_mark seal cursed_mark vitiligo wrinkles dimples
   chubby_cheeks faceless shadowed_face bandaid head_bandage`,
)

// --- 3. Clothing & Attire (registered BEFORE generic body nouns for compound accuracy) ---
registerSuffixes(
  'clothing:footwear',
  `shoe shoes boot boots heel heels high_heels stiletto_heels platform_heels
   wedge_heels sandal sandals sneaker sneakers loafer loafers slipper slippers
   mary_janes pumps clog clogs geta zori waraji uwabaki footwear roller_skates
   ice_skates flip-flops moccasins espadrilles oxford_shoes dress_shoes
   combat_boots knee_boots thigh_boots ankle_boots lace-up_boots rain_boots
   cowboy_boots riding_boots armor_boots greaves sabatons shoe_soles shoelaces
   cross-laced_footwear mismatched_footwear single_shoe single_boot
   platform_footwear strappy_heels t-strap_shoes ballet_slippers pointe_shoes
   tabi_boots jika-tabi`,
)
registerSuffixes(
  'clothing:legwear',
  `thighhighs thighhigh stocking stockings pantyhose tights sock socks kneehighs
   kneehigh loose_socks legwear leg_warmers fishnets fishnet_legwear
   bodystocking tabi garter_straps garter_belt garters garter stirrup_legwear
   toeless_legwear seamed_legwear striped_legwear polka_dot_legwear
   sheer_legwear torn_legwear mismatched_legwear single_sock single_thighhigh
   single_leg_pantyhose leg_garter thigh_socks ankle_socks crew_socks
   bobby_socks tube_socks spats gaiters puttees leg_wrap leg_wraps leg_bandages
   calf_sleeves compression_socks`,
)
registerSuffixes(
  'clothing:swim_underwear',
  `bikini micro_bikini string_bikini side-tie_bikini front-tie_bikini
   o-ring_bikini sling_bikini strapless_bikini bandeau_bikini halterneck_bikini
   frilled_bikini striped_bikini swimsuit one-piece_swimsuit school_swimsuit
   competition_swimsuit slingshot_swimsuit casual_one-piece_swimsuit swim_trunks
   swimwear rash_guard wetsuit diving_suit leotard highleg_leotard
   strapless_leotard playboy_bunny bunnysuit reverse_bunnysuit bodysuit catsuit
   zentai plugsuit latex_bodysuit unitard lingerie underwear bra sports_bra
   strapless_bra lace_bra shelf_bra cupless_bra training_bra bandeau sarashi
   breast_wrap pasties nipple_covers panties thong g-string c-string maebari
   fundoshi loincloth bloomers buruma boxers briefs boxer_briefs jockstrap
   drawers petticoat chemise babydoll negligee teddy corset bustier basque
   waist_cincher shapewear pajamas pyjamas nightgown sleepwear robe_de_chambre
   bathrobe towel bath_towel naked_towel naked_apron naked_shirt naked_coat
   naked_sweater naked_ribbon naked_overalls naked_cape naked_hoodie
   naked_tabard chastity_belt harness body_harness bondage_outfit bdsm_outfit
   gimp_suit bikini_armor`,
)
registerSuffixes(
  'clothing:traditional',
  `kimono yukata furisode haori hakama obi obijime obiage happi jinbei samue
   juban nagajuban uchikake shiromuku miko_outfit japanese_clothes wa_lolita
   hanfu cheongsam china_dress qipao tangzhuang chinese_clothes hanbok
   korean_clothes ao_dai sari salwar dirndl lederhosen kilt toga chiton peplos
   himation tunic kaftan dashiki poncho sarong pareo grass_skirt hula_skirt
   native_american_clothes ethnic_clothes folk_costume traditional_clothes
   priest_robe cassock habit kesa shouzoku kariginu sokutai juunihitoe`,
)
registerSuffixes(
  'clothing:armor_tactical',
  `armor armour full_armor plate_armor chainmail leather_armor scale_armor
   power_armor mecha_armor breastplate cuirass pauldron pauldrons shoulder_armor
   vambraces bracers gauntlets cuisses tassets faulds gorget helm helmet visor
   armored_dress armored_boots armored_gloves armored_bodysuit tactical_clothes
   tactical_vest bulletproof_vest plate_carrier ammo_belt bandolier holster
   utility_belt camouflage ghillie_suit hazmat_suit spacesuit space_suit
   exoskeleton exo-suit cybernetic_armor battle_suit combat_suit pilot_suit
   flight_suit diving_gear`,
)
registerSuffixes(
  'clothing:uniforms',
  `uniform school_uniform serafuku sailor_collar sailor_dress sailor_shirt
   sailor_senshi_uniform blazer_uniform gakuran gym_uniform track_suit
   track_jacket track_pants jersey sports_uniform cheerleader_uniform
   military_uniform army_uniform navy_uniform air_force_uniform officer_uniform
   police_uniform prison_uniform maid_outfit maid_apron waitress_uniform
   butler_uniform nurse_uniform doctor_coat lab_coat labcoat surgical_gown
   chef_uniform firefighter_uniform business_suit suit tuxedo tailcoat
   morning_coat work_uniform office_lady apron waist_apron frilled_apron
   school_blazer academy_uniform high_school_uniform middle_school_uniform
   kindergarten_uniform idol_outfit stage_outfit racing_suit race_queen
   santa_costume halloween_costume witch_costume vampire_costume costume cosplay`,
)
registerSuffixes(
  'clothing:dresses',
  `dress dresses sundress wedding_dress bridal_gown evening_gown ball_gown gown
   cocktail_dress party_dress summer_dress winter_dress sweater_dress
   shirt_dress t-shirt_dress denim_dress lace_dress frilled_dress pleated_dress
   layered_dress strapless_dress halter_dress backless_dress off-shoulder_dress
   sleeveless_dress long_dress short_dress mini_dress midi_dress maxi_dress
   pinafore_dress jumper_dress apron_dress maid_dress gothic_dress gothic_lolita
   lolita_fashion sweet_lolita classic_lolita punk_lolita princess_dress
   fairy_dress ballerina_dress tutu flamenco_dress dirndl_dress slip_dress
   wrap_dress bodycon_dress pencil_dress a-line_dress empire_waist_dress
   babydoll_dress robe robes wizard_robe cleric_robe graduation_gown jumpsuit
   romper playsuit overalls dungarees coveralls onesie kigurumi`,
)
registerSuffixes(
  'clothing:skirts',
  `skirt skirts miniskirt microskirt pleated_skirt plaid_skirt checkered_skirt
   striped_skirt pencil_skirt long_skirt short_skirt high-waist_skirt
   low-waist_skirt layered_skirt tiered_skirt frilled_skirt lace_skirt
   denim_skirt leather_skirt wrap_skirt slit_skirt suspender_skirt overall_skirt
   bubble_skirt circle_skirt a-line_skirt mermaid_skirt tulip_skirt overskirt
   underskirt hoopskirt crinoline bustle skirt_suit tutu_skirt hakama_skirt
   skort loincloth_skirt`,
)
registerSuffixes(
  'clothing:pants_shorts',
  `pants trousers slacks jeans denim_jeans skinny_jeans ripped_jeans shorts
   short_shorts hotpants denim_shorts dolphin_shorts bike_shorts cycling_shorts
   gym_shorts athletic_shorts cargo_shorts bermuda_shorts board_shorts
   boxer_shorts pleated_shorts high-waist_shorts lowleg_shorts leggings jeggings
   capri_pants cargo_pants sweatpants jogger_pants harem_pants bell-bottoms
   flared_pants wide-leg_pants cropped_pants leather_pants latex_pants chaps
   breeches knickerbockers culottes palazzo_pants pajama_pants underpants
   tight_pants baggy_pants torn_pants unzipped_pants unbuttoned_pants
   pants_rolled_up`,
)
registerSuffixes(
  'clothing:outerwear',
  `jacket coat overcoat trench_coat peacoat duffle_coat fur_coat leather_jacket
   denim_jacket bomber_jacket varsity_jacket letterman_jacket biker_jacket
   military_jacket cropped_jacket open_jacket zip-up_jacket windbreaker parka
   anorak raincoat cloak cape capelet mantle shawl stole bolero shrug cardigan
   blazer sport_coat suit_jacket frock_coat greatcoat duster_coat winter_coat
   puffer_jacket down_jacket hooded_coat hooded_cloak hooded_cape hooded_jacket
   hooded_cardigan long_coat`,
)
registerSuffixes(
  'clothing:tops',
  `shirt blouse t-shirt tee polo_shirt collared_shirt button-up_shirt
   dress_shirt hawaiian_shirt flannel_shirt plaid_shirt striped_shirt undershirt
   oversized_shirt cropped_shirt sleeveless_shirt short-sleeved_shirt
   long-sleeved_shirt open_shirt tucked_shirt untucked_shirt wet_shirt
   torn_shirt hoodie hooded_sweatshirt sweatshirt sweater pullover turtleneck
   ribbed_sweater cable-knit_sweater virgin_killer_sweater argyle_sweater
   cropped_sweater oversized_sweater off-shoulder_sweater sleeveless_sweater
   sweater_vest vest waistcoat gilet tank_top camisole crop_top tube_top
   halter_top halterneck off-shoulder_top one-shoulder_top strapless_top
   spaghetti_strap midriff_top mesh_top sheer_top knit_top peplum_top tunic_top
   top jersey_top compression_shirt henley_shirt bodice doublet tabard surcoat
   smock criss-cross_halter`,
)
registerSuffixes(
  'clothing:cloth_details',
  `clothes clothing outfit attire apparel fashion wardrobe garment sleeve
   sleeves long_sleeves short_sleeves puffy_sleeves juliet_sleeves
   detached_sleeves wide_sleeves raglan_sleeves rolled_up_sleeves
   sleeves_past_wrists sleeves_past_fingers sleeveless collar high_collar
   fur_collar popped_collar lace_collar peter_pan_collar lapels neckline v-neck
   square_neckline scoop_neck boat_neck sweetheart_neckline keyhole_neckline
   off_shoulder bare_shoulder frills frilled ruffles ruffled lace lace_trim
   lace-trimmed ribbon_trim ribbon-trimmed fur_trim fur-trimmed gold_trim
   silver_trim scalloped_hem hem hemline pleats pleated tassel tassels pom_pom
   pom-pom button buttons zipper zippers snap_fastener velcro clasp hook lacing
   front-laced back-laced side-laced drawstring pocket pockets hood hood_up
   hood_down cuff cuffs epaulettes epaulets aiguillette stripe stripes striped
   plaid tartan checkered gingham argyle polka_dot polka_dots houndstooth
   paisley floral_print print printed pattern patterned embroidery embroidered
   sequins glitter denim leather latex vinyl pvc spandex silk satin velvet
   velour chiffon tulle organza mesh fishnet knit knitted wool fleece flannel
   cotton linen faux_fur suede canvas see-through sheer transparent_clothes
   translucent_clothes wet_clothes soaked_clothes torn_clothes ripped_clothes
   shredded_clothes damaged_clothes burnt_clothes dirty_clothes stained_clothes
   wrinkled_clothes tight_clothes loose_clothes baggy_clothes oversized_clothes
   undersized_clothes ill-fitting_clothes open_clothes unbuttoned unzipped
   untied unfastened cutout clothing_cutout side_slit front_slit back_slit
   high_slit center_opening clothes_writing alternate_costume
   official_alternate_costume adapted_costume borrowed_clothes crossdressing
   matching_outfit casual formal_clothes evening_wear streetwear techwear punk
   goth steampunk vintage_clothes retro_clothes winter_clothes summer_clothes
   autumn_clothes spring_clothes sportswear activewear loungewear
   revealing_clothes skimpy_clothes tight_fit bodycon layered_clothes
   two-tone_clothes multicolored_clothes gradient_clothes mismatched_clothes
   double-breasted two-sided_fabric fabric cloth contemporary alternate_color`,
)

// --- 4. Accessories ---
registerSuffixes(
  'accessories:headwear',
  `hat hats cap caps beret beanie fedora trilby top_hat bowler_hat cowboy_hat
   straw_hat sun_hat witch_hat wizard_hat santa_hat chef_hat nurse_cap
   maid_headdress headdress headpiece headgear no_headwear headband headscarf
   bandana bandanna turban hijab veil bridal_veil wimple bonnet mob_cap
   sailor_hat military_hat peaked_cap garrison_cap ushanka bicorne tricorne
   shako kepi flat_cap newsboy_cap baseball_cap visor_cap sun_visor bucket_hat
   boater_hat cloche_hat pillbox_hat fascinator mini_hat mini_top_hat mini_crown
   crown laurel_wreath wreath kabuto horned_helmet motorcycle_helmet
   bicycle_helmet astronaut_helmet diving_helmet headphones earphones earbuds
   headset earmuffs ear_muffs hairnet shower_cap sleeping_cap nightcap
   jester_cap party_hat paper_hat hard_hat construction_helmet pith_helmet fez
   sombrero conical_hat kasa bamboo_hat eboshi kanmuri kokoshnik coif`,
)
registerSuffixes(
  'accessories:eyewear_masks',
  `glasses eyeglasses spectacles eyewear sunglasses shades goggles
   aviator_goggles swim_goggles ski_goggles safety_goggles monocle pince-nez
   opera_glasses magnifying_glass eyepatch eye_patch medical_eyepatch blindfold
   sleep_mask eye_mask mask face_mask surgical_mask cloth_mask respirator
   gas_mask plague_doctor_mask fox_mask kitsune_mask cat_mask oni_mask
   hannya_mask tengu_mask kabuki_mask noh_mask venetian_mask masquerade_mask
   domino_mask half_mask full_mask skull_mask clown_mask hockey_mask ball_gag
   gag scouter vr_headset under-rim_eyewear over-rim_eyewear
   semi-rimless_eyewear rimless_eyewear round_eyewear square_eyewear
   oval_eyewear cat-eye_eyewear heart-shaped_eyewear tinted_eyewear
   opaque_glasses bespectacled`,
)
registerSuffixes(
  'accessories:jewelry',
  `jewelry jewellery necklace necklaces pendant pendants locket choker
   leather_collar spiked_collar studded_collar bell_collar pet_collar dog_collar
   cat_collar slave_collar metal_collar leash chain chains earring earrings
   stud_earrings hoop_earrings drop_earrings dangle_earrings tassel_earrings
   clip-on_earrings ear_cuff piercing piercings lip_piercing tongue_piercing
   eyebrow_piercing nipple_piercing navel_piercing ring rings wedding_ring
   engagement_ring signet_ring thumb_ring toe_ring bracelet bracelets bangle
   bangles charm_bracelet beaded_bracelet beads rosary prayer_beads mala_beads
   brooch brooches pin pins badge badges lapel_pin medal medals amulet talisman
   charm charms omamori bell bells jingle_bell suzu_bell gem gemstone jewel
   jewels crystal diamond ruby emerald sapphire pearl pearls pearl_necklace
   gold_chain dog_tags name_tag id_card lanyard o-ring cufflinks tie_clip
   collar_chain body_chain waist_chain belly_chain hand_chain`,
)
registerSuffixes(
  'accessories:gloves_wrists',
  `glove gloves fingerless_gloves half_gloves elbow_gloves opera_gloves
   long_gloves short_gloves leather_gloves lace_gloves sheer_gloves latex_gloves
   rubber_gloves surgical_gloves boxing_gloves baseball_glove winter_gloves
   knit_gloves paw_gloves bridal_gauntlets gauntlet mitten mittens oven_mitts
   hand_warmers arm_warmers arm_guards arm_sleeves armband armbands armlet
   armlets bicep_band wristband wristbands wrist_cuffs wrist_wrap wrist_ribbon
   wrist_straps sweatband watch wristwatch pocket_watch smartwatch stopwatch
   handcuffs shackles manacles knuckle_dusters brass_knuckles single_glove
   mismatched_gloves torn_gloves cutout_gloves`,
)
registerSuffixes(
  'accessories:neckwear_ribbons',
  `scarf scarves muffler neck_warmer necktie tie bowtie bow_tie ribbon ribbons
   neck_ribbon chest_ribbon waist_ribbon ankle_ribbon leg_ribbon tail_ribbon bow
   bows neck_bow waist_bow back_bow chest_bow shoe_bows cravat ascot jabot
   neckerchief kerchief bolo_tie ribbon_choker ribbon_tie sailor_tie
   loose_necktie untied_necktie striped_necktie plaid_necktie plaid_scarf
   striped_scarf long_scarf fur_boa feather_boa boa sash obi_sash`,
)
registerSuffixes(
  'accessories:belts_bags',
  `belt belts leather_belt waist_belt obi_belt suspenders strap straps
   shoulder_strap cross-strap harness_strap buckle buckles belt_buckle pouch
   pouches waist_pouch fanny_pack bag bags backpack rucksack knapsack school_bag
   randoseru satchel messenger_bag shoulder_bag crossbody_bag handbag purse
   clutch_bag tote_bag shopping_bag paper_bag plastic_bag duffel_bag gym_bag
   drawstring_bag kinchaku suitcase luggage briefcase trunk basket picnic_basket
   wallet coin_purse keychain key_chain phone_strap bag_charm plush_charm
   luggage_tag quiver scabbard sheath waist_cape butt_cape tassel_belt
   chain_belt studded_belt double_belt multiple_belts loose_belt unfastened_belt`,
)

// --- 5. Upper Body, Lower Body & Fantasy/Species ---
registerSuffixes(
  'upper_body:neck_shoulders',
  `neck throat nape collarbone collarbones clavicle shoulder shoulders
   bare_shoulders shoulder_blades armpit armpits underarm armpit_crease
   neck_tattoo hickey bite_mark gill gills`,
)
registerSuffixes(
  'upper_body:chest_breasts',
  `breast breasts chest bust cleavage sideboob underboob backboob nipple nipples
   areola areolae pectorals pecs flat_chest bosom boob boobs tit tits
   breast_cutout cleavage_cutout breast_pocket chest_jewel chest_strap
   chest_belt chest_tattoo ribcage ribs sternum heart_cutout keyhole_cutout
   boob_window`,
)
registerSuffixes(
  'upper_body:arms_hands',
  `arm arms forearm forearms elbow elbows wrist wrists hand hands palm palms
   fist fists knuckle knuckles finger fingers thumb thumbs fingernail
   fingernails nail nails nail_polish manicure claws claw talons paw paws
   mechanical_arms prosthetic_arm prosthetic_hand arm_tattoo hand_tattoo
   arm_wrap bandaged_arm bandaged_hand veiny_arms biceps triceps`,
)
registerSuffixes(
  'upper_body:back_physique',
  `back bare_back spine torso body physique figure muscle muscles muscular abs
   abdominal obliques petite slender skinny slim tall short curvy voluptuous
   plump chubby fat bbw athletic toned lean lanky wide_shoulders narrow_waist
   hourglass_figure veins sweaty_skin wet_skin shiny_skin oiled goosebumps
   bruise bruises wound wounds injury injured cut cuts bleeding blood bandages
   bandaged stitches sutures body_paint body_writing body_markings
   glowing_markings mechanical_body transparent_body slime_body skeleton bones
   guts organs joints naked nude topless topless_female topless_male
   fully_clothed clothed wet`,
)
registerSuffixes(
  'lower_body:waist_midriff',
  `waist midriff stomach belly abdomen navel belly_button belly_piercing
   navel_cutout hip_bones iliac_crest love_handles pregnant pregnancy
   inflated_belly stomach_bulge waist_tattoo womb_tattoo crotch_tattoo
   lower_back_tattoo`,
)
registerSuffixes(
  'lower_body:hips_thighs',
  `hip hips pelvis pelvic_curtain ass butt buttocks butt_crack glutes crotch
   groin thigh thighs thick_thighs thigh_gap zettai_ryouiki thigh_holster
   thigh_pouch thigh_ribbon thigh_strap thigh_ring thigh_belt thigh_tattoo
   skindentation hip_vent hip_cutout thigh_cutout bottomless`,
)
registerSuffixes(
  'lower_body:legs_feet',
  `leg legs knee knees shin shins calf calves ankle ankles foot feet sole soles
   toe toes toenail toenails pedicure barefoot arch instep prosthetic_leg
   mechanical_legs digitigrade hooves hoof bandaged_leg leg_tattoo leg_belt
   ankle_ribbon anklet leg_band knee_pads kneepads kneepits`,
)
registerSuffixes(
  'fantasy_species:wings_tails_horns',
  `wing wings angel_wings demon_wings bat_wings bird_wings dragon_wings
   fairy_wings butterfly_wings insect_wings feathered_wings mechanical_wings
   energy_wings mini_wings head_wings low_wings asymmetrical_wings single_wing
   tail tails cat_tail fox_tail wolf_tail dog_tail rabbit_tail bunny_tail
   dragon_tail demon_tail devil_tail horse_tail cow_tail mouse_tail rat_tail
   lion_tail tiger_tail monkey_tail squirrel_tail raccoon_tail shark_tail
   fish_tail mermaid_tail snake_tail scorpion_tail multiple_tails nine_tails
   fluffy_tail prehensile_tail horn horns demon_horns oni_horns dragon_horns
   cow_horns goat_horns sheep_horns ram_horns antlers unicorn_horn broken_horn
   halo angel_halo broken_halo mechanical_halo tentacle tentacles fin fins
   antennae antenna feathers scales fur fluff fluffy mane webbed_hands spikes`,
)
registerSuffixes(
  'fantasy_species:species_roles',
  `girl boy woman man female male lady gentleman child kid baby toddler adult
   elderly old_man old_woman milf ojou-sama gyaru kogal delinquent tomboy femboy
   trap otokonoko otoko_no_ko bishounen ikemen loli shota androgynous furry
   anthro kemono monster_girl monster_boy monster elf dark_elf high_elf fairy
   pixie angel fallen_angel demon devil oni succubus incubus vampire zombie
   ghost spirit youkai yokai kitsune nekomimi catgirl foxgirl wolfgirl doggirl
   bunnygirl horsegirl cowgirl dragon_girl slime_girl spider_girl lamia centaur
   mermaid harpy arachne dullahan alraune orc goblin dwarf giant giantess alien
   extraterrestrial cyborg android robot mecha mecha_musume gynoid automaton
   homunculus clone maid butler waitress waiter nurse doctor teacher student
   idol singer dancer knight paladin samurai ninja kunoichi shinobi pirate
   viking cowboy soldier officer commander general captain admiral pilot
   astronaut scientist detective police firefighter chef baker bartender barista
   librarian witch wizard mage sorcerer sorceress necromancer priest priestess
   cleric nun monk miko shrine_maiden magical_girl superhero villain assassin
   thief rogue archer ranger bard alchemist king queen prince princess emperor
   empress noble aristocrat bride groom cheerleader athlete swimmer boxer
   martial_artist gladiator hunter mercenary adventurer explorer traveler
   merchant farmer fisherman gardener mechanic engineer hacker gamer streamer
   vtuber cosplayer model actress actor artist painter musician conductor
   magician clown jester acrobat performer geisha oiran valkyrie goddess god
   deity saint prophet oracle siblings sisters brothers twins brother_and_sister
   age_difference height_difference genderswap aged_down aged_up personification
   mini_person minigirl mother_and_daughter interracial interspecies`,
)

// --- 6. Props, Objects & Creatures ---
registerSuffixes(
  'props:melee_magic',
  `sword swords katana odachi wakizashi tanto tachi broadsword longsword
   greatsword claymore rapier saber sabre scimitar cutlass falchion khopesh
   gladius blade blades dual_blades energy_sword lightsaber beam_saber knife
   knives dagger daggers kunai shuriken throwing_knife box_cutter scalpel
   cleaver machete bayonet spear spears lance lances halberd glaive naginata
   pike trident javelin harpoon polearm axe axes battle_axe hatchet tomahawk
   scythe sickle kama kusarigama hammer warhammer mallet mace flail morningstar
   club bat baseball_bat kanabo tonfa nunchaku bo_staff staff staves
   quarterstaff scepter sceptre rod wand magic_wand magic_staff crozier crosier
   longbow shortbow recurve_bow compound_bow crossbow arrow arrows bolt whip
   chain_whip shield shields buckler kite_shield tower_shield aegis weapon
   weapons melee_weapon grimoire spellbook tome magic_circle rune runes orb
   crystal_ball potion vial flask elixir chalice goblet grail relic artifact
   totem tarot_card ofuda gohei kagura_suzu incense cauldron broom witch_broom
   flying_broom bomb grenade dynamite explosive mine sheathed`,
)
registerSuffixes(
  'props:guns_tech_vehicles',
  `gun guns firearm pistol handgun revolver rifle assault_rifle sniper_rifle
   shotgun submachine_gun machine_gun minigun gatling_gun flamethrower
   rocket_launcher bazooka grenade_launcher mortar cannon artillery turret
   laser_gun raygun blaster plasma_gun railgun musket flintlock blunderbuss
   bullet bullets ammo ammunition shell_casing scope silencer suppressor trigger
   car cars automobile sedan sports_car race_car convertible suv van truck
   pickup_truck bus taxi police_car ambulance fire_truck limousine jeep tank
   armored_vehicle motorcycle motorbike scooter vespa moped bicycle bike
   tricycle unicycle skateboard rollerblades kick_scooter segway train
   locomotive subway tram trolley streetcar carriage chariot wagon cart sled
   sleigh boat ship sailboat yacht ferry cruise_ship battleship warship
   aircraft_carrier submarine canoe kayak rowboat raft gondola jet_ski surfboard
   airplane aeroplane plane jet fighter_jet bomber helicopter chopper airship
   blimp zeppelin hot_air_balloon glider rocket spaceship spacecraft starship
   ufo shuttle mech walker drone satellite phone smartphone cellphone flip_phone
   telephone payphone tablet ipad laptop computer pc desktop monitor screen
   keyboard gamepad controller joystick console handheld_console tv television
   radio boombox walkman mp3_player speaker speakers camera dslr polaroid
   camcorder video_camera binoculars telescope microscope projector hologram
   radar sonar compass gps calculator printer scanner typewriter sewing_machine
   washing_machine refrigerator fridge microwave oven stove toaster blender
   vacuum_cleaner air_conditioner heater vending_machine arcade_machine
   slot_machine atm cash_register engine motor gear gears cog cogs wire wires
   cable cables pipe pipes tube tubes battery solar_panel circuit microchip usb
   floppy_disk cd dvd cassette vinyl_record flashlight torch lighter match
   matches tool tools wrench spanner screwdriver pliers saw chainsaw drill
   shovel spade pickaxe hoe rake pitchfork crowbar scissors shears needle
   syringe stethoscope thermometer first_aid_kit wheelchair crutch crutches
   iv_drip science_fiction motor_vehicle machinery electricity`,
)
registerSuffixes(
  'props:music_books',
  `guitar electric_guitar acoustic_guitar bass_guitar ukulele banjo mandolin lute
   biwa shamisen koto guzheng erhu violin viola cello double_bass harp lyre
   piano grand_piano synthesizer keytar accordion organ flute recorder piccolo
   clarinet oboe bassoon saxophone trumpet trombone french_horn tuba bugle
   harmonica ocarina pan_flute bagpipes drum drums drum_set snare_drum taiko
   tambourine cymbals xylophone marimba glockenspiel castanets maracas
   microphone mic stand_mic headset_mic music_stand sheet_music metronome baton
   tuning_fork guitar_pick guitar_case instrument musical_instrument book books
   open_book closed_book notebook sketchbook diary journal textbook dictionary
   encyclopedia manga_book comic_book magazine newspaper pamphlet brochure flyer
   leaflet poster scroll parchment map treasure_map letter envelope postcard
   card cards playing_card playing_cards trading_card poker_chips dice chess
   chess_piece shogi mahjong board_game jigsaw_puzzle paper paper_airplane
   origami paper_crane pen fountain_pen ballpoint_pen pencil colored_pencil
   mechanical_pencil crayon marker highlighter chalk brush paintbrush
   calligraphy_brush palette easel canvas ink inkwell eraser ruler protractor
   stapler paperclip tape glue clipboard folder binder blackboard chalkboard
   whiteboard bulletin_board umbrella parasol wagasa oil-paper_umbrella
   folding_fan uchiwa hand_fan paper_fan fan flag banner pennant trophy diploma
   certificate ticket money cash banknote coin coins gold_coin credit_card
   passport stamp music`,
)
registerSuffixes(
  'props:food_drink',
  `food meal dish snack breakfast lunch dinner feast picnic bento lunchbox rice
   rice_ball onigiri sushi sashimi ramen noodles udon soba pasta spaghetti curry
   stew soup miso_soup salad sandwich burger hamburger hot_dog pizza taco
   burrito steak meat beef pork chicken fried_chicken karaage bacon sausage ham
   shrimp tempura takoyaki okonomiyaki gyoza dumpling dim_sum baozi bread toast
   baguette croissant bagel muffin pancake pancakes waffle waffles crepe
   french_fries potato_chips popcorn pretzel egg fried_egg omelette cheese
   butter honey jam sauce ketchup mayonnaise soy_sauce salt pepper spice cake
   shortcake cheesecake chocolate_cake birthday_cake wedding_cake cupcake pie
   tart pastry donut doughnut cookie cookies biscuit cracker macaron eclair
   profiterole parfait pudding flan jelly gelatin mousse tiramisu ice_cream
   ice_cream_cone popsicle shaved_ice kakigori sorbet gelato candy lollipop
   candy_cane gummy marshmallow cotton_candy chocolate chocolate_bar pocky dango
   mochi taiyaki dorayaki manjuu yokan daifuku wagashi dessert sweets fruit
   apple banana lemon lime grapefruit strawberry cherry cherries grape grapes
   peach pear plum apricot mango pineapple watermelon melon kiwi blueberry
   raspberry blackberry pomegranate fig coconut avocado tomato potato carrot
   onion garlic corn broccoli cabbage lettuce spinach cucumber eggplant chili
   pumpkin squash radish daikon turnip bean pea nut almond walnut chestnut
   peanut vegetable vegetables drink beverage tea green_tea black_tea matcha
   bubble_tea boba coffee espresso latte cappuccino cocoa hot_chocolate milk
   milkshake smoothie juice orange_juice apple_juice lemonade soda cola ramune
   energy_drink alcohol wine red_wine white_wine champagne beer sake whiskey
   vodka rum gin tequila cocktail martini margarita liquor cup teacup mug
   coffee_mug glass wine_glass beer_mug tumbler bottle water_bottle wine_bottle
   beer_bottle soda_bottle milk_bottle thermos can soda_can beer_can juice_box
   carton milk_carton teapot kettle coffee_pot pitcher jug carafe plate saucer
   bowl rice_bowl soup_bowl ramen_bowl platter tray serving_tray fork spoon
   chopsticks straw drinking_straw napkin tablecloth pot pan frying_pan wok
   cutting_board ladle spatula whisk rolling_pin grill barbecue cigarette cigar
   vape e-cigarette kiseru hookah`,
)
registerSuffixes(
  'props:flora',
  `flower flowers blossom blossoms petal petals bouquet flower_bouquet rose
   roses red_rose white_rose blue_rose black_rose sunflower sunflowers lily
   lilies spider_lily higanbana lotus water_lily cherry_blossom sakura
   plum_blossom peach_blossom hibiscus tulip tulips daisy daisies dandelion
   dandelions hydrangea wisteria camellia chrysanthemum carnation peony orchid
   lavender poppy marigold daffodil morning_glory cosmos anemone pansy
   forget-me-not gerbera magnolia azalea rhododendron jasmine lilac clover
   four-leaf_clover plant plants potted_plant houseplant bonsai herb fern moss
   lichen ivy vine vines brier thorn thorns bramble bush bushes shrub hedge
   grass tall_grass reed reeds bamboo bamboo_shoot cactus succulent aloe
   palm_tree pine_tree oak_tree willow weeping_willow maple autumn_leaf leaf
   leaves maple_leaf ginkgo_leaf clover_leaf branch branches twig twigs log
   stump root roots bark seed seeds acorn pinecone berry berries holly mistletoe
   garland wheat barley rice_plant seaweed kelp coral mushroom mushrooms
   toadstool fungus fungi`,
)
registerSuffixes(
  'props:creatures',
  `animal animals pet pets creature creatures wildlife cat cats kitten kitty
   black_cat white_cat calico_cat tabby_cat dog dogs puppy hound shiba_inu corgi
   husky poodle wolf wolves fox foxes rabbit rabbits bunny bunnies hare mouse
   mice rat rats hamster guinea_pig squirrel chipmunk ferret weasel otter badger
   raccoon tanuki red_panda panda bear bears polar_bear grizzly_bear koala
   kangaroo deer fawn stag reindeer moose elk antelope gazelle horse horses pony
   foal unicorn pegasus zebra donkey mule cow cows bull ox calf sheep lamb ram
   goat pig pigs piglet boar wild_boar lion lioness tiger tigress leopard
   cheetah jaguar panther cougar lynx elephant rhino rhinoceros hippo
   hippopotamus giraffe camel llama alpaca monkey ape gorilla chimpanzee
   orangutan lemur sloth bat bats hedgehog porcupine beaver platypus seal
   sea_lion walrus dolphin whale orca killer_whale shark sharks fish goldfish
   koi clownfish tropical_fish eel ray manta_ray stingray jellyfish octopus
   squid cuttlefish nautilus crab lobster crayfish starfish sea_urchin seahorse
   clam oyster scallop mussel snail slug turtle tortoise sea_turtle frog frogs
   toad tadpole salamander newt axolotl lizard gecko chameleon iguana snake
   snakes serpent viper cobra python crocodile alligator dinosaur t-rex raptor
   bird birds chick chicken rooster hen duck duckling goose swan pigeon dove
   sparrow robin crow raven magpie jay swallow finch canary parrot parakeet
   cockatoo macaw owl owls eagle hawk falcon vulture condor heron crane stork
   flamingo pelican seagull albatross penguin penguins ostrich emu peacock
   pheasant quail hummingbird kingfisher woodpecker insect insects bug bugs
   butterfly butterflies moth moths bee bees bumblebee wasp hornet ant ants
   beetle ladybug stag_beetle firefly dragonfly damselfly grasshopper cricket
   locust mantis praying_mantis cicada fly mosquito cockroach caterpillar larva
   cocoon spider spiders tarantula scorpion centipede millipede worm earthworm
   dragon dragons wyvern phoenix griffin gryphon chimera hydra cerberus kraken
   leviathan basilisk cockatrice manticore sphinx gargoyle golem slime slimes
   mimic imp familiar plush plushie stuffed_toy stuffed_animal stuffed_bear
   teddy_bear stuffed_bunny stuffed_cat stuffed_dog doll dolls action_figure
   figurine nendoroid mannequin teru_teru_bouzu daruma maneki-neko pokemon
   digimon pikachu eevee`,
)
registerSuffixes(
  'props:furniture_daily',
  `bed beds bunk_bed canopy_bed futon mattress pillow pillows body_pillow
   dakimakura cushion cushions blanket blankets quilt duvet bed_sheet bed_sheets
   sheet sheets chair chairs armchair recliner office_chair desk_chair
   folding_chair rocking_chair high_chair stool bar_stool bench park_bench sofa
   couch loveseat bean_bag throne table tables desk school_desk coffee_table
   dining_table picnic_table kotatsu counter bar_counter shelf shelves bookshelf
   bookcase cabinet cupboard closet wardrobe dresser drawer drawers nightstand
   locker treasure_chest box boxes cardboard_box gift_box present crate barrel
   bucket pail tub basin sink faucet toilet urinal bathtub shower_head mirror
   hand_mirror full-length_mirror clock wall_clock alarm_clock grandfather_clock
   hourglass sundial calendar lamp lamps table_lamp desk_lamp floor_lamp
   street_lamp lamppost lantern paper_lantern chandelier candle candles
   candlestick candelabra incense_burner light_bulb neon_sign fireplace hearth
   campfire bonfire key keys keyhole lock padlock rope ropes string cord thread
   yarn spool wind_chime furin dreamcatcher picture_frame statue sculpture vase
   flower_pot planter urn jar mason_jar tin canister perfume_bottle soap sponge
   toothbrush toothpaste hairbrush hair_dryer comb razor shaver makeup_brush
   towel_rack hanger clothes_hanger laundry_basket iron ironing_board mop
   dustpan trash_can garbage_can wastebasket dumpster ashtray umbrella_stand
   doormat rug carpet mat tatami_mat curtain curtains blinds drapes shoji fusuma
   folding_screen byobu noren door doors gate gates window_frame pillar column
   pedestal altar podium lectern stage tent sleeping_bag hammock swing slide
   seesaw sandbox merry-go-round ferris_wheel roller_coaster fountain well
   mailbox postbox phone_booth traffic_light road_sign street_sign sign signpost
   billboard shopping_cart stroller pram cradle crib cage birdcage aquarium
   fishbowl terrarium snow_globe music_box kaleidoscope pinwheel kite balloon
   balloons ball soccer_ball basketball volleyball tennis_ball baseball football
   bowling_ball billiard_ball beach_ball ping_pong_ball shuttlecock racket
   tennis_racket golf_club hockey_stick ski skis snowboard fishing_rod net
   butterfly_net anchor buoy lifebuoy innertube life_preserver oar paddle globe
   world_globe coffin casket gravestone tombstone christmas_tree ornament bauble
   fireworks sparkler confetti streamer gift toy toys blocks building_blocks
   lego yo-yo marbles water_gun nerf_gun bubble_wand pogo_stick jump_rope
   hula_hoop frisbee boomerang dart dartboard target archery_target sand rock
   rocks stone stones tiles brick bricks`,
)

// --- 7. Symbols, Themes, Patterns, Comic & Memes ---
registerSuffixes(
  'symbols_meta:symbols_patterns',
  `heart hearts broken_heart star stars pentagram hexagram crescent cross
   crucifix ankh triskelion swirl spiral infinity musical_note eighth_note
   treble_clef symbol symbols emblem crest insignia sigil coat_of_arms heraldry
   logo brand_logo trademark barcode qr_code national_flag pride_flag
   checkered_flag jolly_roger skull paw_print footprint handprint lip_print
   kiss_mark fingerprint reticle crosshair yin_yang magatama mitsudomoe tomoe
   manji fleur-de-lis tarot zodiac astrology alchemical_symbol geometric circle
   triangle square hexagon octagon oval polygon grid checkers checkerboard
   chevron zigzag seigaiha asanoha ichimatsu kikko arabesque damask
   leopard_print zebra_print tiger_print cow_print giraffe_print snake_print
   color_wheel number numbers roman_numeral alphabet kanji hiragana katakana
   hangul cyrillic punctuation question_mark exclamation_mark ellipsis
   sparkle_symbol twinkle glint lightning_bolt snowflake raindrop biohazard
   radioactive recycle wifi bluetooth theme blue_theme red_theme pink_theme
   green_theme purple_theme yellow_theme black_theme white_theme christmas
   halloween valentine easter new_year happy_birthday birthday spot_color`,
)
registerSuffixes(
  'symbols_meta:comic_memes',
  `meme parody reference homage crossover tribute gag joke pun satire irony
   sarcasm shitpost reaction_image emoji emoticon kaomoji speech_bubble
   thought_bubble shout_bubble whisper_bubble spoken_heart spoken_question_mark
   spoken_exclamation_mark spoken_ellipsis spoken_musical_note spoken_sweatdrop
   spoken_anger_vein spoken_blush spoken_sparkles spoken_lightning spoken_skull
   spoken_zzz sound_effects sfx onomatopoeia motion_lines speed_lines
   action_lines impact_frames emphasis_lines focus_lines screentone halftone
   panel panels comic_panel 4koma yonkoma strip manga_page comic_page doujinshi
   cover book_cover magazine_cover cd_cover dvd_cover album_cover game_cover
   card_border frame picture_border border inset cut-in eyecatch title_card
   title_screen end_card credits subtitle subtitles caption captions dialogue
   monologue narration text_box ui hud health_bar status_screen menu inventory
   loading_screen error_message blue_screen chat_log social_media twitter
   instagram youtube twitch video_player screenshot fake_screenshot photo_frame
   polaroid_frame film_strip stamp_border wallpaper desktop_wallpaper
   phone_wallpaper icon avatar profile_picture header thumbnail sticker
   line_sticker emote chibi_inset super_deformed silhouette shadow_puppet
   paper_cutout collage montage grid_layout comparison before_and_after
   age_progression evolution chart diagram graph infographic timeline
   family_tree alignment_chart tier_list bingo template blank_template
   draw_the_squad outfit_grid expression_sheet pose_sheet turnaround
   character_sheet model_sheet design_sheet concept_sheet color_palette
   palette_challenge redraw screenshot_redraw style_challenge six_fanarts
   art_summary wip work_in_progress step-by-step tutorial white_outline outline
   zoom_layer copyright_name one-hour_drawing_challenge flying_sweatdrops
   notice_lines squiggle puff_of_air oekaki partially_colored company_name
   animification upside-down`,
)

// --- Interior single-token O(1) fallback map (ordered from specific to broad) ---
registerTokens('head:hair_ornament', 'hairpin hairclip hairband kanzashi scrunchie')
registerTokens('head:hair_style', 'hairstyle bangs ponytail twintails braid braids ahoge sidelocks hime_cut ringlets')
registerTokens('head:hair_color_len', 'hair hairs bald')
registerTokens('head:eyebrows_lashes', 'eyebrow eyebrows eyelash eyelashes')
registerTokens('head:eyes', 'eye eyes pupil pupils iris sclera heterochromia tareme tsurime')
registerTokens('head:mouth_teeth', 'mouth lips lipstick teeth tooth fang fangs tongue')
registerTokens('head:nose_ears', 'nose nostril ear ears snout muzzle beak')
registerTokens('head:face_skin', 'face cheek cheeks forehead freckles mole scar scars tattoo makeup skin tan tanlines beard mustache bandaid')
registerTokens('clothing:footwear', 'shoe shoes boot boots heel heels sandal sandals sneaker sneakers loafer slipper footwear geta zori')
registerTokens('clothing:legwear', 'thighhighs stockings pantyhose tights socks kneehighs legwear garter fishnet fishnets')
registerTokens('clothing:swim_underwear', 'bikini swimsuit leotard bodysuit lingerie underwear bra panties thong corset bustier pajamas babydoll negligee bunnysuit sarashi fundoshi')
registerTokens('clothing:traditional', 'kimono yukata hakama haori obi hanfu cheongsam qipao hanbok')
registerTokens('clothing:armor_tactical', 'armor armour breastplate pauldron gauntlet tactical camouflage spacesuit exoskeleton')
registerTokens('clothing:uniforms', 'uniform serafuku gakuran school academy blazer maid nurse military police suit apron tuxedo')
registerTokens('clothing:dresses', 'dress gown sundress lolita robe jumpsuit romper overalls tutu')
registerTokens('clothing:skirts', 'skirt miniskirt petticoat crinoline')
registerTokens('clothing:pants_shorts', 'pants trousers jeans shorts hotpants leggings')
registerTokens('clothing:outerwear', 'jacket coat hoodie cardigan cape cloak poncho shawl parka windbreaker')
registerTokens('clothing:tops', 'shirt blouse t-shirt sweater vest camisole turtleneck top')
registerTokens('clothing:cloth_details', 'clothes clothing outfit costume sleeve sleeves collar frill frills frilled lace pleated striped plaid checkered print denim leather latex see-through torn cutout unbuttoned unzipped zipper button pocket hood trim')
registerTokens('accessories:headwear', 'hat cap beret crown tiara veil helmet headband headdress headgear headphones earmuffs bonnet')
registerTokens('accessories:eyewear_masks', 'glasses eyewear sunglasses goggles monocle eyepatch blindfold mask visor')
registerTokens('accessories:jewelry', 'necklace pendant choker earring earrings bracelet ring brooch piercing jewelry jewel gem pearl medal badge bell leash chain')
registerTokens('accessories:gloves_wrists', 'glove gloves mitten mittens armband wristband watch handcuffs')
registerTokens('accessories:neckwear_ribbons', 'scarf necktie bowtie ribbon bow neckerchief cravat ascot sash')
registerTokens('accessories:belts_bags', 'belt suspenders buckle bag backpack purse pouch suitcase basket holster scabbard keychain')
registerTokens('upper_body:chest_breasts', 'breast breasts chest cleavage sideboob underboob nipple nipples areola boob boobs pectorals')
registerTokens('upper_body:neck_shoulders', 'neck throat collarbone shoulder shoulders armpit armpits')
registerTokens('upper_body:arms_hands', 'arm arms elbow wrist hand hands finger fingers fingernail fingernails nails claws paw')
registerTokens('lower_body:waist_midriff', 'waist midriff stomach belly navel pregnant')
registerTokens('lower_body:hips_thighs', 'hip hips pelvic ass butt buttocks thigh thighs crotch groin')
registerTokens('lower_body:legs_feet', 'leg legs knee knees ankle foot feet sole soles toe toes toenail barefoot')
registerTokens('fantasy_species:wings_tails_horns', 'wing wings tail tails horn horns halo antlers tentacle tentacles feathers')
registerTokens('props:melee_magic', 'sword katana blade knife dagger spear lance axe scythe hammer staff wand shield weapon arrow crossbow whip potion grimoire broom')
registerTokens('props:guns_tech_vehicles', 'gun pistol rifle shotgun cannon bullet car truck bus tank motorcycle bicycle train boat ship airplane helicopter rocket spaceship phone smartphone computer laptop camera monitor screen tv arcade machine robot mecha drone gear syringe')
registerTokens('props:music_books', 'guitar violin piano flute trumpet drum microphone instrument book notebook scroll letter card cards dice chess paper pen pencil brush umbrella parasol fan flag money coin')
registerTokens('props:food_drink', 'food cake bread rice sushi ramen noodles pizza burger meat egg cheese candy chocolate cookie donut fruit apple strawberry cherry tea coffee milk juice wine beer alcohol cup mug glass bottle plate bowl fork spoon chopsticks cigarette')
registerTokens('props:flora', 'flower flowers rose lily lotus sakura sunflower tulip petal bouquet leaf leaves plant vine tree bamboo cactus clover mushroom')
registerTokens('props:creatures', 'animal cat kitten dog puppy wolf fox rabbit bunny mouse bear deer horse cow sheep pig lion tiger bird crow owl penguin duck fish shark dolphin whale octopus crab turtle frog snake butterfly bee spider dragon plush stuffed doll pokemon')
registerTokens('props:furniture_daily', 'bed pillow blanket sheet chair sofa couch bench table desk shelf cabinet box mirror clock lamp lantern candle key lock rope vase towel curtain door cage balloon ball toy coffin gravestone')
registerTokens('symbols_meta:symbols_patterns', 'heart star cross crescent symbol emblem crest logo skull zodiac tarot barcode number kanji theme')
registerTokens('symbols_meta:comic_memes', 'meme parody bubble comic manga cover border frame panel text subtitle caption screenshot sticker outline')
registerTokens('fantasy_species:species_roles', 'girl boy female male furry anthro monster elf angel demon vampire zombie ghost witch knight samurai ninja pirate princess prince bride idol cyborg android siblings sisters twins genderswap')
registerTokens('upper_body:back_physique', 'back body muscle muscular abs petite slender curvy plump chubby blood bleeding wound injury bandage bandages nude naked topless')

// Direct qualifier -> subpath map
const QUALIFIER_TO_PATH = new Map<string, string>([
  ['meme', 'symbols_meta:comic_memes'],
  ['phrase', 'symbols_meta:comic_memes'],
  ['weapon', 'props:melee_magic'],
  ['sword', 'props:melee_magic'],
  ['flower', 'props:flora'],
  ['plant', 'props:flora'],
  ['food', 'props:food_drink'],
  ['drink', 'props:food_drink'],
  ['fruit', 'props:food_drink'],
  ['vegetable', 'props:food_drink'],
  ['symbol', 'symbols_meta:symbols_patterns'],
  ['emblem', 'symbols_meta:symbols_patterns'],
  ['tarot', 'symbols_meta:symbols_patterns'],
  ['constellation', 'symbols_meta:symbols_patterns'],
  ['animal', 'props:creatures'],
  ['bird', 'props:creatures'],
  ['fish', 'props:creatures'],
  ['insect', 'props:creatures'],
  ['pokemon', 'props:creatures'],
  ['instrument', 'props:music_books'],
  ['vehicle', 'props:guns_tech_vehicles'],
  ['object', 'props:furniture_daily'],
  ['clothes', 'clothing:cloth_details'],
  ['costume', 'clothing:cloth_details'],
  ['outfit', 'clothing:cloth_details'],
  ['cum', 'adult_intimate:all'],
])

const SERIES_QUALIFIER_HINT =
  /idolmaster|fate|love_live|project_sekai|e\.g\.o|genshin|splatoon|project_moon|blue_archive|touhou|umamusume|arknights|nikke|honkai|vocaloid|kancolle|azur_lane|granblue|fire_emblem|final_fantasy|pokemon|zelda|mario|sonic|naruto|bleach|one_piece|dragon_ball|jojo|persona|shin_megami|nier|guilty_gear|street_fighter|tekken|overwatch|league_of_legends|valorant|minecraft|undertale|hololive|nijisanji|vtuber|kantai|girls'_frontline|punishing|wuthering|zenless|star_rail|series|game|anime|manga|uniform|costume|outfit|cosplay|school|academy|high|university|company|brand/i

// Compact Chinese fallback (ONLY invoked for tags not matched by English hash maps)
const ZH_FALLBACK_RULES: readonly [string, RegExp][] = [
  ['adult_intimate:all', /(阴茎|阴部|阴道|阴蒂|肛门|肛交|精液|射精|颜射|中出|潮吹|性交|做爱|口交|乳交|足交|手交|自慰|高潮|阿黑颜|后入|骑乘|女上位|群交|捆绑|束缚|虐恋|调教|情趣玩具|振动棒|假阳具|避孕套|安全套|产奶|母乳|揉胸|走光|露底|扶她|色情|工口|成人向|性爱|强奸|异物插入)/],
  ['head:hair_ornament', /(发卡|发夹|发带|发箍|发簪|发花|发饰|发圈|头花)/],
  ['head:hair_style', /(发型|刘海|马尾|双马尾|辫子|麻花辫|丸子头|姬发|呆毛|鬓角|卷发|直发|盘发|发髻|波波头)/],
  ['head:hair_color_len', /(头发|长发|短发|中长发|黑发|白发|银发|金发|棕发|红发|蓝发|粉发|紫发|绿发|灰发|橙发|渐变发|挑染|多色发|湿发|秃头|光头|发色)/],
  ['head:eyebrows_lashes', /(眉|眉毛|睫毛)/],
  ['head:eyes', /(眼|瞳|虹膜|巩膜|异色瞳|垂眼|吊眼|三白眼|眼影|眼线|眼袋)/],
  ['head:mouth_teeth', /(嘴|唇|口红|牙|牙齿|虎牙|尖牙|舌|舌头|下巴|呼吸|舔)/],
  ['head:nose_ears', /(鼻|鼻子|耳|耳朵|尖耳|精灵耳|兽耳|猫耳|狐耳|犬耳|狗耳|兔耳|狼耳)/],
  ['head:face_skin', /(脸|面颊|脸颊|额头|雀斑|泪痣|痣|疤痕|伤疤|纹身|妆|腮红|皮肤|肤色|晒痕|胡子|胡须|创可贴|无脸)/],
  ['clothing:footwear', /(鞋|靴|高跟|凉鞋|拖鞋|木屐|鞋带)/],
  ['clothing:legwear', /(袜|丝袜|过膝袜|连裤袜|渔网袜|吊袜带|吊带袜|腿环|绑腿)/],
  ['clothing:swim_underwear', /(泳衣|泳装|比基尼|死库水|紧身衣|连体衣|兔女郎|内衣|情趣内衣|胸罩|文胸|内裤|丁字裤|胖次|睡衣|睡裙|浴袍|浴巾|束腰)/],
  ['clothing:traditional', /(和服|浴衣|振袖|羽织|袴|汉服|旗袍|唐装|韩服|传统服饰|民族服装|巫女服)/],
  ['clothing:armor_tactical', /(铠甲|盔甲|板甲|胸甲|肩甲|战甲|战术|防弹衣|宇航服|机甲服|战斗服|迷彩)/],
  ['clothing:uniforms', /(校服|制服|水手服|西装|西服|军装|军服|警服|女仆装|护士服|白大褂|运动服|体操服|演出服|围裙|职业装)/],
  ['clothing:dresses', /(连衣裙|礼服|晚礼服|婚纱|吊带裙|洛丽塔|哥特裙|公主裙|长袍|袍子|背带裙|连体裤)/],
  ['clothing:skirts', /(半身裙|短裙|迷你裙|百褶裙|格子裙|长裙|铅笔裙|包臀裙|裙撑|裙摆|裙子)/],
  ['clothing:pants_shorts', /(裤|长裤|短裤|热裤|牛仔裤|西裤|运动裤|打底裤|紧身裤|皮裤)/],
  ['clothing:outerwear', /(外套|夹克|大衣|风衣|皮衣|开衫|披风|斗篷|披肩|雨衣)/],
  ['clothing:tops', /(衬衫|衬衣|T恤|短袖|卫衣|连帽衫|毛衣|针织衫|高领|马甲|背心|吊带|露脐装|抹胸|上衣)/],
  ['clothing:cloth_details', /(荷叶边|蕾丝|花边|条纹|格子|格纹|波点|印花|刺绣|牛仔布|皮革|乳胶|丝绸|透视|湿透|破损|撕裂|敞开|镂空|开叉|衣领|领口|袖|纽扣|拉链|流苏|兜帽|换装|穿搭|正装|服装|衣物|服饰|织物)/],
  ['accessories:headwear', /(帽|头饰|头巾|头纱|头盔|王冠|皇冠|花环|耳机|耳麦|耳罩)/],
  ['accessories:eyewear_masks', /(眼镜|墨镜|护目镜|风镜|眼罩|面具|口罩|面罩)/],
  ['accessories:jewelry', /(首饰|珠宝|项链|吊坠|颈圈|项圈|耳环|耳钉|穿孔|戒指|手链|手镯|念珠|胸针|徽章|勋章|别针|护身符|御守|铃铛|宝石|钻石|珍珠|锁链|链条)/],
  ['accessories:gloves_wrists', /(手套|臂套|护腕|腕带|臂章|手表|怀表|手铐|镣铐)/],
  ['accessories:neckwear_ribbons', /(围巾|围脖|领带|领结|领巾|丝带|缎带|蝴蝶结|腰封)/],
  ['accessories:belts_bags', /(腰带|皮带|背带|肩带|扣环|包|背包|书包|手提包|钱包|行李箱|篮子|挂件|钥匙扣|剑鞘|枪套)/],
  ['upper_body:chest_breasts', /(胸|乳|乳沟|侧乳|下乳|平胸|巨乳|胸肌)/],
  ['upper_body:neck_shoulders', /(颈|脖子|锁骨|肩|肩膀|露肩|腋下)/],
  ['upper_body:arms_hands', /(手臂|胳膊|手肘|手腕|手掌|手指|拳头|指甲|美甲|爪子|机械臂)/],
  ['lower_body:waist_midriff', /(腰|细腰|露腰|腹|腹部|肚脐|怀孕)/],
  ['lower_body:hips_thighs', /(臀|屁股|胯|大腿|绝对领域|腿缝)/],
  ['lower_body:legs_feet', /(小腿|膝盖|脚踝|脚|足|脚掌|脚趾|赤脚|光脚)/],
  ['upper_body:back_physique', /(背|裸背|躯干|体型|身材|肌肉|腹肌|娇小|纤细|丰满|血迹|伤口|受伤|绷带|裸体|全裸|半裸)/],
  ['fantasy_species:wings_tails_horns', /(翅|翅膀|翼|羽翼|尾|尾巴|角|光环|触手|羽毛|鳞片|毛茸茸|尖钉)/],
  ['fantasy_species:species_roles', /(魔物娘|精灵|天使|恶魔|吸血鬼|僵尸|幽灵|妖怪|兽娘|福瑞|兽人|人鱼|机娘|机器人|人偶|女仆|护士|医生|老师|学生|偶像|骑士|武士|忍者|海盗|士兵|魔法少女|魔女|法师|修女|巫女|公主|王子|女王|新娘|伪娘|萝莉|辣妹|兄弟|姐妹|双胞胎|年龄差|身高差|性转|拟人|年幼化|成熟化)/],
  ['props:melee_magic', /(剑|刀|匕首|长枪|长矛|戟|斧|镰刀|锤|权杖|法杖|魔杖|弓|弩|箭|鞭|盾|武器|兵器|魔导书|魔法阵|药水|符咒|扫帚|炸弹)/],
  ['props:guns_tech_vehicles', /(枪|炮|火箭筒|子弹|汽车|卡车|坦克|摩托|自行车|滑板|火车|船|舰|潜艇|飞机|直升机|飞艇|火箭|飞船|机甲|无人机|手机|电话|电脑|显示器|键盘|手柄|电视|相机|望远镜|全息|机器|齿轮|电线|电池|手电筒|打火机|工具|剪刀|注射器|轮椅|科幻)/],
  ['props:music_books', /(吉他|贝斯|小提琴|钢琴|长笛|小号|鼓|麦克风|乐谱|乐器|书|笔记本|日记|杂志|报纸|地图|卷轴|信|扑克|卡牌|塔罗|骰子|棋|麻将|纸|笔|画笔|画架|黑板|伞|扇|旗|奖杯|钱|硬币|钞票|门票)/],
  ['props:food_drink', /(食物|美食|便当|米饭|饭团|寿司|拉面|面条|咖喱|汤|沙拉|三明治|汉堡|披萨|牛排|肉|炸鸡|饺子|包子|面包|吐司|鸡蛋|奶酪|蛋糕|甜甜圈|饼干|布丁|冰淇淋|糖|巧克力|甜点|水果|苹果|香蕉|柠檬|草莓|樱桃|葡萄|桃子|西瓜|蔬菜|蘑菇|茶|奶茶|咖啡|牛奶|果汁|汽水|酒|啤酒|红酒|杯|瓶|茶壶|盘子|碗|叉子|勺子|筷子|锅|香烟)/],
  ['props:flora', /(花|花朵|花瓣|花束|玫瑰|向日葵|百合|莲花|荷花|樱花|梅花|郁金香|雏菊|绣球花|紫藤|菊花|牡丹|兰花|薰衣草|三叶草|植物|盆栽|苔藓|藤蔓|草|竹|仙人掌|树|枫叶|树叶|叶子|树枝|蘑菇)/],
  ['props:creatures', /(动物|宠物|生物|猫|狗|狼|狐|兔|鼠|仓鼠|松鼠|熊猫|熊|鹿|马|独角兽|牛|羊|猪|狮|虎|象|猴|蝙蝠|海豚|鲸|鲨鱼|鱼|水母|章鱼|乌贼|螃蟹|乌龟|青蛙|蛇|恐龙|鸟|鸡|鸭|鹅|天鹅|鸽子|乌鸦|鹦鹉|猫头鹰|鹰|企鹅|孔雀|虫|蝴蝶|蜜蜂|蜘蛛|龙|凤凰|史莱姆|玩偶|毛绒|公仔|手办|宝可梦)/],
  ['props:furniture_daily', /(床|被子|枕头|抱枕|床单|毯子|椅|凳子|沙发|王座|桌|书桌|书架|柜子|箱子|盒子|木桶|水槽|马桶|浴缸|镜子|钟|时钟|日历|灯|灯笼|蜡烛|壁炉|钥匙|锁|绳|风铃|相框|雕像|花瓶|花盆|罐子|梳子|衣架|垃圾桶|地毯|榻榻米|窗帘|门|柱子|帐篷|秋千|摩天轮|喷泉|邮筒|路标|招牌|笼子|鱼缸|气球|球|游泳圈|鱼竿|船锚|地球仪|棺材|墓碑|圣诞树|烟花|玩具|沙子|岩石|瓷砖)/],
  ['symbols_meta:symbols_patterns', /(爱心|心形|星星|新月|十字|音符|符号|徽章|纹章|标志|骷髅|爪印|脚印|唇印|阴阳|塔罗|星座|几何|棋盘|彩虹|数字|文字|问号|感叹号|省略号|主题|圣诞|万圣节|生日)/],
  ['symbols_meta:comic_memes', /(梗|恶搞|致敬|联动|表情包|气泡|对话框|拟声词|效果线|速度线|集中线|网点|漫画|四格|封面|画框|边框|字幕|台词|界面|菜单|截图|相片|贴纸|立绘|剪影|拼贴|设定图|三视图|描边|图层|作品名|绘画挑战|汗滴)/],
]

function classifyAppearanceSubpath(tag: string, zh: string): string {
  const k = tag.toLowerCase()

  // 1. Explicit cosplay qualifier
  if (COSPLAY_QUALIFIER_REGEX.test(k)) {
    return 'clothing:cosplay_series'
  }

  let base = k
  let qualifier = ''
  const qIdx = k.indexOf('_(')
  if (qIdx !== -1) {
    base = k.replace(STRIP_QUALIFIER_REGEX, '')
    const m = k.match(EXTRACT_QUALIFIER_REGEX)
    if (m) qualifier = m[1]!
  }

  // 2. Direct qualifier hit
  if (qualifier) {
    const qHit = QUALIFIER_TO_PATH.get(qualifier)
    if (qHit) return qHit
  }

  // 3. O(1) exact head-noun suffix lookup (full -> 3-word -> 2-word -> 1-word suffix)
  const exactHit = SUFFIX_TO_PATH.get(base)
  if (exactHit) return exactHit

  const parts = base.split('_')
  const len = parts.length
  if (len >= 3) {
    const last3 = `${parts[len - 3]}_${parts[len - 2]}_${parts[len - 1]}`
    const h3 = SUFFIX_TO_PATH.get(last3)
    if (h3) return h3
  }
  if (len >= 2) {
    const last2 = `${parts[len - 2]}_${parts[len - 1]}`
    const h2 = SUFFIX_TO_PATH.get(last2)
    if (h2) return h2
  }
  const last1 = parts[len - 1]!
  const h1 = SUFFIX_TO_PATH.get(last1)
  if (h1) return h1

  // 4. O(k) interior token hash lookup (scan right-to-left so head modifiers take priority)
  for (let i = len - 1; i >= 0; i--) {
    const tok = parts[i]!
    const tHit = TOKEN_TO_PATH.get(tok)
    if (tHit) return tHit
  }

  // 5. Series/IP-qualified items -> cosplay_series
  if (qualifier && SERIES_QUALIFIER_HINT.test(qualifier)) {
    return 'clothing:cosplay_series'
  }

  // 6. Chinese translation semantic fallback (only runs on residual unmatched tags!)
  if (zh) {
    for (let i = 0; i < ZH_FALLBACK_RULES.length; i++) {
      const [dest, regex] = ZH_FALLBACK_RULES[i]!
      if (regex.test(zh)) return dest
    }
  }

  return 'other:all'
}

// =============================================================================
// Other Zones Multi-Level Classifiers
// =============================================================================

const ACT_GAZE_REGEX =
  /^looking_|_view$|eye_contact|averting_eyes|sideways_glance|glancing|staring|facing_viewer|facing_away|facing_another/
const ACT_EYE_MOUTH_FX_REGEX =
  /(^|_)(closed_eyes|half-closed_eyes|wide-eyed|one_eye_closed|winking|wink|open_mouth|closed_mouth|parted_lips|tongue_out|licking|biting_lip|wavy_mouth|dot_mouth|triangle_mouth|cat_mouth|chestnut_mouth|upper_teeth_only|clenched_teeth|mouth_hold|in_mouth|drooling|saliva|tears|tearing_up|crying|sweat|sweatdrop|sweating|blush|blushing|nosebleed|shaded_face|anger_vein|puffed_cheeks|v-shaped_eyebrows|furrowed_brow|raised_eyebrow|eyelid_pull|fang)$/
const ACT_EXPRESSION_REGEX =
  /(^|_)(smile|smiling|grin|smirk|frown|pout|expressionless|serious|angry|surprised|embarrassed|shy|happy|sad|nervous|determined|smug|laughing|scowl|glare|yawning|sleeping|sleepy|annoyed|bored|confused|fear|scared|panicking|shocked|disgusted|drunk|tired|ahegao|torogao|seductive|evil_smile|light_smile|blank_stare|flustered|tsundere|yandere|kuudere)$|^[:;=8xX><^]/
const ACT_HAND_GESTURE_REGEX =
  /(^|_)(hand|hands|finger|fingers|arm|arms|fist|fists|palm|peace_sign|v_sign|v|double_v|heart_hands|thumbs_up|middle_finger|salute|saluting|waving|pointing|beckoning|inviting|clenched_hand|open_hand|index_finger_raised|finger_to_mouth|finger_in_mouth|crossed_arms|clapping|praying|applause|shushing|ok_sign|gun_hand|claw_pose|cat_paw_pose|hair_tucking|adjusting_eyewear|adjusting_hair|covering_mouth|covering_eyes|covering_chest|covering_breasts|covering_crotch|hand_on_hip|hands_on_hips|hands_together|hands_clasped|arms_behind_back|arms_behind_head|arm_up|arms_up|hand_up|hands_up)$/
const ACT_HOLDING_CLOTHES_REGEX =
  /^(holding|carrying|eating|drinking|reading|writing|playing|drawing|riding|wielding|grabbing|touching|adjusting|pulling|pushing|lifting)_|(_lift|_pull|_grab|undressing|partially_undressed|clothes_lift|shirt_lift|skirt_lift|dress_lift|panty_pull|clothing_pull|holding|carrying|eating|drinking|reading|writing|singing|smoking)$/
const ACT_INTERACTION_REGEX =
  /(^|_)(hug|hugging|kiss|kissing|french_kiss|holding_hands|hand-holding|hand_holding|arm_hug|back-to-back|carrying_someone|princess_carry|piggyback|lap_pillow|headpat|patting|cuddling|snuggling|feeding|grooming|fighting|sparring|dancing_together|straddling|sitting_on_lap|leaning_on_person|interlocked_fingers|forehead-to-forehead|nose_kiss|cheek_kiss)$/

function classifyActionBucket(tag: string, zh: string): string {
  const k = tag.toLowerCase()
  if (ACT_GAZE_REGEX.test(k) || (zh && /(看向|直视|注视|回眸|对视|移开视线|面向)/.test(zh))) {
    return 'gaze'
  }
  if (ACT_EYE_MOUTH_FX_REGEX.test(k) || (zh && /(闭眼|眨眼|眯眼|张嘴|闭嘴|嘴唇|吐舌|咬唇|流泪|流汗|汗珠|脸红|潮红|口水|怒筋|面部阴影)/.test(zh))) {
    return 'eye_mouth_fx'
  }
  if (ACT_EXPRESSION_REGEX.test(k) || (zh && /(微笑|笑|哭|生气|愤怒|悲伤|害羞|惊讶|严肃|得意|嘟嘴|无表情|困|睡|表情|神态)/.test(zh))) {
    return 'expressions'
  }
  if (ACT_INTERACTION_REGEX.test(k) || (zh && /(拥抱|亲吻|接吻|牵手|十指相扣|公主抱|背靠背|膝枕|摸头|跨坐)/.test(zh))) {
    return 'interactions'
  }
  if (ACT_HOLDING_CLOTHES_REGEX.test(k) || (zh && /(手持|拿着|握着|捧着|抱着|掀|撩|脱衣|拉扯|吃|喝|读|写|抽烟|骑)/.test(zh))) {
    return 'holding_clothes'
  }
  if (ACT_HAND_GESTURE_REGEX.test(k) || (zh && /(举手|挥手|指着|比耶|握拳|叉腰|抱胸|手势|手指|手臂|单手|双手|遮住|托腮)/.test(zh))) {
    return 'hand_gestures'
  }
  return 'body_poses'
}

const SCENE_SIMPLE_BG_REGEX =
  /^(simple|white|black|grey|gray|gradient|transparent|colored|monochrome|plain|blue|pink|red|yellow|green|purple|orange|brown|aqua|beige|tan|two-tone|multicolored|striped|polka_dot|checkered|halftone|pattern|abstract|floral|starry|heart)_background$|^background$/
const SCENE_SKY_TIME_REGEX =
  /(^|_)(sky|cloud|clouds|sunset|sunrise|twilight|dusk|dawn|night|midnight|moon|moonlight|starry_sky|stars|star_\(sky\)|milky_way|constellation|sun|sunlight|day|daytime|morning|noon|afternoon|evening|golden_hour|blue_hour|eclipse|horizon|aurora|rainbow|planet|earth|galaxy|nebula|outer_space|space)$/
const SCENE_WEATHER_SEASON_REGEX =
  /(^|_)(overcast|rain|raining|heavy_rain|drizzle|snow|snowing|blizzard|fog|mist|haze|wind|windy|breeze|storm|thunderstorm|lightning|thunder|tornado|typhoon|sandstorm|hail|frost|icicle|winter|summer|autumn|fall|spring|snowfield|ice|frozen)$/
const SCENE_LIGHTING_CAM_REGEX =
  /(^|_)(lighting|light|backlight|backlighting|rim_light|rim_lighting|volumetric_lighting|god_rays|sunbeam|sunbeams|tyndall|chiaroscuro|shadow|shadows|lens_flare|bokeh|depth_of_field|blurry_background|blurry_foreground|blurry|chromatic_aberration|bloom|vignette|film_grain|motion_blur|reflection|diffraction|caustics|neon_lights|spotlights|dramatic_shadows|ray_tracing|dappled_sunlight|light_rays|crepuscular_rays|sunburst|glare|dim_lighting|warm_lighting|cool_lighting|candlelight|silhouette_lighting|cinematic_lighting|soft_lighting|harsh_lighting)$/
const SCENE_PARTICLES_FX_REGEX =
  /(^|_)(glowing|glow|sparkle|sparkles|sparkling|particles|floating_particles|light_particles|petals|cherry_blossoms|falling_petals|autumn_leaves|falling_leaves|fireflies|bubbles|soap_bubbles|smoke|steam|fire|flames|embers|sparks|magic|aura|energy|electricity|lightning_fx|water_drop|water_drops|splash|splashing|ripples|waves|foam|dust|confetti|feathers_falling|snowflakes|glowing_particles)$/
const SCENE_INDOORS_REGEX =
  /(^|_)(indoors|room|bedroom|bathroom|bathtub|shower|kitchen|living_room|dining_room|classroom|library|office|study|hallway|corridor|stairs|staircase|elevator|escalator|hotel|hotel_room|love_hotel|inn|onsen|hot_spring|sauna|locker_room|changing_room|gym|gymnasium|auditorium|theater|cinema|cafe|coffee_shop|restaurant|bar|pub|izakaya|shop|store|supermarket|mall|hospital|clinic|infirmary|laboratory|lab|workshop|studio|garage|basement|attic|cellar|dungeon|prison|cell|throne_room|ballroom|chapel|church_interior|train_interior|bus_interior|car_interior|cabin|cockpit|window|curtains|wooden_floor|tatami|carpet|tile_floor|ceiling|wall|brick_wall|doorway|balcony|porch|veranda)$/
const SCENE_URBAN_ARCH_REGEX =
  /(^|_)(city|cityscape|town|village|street|road|highway|alley|alleyway|sidewalk|crosswalk|intersection|bridge|overpass|rooftop|building|buildings|skyscraper|tower|clock_tower|lighthouse|windmill|castle|palace|fortress|citadel|ruins|ancient_ruins|temple|shrine|torii|pagoda|church|cathedral|mosque|monument|statue_scene|plaza|square|market|bazaar|station|train_station|railroad|railway|harbor|port|pier|dock|wharf|airport|stadium|amusement_park|theme_park|carnival|festival|matsuri|school|campus|courtyard|graveyard|cemetery|architecture|cyberpunk|steampunk_city|neon|sci-fi|futuristic|post-apocalyptic|factory|warehouse|construction_site|fence|railing|wall_outdoors)$/

function classifySceneBucket(tag: string, zh: string): string {
  const k = tag.toLowerCase()
  if (SCENE_SIMPLE_BG_REGEX.test(k) || (zh && /(纯色背景|白底|黑底|灰底|渐变背景|简单背景|透明背景)/.test(zh))) {
    return 'simple_bg'
  }
  if (SCENE_LIGHTING_CAM_REGEX.test(k) || (zh && /(光影|光线|逆光|轮廓光|体积光|丁达尔|阴影|景深|虚化|光斑|眩光|暗角|反光|柔光|暖光|冷光|烛光)/.test(zh))) {
    return 'lighting_camera'
  }
  if (SCENE_PARTICLES_FX_REGEX.test(k) || (zh && /(粒子|星光|花瓣|樱花|落叶|萤火虫|泡泡|烟雾|蒸汽|水汽|火焰|魔力|光环特效|火花|水花|水滴|涟漪|发光)/.test(zh))) {
    return 'particles_fx'
  }
  if (SCENE_WEATHER_SEASON_REGEX.test(k) || (zh && /(雨|雪|雾|风|雷电|风暴|暴雪|霜|冰|冬季|夏季|秋季|春季|四季)/.test(zh))) {
    return 'weather_season'
  }
  if (SCENE_SKY_TIME_REGEX.test(k) || (zh && /(天空|云|日落|日出|黄昏|黎明|白天|夜晚|午夜|星空|月亮|月光|太阳|阳光|银河|极光|彩虹|宇宙|太空)/.test(zh))) {
    return 'sky_time'
  }
  if (SCENE_INDOORS_REGEX.test(k) || (zh && /(室内|房间|卧室|浴室|浴缸|温泉|厨房|客厅|教室|图书馆|办公室|走廊|楼梯|酒店|咖啡馆|餐厅|商店|医院|实验室|车厢|窗|窗帘|榻榻米|地板|天花板)/.test(zh))) {
    return 'indoors_rooms'
  }
  if (SCENE_URBAN_ARCH_REGEX.test(k) || (zh && /(城市|都市|城镇|村庄|街道|小巷|公路|桥|天台|建筑|高楼|塔|城堡|宫殿|废墟|遗迹|神社|寺庙|鸟居|教堂|广场|车站|铁道|港口|码头|游乐园|祭典|校园|墓地|赛博朋克|霓虹)/.test(zh))) {
    return 'urban_arch'
  }
  return 'nature_outdoors'
}

const SUBJ_COUNT_REGEX =
  /^\d+\+?(girl|girls|boy|boys|other|others)$|^(solo|solo_focus|duo|trio|couple|group|group_shot|crowd|everyone|no_humans|multiple_girls|multiple_boys|multiple_others|multiple_persona|hetero|yuri|yaoi|bara|shounen-ai|shoujo-ai|threesome|foursome|male_focus|female_focus|other_focus)$/
const SUBJ_FRAMING_REGEX =
  /(^|_)(close-up|close_up|extreme_close-up|portrait|headshot|bust_shot|upper_body|lower_body|full_body|cowboy_shot|wide_shot|very_wide_shot|medium_shot|establishing_shot|out_of_frame|tachi-e|cropped_framing|focus)$/

function classifySubjectBucket(tag: string): string {
  const k = tag.toLowerCase()
  if (SUBJ_COUNT_REGEX.test(k)) return 'counts_combos'
  if (SUBJ_FRAMING_REGEX.test(k)) return 'framing'
  return 'angles'
}

const NEG_WATERMARK_REGEX =
  /(^|_)(watermark|signature|username|artist_name|web_address|twitter|pixiv|patreon|instagram|weibo|dated|copyright|text|logo|speech_bubble|comic|4koma|border|frame|error|jpeg_artifacts|compression_artifacts|bad_id|bad_pixiv_id)/
const NEG_CENSOR_CROP_REGEX =
  /(^|_)(censor|censoring|censored|cropped|out_of_frame|blurry|blur|cut_off|off-screen|monochrome|greyscale)/

function classifyNegativeBucket(tag: string): string {
  const k = tag.toLowerCase()
  if (NEG_WATERMARK_REGEX.test(k)) return 'watermark_text'
  if (NEG_CENSOR_CROP_REGEX.test(k)) return 'censor_crop'
  return 'quality_anatomy'
}

const QUALITY_RES_REGEX =
  /(^|_)(quality|res|highres|absurdres|4k|8k|hdr|detailed|aesthetic|masterpiece|sharp|focus|official_art|official_style|photoshop)/
const QUALITY_YEAR_REGEX = /^year_|^score_|^(newest|recent|mid|early|oldest|retro)/

// =============================================================================
// Tree Construction Helpers
// =============================================================================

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

interface AppearanceGroupSpec {
  id: string
  label: string
  labelEn: string
  subfolders: readonly (readonly [string, string, string])[]
}

const APPEARANCE_HIERARCHY: readonly AppearanceGroupSpec[] = [
  {
    id: 'head',
    label: '头部特征',
    labelEn: 'Head & Face',
    subfolders: [
      ['hair_color_len', '头发（发色与发长）', 'Hair Color & Length'],
      ['hair_style', '发型、刘海与辫结', 'Hairstyles & Bangs'],
      ['hair_ornament', '发饰与头饰', 'Hair Ornaments'],
      ['eyes', '眼睛与瞳孔特征', 'Eyes & Pupils'],
      ['eyebrows_lashes', '眉毛与睫毛', 'Eyebrows & Lashes'],
      ['face_skin', '脸部、妆容、肤色与胡须', 'Face, Makeup & Skin'],
      ['mouth_teeth', '嘴巴、唇齿与舌', 'Mouth, Lips & Teeth'],
      ['nose_ears', '鼻子与耳朵 / 兽耳', 'Nose & Ears'],
    ],
  },
  {
    id: 'upper_body',
    label: '上半身与躯干',
    labelEn: 'Upper Body',
    subfolders: [
      ['neck_shoulders', '颈部、肩部与锁骨', 'Neck & Shoulders'],
      ['chest_breasts', '胸部与胸型特征', 'Chest & Breasts'],
      ['arms_hands', '手臂、手部与美甲', 'Arms, Hands & Nails'],
      ['back_physique', '背部、体型与肌理', 'Back & Physique'],
    ],
  },
  {
    id: 'lower_body',
    label: '下半身与足部',
    labelEn: 'Lower Body',
    subfolders: [
      ['waist_midriff', '腰腹与肚脐', 'Waist & Midriff'],
      ['hips_thighs', '臀部与大腿', 'Hips & Thighs'],
      ['legs_feet', '小腿、足部与赤脚', 'Legs & Feet'],
    ],
  },
  {
    id: 'fantasy_species',
    label: '种族、身份与奇幻体征',
    labelEn: 'Species & Fantasy',
    subfolders: [
      ['wings_tails_horns', '翅膀、尾巴、角与光环', 'Wings, Tails & Horns'],
      ['species_roles', '种族、关系与职业身份', 'Species, Relations & Roles'],
    ],
  },
  {
    id: 'clothing',
    label: '服饰装扮',
    labelEn: 'Clothing & Attire',
    subfolders: [
      ['tops', '上衣与内搭', 'Tops & Shirts'],
      ['outerwear', '外套、大衣与披风', 'Outerwear & Capes'],
      ['dresses', '连衣裙与礼服', 'Dresses & Gowns'],
      ['skirts', '半身裙与裙摆', 'Skirts'],
      ['pants_shorts', '裤装与短裤', 'Pants & Shorts'],
      ['uniforms', '制服、校服与职业装', 'Uniforms'],
      ['traditional', '传统与民族服饰', 'Traditional Attire'],
      ['armor_tactical', '铠甲与战术装备', 'Armor & Tactical'],
      ['swim_underwear', '泳装、紧身衣与内衣', 'Swimwear & Lingerie'],
      ['legwear', '丝袜、袜类与腿饰', 'Legwear & Socks'],
      ['footwear', '鞋履与靴子', 'Footwear & Boots'],
      ['cloth_details', '材质、花纹与服装细节', 'Materials & Details'],
      ['cosplay_series', 'Cosplay 与作品专属服饰', 'Cosplay & Series'],
    ],
  },
  {
    id: 'accessories',
    label: '配饰与随身装备',
    labelEn: 'Accessories',
    subfolders: [
      ['headwear', '帽子、兜帽、头盔与耳机', 'Headwear & Helmets'],
      ['eyewear_masks', '眼镜、眼罩与面具', 'Eyewear & Masks'],
      ['jewelry', '项链、耳环与珠宝首饰', 'Jewelry & Piercings'],
      ['gloves_wrists', '手套、臂饰与腕饰', 'Gloves & Wrists'],
      ['neckwear_ribbons', '围巾、领带与丝带蝴蝶结', 'Scarves & Ribbons'],
      ['belts_bags', '腰带、背带与包袋挂件', 'Belts & Bags'],
    ],
  },
  {
    id: 'props',
    label: '物品、道具与生物',
    labelEn: 'Props & Creatures',
    subfolders: [
      ['melee_magic', '冷兵器、盾牌与魔法道具', 'Melee & Magic'],
      ['guns_tech_vehicles', '枪械、科技与交通载具', 'Guns, Tech & Vehicles'],
      ['music_books', '乐器、书籍、伞扇与文具', 'Music, Books & Umbrellas'],
      ['food_drink', '食物、饮品与餐具', 'Food & Drink'],
      ['flora', '花草与植物', 'Flora & Plants'],
      ['creatures', '动物、玩偶与幻想生物', 'Creatures & Plush'],
      ['furniture_daily', '家具、灯具与日常器物', 'Furniture & Objects'],
    ],
  },
  {
    id: 'symbols_meta',
    label: '符号、图案与漫画元素',
    labelEn: 'Symbols & Comic',
    subfolders: [
      ['symbols_patterns', '爱心、星标、主题与纹章', 'Symbols, Themes & Patterns'],
      ['comic_memes', '漫画气泡、梗图与版式', 'Comic & Memes'],
    ],
  },
]

function buildSimpleSubfolders(
  zoneId: ZoneId,
  accentToken: string,
  defs: readonly (readonly [string, string, string])[],
  buckets: Record<string, CatalogTreeLeaf[]>,
): CatalogTreeFolder[] {
  const out: CatalogTreeFolder[] = []
  for (const [key, label, labelEn] of defs) {
    const list = buckets[key]
    if (!list || list.length === 0) continue
    out.push({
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
  return out
}

/**
 * Builds the 8-zone collapsible multi-level file-tree structure combining
 * handcrafted curated mutex subgroups and the full 129k+ Danbooru dictionary.
 * Runs once on catalog load (~80-130ms for 129k entries).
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

  // 3. Assemble multi-level tree folders for each of the 8 standard zones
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

    // 3b. Full Danbooru multi-level subfolders tailored semantically to each zone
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
            label: '画风、媒介与版式',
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
        const subBuckets = new Map<string, CatalogTreeLeaf[]>()

        for (let i = 0; i < entries.length; i++) {
          const e = entries[i]!
          const subpath = classifyAppearanceSubpath(e.tag, e.zh)
          let list = subBuckets.get(subpath)
          if (!list) {
            list = []
            subBuckets.set(subpath, list)
          }
          list.push(toLeaf(e, zoneId))
        }

        // Build 3-level nested anatomical & attire hierarchy
        for (const group of APPEARANCE_HIERARCHY) {
          const groupChildren: CatalogTreeFolder[] = []
          let groupTotal = 0

          for (const [subKey, subLabel, subLabelEn] of group.subfolders) {
            const list = subBuckets.get(`${group.id}:${subKey}`)
            if (!list || list.length === 0) continue
            groupTotal += list.length
            groupChildren.push({
              id: `db:${zoneId}:${group.id}:${subKey}`,
              label: subLabel,
              labelEn: subLabelEn,
              zoneId,
              accentToken,
              kind: 'danbooru_group',
              totalCount: list.length,
              leaves: list,
            })
          }

          if (groupChildren.length > 0) {
            children.push({
              id: `db:${zoneId}:${group.id}`,
              label: group.label,
              labelEn: group.labelEn,
              zoneId,
              accentToken,
              kind: 'danbooru_group',
              totalCount: groupTotal,
              children: groupChildren,
            })
          }
        }

        // Cleanly separated intimate/adult tags folder
        const adultList = subBuckets.get('adult_intimate:all')
        if (adultList && adultList.length > 0) {
          children.push({
            id: `db:${zoneId}:adult_intimate`,
            label: '亲密与成人向扩展词条',
            labelEn: 'Intimate / Adult',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: adultList.length,
            leaves: adultList,
          })
        }

        // Residual catch-all folder (minimized)
        const otherList = subBuckets.get('other:all')
        if (otherList && otherList.length > 0) {
          children.push({
            id: `db:${zoneId}:other`,
            label: '其他未归类词条',
            labelEn: 'Other',
            zoneId,
            accentToken,
            kind: 'danbooru_group',
            totalCount: otherList.length,
            leaves: otherList,
          })
        }
      } else if (zoneId === 'action_expression') {
        const buckets: Record<string, CatalogTreeLeaf[]> = {
          expressions: [],
          eye_mouth_fx: [],
          gaze: [],
          hand_gestures: [],
          holding_clothes: [],
          body_poses: [],
          interactions: [],
        }
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i]!
          const b = classifyActionBucket(e.tag, e.zh)
          buckets[b]!.push(toLeaf(e, zoneId))
        }
        children.push(
          ...buildSimpleSubfolders(
            zoneId,
            accentToken,
            [
              ['expressions', '面部表情与情绪', 'Expressions'],
              ['eye_mouth_fx', '眼口微表情与脸红汗泪', 'Eye & Mouth FX'],
              ['gaze', '视线方向与镜头互动', 'Gaze & Facing'],
              ['hand_gestures', '手臂动作与手势', 'Hand Gestures'],
              ['holding_clothes', '手持物品与穿脱动作', 'Holding & Clothes Action'],
              ['body_poses', '全身姿态与动态动作', 'Body Poses'],
              ['interactions', '双人及群体互动', 'Interactions'],
            ],
            buckets,
          ),
        )
      } else if (zoneId === 'scene_lighting') {
        const buckets: Record<string, CatalogTreeLeaf[]> = {
          sky_time: [],
          weather_season: [],
          lighting_camera: [],
          particles_fx: [],
          nature_outdoors: [],
          urban_arch: [],
          indoors_rooms: [],
          simple_bg: [],
        }
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i]!
          const b = classifySceneBucket(e.tag, e.zh)
          buckets[b]!.push(toLeaf(e, zoneId))
        }
        children.push(
          ...buildSimpleSubfolders(
            zoneId,
            accentToken,
            [
              ['sky_time', '时段、天空与天体', 'Sky & Time'],
              ['weather_season', '天气与季节氛围', 'Weather & Season'],
              ['lighting_camera', '光影、景深与镜头特效', 'Lighting & Camera'],
              ['particles_fx', '粒子、花瓣与魔法特效', 'Particles & FX'],
              ['nature_outdoors', '自然风景与户外地貌', 'Nature & Outdoors'],
              ['urban_arch', '城市、街道与建筑遗迹', 'Urban & Architecture'],
              ['indoors_rooms', '室内房间与建筑内部', 'Indoors & Rooms'],
              ['simple_bg', '纯色、渐变与简约背景', 'Simple Backgrounds'],
            ],
            buckets,
          ),
        )
      } else if (zoneId === 'subject') {
        const buckets: Record<string, CatalogTreeLeaf[]> = {
          counts_combos: [],
          framing: [],
          angles: [],
        }
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i]!
          const b = classifySubjectBucket(e.tag)
          buckets[b]!.push(toLeaf(e, zoneId))
        }
        children.push(
          ...buildSimpleSubfolders(
            zoneId,
            accentToken,
            [
              ['counts_combos', '人数、组合与人物关系', 'Counts & Combos'],
              ['framing', '景别与取景范围', 'Shot Framing'],
              ['angles', '视角、机位与透视角度', 'Camera Angles'],
            ],
            buckets,
          ),
        )
      } else if (zoneId === 'quality') {
        const buckets: Record<string, CatalogTreeLeaf[]> = {
          quality_res: [],
          years: [],
          meta: [],
        }
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i]!
          const k = e.tag.toLowerCase()
          if (QUALITY_YEAR_REGEX.test(k)) buckets.years!.push(toLeaf(e, zoneId))
          else if (QUALITY_RES_REGEX.test(k)) buckets.quality_res!.push(toLeaf(e, zoneId))
          else buckets.meta!.push(toLeaf(e, zoneId))
        }
        children.push(
          ...buildSimpleSubfolders(
            zoneId,
            accentToken,
            [
              ['quality_res', '画质、分辨率与细节', 'Quality & Res'],
              ['years', '年代与评分标签', 'Years & Scores'],
              ['meta', '翻译、注释与发布元信息', 'Meta Info'],
            ],
            buckets,
          ),
        )
      } else {
        // negative
        const buckets: Record<string, CatalogTreeLeaf[]> = {
          quality_anatomy: [],
          watermark_text: [],
          censor_crop: [],
        }
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i]!
          const b = classifyNegativeBucket(e.tag)
          buckets[b]!.push(toLeaf(e, zoneId))
        }
        children.push(
          ...buildSimpleSubfolders(
            zoneId,
            accentToken,
            [
              ['quality_anatomy', '低画质与解剖畸形', 'Quality & Anatomy'],
              ['watermark_text', '水印、文字与边框伪影', 'Watermarks & Text'],
              ['censor_crop', '审查打码、裁切与模糊', 'Censor & Crop'],
            ],
            buckets,
          ),
        )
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
