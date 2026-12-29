import type {
  ComfySamplerName,
  ComfySchedulerName,
  DynamicSyntaxMode,
  PromptClientId,
  SyntaxOptions,
  WeightSyntaxMode,
} from './models'
import type { PromptModelFamily, PromptProfile } from './profile'

export type ClientParamNamingStyle = 'comfyui' | 'webui' | 'novelai'

export interface PromptClientProfile {
  id: PromptClientId
  name: string
  shortName: string
  accentToken: string
  syntaxBadge: string
  description: string
  usageHint: string
  weightSyntax: WeightSyntaxMode
  dynamicSyntax: DynamicSyntaxMode
  escapeParentheses: boolean
  enableBreak: boolean
  enableLora: boolean
  negativeFieldLabel: string
  paramNamingStyle: ClientParamNamingStyle
  nativeModelFamilies: readonly PromptModelFamily[]
}

export type ModelClientCompatibilityStatus = 'native' | 'compatible' | 'uncommon'

export interface ModelClientCompatibility {
  status: ModelClientCompatibilityStatus
  label: string
  note: string
}

export const WEBUI_SAMPLER_DISPLAY_MAP: Partial<Record<ComfySamplerName, string>> = Object.freeze({
  euler: 'Euler',
  euler_ancestral: 'Euler a',
  heun: 'Heun',
  dpm_2: 'DPM2',
  dpm_2_ancestral: 'DPM2 a',
  lms: 'LMS',
  dpm_fast: 'DPM fast',
  dpm_adaptive: 'DPM adaptive',
  dpmpp_2s_ancestral: 'DPM++ 2S a',
  dpmpp_sde: 'DPM++ SDE',
  dpmpp_sde_gpu: 'DPM++ SDE',
  dpmpp_2m: 'DPM++ 2M',
  dpmpp_2m_sde: 'DPM++ 2M SDE',
  dpmpp_2m_sde_gpu: 'DPM++ 2M SDE',
  dpmpp_2m_sde_heun: 'DPM++ 2M SDE Heun',
  dpmpp_3m_sde: 'DPM++ 3M SDE',
  dpmpp_3m_sde_gpu: 'DPM++ 3M SDE',
  ddpm: 'DDPM',
  lcm: 'LCM',
  ddim: 'DDIM',
  uni_pc: 'UniPC',
  uni_pc_bh2: 'UniPC',
  ipndm: 'IPNDM',
  deis: 'DEIS',
})

export const WEBUI_SCHEDULER_DISPLAY_MAP: Partial<Record<ComfySchedulerName, string>> = Object.freeze({
  normal: 'Uniform / Automatic',
  simple: 'Simple',
  karras: 'Karras',
  sgm_uniform: 'SGM Uniform',
  exponential: 'Exponential',
  ddim_uniform: 'DDIM',
  beta: 'Beta',
  linear_quadratic: 'Linear Quadratic',
  kl_optimal: 'KL Optimal',
})

function defineBuiltinClient(client: PromptClientProfile): PromptClientProfile {
  return Object.freeze(client)
}

export const COMFYUI_CLIENT_PROFILE: PromptClientProfile = defineBuiltinClient({
  id: 'comfyui',
  name: 'ComfyUI',
  shortName: 'ComfyUI',
  accentToken: 'emerald',
  syntaxBadge: '(tag:w) · {a|b}',
  description: '节点式工作流标准：原生 (tag:1.15) 权重、\\( \\) 括号转义与 {a|b|c} 动态抽卡，参数名对齐 KSampler 字段。',
  usageHint: 'ComfyUI 原生支持 (tag:1.15) 权重与 {a|b|c} 随机抽卡；LoRA 常规由 LoraLoader 节点加载（亦可开启扩展文本块），参数命名直接对齐 KSampler。',
  weightSyntax: 'comfy',
  dynamicSyntax: 'braces',
  escapeParentheses: true,
  enableBreak: true,
  enableLora: true,
  negativeFieldLabel: 'Negative Prompt',
  paramNamingStyle: 'comfyui',
  nativeModelFamilies: ['illustrious', 'anima', 'noobai', 'pony', 'flux', 'sd35', 'sdxl', 'sd15', 'custom'],
})

export const WEBUI_CLIENT_PROFILE: PromptClientProfile = defineBuiltinClient({
  id: 'webui',
  name: 'A1111 / Forge / reForge',
  shortName: 'WebUI / Forge',
  accentToken: 'sky',
  syntaxBadge: '(tag:w) · BREAK · <lora>',
  description: '传统 WebUI 生态：原生支持 (tag:1.15)、BREAK 75-Token 补齐与行内 <lora:name:w>，参数面板附带 WebUI 显示名对照。',
  usageHint: 'A1111 / Forge / reForge 原生解析 (tag:1.15) 权重、BREAK 75-Token 分块补齐及行内 <lora:name:w> 语法；参数面板已同步显示 WebUI 对应采样器名。',
  weightSyntax: 'comfy',
  dynamicSyntax: 'braces',
  escapeParentheses: true,
  enableBreak: true,
  enableLora: true,
  negativeFieldLabel: 'Negative Prompt',
  paramNamingStyle: 'webui',
  nativeModelFamilies: ['illustrious', 'noobai', 'pony', 'flux', 'sd35', 'sdxl', 'sd15', 'custom'],
})

export const SWARMUI_CLIENT_PROFILE: PromptClientProfile = defineBuiltinClient({
  id: 'swarmui',
  name: 'SwarmUI',
  shortName: 'SwarmUI',
  accentToken: 'indigo',
  syntaxBadge: '(tag:w) · <random:a|b>',
  description: '支持 (tag:1.15) 权重、<lora:name:w> 与 <random:a|b> 宏抽卡，底层兼容 ComfyUI 全系模型与采样器字段。',
  usageHint: 'SwarmUI 采用 (tag:1.15) 加权、<lora:name:w> 与 <random:a|b> 随机选择宏，可直接驱动 ComfyUI 后端运行全系新模型。',
  weightSyntax: 'comfy',
  dynamicSyntax: 'swarm-random',
  escapeParentheses: true,
  enableBreak: false,
  enableLora: true,
  negativeFieldLabel: 'Negative Prompt',
  paramNamingStyle: 'comfyui',
  nativeModelFamilies: ['illustrious', 'anima', 'noobai', 'pony', 'flux', 'sd35', 'sdxl', 'sd15', 'custom'],
})

export const INVOKEAI_CLIENT_PROFILE: PromptClientProfile = defineBuiltinClient({
  id: 'invokeai',
  name: 'InvokeAI (Compel)',
  shortName: 'InvokeAI',
  accentToken: 'amber',
  syntaxBadge: '(tag)1.15 · Compel',
  description: 'InvokeAI Compel 语法：对 SDXL / SD1.5 使用 (tag)1.15 数值加权与 \\( \\) 字面括号转义，LoRA 由侧栏 UI 挂载。',
  usageHint: 'InvokeAI 对 CLIP 系模型采用 Compel 语法 (tag)1.15（字面括号需 \\( \\) 转义）；Flux 等 T5 模型自动走纯文本，LoRA 通过侧栏 UI 添加不写行内标签。',
  weightSyntax: 'invokeai',
  dynamicSyntax: 'braces',
  escapeParentheses: true,
  enableBreak: false,
  enableLora: false,
  negativeFieldLabel: 'Negative Prompt',
  paramNamingStyle: 'comfyui',
  nativeModelFamilies: ['illustrious', 'noobai', 'pony', 'flux', 'sd35', 'sdxl', 'sd15', 'custom'],
})

export const NOVELAI_CLIENT_PROFILE: PromptClientProfile = defineBuiltinClient({
  id: 'novelai',
  name: 'NovelAI Web / API',
  shortName: 'NovelAI Web',
  accentToken: 'rose',
  syntaxBadge: '1.15::tag:: · ||a|b||',
  description: 'NovelAI 官方端规范：v4 数值权重 1.15::tag::（或 v3 {} / []）、||a|b|| 随机抽卡、免转义括号，负面栏为 Undesired Content。',
  usageHint: 'NovelAI 官方端采用 1.15::tag::（v4）或 {tag}/[tag]（v3）权重、||a|b|| 随机选择且无需反斜杠转义括号；负面栏对应 Undesired Content。',
  weightSyntax: 'nai-v4',
  dynamicSyntax: 'nai-bars',
  escapeParentheses: false,
  enableBreak: false,
  enableLora: false,
  negativeFieldLabel: 'Undesired Content',
  paramNamingStyle: 'novelai',
  nativeModelFamilies: ['novelai'],
})

export const PLAIN_API_CLIENT_PROFILE: PromptClientProfile = defineBuiltinClient({
  id: 'plain-api',
  name: '纯文本 / 云端 API',
  shortName: '纯文本 / API',
  accentToken: 'cyan',
  syntaxBadge: '纯文本 · 无语法糖',
  description: '剥离客户端专属权重括号、反斜杠转义、BREAK 与 LoRA 文本块，适合云端 API、DiT 原生直出与跨平台粘贴。',
  usageHint: '纯文本输出模式不附加任何客户端专属权重符号、转义反斜杠或宏标签，动态抽卡直接展开为首条活跃选项。',
  weightSyntax: 'none',
  dynamicSyntax: 'plain-first',
  escapeParentheses: false,
  enableBreak: false,
  enableLora: false,
  negativeFieldLabel: 'Negative Prompt',
  paramNamingStyle: 'comfyui',
  nativeModelFamilies: ['anima', 'flux', 'sd35', 'sdxl', 'illustrious', 'noobai', 'pony', 'sd15', 'custom'],
})

export const BUILTIN_PROMPT_CLIENTS: readonly PromptClientProfile[] = Object.freeze([
  COMFYUI_CLIENT_PROFILE,
  WEBUI_CLIENT_PROFILE,
  SWARMUI_CLIENT_PROFILE,
  INVOKEAI_CLIENT_PROFILE,
  NOVELAI_CLIENT_PROFILE,
  PLAIN_API_CLIENT_PROFILE,
])

const BUILTIN_CLIENTS_MAP: ReadonlyMap<string, PromptClientProfile> = new Map(
  BUILTIN_PROMPT_CLIENTS.map((c) => [c.id, c]),
)

export function getBuiltinPromptClient(clientId: string): PromptClientProfile | undefined {
  return BUILTIN_CLIENTS_MAP.get(clientId)
}

export function resolvePromptClient(clientId?: string | null): PromptClientProfile {
  if (clientId) {
    const found = BUILTIN_CLIENTS_MAP.get(clientId)
    if (found) return found
  }
  return COMFYUI_CLIENT_PROFILE
}

export function listBuiltinPromptClients(): PromptClientProfile[] {
  return Array.from(BUILTIN_CLIENTS_MAP.values())
}

/**
 * Deterministically composes Model-intrinsic prompt semantics (separator, artist prefix,
 * natural-language joining, weight support) with Client-specific syntax conventions
 * (weight dialect, dynamic choice syntax, paren escaping, BREAK, inline LoRA).
 */
export function resolveEffectiveSyntaxOptions<TZoneId extends string>(
  modelProfile: PromptProfile<TZoneId>,
  clientProfile: PromptClientProfile,
): SyntaxOptions {
  const modelDefaults = modelProfile.defaultSyntaxOptions
  const modelSupportsWeights = modelProfile.supportsWeights !== false

  const weightSyntax: WeightSyntaxMode = modelSupportsWeights
    ? clientProfile.weightSyntax
    : 'none'

  const escapeParentheses =
    modelSupportsWeights && weightSyntax !== 'none'
      ? clientProfile.escapeParentheses
      : false

  const enableBreak = modelSupportsWeights ? clientProfile.enableBreak : false

  // ComfyUI keeps model-specific inline LoRA default (e.g. Flux/SD3.5 default false);
  // other clients strictly follow their client capability (NovelAI never emits <lora>).
  const enableLora =
    modelProfile.modelFamily === 'novelai'
      ? false
      : clientProfile.id === 'comfyui'
        ? modelDefaults.enableLora
        : clientProfile.enableLora

  return {
    ...modelDefaults,
    weightSyntax,
    dynamicSyntax: clientProfile.dynamicSyntax,
    escapeParentheses,
    enableBreak,
    enableLora,
  }
}

/**
 * Purely objective Model × Client compatibility descriptor (no subjective lecturing).
 */
export function evaluateModelClientCompatibility<TZoneId extends string>(
  modelProfile: PromptProfile<TZoneId>,
  clientProfile: PromptClientProfile,
): ModelClientCompatibility {
  const family = modelProfile.modelFamily

  if (family === 'novelai' && clientProfile.id === 'novelai') {
    return {
      status: 'native',
      label: '原生匹配',
      note: 'NovelAI 模型与官方端语法完全匹配，已启用 1.15::tag:: 权重、||a|b|| 抽卡与 Undesired Content 栏位。',
    }
  }

  if (family === 'novelai' && clientProfile.id !== 'novelai') {
    return {
      status: 'uncommon',
      label: '语法转换参考',
      note: `NovelAI 闭源模型仅在官方端运行；当前正以 ${clientProfile.shortName} 的语法规范编译词条供跨端复用。`,
    }
  }

  if (clientProfile.id === 'novelai') {
    return {
      status: 'uncommon',
      label: 'NAI 语法预览',
      note: `NovelAI 官方端不支持加载本地 ${modelProfile.shortName ?? modelProfile.name} 底模；当前仅套用 NAI 权重与 ||a|b|| 语法输出。`,
    }
  }

  if (family === 'anima' && (clientProfile.id === 'webui' || clientProfile.id === 'invokeai')) {
    return {
      status: 'compatible',
      label: '需确认扩展支持',
      note: `Anima (Cosmos + Qwen-3) 首发适配 ComfyUI / SwarmUI；在 ${clientProfile.shortName} 中使用前请确认已具备对应 DiT 后端支持。已按模型特性保持纯文本输出。`,
    }
  }

  if (clientProfile.id === 'plain-api') {
    const isDiT = family === 'anima' || family === 'flux' || family === 'sd35'
    return {
      status: isDiT ? 'native' : 'compatible',
      label: isDiT ? '原生纯文本' : '纯文本去糖',
      note: '已剥离权重括号、反斜杠转义、BREAK 与 LoRA 文本块，适合直接粘贴至云端 API 或无语法糖平台。',
    }
  }

  if (modelProfile.supportsWeights === false) {
    return {
      status: 'native',
      label: '原生兼容 (免加权)',
      note: `${modelProfile.shortName ?? modelProfile.name} 使用长文本编码器且默认不依赖权重括号，已结合 ${clientProfile.shortName} 输出规范自动关闭权重包装。`,
    }
  }

  if (clientProfile.nativeModelFamilies.includes(family)) {
    return {
      status: 'native',
      label: '原生兼容',
      note: `${modelProfile.shortName ?? modelProfile.name} × ${clientProfile.shortName} 已对齐权重语法（${clientProfile.syntaxBadge}）与画师/词条格式。`,
    }
  }

  return {
    status: 'compatible',
    label: '常规兼容',
    note: `已结合 ${modelProfile.shortName ?? modelProfile.name} 词条规范与 ${clientProfile.shortName} 客户端语法进行编译。`,
  }
}

export function getClientSamplerDisplayName(
  client: PromptClientProfile,
  sampler: ComfySamplerName,
): string | null {
  if (client.paramNamingStyle !== 'webui') return null
  return WEBUI_SAMPLER_DISPLAY_MAP[sampler] ?? null
}

export function getClientSchedulerDisplayName(
  client: PromptClientProfile,
  scheduler: ComfySchedulerName,
): string | null {
  if (client.paramNamingStyle !== 'webui') return null
  return WEBUI_SCHEDULER_DISPLAY_MAP[scheduler] ?? null
}
