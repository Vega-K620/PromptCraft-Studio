import {
  ILLUSTRIOUS_ZONE_IDS,
  type IllustriousZoneId,
  type PromptDocument,
  type SyntaxOptions,
  type ZonePolarity,
  type ZoneTrack,
} from './models'
import type { PromptProfile, ZoneDefinition } from './profile'

export const DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS: Readonly<SyntaxOptions> = Object.freeze({
  formatMode: 'space',
  escapeParentheses: true,
  enableBreak: true,
  enableLora: true,
  simplifySingleDynamicOption: false,
  separator: ', ',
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

export const ILLUSTRIOUS_COMFYUI_PROFILE: PromptProfile<IllustriousZoneId> = Object.freeze({
  id: 'illustrious-comfyui',
  name: 'Illustrious (ComfyUI)',
  description:
    '深度适配 Illustrious SDXL / Danbooru 标签体系与 ComfyUI 原生/扩展提示词语法工作流。',
  modelFamily: 'illustrious',
  syntaxDialect: 'comfyui-danbooru',
  defaultSyntaxOptions: DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS,
  zones: ILLUSTRIOUS_ZONES,
  defaultZoneOrder: ILLUSTRIOUS_ZONE_IDS,
  paramSpec: Object.freeze({
    targetPixelBudget: 1_048_576, // 1024 x 1024 (~1MP)
    pixelStep: 64,
    minResolution: 512,
    maxResolution: 2048,
    weightStep: 0.05,
    minWeight: 0.1,
    maxWeight: 2.0,
    clipChunkSize: 75,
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

const BUILTIN_PROFILES: ReadonlyMap<string, PromptProfile<string>> = new Map<
  string,
  PromptProfile<string>
>([[ILLUSTRIOUS_COMFYUI_PROFILE.id, ILLUSTRIOUS_COMFYUI_PROFILE]])

export function getBuiltinPromptProfile(profileId: string): PromptProfile<string> | undefined {
  return BUILTIN_PROFILES.get(profileId)
}

export function listBuiltinPromptProfiles(): PromptProfile<string>[] {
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
