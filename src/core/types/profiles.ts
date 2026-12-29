import {
  ILLUSTRIOUS_ZONE_IDS,
  type IllustriousZoneId,
  type PromptDocument,
  type SyntaxOptions,
  type ZoneId,
  type ZonePolarity,
  type ZoneTrack,
} from './models'
import type { BuiltinPromptProfile, PromptProfile, ZoneDefinition } from './profile'

function defineBuiltinProfile(
  profile: BuiltinPromptProfile<IllustriousZoneId>,
): BuiltinPromptProfile<IllustriousZoneId> {
  return Object.freeze(profile)
}

export const DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS: Readonly<SyntaxOptions> = Object.freeze({
  formatMode: 'space',
  escapeParentheses: true,
  enableBreak: true,
  enableLora: true,
  simplifySingleDynamicOption: false,
  separator: ', ',
  weightSyntax: 'comfy',
  artistPrefixMode: 'none',
  naturalLanguageJoin: false,
})

export const ILLUSTRIOUS_ZONES: readonly ZoneDefinition<IllustriousZoneId>[] = Object.freeze([
  {
    id: 'quality',
    label: '质量与年代美学',
    labelEn: 'Quality & Era',
    description: '画质基线、年代风格与杰作修饰词（如 masterpiece, newest, aesthetic）',
    polarity: 'positive',
    defaultOrder: 0,
    accentToken: 'amber',
  },
  {
    id: 'subject',
    label: '人数与镜头景别',
    labelEn: 'Subject & Framing',
    description: '主体数量、构图景别、镜头视角与画面比例关系（如 1girl, solo, upper body）',
    polarity: 'positive',
    defaultOrder: 1,
    accentToken: 'sky',
  },
  {
    id: 'artist_style',
    label: '画师与画风',
    labelEn: 'Artist & Style',
    description: '画师串、上色技法、媒介质感与线条风格（如 anime coloring, impasto）',
    polarity: 'positive',
    defaultOrder: 2,
    accentToken: 'violet',
  },
  {
    id: 'character',
    label: '角色与作品',
    labelEn: 'Character & Series',
    description: '原作角色名与作品出处标签（含括号自动转义保护）',
    polarity: 'positive',
    defaultOrder: 3,
    accentToken: 'rose',
  },
  {
    id: 'appearance',
    label: '外貌与服饰',
    labelEn: 'Appearance & Outfit',
    description: '发型发色、瞳色体态、服装配饰与材质细节',
    polarity: 'positive',
    defaultOrder: 4,
    accentToken: 'emerald',
  },
  {
    id: 'action_expression',
    label: '动作、表情与视线',
    labelEn: 'Pose, Expression & Gaze',
    description: '姿势动作、手部交互、情绪表情与视线方向',
    polarity: 'positive',
    defaultOrder: 5,
    accentToken: 'cyan',
  },
  {
    id: 'scene_lighting',
    label: '场景、光影与氛围',
    labelEn: 'Scene, Lighting & Mood',
    description: '环境背景、时间天气、光照方向、景深与色彩氛围',
    polarity: 'positive',
    defaultOrder: 6,
    accentToken: 'indigo',
  },
  {
    id: 'negative',
    label: '负面提示词',
    labelEn: 'Negative Prompt',
    description: '用于抑制低质伪影、崩坏结构与不期望风格的负面标签',
    polarity: 'negative',
    defaultOrder: 7,
    accentToken: 'red',
  },
])

function buildZonesWithOverrides(
  overrides: Partial<
    Record<IllustriousZoneId, Partial<Pick<ZoneDefinition<IllustriousZoneId>, 'label' | 'labelEn' | 'description'>>>
  >,
  order: readonly IllustriousZoneId[] = ILLUSTRIOUS_ZONE_IDS,
): readonly ZoneDefinition<IllustriousZoneId>[] {
  const orderIndex = new Map(order.map((id, idx) => [id, idx]))
  return Object.freeze(
    ILLUSTRIOUS_ZONES.map((z) => ({
      ...z,
      ...(overrides[z.id] ?? {}),
      defaultOrder: orderIndex.get(z.id) ?? z.defaultOrder,
    })),
  )
}

// ============================================================================
// 1. Illustrious (ComfyUI) — Default SDXL Anime Danbooru Profile
// ============================================================================
export const ILLUSTRIOUS_COMFYUI_PROFILE: BuiltinPromptProfile<IllustriousZoneId> = defineBuiltinProfile({
  id: 'illustrious-comfyui',
  name: 'Illustrious (ComfyUI)',
  shortName: 'Illustrious',
  category: 'anime',
  accentToken: 'emerald',
  dialectLabel: 'ComfyUI 标签',
  description:
    '深度适配 Illustrious SDXL / Danbooru 标签体系与 ComfyUI 原生/扩展提示词语法工作流。',
  modelFamily: 'illustrious',
  syntaxDialect: 'comfyui-danbooru',
  defaultClientId: 'comfyui',
  supportsNegative: true,
  supportsWeights: true,
  guidanceHint:
    'Illustrious 原生训练于 ~1MP (64px 对齐) 像素桶，偏好空格分隔 Danbooru 标签、CLIP 75-Token 分块与 (tag:1.15) 权重语法。',
  defaultSyntaxOptions: DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS,
  zones: ILLUSTRIOUS_ZONES,
  defaultZoneOrder: ILLUSTRIOUS_ZONE_IDS,
  starterTemplate: [
    { zoneId: 'quality', raw: 'masterpiece', zh: '杰作' },
    { zoneId: 'quality', raw: 'best_quality', zh: '最佳画质' },
    { zoneId: 'quality', raw: 'newest', zh: '最新年代画风' },
    { zoneId: 'subject', raw: '1girl', zh: '1名女性' },
    { zoneId: 'subject', raw: 'solo', zh: '单人' },
    { zoneId: 'subject', raw: 'upper_body', zh: '上半身' },
    { zoneId: 'artist_style', raw: 'anime_coloring', zh: '赛璐璐上色' },
    { zoneId: 'appearance', raw: 'long_hair', zh: '长发' },
    { zoneId: 'appearance', raw: 'silver_hair', zh: '银发' },
    { zoneId: 'appearance', raw: 'blue_eyes', zh: '蓝瞳' },
    { zoneId: 'appearance', raw: 'school_uniform', zh: '校服' },
    { zoneId: 'action_expression', raw: 'smile', zh: '微笑' },
    { zoneId: 'action_expression', raw: 'looking_at_viewer', zh: '看向镜头' },
    { zoneId: 'scene_lighting', raw: 'golden_hour', zh: '黄金时刻' },
    { zoneId: 'scene_lighting', raw: 'depth_of_field', zh: '景深虚化' },
    { zoneId: 'negative', raw: 'worst_quality', zh: '最差画质', weight: 1.2 },
    { zoneId: 'negative', raw: 'low_quality', zh: '低画质', weight: 1.2 },
    { zoneId: 'negative', raw: 'bad_anatomy', zh: '人体结构异常' },
    { zoneId: 'negative', raw: 'bad_hands', zh: '手部崩坏' },
    { zoneId: 'negative', raw: 'watermark', zh: '水印' },
  ],
  paramSpec: Object.freeze({
    targetPixelBudget: 1_048_576,
    pixelStep: 64,
    minResolution: 512,
    maxResolution: 2048,
    weightStep: 0.05,
    minWeight: 0.1,
    maxWeight: 2.0,
    clipChunkSize: 75,
    tokenEncoderLabel: 'CLIP 75',
    defaultParams: Object.freeze({
      width: 832,
      height: 1216,
      steps: 28,
      cfg: 5.5,
      sampler: 'euler_ancestral',
      scheduler: 'normal',
      denoise: 1.0,
      sNoise: 1.0,
    }),
  }),
})

// ============================================================================
// 2. Anima (CircleStone Labs + Comfy Org — Cosmos 2B DiT + Qwen-3 0.6B)
// ============================================================================
const ANIMA_ZONE_ORDER: readonly IllustriousZoneId[] = Object.freeze([
  'quality',
  'subject',
  'character',
  'artist_style',
  'appearance',
  'action_expression',
  'scene_lighting',
  'negative',
])

export const ANIMA_COMFYUI_PROFILE: BuiltinPromptProfile<IllustriousZoneId> = defineBuiltinProfile({
  id: 'anima-comfyui',
  name: 'Anima (Cosmos + Qwen-3)',
  shortName: 'Anima',
  category: 'anime',
  accentToken: 'violet',
  dialectLabel: 'Anima 混写',
  description:
    '适配 CircleStone Labs / Comfy Org 的 Anima（Cosmos 2B DiT + Qwen-3 0.6B）模型，支持 Danbooru 标签 + @画师前缀 + 自然语言长句混写。',
  modelFamily: 'anima',
  syntaxDialect: 'anima-hybrid',
  defaultClientId: 'comfyui',
  supportsNegative: true,
  supportsWeights: false,
  guidanceHint:
    'Anima 使用 Qwen-3 0.6B 文本编码器，支持 Danbooru 标签与自然语言混写；画师需加 @ 前缀（如 @artist name），score_7/score_9 保留下划线；传统 (tag:1.3) 权重语法效果极弱，默认输出纯文本并推荐使用 32px 对齐分辨率、er_sde + simple/beta 与 CFG 4.0–4.5（Turbo 为 8–12 步 / CFG 1.0）。',
  defaultSyntaxOptions: Object.freeze({
    formatMode: 'space',
    escapeParentheses: false,
    enableBreak: false,
    enableLora: true,
    simplifySingleDynamicOption: false,
    separator: ', ',
    weightSyntax: 'none',
    artistPrefixMode: 'at',
    naturalLanguageJoin: true,
  }),
  zones: buildZonesWithOverrides(
    {
      quality: {
        label: '质量、评分与分级',
        labelEn: 'Quality, Score & Rating',
        description: '质量与评分标签（如 masterpiece, best quality, score_7, safe；score_* 自动保留下划线）',
      },
      artist_style: {
        label: '画师 (@前缀) 与风格',
        labelEn: '@Artist & Style',
        description: 'Anima 画师标签需带 @ 前缀（从词库点选画师时自动补全 @），可搭配媒介质感词',
      },
      action_expression: {
        label: '动作、神态与交互句',
        labelEn: 'Action & Prose',
        description: '既可填 Danbooru 标签，也可直接手写英文自然语言句子描述人物交互与构图关系',
      },
      scene_lighting: {
        label: '场景、光影与自然语言叙事',
        labelEn: 'Scene & Narrative',
        description: '追加 1–2 句英文环境/光影自然语言描述，充分发挥 Qwen-3 的长句语义理解能力',
      },
      negative: {
        label: '精简负面词',
        labelEn: 'Minimal Negative',
        description: 'Anima 负面词宜保持简洁（如 worst quality, low quality, score_1, score_2, score_3, blurry）',
      },
    },
    ANIMA_ZONE_ORDER,
  ),
  defaultZoneOrder: ANIMA_ZONE_ORDER,
  quickTagGroups: [
    {
      id: 'anima_quality',
      label: 'Anima 常用质量 / 评分 / 分级',
      items: [
        { raw: 'masterpiece', zh: '杰作', zoneId: 'quality' },
        { raw: 'best_quality', zh: '最佳画质', zoneId: 'quality' },
        { raw: 'score_9', zh: '高评分 9', zoneId: 'quality', desc: '保留下划线' },
        { raw: 'score_8', zh: '高评分 8', zoneId: 'quality', desc: '保留下划线' },
        { raw: 'score_7', zh: '高评分 7', zoneId: 'quality', desc: 'Anima 常用美学分' },
        { raw: 'safe', zh: '全年龄安全', zoneId: 'quality' },
        { raw: 'sensitive', zh: '轻度敏感', zoneId: 'quality' },
      ],
    },
    {
      id: 'anima_prose',
      label: 'Anima 自然语言句式示例',
      items: [
        {
          raw: 'Soft cinematic lighting illuminates the scene with delicate shadows.',
          zh: '柔和电影光影句',
          zoneId: 'scene_lighting',
        },
        {
          raw: 'She smiles gently while looking toward the viewer.',
          zh: '温柔微笑望向镜头',
          zoneId: 'action_expression',
        },
        {
          raw: 'Clean crisp anime lineart with vibrant atmospheric colors.',
          zh: '精致线条与氛围色彩',
          zoneId: 'artist_style',
        },
      ],
    },
    {
      id: 'anima_neg',
      label: 'Anima 精简负面',
      items: [
        { raw: 'worst_quality', zh: '最差画质', zoneId: 'negative' },
        { raw: 'low_quality', zh: '低画质', zoneId: 'negative' },
        { raw: 'score_1', zh: '低评分 1', zoneId: 'negative' },
        { raw: 'score_2', zh: '低评分 2', zoneId: 'negative' },
        { raw: 'score_3', zh: '低评分 3', zoneId: 'negative' },
        { raw: 'blurry', zh: '模糊', zoneId: 'negative' },
        { raw: 'bad_anatomy', zh: '结构异常', zoneId: 'negative' },
        { raw: 'bad_hands', zh: '手部崩坏', zoneId: 'negative' },
      ],
    },
  ],
  starterTemplate: [
    { zoneId: 'quality', raw: 'masterpiece', zh: '杰作' },
    { zoneId: 'quality', raw: 'best_quality', zh: '最佳画质' },
    { zoneId: 'quality', raw: 'score_7', zh: '高评分 7' },
    { zoneId: 'quality', raw: 'safe', zh: '全年龄' },
    { zoneId: 'subject', raw: '1girl', zh: '1名女性' },
    { zoneId: 'subject', raw: 'solo', zh: '单人' },
    { zoneId: 'appearance', raw: 'long_silver_hair', zh: '银色长发' },
    { zoneId: 'appearance', raw: 'blue_eyes', zh: '蓝瞳' },
    { zoneId: 'appearance', raw: 'casual_clothes', zh: '休闲装' },
    {
      zoneId: 'action_expression',
      raw: 'She is sitting at a wooden cafe table, holding a ceramic mug of steaming coffee and smiling softly.',
      zh: '咖啡馆自然语言动作句',
    },
    {
      zoneId: 'scene_lighting',
      raw: 'Warm indoor sunlight filters through a large window overlooking a rainy city street, cinematic depth of field.',
      zh: '雨景窗光氛围句',
    },
    { zoneId: 'negative', raw: 'worst_quality', zh: '最差画质' },
    { zoneId: 'negative', raw: 'low_quality', zh: '低画质' },
    { zoneId: 'negative', raw: 'score_1', zh: '低评分 1' },
    { zoneId: 'negative', raw: 'score_2', zh: '低评分 2' },
    { zoneId: 'negative', raw: 'score_3', zh: '低评分 3' },
    { zoneId: 'negative', raw: 'blurry', zh: '模糊' },
  ],
  aspectPresets: [
    { id: 'anima_square', label: '1:1 正方', ratioLabel: '1:1', width: 1024, height: 1024, tier: 'standard_1mp', orientation: 'square', framingNote: 'Anima 原生 32px 对齐标准正方' },
    { id: 'anima_portrait_3_4', label: '3:4 立绘', ratioLabel: '3:4', width: 896, height: 1152, tier: 'standard_1mp', orientation: 'portrait', framingNote: 'Anima 官方常用半身/立绘竖图' },
    { id: 'anima_portrait_2_3', label: '2:3 全身', ratioLabel: '2:3', width: 832, height: 1216, tier: 'standard_1mp', orientation: 'portrait', framingNote: '标准全身角色插画比例' },
    { id: 'anima_land_4_3', label: '4:3 横图', ratioLabel: '4:3', width: 1152, height: 896, tier: 'standard_1mp', orientation: 'landscape', framingNote: '场景与双人互动横图' },
    { id: 'anima_land_3_2', label: '3:2 宽幅', ratioLabel: '3:2', width: 1216, height: 832, tier: 'standard_1mp', orientation: 'landscape', framingNote: '电影感叙事横图' },
    { id: 'anima_wide_16_9', label: '16:9 壁纸', ratioLabel: '16:9', width: 1344, height: 768, tier: 'standard_1mp', orientation: 'landscape', framingNote: '宽屏桌面壁纸比例' },
    { id: 'anima_portrait_hi', label: '2:3 高清', ratioLabel: '2:3', width: 960, height: 1440, tier: 'highres_ref', orientation: 'portrait', framingNote: 'Anima 原生可承受的高清竖版比例' },
    { id: 'anima_land_hi', label: '3:2 高清', ratioLabel: '3:2', width: 1440, height: 960, tier: 'highres_ref', orientation: 'landscape', framingNote: 'Anima 高清横版场景比例' },
  ],
  stylePresets: [
    {
      id: 'anima_base_balanced',
      name: 'Anima Base / Aesthetic 标准',
      tagline: 'er_sde · simple · 30s · CFG 4.5',
      category: 'txt2img',
      tags: ['官方推荐', '线条干净', '混写'],
      objectiveProfile: 'Anima 官方推荐基线配置：er_sde 配合中低 CFG 发挥 Qwen-3 高语义遵循与干净线条。',
      params: { width: 896, height: 1152, steps: 30, cfg: 4.5, sampler: 'er_sde', scheduler: 'simple', denoise: 1.0, sNoise: 1.0 },
    },
    {
      id: 'anima_high_detail',
      name: 'Anima 精细插画 (Beta)',
      tagline: 'er_sde · beta · 35s · CFG 4.0',
      category: 'hires',
      tags: ['高细节', '柔和色彩'],
      objectiveProfile: '35 步配合 beta 调度器强化画面细节与色彩过渡，CFG 4.0 防止过曝。',
      params: { width: 960, height: 1440, steps: 35, cfg: 4.0, sampler: 'er_sde', scheduler: 'beta', denoise: 1.0, sNoise: 1.0 },
    },
    {
      id: 'anima_turbo_fast',
      name: 'Anima Turbo 极速出图',
      tagline: 'euler · simple · 10s · CFG 1.0',
      category: 'debug',
      tags: ['Turbo', '极速草图'],
      objectiveProfile: '适用于 Anima-Turbo 蒸馏版或挂载 Turbo LoRA 时的 8–12 步高速预览。',
      params: { width: 896, height: 1152, steps: 10, cfg: 1.0, sampler: 'euler', scheduler: 'simple', denoise: 1.0, sNoise: 1.0 },
    },
  ],
  paramSpec: Object.freeze({
    targetPixelBudget: 1_048_576,
    pixelStep: 32,
    minResolution: 512,
    maxResolution: 2048,
    weightStep: 0.05,
    minWeight: 0.1,
    maxWeight: 2.0,
    clipChunkSize: 512,
    tokenEncoderLabel: 'Qwen-3 512',
    defaultParams: Object.freeze({
      width: 896,
      height: 1152,
      steps: 30,
      cfg: 4.5,
      sampler: 'er_sde',
      scheduler: 'simple',
      denoise: 1.0,
      sNoise: 1.0,
    }),
  }),
})

// ============================================================================
// 3. NoobAI-XL / Animagine XL
// ============================================================================
export const NOOBAI_COMFYUI_PROFILE: BuiltinPromptProfile<IllustriousZoneId> = defineBuiltinProfile({
  id: 'noobai-comfyui',
  name: 'NoobAI-XL / Animagine',
  shortName: 'NoobAI-XL',
  category: 'anime',
  accentToken: 'sky',
  dialectLabel: 'NoobAI 标签',
  description:
    '适配 NoobAI-XL (ε-pred / v-pred) 与 Animagine XL 体系，支持 artist: 前缀与年代美学质量词。',
  modelFamily: 'noobai',
  syntaxDialect: 'comfyui-danbooru',
  defaultClientId: 'comfyui',
  supportsNegative: true,
  supportsWeights: true,
  guidanceHint:
    'NoobAI-XL / Animagine 同属 SDXL Danbooru 体系，常用 masterpiece, best quality, very aesthetic, newest；画师标签支持 artist: 前缀（v-pred 版本通常配合 CFG 4.5–5.5 与 euler / euler_ancestral）。',
  defaultSyntaxOptions: Object.freeze({
    formatMode: 'space',
    escapeParentheses: true,
    enableBreak: true,
    enableLora: true,
    simplifySingleDynamicOption: false,
    separator: ', ',
    weightSyntax: 'comfy',
    artistPrefixMode: 'artist_colon',
    naturalLanguageJoin: false,
  }),
  zones: buildZonesWithOverrides({
    artist_style: {
      label: '画师 (artist:) 与画风',
      labelEn: 'artist: & Style',
      description: '从词库点选画师时自动添加 artist: 前缀，适配 NoobAI-XL 画师触发规范',
    },
  }),
  defaultZoneOrder: ILLUSTRIOUS_ZONE_IDS,
  quickTagGroups: [
    {
      id: 'noobai_quality',
      label: 'NoobAI / Animagine 质量与年代',
      items: [
        { raw: 'masterpiece', zh: '杰作', zoneId: 'quality' },
        { raw: 'best_quality', zh: '最佳画质', zoneId: 'quality' },
        { raw: 'very_aesthetic', zh: '极高美学', zoneId: 'quality' },
        { raw: 'absurdres', zh: '超高分辨率', zoneId: 'quality' },
        { raw: 'newest', zh: '最新年代', zoneId: 'quality' },
        { raw: 'recent', zh: '近期画风', zoneId: 'quality' },
      ],
    },
    {
      id: 'noobai_neg',
      label: 'NoobAI 常用负面',
      items: [
        { raw: 'worst_quality', zh: '最差画质', zoneId: 'negative' },
        { raw: 'old', zh: '老旧画风', zoneId: 'negative' },
        { raw: 'early', zh: '早期画风', zoneId: 'negative' },
        { raw: 'low_quality', zh: '低画质', zoneId: 'negative' },
        { raw: 'lowres', zh: '低分辨率', zoneId: 'negative' },
        { raw: 'bad_anatomy', zh: '结构异常', zoneId: 'negative' },
      ],
    },
  ],
  starterTemplate: [
    { zoneId: 'quality', raw: 'masterpiece', zh: '杰作' },
    { zoneId: 'quality', raw: 'best_quality', zh: '最佳画质' },
    { zoneId: 'quality', raw: 'very_aesthetic', zh: '极高美学' },
    { zoneId: 'quality', raw: 'newest', zh: '最新年代' },
    { zoneId: 'subject', raw: '1girl', zh: '1名女性' },
    { zoneId: 'subject', raw: 'solo', zh: '单人' },
    { zoneId: 'appearance', raw: 'long_hair', zh: '长发' },
    { zoneId: 'appearance', raw: 'blue_eyes', zh: '蓝瞳' },
    { zoneId: 'action_expression', raw: 'smile', zh: '微笑' },
    { zoneId: 'scene_lighting', raw: 'cinematic_lighting', zh: '电影光影' },
    { zoneId: 'negative', raw: 'worst_quality', zh: '最差画质' },
    { zoneId: 'negative', raw: 'low_quality', zh: '低画质' },
    { zoneId: 'negative', raw: 'old', zh: '老旧画风' },
    { zoneId: 'negative', raw: 'early', zh: '早期画风' },
    { zoneId: 'negative', raw: 'bad_hands', zh: '手部崩坏' },
  ],
  stylePresets: [
    {
      id: 'noobai_vpred',
      name: 'NoobAI v-pred 平衡画质',
      tagline: 'euler · normal · 28s · CFG 5.0',
      category: 'txt2img',
      tags: ['v-pred', '对比度强'],
      objectiveProfile: '适配 NoobAI-XL v-pred 模型的低噪干净光影配置，暗部与高光宽容度更佳。',
      params: { width: 832, height: 1216, steps: 28, cfg: 5.0, sampler: 'euler', scheduler: 'normal', denoise: 1.0, sNoise: 1.0 },
    },
    {
      id: 'noobai_eps_anime',
      name: 'NoobAI ε-pred / Animagine',
      tagline: 'euler_ancestral · normal · 28s · CFG 5.5',
      category: 'txt2img',
      tags: ['ε-pred', 'Animagine'],
      objectiveProfile: '经典动画质感配置，线条灵动且色块通透。',
      params: { width: 832, height: 1216, steps: 28, cfg: 5.5, sampler: 'euler_ancestral', scheduler: 'normal', denoise: 1.0, sNoise: 1.0 },
    },
  ],
  paramSpec: Object.freeze({
    targetPixelBudget: 1_048_576,
    pixelStep: 64,
    minResolution: 512,
    maxResolution: 2048,
    weightStep: 0.05,
    minWeight: 0.1,
    maxWeight: 2.0,
    clipChunkSize: 75,
    tokenEncoderLabel: 'CLIP 75',
    defaultParams: Object.freeze({
      width: 832,
      height: 1216,
      steps: 28,
      cfg: 5.0,
      sampler: 'euler',
      scheduler: 'normal',
      denoise: 1.0,
      sNoise: 1.0,
    }),
  }),
})

// ============================================================================
// 4. Pony Diffusion V6 (Score Prefix + Danbooru)
// ============================================================================
export const PONY_COMFYUI_PROFILE: BuiltinPromptProfile<IllustriousZoneId> = defineBuiltinProfile({
  id: 'pony-comfyui',
  name: 'Pony Diffusion V6',
  shortName: 'Pony V6',
  category: 'anime',
  accentToken: 'amber',
  dialectLabel: 'Pony 评分',
  description:
    '适配 Pony Diffusion V6 / AutismMix 等评分前缀体系，自动保护 score_9 / score_8_up / source_anime 下划线格式。',
  modelFamily: 'pony',
  syntaxDialect: 'pony-danbooru',
  defaultClientId: 'comfyui',
  supportsNegative: true,
  supportsWeights: true,
  guidanceHint:
    'Pony V6 依赖前置评分标签（score_9, score_8_up, score_7_up, score_6_up）与来源标签（source_anime 等）；本模式自动保护 score_*/source_*/rating_* 下划线不被替换为空格，推荐 Clip Skip 2 与 CFG 6.0–7.0。',
  defaultSyntaxOptions: Object.freeze({
    formatMode: 'space',
    escapeParentheses: true,
    enableBreak: true,
    enableLora: true,
    simplifySingleDynamicOption: false,
    separator: ', ',
    weightSyntax: 'comfy',
    artistPrefixMode: 'none',
    naturalLanguageJoin: false,
  }),
  zones: buildZonesWithOverrides({
    quality: {
      label: '评分前缀与来源分级',
      labelEn: 'Score & Source Prefix',
      description: 'Pony 核心评分串与来源/分级标签（score_9, score_8_up, source_anime, rating_safe）',
    },
  }),
  defaultZoneOrder: ILLUSTRIOUS_ZONE_IDS,
  quickTagGroups: [
    {
      id: 'pony_scores',
      label: 'Pony 核心评分与来源前缀',
      items: [
        { raw: 'score_9', zh: '评分 9', zoneId: 'quality' },
        { raw: 'score_8_up', zh: '评分 8+', zoneId: 'quality' },
        { raw: 'score_7_up', zh: '评分 7+', zoneId: 'quality' },
        { raw: 'score_6_up', zh: '评分 6+', zoneId: 'quality' },
        { raw: 'source_anime', zh: '日漫来源', zoneId: 'quality' },
        { raw: 'source_cartoon', zh: '美漫来源', zoneId: 'quality' },
        { raw: 'rating_safe', zh: '全年龄', zoneId: 'quality' },
      ],
    },
    {
      id: 'pony_neg',
      label: 'Pony 精简负面',
      items: [
        { raw: 'score_4', zh: '低评分 4', zoneId: 'negative' },
        { raw: 'score_5', zh: '低评分 5', zoneId: 'negative' },
        { raw: 'source_pony', zh: '排除小马画风', zoneId: 'negative' },
        { raw: 'source_furry', zh: '排除兽人画风', zoneId: 'negative' },
        { raw: '3d', zh: '排除3D', zoneId: 'negative' },
        { raw: 'monochrome', zh: '排除黑白', zoneId: 'negative' },
      ],
    },
  ],
  starterTemplate: [
    { zoneId: 'quality', raw: 'score_9', zh: '评分 9' },
    { zoneId: 'quality', raw: 'score_8_up', zh: '评分 8+' },
    { zoneId: 'quality', raw: 'score_7_up', zh: '评分 7+' },
    { zoneId: 'quality', raw: 'score_6_up', zh: '评分 6+' },
    { zoneId: 'quality', raw: 'source_anime', zh: '日漫来源' },
    { zoneId: 'subject', raw: '1girl', zh: '1名女性' },
    { zoneId: 'subject', raw: 'solo', zh: '单人' },
    { zoneId: 'appearance', raw: 'long_hair', zh: '长发' },
    { zoneId: 'appearance', raw: 'blue_eyes', zh: '蓝瞳' },
    { zoneId: 'appearance', raw: 'school_uniform', zh: '校服' },
    { zoneId: 'action_expression', raw: 'smile', zh: '微笑' },
    { zoneId: 'scene_lighting', raw: 'outdoors', zh: '户外' },
    { zoneId: 'negative', raw: 'score_4', zh: '低评分 4' },
    { zoneId: 'negative', raw: 'score_5', zh: '低评分 5' },
    { zoneId: 'negative', raw: 'source_pony', zh: '排除小马' },
    { zoneId: 'negative', raw: 'source_furry', zh: '排除兽人' },
    { zoneId: 'negative', raw: 'blurry', zh: '模糊' },
  ],
  stylePresets: [
    {
      id: 'pony_anime_default',
      name: 'Pony V6 经典二次元',
      tagline: 'euler_ancestral · karras · 26s · CFG 6.5',
      category: 'txt2img',
      tags: ['Pony V6', '鲜明'],
      objectiveProfile: 'Pony V6 / AutismMix 常用参数组合，色彩鲜明且人物动态丰富。',
      params: { width: 832, height: 1216, steps: 26, cfg: 6.5, sampler: 'euler_ancestral', scheduler: 'karras', denoise: 1.0, sNoise: 1.0 },
    },
    {
      id: 'pony_detailed_2m',
      name: 'Pony 精致收敛版',
      tagline: 'dpmpp_2m_sde · karras · 30s · CFG 6.0',
      category: 'txt2img',
      tags: ['厚涂', '半写实'],
      objectiveProfile: '更稳重的材质与光影收敛，适合厚涂与半写实 Pony 微调模型。',
      params: { width: 896, height: 1152, steps: 30, cfg: 6.0, sampler: 'dpmpp_2m_sde', scheduler: 'karras', denoise: 1.0, sNoise: 1.0 },
    },
  ],
  paramSpec: Object.freeze({
    targetPixelBudget: 1_048_576,
    pixelStep: 64,
    minResolution: 512,
    maxResolution: 2048,
    weightStep: 0.05,
    minWeight: 0.1,
    maxWeight: 2.0,
    clipChunkSize: 75,
    tokenEncoderLabel: 'CLIP 75',
    defaultParams: Object.freeze({
      width: 832,
      height: 1216,
      steps: 26,
      cfg: 6.5,
      sampler: 'euler_ancestral',
      scheduler: 'karras',
      denoise: 1.0,
      sNoise: 1.0,
    }),
  }),
})

// ============================================================================
// 5. NovelAI (NAI v3 / v4 — `{}`/`[]` & `w::tag::` Weight Dialects)
// ============================================================================
export const NOVELAI_V4_PROFILE: BuiltinPromptProfile<IllustriousZoneId> = defineBuiltinProfile({
  id: 'novelai-v4',
  name: 'NovelAI (v3 / v4)',
  shortName: 'NovelAI',
  category: 'anime',
  accentToken: 'rose',
  dialectLabel: 'NovelAI 权重',
  description:
    '适配 NovelAI Diffusion v3 / v4 提示词规范，支持 NAI v4 数值权重 (1.2::tag::) 与 v3 花括号/方括号 ({tag} / [tag]) 自由切换。',
  modelFamily: 'novelai',
  syntaxDialect: 'novelai-v4',
  defaultClientId: 'novelai',
  supportsNegative: true,
  supportsWeights: true,
  guidanceHint:
    'NovelAI 无需反斜杠转义括号，也不使用 ComfyUI 的 (tag:1.2) 语法；右侧输出栏可在 NAI v4 数值权重 (1.2::tag::) 与 NAI v3 花括号 ({tag} / [tag]) 之间一键切换。',
  defaultSyntaxOptions: Object.freeze({
    formatMode: 'space',
    escapeParentheses: false,
    enableBreak: false,
    enableLora: false,
    simplifySingleDynamicOption: false,
    separator: ', ',
    weightSyntax: 'nai-v4',
    artistPrefixMode: 'artist_colon',
    naturalLanguageJoin: false,
  }),
  zones: buildZonesWithOverrides({
    quality: {
      label: '画质与美学修饰',
      labelEn: 'NAI Quality & Aesthetic',
      description: 'NovelAI 常用质量词（如 masterpiece, best quality, very aesthetic, amazing quality）',
    },
    negative: {
      label: 'Undesired Content (负面)',
      labelEn: 'Undesired Content',
      description: '对应 NovelAI 的 Undesired Content 栏位',
    },
  }),
  defaultZoneOrder: ILLUSTRIOUS_ZONE_IDS,
  quickTagGroups: [
    {
      id: 'nai_quality',
      label: 'NovelAI v3 / v4 美学质量词',
      items: [
        { raw: 'masterpiece', zh: '杰作', zoneId: 'quality' },
        { raw: 'best_quality', zh: '最佳画质', zoneId: 'quality' },
        { raw: 'amazing_quality', zh: '惊艳画质', zoneId: 'quality' },
        { raw: 'very_aesthetic', zh: '极高美学', zoneId: 'quality' },
        { raw: 'absurdres', zh: '超高分辨率', zoneId: 'quality' },
        { raw: 'no_text', zh: '无文字', zoneId: 'negative' },
        { raw: 'lowres', zh: '低分辨率', zoneId: 'negative' },
        { raw: 'blurry', zh: '模糊', zoneId: 'negative' },
      ],
    },
  ],
  starterTemplate: [
    { zoneId: 'quality', raw: 'masterpiece', zh: '杰作' },
    { zoneId: 'quality', raw: 'best_quality', zh: '最佳画质' },
    { zoneId: 'quality', raw: 'very_aesthetic', zh: '极高美学' },
    { zoneId: 'subject', raw: '1girl', zh: '1名女性' },
    { zoneId: 'subject', raw: 'solo', zh: '单人' },
    { zoneId: 'appearance', raw: 'long_hair', zh: '长发', weight: 1.15 },
    { zoneId: 'appearance', raw: 'blue_eyes', zh: '蓝瞳' },
    { zoneId: 'action_expression', raw: 'gentle_smile', zh: '温柔微笑' },
    { zoneId: 'scene_lighting', raw: 'sunlight', zh: '日光' },
    { zoneId: 'negative', raw: 'lowres', zh: '低分辨率' },
    { zoneId: 'negative', raw: 'bad_anatomy', zh: '结构异常' },
    { zoneId: 'negative', raw: 'bad_hands', zh: '手部崩坏' },
    { zoneId: 'negative', raw: 'text', zh: '文字' },
    { zoneId: 'negative', raw: 'watermark', zh: '水印' },
  ],
  stylePresets: [
    {
      id: 'nai_v4_standard',
      name: 'NovelAI v4 标准参考',
      tagline: 'euler_ancestral · karras · 28s · CFG 5.0',
      category: 'txt2img',
      tags: ['NAI v4', '标准'],
      objectiveProfile: 'NovelAI 常用 28 步参考配置（可在网页端直接对应 Prompt Guidance 5.0）。',
      params: { width: 832, height: 1216, steps: 28, cfg: 5.0, sampler: 'euler_ancestral', scheduler: 'karras', denoise: 1.0, sNoise: 1.0 },
    },
  ],
  paramSpec: Object.freeze({
    targetPixelBudget: 1_048_576,
    pixelStep: 64,
    minResolution: 512,
    maxResolution: 2048,
    weightStep: 0.05,
    minWeight: 0.1,
    maxWeight: 2.0,
    clipChunkSize: 225,
    tokenEncoderLabel: 'NAI 225',
    defaultParams: Object.freeze({
      width: 832,
      height: 1216,
      steps: 28,
      cfg: 5.0,
      sampler: 'euler_ancestral',
      scheduler: 'karras',
      denoise: 1.0,
      sNoise: 1.0,
    }),
  }),
})

// ============================================================================
// 6. Flux.1 (Dev / Schnell / Krea — Natural Language + No Negative + Guidance)
// ============================================================================
export const FLUX_COMFYUI_PROFILE: BuiltinPromptProfile<IllustriousZoneId> = defineBuiltinProfile({
  id: 'flux-comfyui',
  name: 'Flux.1 (Dev / Schnell)',
  shortName: 'Flux.1',
  category: 'dit_nl',
  accentToken: 'cyan',
  dialectLabel: '自然语言',
  description:
    '适配 Flux.1 Dev / Schnell / Krea 等 T5-XXL 自然语言 DiT 模型：无权重括号、默认无负面轨、以结构化分区拼装流畅英文描述。',
  modelFamily: 'flux',
  syntaxDialect: 'natural-language',
  defaultClientId: 'comfyui',
  supportsNegative: false,
  supportsWeights: false,
  guidanceHint:
    'Flux.1 蒸馏版在 ComfyUI 中通常设 KSampler CFG = 1.0（通过 FluxGuidance 2.5–4.0 控制遵循度），原生不使用 Negative Prompt 且不吃 (tag:1.3) 权重语法；推荐用清晰英文短语或完整句子描述画面。',
  defaultSyntaxOptions: Object.freeze({
    formatMode: 'space',
    escapeParentheses: false,
    enableBreak: false,
    enableLora: false,
    simplifySingleDynamicOption: false,
    separator: ', ',
    weightSyntax: 'none',
    artistPrefixMode: 'none',
    naturalLanguageJoin: true,
  }),
  zones: buildZonesWithOverrides({
    quality: {
      label: '媒介与画面基调',
      labelEn: 'Medium & Aesthetic',
      description: '媒介类型与质感基调（如 candid 35mm film photograph, digital illustration, oil painting）',
    },
    subject: {
      label: '主体与镜头构图',
      labelEn: 'Subject & Camera',
      description: '主体身份、景别与机位（如 medium close-up portrait of a young woman, 85mm lens f/1.8）',
    },
    artist_style: {
      label: '艺术风格与摄影技法',
      labelEn: 'Visual Style & Optics',
      description: '色彩分级、胶片颗粒、笔触风格或渲染质感',
    },
    character: {
      label: '人物设定与身份',
      labelEn: 'Identity & Role',
      description: '年龄、职业、种族或风格化角色设定描述',
    },
    appearance: {
      label: '外貌与服装细节',
      labelEn: 'Appearance & Wardrobe',
      description: '发色发型、面部特征、服装材质剪裁与随身饰品',
    },
    action_expression: {
      label: '姿态、动作与神情',
      labelEn: 'Pose, Action & Expression',
      description: '自然语言描述手部交互、视线落点与微表情',
    },
    scene_lighting: {
      label: '场景、布光与氛围',
      labelEn: 'Environment & Lighting',
      description: '空间层次、前景/背景细节、光源方向与色温氛围',
    },
    negative: {
      label: '负面提示词（Flux 默认不启用）',
      labelEn: 'Negative (Optional)',
      description: 'Flux.1 蒸馏版默认不需要负面词；仅在非蒸馏 / 真 CFG > 1 工作流时使用',
    },
  }),
  defaultZoneOrder: ILLUSTRIOUS_ZONE_IDS,
  quickTagGroups: [
    {
      id: 'flux_medium',
      label: 'Flux 常用媒介与摄影镜头',
      items: [
        { raw: 'candid 35mm film photograph', zh: '35mm 胶片抓拍', zoneId: 'quality' },
        { raw: 'editorial fashion photography', zh: '杂志时尚摄影', zoneId: 'quality' },
        { raw: 'highly detailed digital concept art', zh: '高精数字概念原画', zoneId: 'quality' },
        { raw: 'medium close-up shot on 85mm f/1.8 lens', zh: '85mm f/1.8 中近景', zoneId: 'subject' },
        { raw: 'shallow depth of field with creamy bokeh', zh: '浅景深奶油虚化', zoneId: 'artist_style' },
        { raw: 'natural skin texture and subtle film grain', zh: '自然肤质与胶片颗粒', zoneId: 'artist_style' },
      ],
    },
    {
      id: 'flux_lighting',
      label: 'Flux 常用布光与场景氛围',
      items: [
        { raw: 'warm golden hour sunlight casting long soft shadows', zh: '黄金时刻柔长光影', zoneId: 'scene_lighting' },
        { raw: 'neon-lit rainy cyberpunk street at night with wet reflections', zh: '雨夜霓虹倒影街头', zoneId: 'scene_lighting' },
        { raw: 'soft overcast window light in a cozy studio', zh: '阴天柔和窗光室内', zoneId: 'scene_lighting' },
        { raw: 'volumetric mist and rim lighting', zh: '体积雾与轮廓光', zoneId: 'scene_lighting' },
      ],
    },
  ],
  starterTemplate: [
    { zoneId: 'quality', raw: 'A candid 35mm film photograph', zh: '35mm 胶片抓拍' },
    { zoneId: 'subject', raw: 'medium portrait of a young East Asian woman on a quiet Tokyo street at dusk.', zh: '黄昏东京街头半身人像' },
    { zoneId: 'appearance', raw: 'She has shoulder-length dark hair catching the breeze, wearing an oversized charcoal wool coat and a knit scarf.', zh: '齐肩黑发与大衣围巾' },
    { zoneId: 'action_expression', raw: 'She turns slightly toward the camera with a calm, understated smile.', zh: '微微转身淡然微笑' },
    { zoneId: 'scene_lighting', raw: 'Warm amber shopfront lights glow against the cool blue twilight sky, shot on 85mm f/1.8 with shallow depth of field and subtle film grain.', zh: '冷暖对比黄昏与浅景深' },
  ],
  stylePresets: [
    {
      id: 'flux_dev_standard',
      name: 'Flux.1 Dev 标准',
      tagline: 'euler · simple · 24s · CFG 1.0 (Guidance 3.5)',
      category: 'txt2img',
      tags: ['Flux Dev', '自然语言'],
      objectiveProfile: 'Flux.1 Dev 通用推荐配置；在 ComfyUI 中搭配 FluxGuidance 节点设为 3.0–3.5。',
      params: { width: 1024, height: 1024, steps: 24, cfg: 1.0, sampler: 'euler', scheduler: 'simple', denoise: 1.0, sNoise: 1.0 },
    },
    {
      id: 'flux_dev_portrait',
      name: 'Flux.1 电影人像 (Beta)',
      tagline: 'deis · beta · 28s · CFG 1.0',
      category: 'txt2img',
      tags: ['人像质感', 'Beta'],
      objectiveProfile: 'Beta 调度器在 Flux 人像中通常呈现更自然的皮肤纹理与柔和光影过渡。',
      params: { width: 896, height: 1152, steps: 28, cfg: 1.0, sampler: 'deis', scheduler: 'beta', denoise: 1.0, sNoise: 1.0 },
    },
    {
      id: 'flux_schnell_fast',
      name: 'Flux.1 Schnell 4 步极速',
      tagline: 'euler · simple · 4s · CFG 1.0',
      category: 'debug',
      tags: ['4步极速', 'Schnell'],
      objectiveProfile: 'Flux.1 Schnell 蒸馏极速版，4 步即可完成构图探索。',
      params: { width: 1024, height: 1024, steps: 4, cfg: 1.0, sampler: 'euler', scheduler: 'simple', denoise: 1.0, sNoise: 1.0 },
    },
  ],
  paramSpec: Object.freeze({
    targetPixelBudget: 1_048_576,
    pixelStep: 64,
    minResolution: 512,
    maxResolution: 2048,
    weightStep: 0.05,
    minWeight: 0.1,
    maxWeight: 2.0,
    clipChunkSize: 256,
    tokenEncoderLabel: 'T5 256',
    defaultParams: Object.freeze({
      width: 1024,
      height: 1024,
      steps: 24,
      cfg: 1.0,
      sampler: 'euler',
      scheduler: 'simple',
      denoise: 1.0,
      sNoise: 1.0,
    }),
  }),
})

// ============================================================================
// 7. SD 3.5 / Qwen-Image / HiDream (DiT + LLM Hybrid Natural Language)
// ============================================================================
export const SD35_QWEN_COMFYUI_PROFILE: BuiltinPromptProfile<IllustriousZoneId> = defineBuiltinProfile({
  id: 'sd35-qwen-comfyui',
  name: 'SD 3.5 / Qwen-Image',
  shortName: 'SD3.5 / Qwen',
  category: 'dit_nl',
  accentToken: 'indigo',
  dialectLabel: 'DiT 混写',
  description:
    '适配 Stable Diffusion 3.5 (Large/Medium)、Qwen-Image 与 HiDream 等新一代 DiT 架构，支持自然语言长句、中英文语义与关键视觉词混写。',
  modelFamily: 'sd35',
  syntaxDialect: 'hybrid-natural',
  defaultClientId: 'comfyui',
  supportsNegative: true,
  supportsWeights: false,
  guidanceHint:
    'SD 3.5 与 Qwen-Image 使用 T5 / Qwen 多模态编码器，支持长自然语言描述与文字排版指令（文字请用双引号包裹），保留 Negative Prompt 槽位，推荐 CFG 4.0–5.0 与 euler / sgm_uniform 或 beta。',
  defaultSyntaxOptions: Object.freeze({
    formatMode: 'space',
    escapeParentheses: false,
    enableBreak: false,
    enableLora: false,
    simplifySingleDynamicOption: false,
    separator: ', ',
    weightSyntax: 'none',
    artistPrefixMode: 'none',
    naturalLanguageJoin: true,
  }),
  zones: buildZonesWithOverrides({
    quality: {
      label: '画质基调与媒介',
      labelEn: 'Medium & Fidelity',
      description: '画面媒介、风格基调与文字排版说明（如 poster design, editorial illustration）',
    },
    action_expression: {
      label: '动作、互动与文字内容',
      labelEn: 'Action & Text Layout',
      description: '自然语言描述主体动作与画面中的文字（建议用引号标明需渲染的字样）',
    },
  }),
  defaultZoneOrder: ILLUSTRIOUS_ZONE_IDS,
  quickTagGroups: [
    {
      id: 'sd35_starters',
      label: 'SD 3.5 / Qwen-Image 常用描述词',
      items: [
        { raw: 'ultra-detailed editorial illustration', zh: '高精杂志插画', zoneId: 'quality' },
        { raw: 'photorealistic architectural photography', zh: '写实建筑摄影', zoneId: 'quality' },
        { raw: 'clean typography and balanced poster layout', zh: '清晰排版海报构图', zoneId: 'artist_style' },
        { raw: 'dramatic volumetric lighting with crisp shadows', zh: '戏剧体积光与清晰阴影', zoneId: 'scene_lighting' },
        { raw: 'blurry, low quality, distorted text, deformed hands', zh: '模糊/错字/手部异常', zoneId: 'negative' },
      ],
    },
  ],
  starterTemplate: [
    { zoneId: 'quality', raw: 'A crisp modern editorial illustration', zh: '现代精绘插画' },
    { zoneId: 'subject', raw: 'wide-angle composition of an astronaut standing inside a sunlit botanical conservatory.', zh: '温室中的宇航员广角构图' },
    { zoneId: 'scene_lighting', raw: 'Lush tropical ferns and glass dome reflections bathed in soft morning light, rich color harmony and sharp architectural lines.', zh: '晨光玻璃温室与植物光影' },
    { zoneId: 'negative', raw: 'blurry', zh: '模糊' },
    { zoneId: 'negative', raw: 'low quality', zh: '低画质' },
    { zoneId: 'negative', raw: 'distorted geometry', zh: '几何畸变' },
  ],
  stylePresets: [
    {
      id: 'sd35_large_standard',
      name: 'SD 3.5 Large 标准',
      tagline: 'euler · sgm_uniform · 28s · CFG 4.5',
      category: 'txt2img',
      tags: ['SD 3.5', 'sgm_uniform'],
      objectiveProfile: 'SD 3.5 Large / Medium 经典 sgm_uniform 组合，语义遵循与排版准确度稳定。',
      params: { width: 1024, height: 1024, steps: 28, cfg: 4.5, sampler: 'euler', scheduler: 'sgm_uniform', denoise: 1.0, sNoise: 1.0 },
    },
    {
      id: 'qwen_image_standard',
      name: 'Qwen-Image 精细渲染',
      tagline: 'euler · simple · 32s · CFG 4.0',
      category: 'txt2img',
      tags: ['Qwen-Image', '文字排版'],
      objectiveProfile: '适配 Qwen-Image 的中低 CFG 精细渲染配置，适合复杂场景与中英文文字绘制。',
      params: { width: 1024, height: 1024, steps: 32, cfg: 4.0, sampler: 'euler', scheduler: 'simple', denoise: 1.0, sNoise: 1.0 },
    },
  ],
  paramSpec: Object.freeze({
    targetPixelBudget: 1_048_576,
    pixelStep: 64,
    minResolution: 512,
    maxResolution: 2048,
    weightStep: 0.05,
    minWeight: 0.1,
    maxWeight: 2.0,
    clipChunkSize: 256,
    tokenEncoderLabel: 'T5/LLM 256',
    defaultParams: Object.freeze({
      width: 1024,
      height: 1024,
      steps: 28,
      cfg: 4.5,
      sampler: 'euler',
      scheduler: 'sgm_uniform',
      denoise: 1.0,
      sNoise: 1.0,
    }),
  }),
})

// ============================================================================
// 8. SDXL Realistic / General Photography
// ============================================================================
export const SDXL_REALISTIC_PROFILE: BuiltinPromptProfile<IllustriousZoneId> = defineBuiltinProfile({
  id: 'sdxl-realistic',
  name: 'SDXL 写实 / 综合',
  shortName: 'SDXL 写实',
  category: 'general',
  accentToken: 'emerald',
  dialectLabel: 'SDXL 写实',
  description:
    '适配 Juggernaut XL、RealVisXL 等写实/摄影向 SDXL 模型，强调镜头焦段、真实材质、布光术语与 (tag:1.1) 权重语法。',
  modelFamily: 'sdxl',
  syntaxDialect: 'comfyui-danbooru',
  defaultClientId: 'comfyui',
  supportsNegative: true,
  supportsWeights: true,
  guidanceHint:
    '写实 SDXL 同样基于 ~1MP (64px 对齐) 像素桶，偏好摄影镜头、布光与材质短语而非纯二次元 Danbooru 质量词；常用 dpmpp_2m_sde + karras、30 步、CFG 5.5–6.5。',
  defaultSyntaxOptions: Object.freeze({
    formatMode: 'space',
    escapeParentheses: true,
    enableBreak: true,
    enableLora: true,
    simplifySingleDynamicOption: false,
    separator: ', ',
    weightSyntax: 'comfy',
    artistPrefixMode: 'none',
    naturalLanguageJoin: false,
  }),
  zones: buildZonesWithOverrides({
    quality: {
      label: '摄影画质与胶片基调',
      labelEn: 'Photo Fidelity & Film',
      description: 'RAW 质感、相机型号与胶片色彩（如 RAW photo, DSLR, Kodak Portra 400）',
    },
    artist_style: {
      label: '镜头焦段与色彩风格',
      labelEn: 'Lens & Color Grading',
      description: '焦段、光圈、景深与后期调色风格（如 85mm f/1.4, cinematic color grading）',
    },
  }),
  defaultZoneOrder: ILLUSTRIOUS_ZONE_IDS,
  quickTagGroups: [
    {
      id: 'sdxl_photo',
      label: '写实摄影常用词组',
      items: [
        { raw: 'RAW photo', zh: 'RAW 原片质感', zoneId: 'quality' },
        { raw: 'photorealistic', zh: '照片级写实', zoneId: 'quality' },
        { raw: '8k uhd', zh: '8K 超清细节', zoneId: 'quality' },
        { raw: '85mm f/1.4 lens', zh: '85mm f/1.4 人像镜头', zoneId: 'artist_style' },
        { raw: 'Kodak Portra 400', zh: '柯达 Portra 400 胶片', zoneId: 'artist_style' },
        { raw: 'natural skin pores', zh: '自然皮肤毛孔纹理', zoneId: 'appearance' },
        { raw: 'soft studio rim light', zh: '柔和影棚轮廓光', zoneId: 'scene_lighting' },
        { raw: 'cgi', zh: '排除 CG 塑料感', zoneId: 'negative' },
        { raw: '3d render', zh: '排除 3D 渲染感', zoneId: 'negative' },
        { raw: 'plastic skin', zh: '排除油腻塑料肌', zoneId: 'negative' },
      ],
    },
  ],
  starterTemplate: [
    { zoneId: 'quality', raw: 'RAW photo', zh: 'RAW 原片' },
    { zoneId: 'quality', raw: 'photorealistic', zh: '照片级写实' },
    { zoneId: 'subject', raw: 'close-up portrait of a young woman', zh: '女性近景人像' },
    { zoneId: 'artist_style', raw: '85mm f/1.4 lens', zh: '85mm 大光圈' },
    { zoneId: 'artist_style', raw: 'Kodak Portra 400', zh: 'Portra 400 胶片' },
    { zoneId: 'appearance', raw: 'natural skin texture', zh: '自然肤质' },
    { zoneId: 'scene_lighting', raw: 'soft window light', zh: '柔和窗光' },
    { zoneId: 'scene_lighting', raw: 'shallow depth of field', zh: '浅景深' },
    { zoneId: 'negative', raw: 'cgi', zh: 'CG 感' },
    { zoneId: 'negative', raw: '3d render', zh: '3D 渲染' },
    { zoneId: 'negative', raw: 'plastic skin', zh: '塑料肌' },
    { zoneId: 'negative', raw: 'blurry', zh: '模糊' },
  ],
  stylePresets: [
    {
      id: 'sdxl_real_sde',
      name: '写实摄影质感 (DPM++ 2M SDE)',
      tagline: 'dpmpp_2m_sde · karras · 30s · CFG 5.5',
      category: 'txt2img',
      tags: ['写实摄影', '皮肤肌理'],
      objectiveProfile: 'Juggernaut XL / RealVisXL 常用微肌理人像与静物摄影配置。',
      params: { width: 896, height: 1152, steps: 30, cfg: 5.5, sampler: 'dpmpp_2m_sde', scheduler: 'karras', denoise: 1.0, sNoise: 1.0 },
    },
  ],
  paramSpec: Object.freeze({
    targetPixelBudget: 1_048_576,
    pixelStep: 64,
    minResolution: 512,
    maxResolution: 2048,
    weightStep: 0.05,
    minWeight: 0.1,
    maxWeight: 2.0,
    clipChunkSize: 75,
    tokenEncoderLabel: 'CLIP 75',
    defaultParams: Object.freeze({
      width: 896,
      height: 1152,
      steps: 30,
      cfg: 5.5,
      sampler: 'dpmpp_2m_sde',
      scheduler: 'karras',
      denoise: 1.0,
      sNoise: 1.0,
    }),
  }),
})

// ============================================================================
// 9. SD 1.5 (Classic 512px / ~0.26MP Pixel Budget)
// ============================================================================
export const SD15_COMFYUI_PROFILE: BuiltinPromptProfile<IllustriousZoneId> = defineBuiltinProfile({
  id: 'sd15-comfyui',
  name: 'SD 1.5 (512px 经典)',
  shortName: 'SD 1.5',
  category: 'general',
  accentToken: 'amber',
  dialectLabel: 'SD1.5 标签',
  description:
    '适配经典 Stable Diffusion 1.5 模型（Anything / Counterfeit / Realistic Vision 等），锚定 ~0.26MP (512×512) 像素桶与经典权重/Embedding 生态。',
  modelFamily: 'sd15',
  syntaxDialect: 'comfyui-danbooru',
  defaultClientId: 'comfyui',
  supportsNegative: true,
  supportsWeights: true,
  guidanceHint:
    'SD 1.5 原生训练于 512×512 (~0.26MP) 像素桶，纯文生图直出过大尺寸容易出现多头/肢体重复，建议先 512×768 出图再搭配 Hires.fix 放大；常用 dpmpp_2m + karras 与 CFG 7.0。',
  defaultSyntaxOptions: Object.freeze({
    formatMode: 'space',
    escapeParentheses: true,
    enableBreak: true,
    enableLora: true,
    simplifySingleDynamicOption: false,
    separator: ', ',
    weightSyntax: 'comfy',
    artistPrefixMode: 'none',
    naturalLanguageJoin: false,
  }),
  zones: ILLUSTRIOUS_ZONES,
  defaultZoneOrder: ILLUSTRIOUS_ZONE_IDS,
  quickTagGroups: [
    {
      id: 'sd15_quality',
      label: 'SD 1.5 经典起手与负面',
      items: [
        { raw: 'masterpiece', zh: '杰作', zoneId: 'quality' },
        { raw: 'best_quality', zh: '最佳画质', zoneId: 'quality' },
        { raw: 'highly_detailed', zh: '高细节', zoneId: 'quality' },
        { raw: 'ultra-detailed', zh: '超高细节', zoneId: 'quality' },
        { raw: 'lowres', zh: '低分辨率', zoneId: 'negative' },
        { raw: 'bad_anatomy', zh: '结构异常', zoneId: 'negative' },
        { raw: 'bad_hands', zh: '手部崩坏', zoneId: 'negative' },
        { raw: 'extra_digits', zh: '多余手指', zoneId: 'negative' },
        { raw: 'fewer_digits', zh: '缺少手指', zoneId: 'negative' },
      ],
    },
  ],
  starterTemplate: [
    { zoneId: 'quality', raw: 'masterpiece', zh: '杰作' },
    { zoneId: 'quality', raw: 'best_quality', zh: '最佳画质' },
    { zoneId: 'quality', raw: 'ultra-detailed', zh: '超高细节' },
    { zoneId: 'subject', raw: '1girl', zh: '1名女性' },
    { zoneId: 'subject', raw: 'solo', zh: '单人' },
    { zoneId: 'appearance', raw: 'long_hair', zh: '长发' },
    { zoneId: 'appearance', raw: 'blue_eyes', zh: '蓝瞳' },
    { zoneId: 'action_expression', raw: 'smile', zh: '微笑' },
    { zoneId: 'scene_lighting', raw: 'cinematic_lighting', zh: '电影光影' },
    { zoneId: 'negative', raw: 'lowres', zh: '低分辨率' },
    { zoneId: 'negative', raw: 'bad_anatomy', zh: '结构异常' },
    { zoneId: 'negative', raw: 'bad_hands', zh: '手部崩坏' },
    { zoneId: 'negative', raw: 'worst_quality', zh: '最差画质', weight: 1.2 },
    { zoneId: 'negative', raw: 'low_quality', zh: '低画质', weight: 1.2 },
  ],
  aspectPresets: [
    { id: 'sd15_square', label: '1:1 标准', ratioLabel: '1:1', width: 512, height: 512, tier: 'standard_1mp', orientation: 'square', framingNote: 'SD 1.5 原生 512×512 基准尺寸' },
    { id: 'sd15_portrait_2_3', label: '2:3 竖版', ratioLabel: '2:3', width: 512, height: 768, tier: 'standard_1mp', orientation: 'portrait', framingNote: 'SD 1.5 最稳妥的角色竖图尺寸' },
    { id: 'sd15_portrait_3_4', label: '3:4 半身', ratioLabel: '3:4', width: 512, height: 640, tier: 'standard_1mp', orientation: 'portrait', framingNote: '紧凑肖像比例' },
    { id: 'sd15_land_3_2', label: '3:2 横版', ratioLabel: '3:2', width: 768, height: 512, tier: 'standard_1mp', orientation: 'landscape', framingNote: 'SD 1.5 经典场景横图' },
    { id: 'sd15_hires_portrait', label: '2:3 放大参考', ratioLabel: '2:3', width: 768, height: 1152, tier: 'highres_ref', orientation: 'portrait', framingNote: 'Hires.fix 1.5× 二阶段放大目标' },
    { id: 'sd15_hires_square', label: '1:1 放大参考', ratioLabel: '1:1', width: 768, height: 768, tier: 'highres_ref', orientation: 'square', framingNote: 'Hires.fix 1.5× 正方放大目标' },
  ],
  stylePresets: [
    {
      id: 'sd15_dpm2m_karras',
      name: 'SD 1.5 经典通用 (DPM++ 2M)',
      tagline: 'dpmpp_2m · karras · 25s · CFG 7.0',
      category: 'txt2img',
      tags: ['512px', '经典收敛'],
      objectiveProfile: 'SD 1.5 最经典的快速稳定收敛组合，兼顾二次元与写实微调模型。',
      params: { width: 512, height: 768, steps: 25, cfg: 7.0, sampler: 'dpmpp_2m', scheduler: 'karras', denoise: 1.0, sNoise: 1.0 },
    },
    {
      id: 'sd15_euler_a',
      name: 'SD 1.5 灵动二次元 (Euler a)',
      tagline: 'euler_ancestral · normal · 28s · CFG 7.5',
      category: 'txt2img',
      tags: ['Euler a', '二次元'],
      objectiveProfile: '经典动画线条与柔和色彩，适合 Anything / Counterfeit 系列。',
      params: { width: 512, height: 768, steps: 28, cfg: 7.5, sampler: 'euler_ancestral', scheduler: 'normal', denoise: 1.0, sNoise: 1.0 },
    },
  ],
  paramSpec: Object.freeze({
    targetPixelBudget: 262_144, // 512 x 512 (~0.26MP)
    pixelStep: 64,
    minResolution: 384,
    maxResolution: 1536,
    weightStep: 0.05,
    minWeight: 0.1,
    maxWeight: 2.0,
    clipChunkSize: 75,
    tokenEncoderLabel: 'CLIP 75',
    defaultParams: Object.freeze({
      width: 512,
      height: 768,
      steps: 25,
      cfg: 7.0,
      sampler: 'dpmpp_2m',
      scheduler: 'karras',
      denoise: 1.0,
      sNoise: 1.0,
    }),
  }),
})

export const BUILTIN_PROMPT_PROFILES: readonly BuiltinPromptProfile<ZoneId>[] = Object.freeze([
  ILLUSTRIOUS_COMFYUI_PROFILE,
  ANIMA_COMFYUI_PROFILE,
  NOOBAI_COMFYUI_PROFILE,
  PONY_COMFYUI_PROFILE,
  NOVELAI_V4_PROFILE,
  FLUX_COMFYUI_PROFILE,
  SD35_QWEN_COMFYUI_PROFILE,
  SDXL_REALISTIC_PROFILE,
  SD15_COMFYUI_PROFILE,
])

const BUILTIN_PROFILES: ReadonlyMap<string, BuiltinPromptProfile<ZoneId>> = new Map<
  string,
  BuiltinPromptProfile<ZoneId>
>(BUILTIN_PROMPT_PROFILES.map((p) => [p.id, p]))

export function getBuiltinPromptProfile(profileId: string): BuiltinPromptProfile<ZoneId> | undefined {
  return BUILTIN_PROFILES.get(profileId)
}

export function resolvePromptProfile(profileId?: string | null): BuiltinPromptProfile<ZoneId> {
  if (profileId) {
    const found = BUILTIN_PROFILES.get(profileId)
    if (found) return found
  }
  return ILLUSTRIOUS_COMFYUI_PROFILE
}

export function listBuiltinPromptProfiles(): BuiltinPromptProfile<ZoneId>[] {
  return Array.from(BUILTIN_PROFILES.values())
}

export function getZonePolarity<TZoneId extends string>(
  profile: PromptProfile<TZoneId>,
  zoneId: TZoneId,
): ZonePolarity | undefined {
  return profile.zones.find((z) => z.id === zoneId)?.polarity
}

export function createEmptyPromptDocument<TZoneId extends string>(
  profile: PromptProfile<TZoneId>,
): PromptDocument<TZoneId> {
  const tracks = {} as Record<TZoneId, ZoneTrack<TZoneId>>
  for (const zone of profile.zones) {
    tracks[zone.id] = {
      zoneId: zone.id,
      items: [],
      muted: false,
      collapsed: false,
    }
  }
  return {
    profileId: profile.id,
    zoneOrder: [...profile.defaultZoneOrder],
    tracks,
  }
}
