import type {
  ComfyGenParams,
  ComfySamplerName,
  ComfySchedulerName,
} from '../types'
import { readPngTextChunks } from './pngChunks'
import type {
  ComfyExtractedMetaInfo,
  ComfyTextNodeCandidate,
  ComfyTextRoleHint,
  PngImportParseResult,
} from './types'

interface PromptApiNode {
  class_type?: string
  inputs?: Record<string, unknown>
  _meta?: {
    title?: string
  }
}

type PromptApiGraph = Record<string, PromptApiNode>

interface WorkflowUiNode {
  id: number | string
  type?: string
  title?: string
  widgets_values?: unknown[]
  inputs?: Array<{ name?: string; type?: string; link?: number | null }>
  outputs?: Array<{ name?: string; type?: string; links?: number[] | null }>
}

interface WorkflowUiGraph {
  nodes?: WorkflowUiNode[]
  links?: unknown[][]
}

const VALID_SAMPLERS: ReadonlySet<ComfySamplerName> = new Set([
  'euler',
  'euler_ancestral',
  'heun',
  'dpm_2',
  'dpm_2_ancestral',
  'lms',
  'dpm_fast',
  'dpm_adaptive',
  'dpmpp_2s_ancestral',
  'dpmpp_sde',
  'dpmpp_sde_gpu',
  'dpmpp_2m',
  'dpmpp_2m_sde',
  'dpmpp_2m_sde_gpu',
  'dpmpp_3m_sde',
  'dpmpp_3m_sde_gpu',
  'ddpm',
  'lcm',
  'ddim',
  'uni_pc',
  'uni_pc_bh2',
])

const VALID_SCHEDULERS: ReadonlySet<ComfySchedulerName> = new Set([
  'normal',
  'karras',
  'exponential',
  'sgm_uniform',
  'simple',
  'ddim_uniform',
  'beta',
])

const SAMPLER_CLASS_PATTERNS = [
  'ksampler',
  'samplercustom',
  'facedetailer',
  'detailer',
  'sampler',
]

const TEXT_NODE_CLASS_SET = new Set([
  'cliptextencode',
  'cliptextencodesdxl',
  'cliptextencodesdxlrefiner',
  'cliptextencodeflux',
  'cliptextencodepixartalpha',
  'bnk_cliptextencodeadvanced',
  'smz cliptextencode',
  'wildcardencode',
  'impactwildcardencode',
  'stringliteral',
  'primitivenode',
  'string',
  'text',
  'text multiline',
  'multiline string',
  'cr prompt text',
  'showtext|pysssss',
  'promptcomposertextsingle',
  'efficient loader',
  'eff. loader sdxl',
])

const LATENT_CLASS_PATTERNS = [
  'emptylatentimage',
  'emptysd3latentimage',
  'emptyflux',
  'sdxl empty latent',
  'latentupscale',
  'aspect ratio',
  'efficient loader',
  'eff. loader',
]

const CHECKPOINT_CLASS_PATTERNS = [
  'checkpointloader',
  'unetloader',
  'efficient loader',
  'eff. loader',
]

function isNodeLink(value: unknown): value is [string | number, number] {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    (typeof value[0] === 'string' || typeof value[0] === 'number') &&
    typeof value[1] === 'number'
  )
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return undefined
}

function asNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? value : undefined
}

function normalizeSamplerName(value: unknown): ComfySamplerName | undefined {
  if (typeof value !== 'string') return undefined
  const key = value.trim().toLowerCase() as ComfySamplerName
  return VALID_SAMPLERS.has(key) ? key : undefined
}

function normalizeSchedulerName(value: unknown): ComfySchedulerName | undefined {
  if (typeof value !== 'string') return undefined
  const key = value.trim().toLowerCase() as ComfySchedulerName
  return VALID_SCHEDULERS.has(key) ? key : undefined
}

function safeParseJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T
  } catch {
    // Some ComfyUI custom nodes occasionally serialize NaN / Infinity in metadata
    try {
      const sanitized = raw.replace(/\bNaN\b|\bInfinity\b|\b-Infinity\b/g, 'null')
      return JSON.parse(sanitized) as T
    } catch {
      return null
    }
  }
}

function isSamplerClass(classType: string): boolean {
  const lower = classType.toLowerCase()
  if (
    lower.includes('samplerselect') ||
    lower.includes('samplercustomnoise') ||
    lower.includes('scheduler')
  ) {
    return false
  }
  return SAMPLER_CLASS_PATTERNS.some((p) => lower.includes(p))
}

function isTextCandidateClass(classType: string): boolean {
  const lower = classType.toLowerCase()
  if (TEXT_NODE_CLASS_SET.has(lower)) return true
  if (lower.includes('cliptextencode')) return true
  if (lower.includes('stringliteral') || lower.includes('prompttext')) return true
  if (lower.includes('wildcard') && lower.includes('encode')) return true
  return false
}

function isLatentNodeClass(classType: string): boolean {
  const lower = classType.toLowerCase()
  return LATENT_CLASS_PATTERNS.some((p) => lower.includes(p))
}

function isCheckpointNodeClass(classType: string): boolean {
  const lower = classType.toLowerCase()
  return CHECKPOINT_CLASS_PATTERNS.some((p) => lower.includes(p))
}

function inferRoleFromTitleOrField(
  title: string,
  field: string,
): ComfyTextRoleHint {
  const combined = `${title} ${field}`.toLowerCase()
  if (
    /\bneg(ative)?\b/.test(combined) ||
    combined.includes('负面') ||
    combined.includes('反向')
  ) {
    return 'negative'
  }
  if (
    /\bpos(itive)?\b/.test(combined) ||
    combined.includes('正面') ||
    combined.includes('正向')
  ) {
    return 'positive'
  }
  return 'unknown'
}

function inferRoleFromTextHeuristics(text: string): ComfyTextRoleHint {
  const lower = text.toLowerCase()
  const negativeSignals = [
    'worst quality',
    'worst_quality',
    'low quality',
    'low_quality',
    'lowres',
    'bad anatomy',
    'bad_anatomy',
    'bad hands',
    'bad_hands',
    'extra digits',
    'extra_digits',
    'nsfw',
    'watermark',
    'ugly',
  ]
  let negHits = 0
  for (const sig of negativeSignals) {
    if (lower.includes(sig)) negHits += 1
  }
  if (negHits >= 2) return 'negative'
  return 'unknown'
}

/**
 * Resolves a string value from a Prompt API node input, following upstream string
 * links (e.g. `StringLiteral`, `PrimitiveNode`, `StringConcatenate`).
 */
function resolveStringInput(
  graph: PromptApiGraph,
  value: unknown,
  visited = new Set<string>(),
): { text: string; sourceNodeId?: string } | null {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed ? { text: value } : null
  }

  if (!isNodeLink(value)) return null
  const targetId = String(value[0])
  if (visited.has(targetId)) return null
  visited.add(targetId)

  const node = graph[targetId]
  if (!node || !node.inputs) return null

  const classLower = (node.class_type ?? '').toLowerCase()
  const inputs = node.inputs

  // Handle common string concatenation nodes
  if (
    classLower.includes('concat') &&
    (inputs.string_a !== undefined || inputs.text_a !== undefined)
  ) {
    const a = resolveStringInput(graph, inputs.string_a ?? inputs.text_a, new Set(visited))
    const b = resolveStringInput(graph, inputs.string_b ?? inputs.text_b, new Set(visited))
    const sep = typeof inputs.delimiter === 'string' ? inputs.delimiter : ', '
    const joined = [a?.text?.trim(), b?.text?.trim()].filter(Boolean).join(sep)
    return joined ? { text: joined, sourceNodeId: targetId } : null
  }

  // Standard string-producing input field names
  const candidateFields = [
    'populated_text',
    'string',
    'text',
    'value',
    'prompt',
    'wildcard_text',
    'text_g',
    'text_l',
  ]
  for (const field of candidateFields) {
    const resolved = resolveStringInput(graph, inputs[field], new Set(visited))
    if (resolved) {
      return {
        text: resolved.text,
        sourceNodeId: resolved.sourceNodeId ?? targetId,
      }
    }
  }

  return null
}

/**
 * Resolves a numeric value from a Prompt API input, following `PrimitiveNode` / numeric links.
 */
function resolveNumberInput(
  graph: PromptApiGraph,
  value: unknown,
  visited = new Set<string>(),
): number | undefined {
  const direct = asNumber(value)
  if (direct !== undefined) return direct
  if (!isNodeLink(value)) return undefined
  const targetId = String(value[0])
  if (visited.has(targetId)) return undefined
  visited.add(targetId)

  const node = graph[targetId]
  if (!node?.inputs) return undefined
  for (const field of ['value', 'int', 'float', 'number', 'steps', 'cfg', 'width', 'height']) {
    const found = resolveNumberInput(graph, node.inputs[field], new Set(visited))
    if (found !== undefined) return found
  }
  return undefined
}

/**
 * Traces conditioning links upstream from a sampler input (`positive` or `negative`)
 * to collect all upstream node IDs participating in that conditioning branch.
 */
function traceUpstreamConditioningNodes(
  graph: PromptApiGraph,
  startInput: unknown,
): Set<string> {
  const result = new Set<string>()
  const queue: string[] = []

  if (isNodeLink(startInput)) {
    queue.push(String(startInput[0]))
  }

  while (queue.length > 0) {
    const nodeId = queue.shift()!
    if (result.has(nodeId)) continue
    result.add(nodeId)

    const node = graph[nodeId]
    if (!node?.inputs) continue

    const classLower = (node.class_type ?? '').toLowerCase()
    // Follow conditioning / text / prompt links upstream (avoid wandering into model/clip/vae loaders)
    for (const [key, val] of Object.entries(node.inputs)) {
      if (!isNodeLink(val)) continue
      const keyLower = key.toLowerCase()
      const shouldFollow =
        keyLower.includes('conditioning') ||
        keyLower === 'positive' ||
        keyLower === 'negative' ||
        keyLower === 'text' ||
        keyLower === 'text_g' ||
        keyLower === 'text_l' ||
        keyLower === 'prompt' ||
        keyLower === 'string' ||
        keyLower.startsWith('string_') ||
        keyLower.startsWith('text_') ||
        (classLower.includes('guider') && keyLower === 'cond')

      if (shouldFollow) {
        queue.push(String(val[0]))
      }
    }
  }

  return result
}

function extractFromPromptApiGraph(
  graph: PromptApiGraph,
  imageWidth?: number,
  imageHeight?: number,
): Omit<PngImportParseResult, 'hasPromptMetadata' | 'hasWorkflowMetadata'> {
  const warnings: string[] = []
  const nodeEntries = Object.entries(graph).filter(
    ([, node]) => node && typeof node === 'object' && typeof node.class_type === 'string',
  )

  // 1. Identify sampler nodes and trace conditioning branches
  const samplerNodes: Array<{
    nodeId: string
    node: PromptApiNode
    title: string
    classType: string
    denoise: number | undefined
    priority: number
  }> = []

  // Map nodeId -> role hints & sampler descriptions
  const nodeBranchRoles = new Map<
    string,
    { positive: boolean; negative: boolean; samplers: string[] }
  >()

  const markBranch = (
    nodeIds: Set<string>,
    role: 'positive' | 'negative',
    samplerLabel: string,
  ) => {
    for (const id of nodeIds) {
      let info = nodeBranchRoles.get(id)
      if (!info) {
        info = { positive: false, negative: false, samplers: [] }
        nodeBranchRoles.set(id, info)
      }
      if (role === 'positive') info.positive = true
      else info.negative = true
      const desc = `${samplerLabel} (${role})`
      if (!info.samplers.includes(desc)) {
        info.samplers.push(desc)
      }
    }
  }

  for (const [nodeId, node] of nodeEntries) {
    const classType = node.class_type ?? ''
    if (!isSamplerClass(classType)) continue

    const title = node._meta?.title?.trim() || classType
    const inputs = node.inputs ?? {}
    const denoise = resolveNumberInput(graph, inputs.denoise)
    const lower = classType.toLowerCase()

    // Prefer primary generation samplers (KSampler / KSamplerAdvanced / SamplerCustom with denoise ~ 1.0)
    let priority = 10
    if (lower === 'ksampler' || lower === 'ksampleradvanced') priority = 100
    else if (lower.includes('samplercustom')) priority = 90
    else if (lower.includes('ksampler')) priority = 80
    else if (lower.includes('detailer')) priority = 40

    if (denoise !== undefined && denoise >= 0.95) priority += 20

    samplerNodes.push({ nodeId, node, title, classType, denoise, priority })

    const samplerLabel = `${title} #${nodeId}`
    if (inputs.positive !== undefined) {
      markBranch(
        traceUpstreamConditioningNodes(graph, inputs.positive),
        'positive',
        samplerLabel,
      )
    }
    if (inputs.negative !== undefined) {
      markBranch(
        traceUpstreamConditioningNodes(graph, inputs.negative),
        'negative',
        samplerLabel,
      )
    }

    // SamplerCustomAdvanced connects through a `guider` (e.g. CFGGuider)
    if (isNodeLink(inputs.guider)) {
      const guiderNode = graph[String(inputs.guider[0])]
      if (guiderNode?.inputs) {
        if (guiderNode.inputs.positive !== undefined) {
          markBranch(
            traceUpstreamConditioningNodes(graph, guiderNode.inputs.positive),
            'positive',
            samplerLabel,
          )
        }
        if (guiderNode.inputs.negative !== undefined) {
          markBranch(
            traceUpstreamConditioningNodes(graph, guiderNode.inputs.negative),
            'negative',
            samplerLabel,
          )
        }
      }
    }
  }

  samplerNodes.sort((a, b) => b.priority - a.priority)
  const primarySampler = samplerNodes[0]

  // 2. Discover all text/prompt candidate nodes
  const textNodes: ComfyTextNodeCandidate[] = []
  const consumedSourceIds = new Set<string>()

  const getRoleForNode = (
    nodeId: string,
    title: string,
    field: string,
    text: string,
  ): { roleHint: ComfyTextRoleHint; connectedSamplers: string[] } => {
    const branch = nodeBranchRoles.get(nodeId)
    const connectedSamplers = branch?.samplers ?? []

    if (branch?.positive && !branch?.negative) {
      return { roleHint: 'positive', connectedSamplers }
    }
    if (branch?.negative && !branch?.positive) {
      return { roleHint: 'negative', connectedSamplers }
    }

    const fromMeta = inferRoleFromTitleOrField(title, field)
    if (fromMeta !== 'unknown') {
      return { roleHint: fromMeta, connectedSamplers }
    }

    return {
      roleHint: inferRoleFromTextHeuristics(text),
      connectedSamplers,
    }
  }

  // First pass: CLIPTextEncode / Efficient Loader and conditioning encoders
  for (const [nodeId, node] of nodeEntries) {
    const classType = node.class_type ?? ''
    const lower = classType.toLowerCase()
    const inputs = node.inputs ?? {}
    const title = node._meta?.title?.trim() || classType

    const isEncoder =
      lower.includes('cliptextencode') ||
      lower.includes('wildcardencode') ||
      lower.includes('efficient loader') ||
      lower.includes('eff. loader')

    if (!isEncoder) continue

    // Efficient Loader has explicit `positive` and `negative` string inputs
    if (lower.includes('efficient loader') || lower.includes('eff. loader')) {
      for (const field of ['positive', 'negative'] as const) {
        const resolved = resolveStringInput(graph, inputs[field])
        if (resolved?.text.trim()) {
          if (resolved.sourceNodeId) consumedSourceIds.add(resolved.sourceNodeId)
          const branch = nodeBranchRoles.get(nodeId)
          textNodes.push({
            id: `${nodeId}:${field}`,
            nodeId,
            classType,
            title: `${title} (${field === 'positive' ? 'Positive' : 'Negative'})`,
            field,
            text: resolved.text.trim(),
            roleHint: field,
            connectedSamplers: branch?.samplers ?? [],
            source: 'prompt_api',
          })
        }
      }
      continue
    }

    // CLIPTextEncodeSDXL may carry both `text_g` and `text_l`
    if (inputs.text_g !== undefined || inputs.text_l !== undefined) {
      const resG = resolveStringInput(graph, inputs.text_g)
      const resL = resolveStringInput(graph, inputs.text_l)
      const textG = resG?.text.trim() ?? ''
      const textL = resL?.text.trim() ?? ''

      if (resG?.sourceNodeId) consumedSourceIds.add(resG.sourceNodeId)
      if (resL?.sourceNodeId) consumedSourceIds.add(resL.sourceNodeId)

      if (textG && textL && textG === textL) {
        const { roleHint, connectedSamplers } = getRoleForNode(
          nodeId,
          title,
          'text_g',
          textG,
        )
        textNodes.push({
          id: `${nodeId}:text_g`,
          nodeId,
          classType,
          title,
          field: 'text_g / text_l',
          text: textG,
          roleHint,
          connectedSamplers,
          source: 'prompt_api',
        })
      } else {
        if (textG) {
          const { roleHint, connectedSamplers } = getRoleForNode(
            nodeId,
            title,
            'text_g',
            textG,
          )
          textNodes.push({
            id: `${nodeId}:text_g`,
            nodeId,
            classType,
            title: `${title} (text_g)`,
            field: 'text_g',
            text: textG,
            roleHint,
            connectedSamplers,
            source: 'prompt_api',
          })
        }
        if (textL) {
          const { roleHint, connectedSamplers } = getRoleForNode(
            nodeId,
            title,
            'text_l',
            textL,
          )
          textNodes.push({
            id: `${nodeId}:text_l`,
            nodeId,
            classType,
            title: `${title} (text_l)`,
            field: 'text_l',
            text: textL,
            roleHint,
            connectedSamplers,
            source: 'prompt_api',
          })
        }
      }
      continue
    }

    // Standard CLIPTextEncode / WildcardEncode fields
    const textFields = ['text', 'populated_text', 'prompt', 'wildcard_text']
    for (const field of textFields) {
      if (inputs[field] === undefined) continue
      const resolved = resolveStringInput(graph, inputs[field])
      if (resolved?.text.trim()) {
        if (resolved.sourceNodeId) consumedSourceIds.add(resolved.sourceNodeId)
        const { roleHint, connectedSamplers } = getRoleForNode(
          nodeId,
          title,
          field,
          resolved.text.trim(),
        )
        textNodes.push({
          id: `${nodeId}:${field}`,
          nodeId,
          classType,
          title,
          field,
          text: resolved.text.trim(),
          roleHint,
          connectedSamplers,
          source: 'prompt_api',
        })
        break
      }
    }
  }

  // Second pass: standalone StringLiteral / Text Multiline / CR Prompt Text not already consumed
  for (const [nodeId, node] of nodeEntries) {
    if (consumedSourceIds.has(nodeId)) continue
    const classType = node.class_type ?? ''
    const lower = classType.toLowerCase()
    if (
      lower.includes('cliptextencode') ||
      lower.includes('wildcardencode') ||
      lower.includes('efficient loader') ||
      lower.includes('eff. loader')
    ) {
      continue
    }
    if (!isTextCandidateClass(classType)) continue

    const inputs = node.inputs ?? {}
    const title = node._meta?.title?.trim() || classType

    for (const field of ['string', 'text', 'prompt', 'value']) {
      const text = asNonEmptyString(inputs[field])?.trim()
      if (!text) continue
      const { roleHint, connectedSamplers } = getRoleForNode(
        nodeId,
        title,
        field,
        text,
      )
      textNodes.push({
        id: `${nodeId}:${field}`,
        nodeId,
        classType,
        title,
        field,
        text,
        roleHint,
        connectedSamplers,
        source: 'prompt_api',
      })
      break
    }
  }

  // Sort text candidates: connected positive -> connected negative -> other positive -> other negative -> unknown
  const scoreCandidate = (c: ComfyTextNodeCandidate): number => {
    let score = 0
    if (c.connectedSamplers.length > 0) score += 100
    if (c.roleHint === 'positive') score += 40
    else if (c.roleHint === 'negative') score += 20
    return score
  }
  textNodes.sort((a, b) => scoreCandidate(b) - scoreCandidate(a))

  // Suggest default positive & negative candidates
  const suggestedPositive =
    textNodes.find((c) => c.roleHint === 'positive' && c.connectedSamplers.length > 0) ??
    textNodes.find((c) => c.roleHint === 'positive') ??
    textNodes.find((c) => c.roleHint === 'unknown') ??
    null

  const suggestedNegative =
    textNodes.find(
      (c) =>
        c.id !== suggestedPositive?.id &&
        c.roleHint === 'negative' &&
        c.connectedSamplers.length > 0,
    ) ??
    textNodes.find(
      (c) => c.id !== suggestedPositive?.id && c.roleHint === 'negative',
    ) ??
    null

  // 3. Extract generation parameters
  const extractedParams: Partial<ComfyGenParams> = {}
  const extractedParamSources: Partial<Record<keyof ComfyGenParams, string>> = {}
  const metaInfo: ComfyExtractedMetaInfo = {
    nodeCount: nodeEntries.length,
  }

  if (primarySampler) {
    const inputs = primarySampler.node.inputs ?? {}
    const label = `${primarySampler.title} #${primarySampler.nodeId}`
    metaInfo.samplerNodeTitle = primarySampler.title
    metaInfo.samplerNodeType = primarySampler.classType

    // Seed
    const seed =
      resolveNumberInput(graph, inputs.seed) ??
      resolveNumberInput(graph, inputs.noise_seed)
    if (seed !== undefined) {
      metaInfo.seed = seed
    }

    // Steps
    let steps = resolveNumberInput(graph, inputs.steps)
    if (steps === undefined && isNodeLink(inputs.sigmas)) {
      const schedNode = graph[String(inputs.sigmas[0])]
      if (schedNode?.inputs) {
        steps = resolveNumberInput(graph, schedNode.inputs.steps)
      }
    }
    if (steps !== undefined) {
      extractedParams.steps = Math.round(steps)
      extractedParamSources.steps = label
    }

    // CFG
    let cfg = resolveNumberInput(graph, inputs.cfg)
    if (cfg === undefined && isNodeLink(inputs.guider)) {
      const guiderNode = graph[String(inputs.guider[0])]
      if (guiderNode?.inputs) {
        cfg = resolveNumberInput(graph, guiderNode.inputs.cfg)
      }
    }
    if (cfg !== undefined) {
      extractedParams.cfg = Math.round(cfg * 10) / 10
      extractedParamSources.cfg = label
    }

    // Sampler name
    let samplerName = normalizeSamplerName(inputs.sampler_name)
    if (!samplerName && isNodeLink(inputs.sampler)) {
      const samplerSelectNode = graph[String(inputs.sampler[0])]
      if (samplerSelectNode?.inputs) {
        samplerName = normalizeSamplerName(samplerSelectNode.inputs.sampler_name)
      }
    }
    if (samplerName) {
      extractedParams.sampler = samplerName
      extractedParamSources.sampler = label
    }

    // Scheduler
    let schedulerName = normalizeSchedulerName(inputs.scheduler)
    if (!schedulerName && isNodeLink(inputs.sigmas)) {
      const schedNode = graph[String(inputs.sigmas[0])]
      if (schedNode?.inputs) {
        schedulerName = normalizeSchedulerName(schedNode.inputs.scheduler)
      }
    }
    if (schedulerName) {
      extractedParams.scheduler = schedulerName
      extractedParamSources.scheduler = label
    }

    // Denoise
    let denoise = resolveNumberInput(graph, inputs.denoise)
    if (denoise === undefined && isNodeLink(inputs.sigmas)) {
      const schedNode = graph[String(inputs.sigmas[0])]
      if (schedNode?.inputs) {
        denoise = resolveNumberInput(graph, schedNode.inputs.denoise)
      }
    }
    if (denoise !== undefined) {
      extractedParams.denoise = Math.round(denoise * 100) / 100
      extractedParamSources.denoise = label
    }

    // Optional s_noise (on custom sampler nodes)
    const sNoise = resolveNumberInput(graph, inputs.s_noise)
    if (sNoise !== undefined) {
      extractedParams.sNoise = Math.round(sNoise * 100) / 100
      extractedParamSources.sNoise = label
    }

    // Resolution from sampler's linked latent_image node
    if (isNodeLink(inputs.latent_image)) {
      const latentId = String(inputs.latent_image[0])
      const latentNode = graph[latentId]
      if (latentNode?.inputs) {
        const w =
          resolveNumberInput(graph, latentNode.inputs.width) ??
          resolveNumberInput(graph, latentNode.inputs.empty_latent_width)
        const h =
          resolveNumberInput(graph, latentNode.inputs.height) ??
          resolveNumberInput(graph, latentNode.inputs.empty_latent_height)
        if (w !== undefined && h !== undefined) {
          extractedParams.width = Math.round(w)
          extractedParams.height = Math.round(h)
          const latentLabel = `${latentNode._meta?.title?.trim() || latentNode.class_type || 'Latent'} #${latentId}`
          extractedParamSources.width = latentLabel
          extractedParamSources.height = latentLabel
        }
      }
    }
  } else {
    warnings.push('未检测到标准 KSampler / SamplerCustom 节点，采样参数将保留当前设置')
  }

  // Fallback resolution scan: any EmptyLatentImage / EmptySD3LatentImage node
  if (extractedParams.width === undefined || extractedParams.height === undefined) {
    for (const [nodeId, node] of nodeEntries) {
      const classType = node.class_type ?? ''
      if (!isLatentNodeClass(classType)) continue
      const inputs = node.inputs ?? {}
      const w =
        resolveNumberInput(graph, inputs.width) ??
        resolveNumberInput(graph, inputs.empty_latent_width)
      const h =
        resolveNumberInput(graph, inputs.height) ??
        resolveNumberInput(graph, inputs.empty_latent_height)
      if (w !== undefined && h !== undefined) {
        extractedParams.width = Math.round(w)
        extractedParams.height = Math.round(h)
        const label = `${node._meta?.title?.trim() || classType} #${nodeId}`
        extractedParamSources.width = label
        extractedParamSources.height = label
        break
      }
    }
  }

  // Final resolution fallback: PNG IHDR dimensions
  if (
    (extractedParams.width === undefined || extractedParams.height === undefined) &&
    imageWidth &&
    imageHeight
  ) {
    extractedParams.width = imageWidth
    extractedParams.height = imageHeight
    extractedParamSources.width = 'PNG IHDR'
    extractedParamSources.height = 'PNG IHDR'
  }

  // Checkpoint name metadata (informational)
  for (const [, node] of nodeEntries) {
    const classType = node.class_type ?? ''
    if (!isCheckpointNodeClass(classType)) continue
    const inputs = node.inputs ?? {}
    const ckpt =
      asNonEmptyString(inputs.ckpt_name) ?? asNonEmptyString(inputs.unet_name)
    if (ckpt) {
      metaInfo.checkpoint = ckpt.trim()
      break
    }
  }

  if (textNodes.length === 0) {
    warnings.push('未能从 ComfyUI 节点图中识别到提示词文本节点')
  }

  return {
    ok: true,
    imageWidth,
    imageHeight,
    textNodes,
    suggestedPositiveNodeId: suggestedPositive?.id ?? null,
    suggestedNegativeNodeId: suggestedNegative?.id ?? null,
    extractedParams,
    extractedParamSources,
    metaInfo,
    warnings,
  }
}

/**
 * Fallback parser when a ComfyUI PNG only embeds the UI `workflow` JSON (without API `prompt`).
 */
function extractFromWorkflowUiGraph(
  workflow: WorkflowUiGraph,
  imageWidth?: number,
  imageHeight?: number,
): Omit<PngImportParseResult, 'hasPromptMetadata' | 'hasWorkflowMetadata'> {
  const warnings: string[] = [
    '仅检测到 workflow UI 元数据（缺少 API prompt 块），已基于节点 widgets 进行最佳努力解析',
  ]
  const nodes = Array.isArray(workflow.nodes) ? workflow.nodes : []
  const links = Array.isArray(workflow.links) ? workflow.links : []

  const linkMap = new Map<
    number,
    { originId: string; targetId: string; targetSlot: number }
  >()
  for (const link of links) {
    if (!Array.isArray(link) || link.length < 5) continue
    const linkId = asNumber(link[0])
    if (linkId === undefined) continue
    linkMap.set(linkId, {
      originId: String(link[1]),
      targetId: String(link[3]),
      targetSlot: asNumber(link[4]) ?? 0,
    })
  }

  const nodeRoles = new Map<
    string,
    { positive: boolean; negative: boolean; samplers: string[] }
  >()

  const extractedParams: Partial<ComfyGenParams> = {}
  const extractedParamSources: Partial<Record<keyof ComfyGenParams, string>> = {}
  const metaInfo: ComfyExtractedMetaInfo = {
    nodeCount: nodes.length,
  }

  for (const node of nodes) {
    const type = node.type ?? ''
    const title = node.title?.trim() || type
    const nodeId = String(node.id)
    const widgets = Array.isArray(node.widgets_values) ? node.widgets_values : []

    if (isSamplerClass(type)) {
      // Trace direct positive/negative input links on sampler
      for (const inp of node.inputs ?? []) {
        if (!inp.link) continue
        const link = linkMap.get(inp.link)
        if (!link) continue
        const nameLower = (inp.name ?? '').toLowerCase()
        if (nameLower === 'positive' || nameLower === 'negative') {
          let role = nodeRoles.get(link.originId)
          if (!role) {
            role = { positive: false, negative: false, samplers: [] }
            nodeRoles.set(link.originId, role)
          }
          if (nameLower === 'positive') role.positive = true
          else role.negative = true
          role.samplers.push(`${title} #${nodeId} (${nameLower})`)
        }
      }

      // Standard KSampler widget order: [seed, control_after_generate, steps, cfg, sampler_name, scheduler, denoise]
      if (type === 'KSampler' && widgets.length >= 7) {
        const seed = asNumber(widgets[0])
        const steps = asNumber(widgets[2])
        const cfg = asNumber(widgets[3])
        const sampler = normalizeSamplerName(widgets[4])
        const scheduler = normalizeSchedulerName(widgets[5])
        const denoise = asNumber(widgets[6])
        const label = `${title} #${nodeId}`

        if (seed !== undefined) metaInfo.seed = seed
        if (steps !== undefined) {
          extractedParams.steps = Math.round(steps)
          extractedParamSources.steps = label
        }
        if (cfg !== undefined) {
          extractedParams.cfg = Math.round(cfg * 10) / 10
          extractedParamSources.cfg = label
        }
        if (sampler) {
          extractedParams.sampler = sampler
          extractedParamSources.sampler = label
        }
        if (scheduler) {
          extractedParams.scheduler = scheduler
          extractedParamSources.scheduler = label
        }
        if (denoise !== undefined) {
          extractedParams.denoise = Math.round(denoise * 100) / 100
          extractedParamSources.denoise = label
        }
        metaInfo.samplerNodeTitle = title
        metaInfo.samplerNodeType = type
      }
    }

    if (
      isLatentNodeClass(type) &&
      extractedParams.width === undefined &&
      widgets.length >= 2
    ) {
      const w = asNumber(widgets[0])
      const h = asNumber(widgets[1])
      if (w !== undefined && h !== undefined && w >= 64 && h >= 64) {
        extractedParams.width = Math.round(w)
        extractedParams.height = Math.round(h)
        extractedParamSources.width = `${title} #${nodeId}`
        extractedParamSources.height = `${title} #${nodeId}`
      }
    }

    if (isCheckpointNodeClass(type) && !metaInfo.checkpoint) {
      const firstStr = widgets.find((w) => typeof w === 'string' && w.trim())
      if (typeof firstStr === 'string') {
        metaInfo.checkpoint = firstStr.trim()
      }
    }
  }

  if (
    (extractedParams.width === undefined || extractedParams.height === undefined) &&
    imageWidth &&
    imageHeight
  ) {
    extractedParams.width = imageWidth
    extractedParams.height = imageHeight
    extractedParamSources.width = 'PNG IHDR'
    extractedParamSources.height = 'PNG IHDR'
  }

  const textNodes: ComfyTextNodeCandidate[] = []
  for (const node of nodes) {
    const type = node.type ?? ''
    if (!isTextCandidateClass(type)) continue
    const widgets = Array.isArray(node.widgets_values) ? node.widgets_values : []
    const text = widgets.find((w) => typeof w === 'string' && w.trim().length > 0)
    if (typeof text !== 'string') continue

    const nodeId = String(node.id)
    const title = node.title?.trim() || type
    const roleInfo = nodeRoles.get(nodeId)
    let roleHint: ComfyTextRoleHint = 'unknown'
    if (roleInfo?.positive && !roleInfo.negative) roleHint = 'positive'
    else if (roleInfo?.negative && !roleInfo.positive) roleHint = 'negative'
    else {
      roleHint =
        inferRoleFromTitleOrField(title, 'text') !== 'unknown'
          ? inferRoleFromTitleOrField(title, 'text')
          : inferRoleFromTextHeuristics(text)
    }

    textNodes.push({
      id: `${nodeId}:widget_0`,
      nodeId,
      classType: type,
      title,
      field: 'widgets_values[0]',
      text: text.trim(),
      roleHint,
      connectedSamplers: roleInfo?.samplers ?? [],
      source: 'workflow_ui',
    })
  }

  const suggestedPositive =
    textNodes.find((c) => c.roleHint === 'positive') ??
    textNodes.find((c) => c.roleHint === 'unknown') ??
    null
  const suggestedNegative =
    textNodes.find(
      (c) => c.id !== suggestedPositive?.id && c.roleHint === 'negative',
    ) ?? null

  return {
    ok: true,
    imageWidth,
    imageHeight,
    textNodes,
    suggestedPositiveNodeId: suggestedPositive?.id ?? null,
    suggestedNegativeNodeId: suggestedNegative?.id ?? null,
    extractedParams,
    extractedParamSources,
    metaInfo,
    warnings,
  }
}

/**
 * Parses a ComfyUI-generated PNG binary buffer (`ArrayBuffer` or `Uint8Array`)
 * in pure TypeScript, extracting text nodes, sampler/resolution parameters,
 * and workflow metadata.
 */
export function parseComfyPng(
  input: ArrayBuffer | Uint8Array,
): PngImportParseResult {
  let pngRead
  try {
    pngRead = readPngTextChunks(input)
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'PNG 二进制读取失败',
      hasPromptMetadata: false,
      hasWorkflowMetadata: false,
      textNodes: [],
      suggestedPositiveNodeId: null,
      suggestedNegativeNodeId: null,
      extractedParams: {},
      extractedParamSources: {},
      metaInfo: { nodeCount: 0 },
      warnings: [],
    }
  }

  const rawPrompt = pngRead.textMap.prompt ?? pngRead.textMap.Prompt
  const rawWorkflow = pngRead.textMap.workflow ?? pngRead.textMap.Workflow

  const promptGraph = rawPrompt ? safeParseJson<PromptApiGraph>(rawPrompt) : null
  const workflowGraph = rawWorkflow
    ? safeParseJson<WorkflowUiGraph>(rawWorkflow)
    : null

  const hasPromptMetadata = Boolean(promptGraph && typeof promptGraph === 'object')
  const hasWorkflowMetadata = Boolean(
    workflowGraph && typeof workflowGraph === 'object',
  )

  if (hasPromptMetadata && promptGraph) {
    const parsed = extractFromPromptApiGraph(
      promptGraph,
      pngRead.width,
      pngRead.height,
    )
    return {
      ...parsed,
      hasPromptMetadata: true,
      hasWorkflowMetadata,
    }
  }

  if (hasWorkflowMetadata && workflowGraph) {
    const parsed = extractFromWorkflowUiGraph(
      workflowGraph,
      pngRead.width,
      pngRead.height,
    )
    return {
      ...parsed,
      hasPromptMetadata: false,
      hasWorkflowMetadata: true,
    }
  }

  return {
    ok: false,
    error:
      '未在该 PNG 中检测到 ComfyUI 的 `prompt` 或 `workflow` 元数据块（图片可能已被社交平台/压缩工具剥离元数据，或并非由 ComfyUI 生成）',
    imageWidth: pngRead.width,
    imageHeight: pngRead.height,
    hasPromptMetadata: false,
    hasWorkflowMetadata: false,
    textNodes: [],
    suggestedPositiveNodeId: null,
    suggestedNegativeNodeId: null,
    extractedParams: {},
    extractedParamSources: {},
    metaInfo: { nodeCount: 0 },
    warnings: [],
  }
}
