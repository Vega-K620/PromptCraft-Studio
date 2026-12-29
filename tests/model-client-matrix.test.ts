import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import {
  ANIMA_COMFYUI_PROFILE,
  BUILTIN_PROMPT_CLIENTS,
  COMFYUI_CLIENT_PROFILE,
  FLUX_COMFYUI_PROFILE,
  ILLUSTRIOUS_COMFYUI_PROFILE,
  INVOKEAI_CLIENT_PROFILE,
  NOVELAI_CLIENT_PROFILE,
  NOVELAI_V4_PROFILE,
  PLAIN_API_CLIENT_PROFILE,
  PONY_COMFYUI_PROFILE,
  SWARMUI_CLIENT_PROFILE,
  WEBUI_CLIENT_PROFILE,
  createEmptyPromptDocument,
  evaluateModelClientCompatibility,
  getBuiltinPromptClient,
  getClientSamplerDisplayName,
  getClientSchedulerDisplayName,
  parseComfyPrompt,
  resolveEffectiveSyntaxOptions,
  serializeDocument,
} from '@/core'
import { useAppStore } from '@/stores/app'
import { useEditorStore } from '@/stores/editor'
import { useWorkspaceStore } from '@/stores/workspace'
import { createWorkspaceStorage } from '@/utils/storage'

describe('PromptClientProfile registry, Model × Client composition, and multi-client syntax', () => {
  it('registers all 6 mainstream built-in clients with distinct syntax dialects', () => {
    expect(BUILTIN_PROMPT_CLIENTS.map((c) => c.id)).toEqual([
      'comfyui',
      'webui',
      'swarmui',
      'invokeai',
      'novelai',
      'plain-api',
    ])

    for (const client of BUILTIN_PROMPT_CLIENTS) {
      expect(getBuiltinPromptClient(client.id)).toBe(client)
      expect(client.shortName.length).toBeGreaterThan(0)
      expect(client.syntaxBadge.length).toBeGreaterThan(0)
      expect(client.usageHint.length).toBeGreaterThan(0)
    }

    expect(getClientSamplerDisplayName(WEBUI_CLIENT_PROFILE, 'euler_ancestral')).toBe('Euler a')
    expect(getClientSamplerDisplayName(WEBUI_CLIENT_PROFILE, 'dpmpp_2m_sde')).toBe('DPM++ 2M SDE')
    expect(getClientSchedulerDisplayName(WEBUI_CLIENT_PROFILE, 'karras')).toBe('Karras')
    expect(getClientSamplerDisplayName(COMFYUI_CLIENT_PROFILE, 'euler_ancestral')).toBeNull()
  })

  it('composes Model semantics × Client syntax accurately for weighted and non-weighted models', () => {
    // Weighted tag model (Illustrious) adapts to each client's exact syntax rules
    const illuComfy = resolveEffectiveSyntaxOptions(ILLUSTRIOUS_COMFYUI_PROFILE, COMFYUI_CLIENT_PROFILE)
    expect(illuComfy.weightSyntax).toBe('comfy')
    expect(illuComfy.dynamicSyntax).toBe('braces')
    expect(illuComfy.escapeParentheses).toBe(true)

    const illuInvoke = resolveEffectiveSyntaxOptions(ILLUSTRIOUS_COMFYUI_PROFILE, INVOKEAI_CLIENT_PROFILE)
    expect(illuInvoke.weightSyntax).toBe('invokeai')
    expect(illuInvoke.escapeParentheses).toBe(true)
    expect(illuInvoke.enableBreak).toBe(false)
    expect(illuInvoke.enableLora).toBe(false)

    const illuSwarm = resolveEffectiveSyntaxOptions(ILLUSTRIOUS_COMFYUI_PROFILE, SWARMUI_CLIENT_PROFILE)
    expect(illuSwarm.weightSyntax).toBe('comfy')
    expect(illuSwarm.dynamicSyntax).toBe('swarm-random')
    expect(illuSwarm.enableBreak).toBe(false)
    expect(illuSwarm.enableLora).toBe(true)

    const illuPlain = resolveEffectiveSyntaxOptions(ILLUSTRIOUS_COMFYUI_PROFILE, PLAIN_API_CLIENT_PROFILE)
    expect(illuPlain.weightSyntax).toBe('none')
    expect(illuPlain.dynamicSyntax).toBe('plain-first')
    expect(illuPlain.escapeParentheses).toBe(false)
    expect(illuPlain.enableBreak).toBe(false)
    expect(illuPlain.enableLora).toBe(false)

    // Non-weighted DiT models (Anima / Flux) keep weightSyntax='none' & artistPrefixMode while honoring client dynamicSyntax
    const animaSwarm = resolveEffectiveSyntaxOptions(ANIMA_COMFYUI_PROFILE, SWARMUI_CLIENT_PROFILE)
    expect(animaSwarm.weightSyntax).toBe('none')
    expect(animaSwarm.escapeParentheses).toBe(false)
    expect(animaSwarm.artistPrefixMode).toBe('at')
    expect(animaSwarm.naturalLanguageJoin).toBe(true)
    expect(animaSwarm.dynamicSyntax).toBe('swarm-random')
    expect(animaSwarm.enableLora).toBe(true)

    const fluxWebui = resolveEffectiveSyntaxOptions(FLUX_COMFYUI_PROFILE, WEBUI_CLIENT_PROFILE)
    expect(fluxWebui.weightSyntax).toBe('none')
    expect(fluxWebui.escapeParentheses).toBe(false)
    expect(fluxWebui.enableBreak).toBe(false)
    expect(fluxWebui.enableLora).toBe(true)
  })

  it('serializes and round-trip parses InvokeAI Compel, SwarmUI <random>, NovelAI ||a|b||, and Plain API', () => {
    const doc = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
    doc.tracks.character.items.push({
      id: 'c1',
      kind: 'tag',
      raw: 'rem_(re:zero)',
      weight: 1.2,
      muted: false,
    })
    doc.tracks.appearance.items.push(
      {
        id: 't1',
        kind: 'tag',
        raw: 'long_hair',
        weight: 1.15,
        muted: false,
      },
      {
        id: 'd1',
        kind: 'dynamic',
        options: [
          { id: 'o1', raw: 'red_eyes', muted: false },
          { id: 'o2', raw: 'blue_eyes', muted: false },
        ],
        weight: 1.0,
        muted: false,
      },
      { id: 'b1', kind: 'break', muted: false },
      { id: 'l1', kind: 'lora', name: 'anime_style', weight: 0.75, muted: false },
    )

    // 1. InvokeAI Compel: (tag)1.15, escaped parens, no BREAK, no <lora>
    const invokeOut = serializeDocument(
      doc,
      ILLUSTRIOUS_COMFYUI_PROFILE,
      resolveEffectiveSyntaxOptions(ILLUSTRIOUS_COMFYUI_PROFILE, INVOKEAI_CLIENT_PROFILE),
    )
    expect(invokeOut.positive).toBe('(rem \\(re:zero\\))1.2, (long hair)1.15, {red eyes|blue eyes}')

    const invokeParsed = parseComfyPrompt(invokeOut.positive)
    expect(invokeParsed.tokens).toHaveLength(3)
    expect(invokeParsed.tokens[0]?.kind === 'tag' && invokeParsed.tokens[0].raw).toBe('rem (re:zero)')
    expect(invokeParsed.tokens[0]?.kind === 'tag' && invokeParsed.tokens[0].weight).toBe(1.2)
    expect(invokeParsed.tokens[1]?.kind === 'tag' && invokeParsed.tokens[1].raw).toBe('long hair')
    expect(invokeParsed.tokens[1]?.kind === 'tag' && invokeParsed.tokens[1].weight).toBe(1.15)

    // 2. SwarmUI: (tag:1.15), <random:a|b>, <lora>, no BREAK
    const swarmOut = serializeDocument(
      doc,
      ILLUSTRIOUS_COMFYUI_PROFILE,
      resolveEffectiveSyntaxOptions(ILLUSTRIOUS_COMFYUI_PROFILE, SWARMUI_CLIENT_PROFILE),
    )
    expect(swarmOut.positive).toBe(
      '(rem \\(re:zero\\):1.2), (long hair:1.15), <random:red eyes|blue eyes>, <lora:anime_style:0.75>',
    )
    const swarmParsed = parseComfyPrompt(swarmOut.positive)
    expect(swarmParsed.tokens).toHaveLength(4)
    expect(swarmParsed.tokens[2]?.kind).toBe('dynamic')
    if (swarmParsed.tokens[2]?.kind === 'dynamic') {
      expect(swarmParsed.tokens[2].options.map((o) => o.raw)).toEqual(['red eyes', 'blue eyes'])
    }

    // 3. NovelAI Web: 1.2::tag::, unescaped parens, ||a|b||, no BREAK, no <lora>
    const naiOut = serializeDocument(
      doc,
      ILLUSTRIOUS_COMFYUI_PROFILE,
      resolveEffectiveSyntaxOptions(ILLUSTRIOUS_COMFYUI_PROFILE, NOVELAI_CLIENT_PROFILE),
    )
    expect(naiOut.positive).toBe('1.2::rem (re:zero)::, 1.15::long hair::, ||red eyes|blue eyes||')
    const naiParsed = parseComfyPrompt(naiOut.positive)
    expect(naiParsed.tokens).toHaveLength(3)
    expect(naiParsed.tokens[2]?.kind).toBe('dynamic')
    if (naiParsed.tokens[2]?.kind === 'dynamic') {
      expect(naiParsed.tokens[2].options.map((o) => o.raw)).toEqual(['red eyes', 'blue eyes'])
    }

    // 4. Plain API: no weights, no escapes, first active dynamic option, no BREAK/LoRA
    const plainOut = serializeDocument(
      doc,
      ILLUSTRIOUS_COMFYUI_PROFILE,
      resolveEffectiveSyntaxOptions(ILLUSTRIOUS_COMFYUI_PROFILE, PLAIN_API_CLIENT_PROFILE),
    )
    expect(plainOut.positive).toBe('rem (re:zero), long hair, red eyes')
  })

  it('evaluates objective Model × Client compatibility statuses accurately', () => {
    expect(
      evaluateModelClientCompatibility(ILLUSTRIOUS_COMFYUI_PROFILE, COMFYUI_CLIENT_PROFILE).status,
    ).toBe('native')
    expect(
      evaluateModelClientCompatibility(NOVELAI_V4_PROFILE, NOVELAI_CLIENT_PROFILE).status,
    ).toBe('native')
    expect(
      evaluateModelClientCompatibility(ILLUSTRIOUS_COMFYUI_PROFILE, NOVELAI_CLIENT_PROFILE).status,
    ).toBe('uncommon')
    expect(
      evaluateModelClientCompatibility(NOVELAI_V4_PROFILE, COMFYUI_CLIENT_PROFILE).status,
    ).toBe('uncommon')
    expect(
      evaluateModelClientCompatibility(ANIMA_COMFYUI_PROFILE, WEBUI_CLIENT_PROFILE).status,
    ).toBe('compatible')
    expect(
      evaluateModelClientCompatibility(FLUX_COMFYUI_PROFILE, PLAIN_API_CLIENT_PROFILE).status,
    ).toBe('native')
  })
})

describe('Model × Client workspace store flows & persistence', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('preserves tokens when switching clients, auto-matches client on uncommon model switch, and restores saved client per model', async () => {
    const storage = createWorkspaceStorage({
      indexedDBFactory: null,
      allowLocalStorageFallback: false,
    })
    const app = useAppStore()
    const editor = useEditorStore()
    const workspace = useWorkspaceStore()

    await workspace.hydrateFromStorage(storage)
    expect(app.activeProfileId).toBe(ILLUSTRIOUS_COMFYUI_PROFILE.id)
    expect(app.activeClientId).toBe('comfyui')

    // Build a prompt with weighted tag + dynamic block + BREAK + LoRA
    editor.addTagToken('appearance', { raw: 'long_hair', weight: 1.15 })
    editor.addDynamicToken('appearance', [
      { raw: 'red_eyes' },
      { raw: 'blue_eyes' },
    ])
    editor.addBreakToken('appearance')
    editor.addLoraToken('appearance', { name: 'cel_v2', weight: 0.8 })

    expect(editor.serializedOutput.positive).toBe(
      '(long hair:1.15), {red eyes|blue eyes}, BREAK, <lora:cel_v2:0.8>',
    )

    // Switch client -> InvokeAI (tokens stay intact, output reformats immediately!)
    await workspace.switchClient('invokeai')
    expect(app.activeClientId).toBe('invokeai')
    expect(editor.documentStats.totalTokens).toBe(4)
    expect(editor.serializedOutput.positive).toBe('(long hair)1.15, {red eyes|blue eyes}')

    // Switch client -> SwarmUI
    await workspace.switchClient('swarmui')
    expect(editor.serializedOutput.positive).toBe(
      '(long hair:1.15), <random:red eyes|blue eyes>, <lora:cel_v2:0.8>',
    )

    // Switch client -> WebUI / Forge
    await workspace.switchClient('webui')
    expect(editor.serializedOutput.positive).toBe(
      '(long hair:1.15), {red eyes|blue eyes}, BREAK, <lora:cel_v2:0.8>',
    )

    // Create a snapshot under Illustrious × WebUI
    const snap = await workspace.createSnapshot('WebUI 基线')
    expect(snap.clientId).toBe('webui')

    // Switch to Pony V6 (compatible with WebUI -> keeps WebUI!)
    const swPony = await workspace.switchProfile(PONY_COMFYUI_PROFILE.id)
    expect(swPony.autoSwitchedClient).toBe(false)
    expect(app.activeClientId).toBe('webui')

    // Switch to NovelAI (uncommon with WebUI -> auto-switches to NovelAI Web!)
    const swNai = await workspace.switchProfile(NOVELAI_V4_PROFILE.id)
    expect(swNai.autoSwitchedClient).toBe(true)
    expect(app.activeClientId).toBe('novelai')
    expect(editor.client.negativeFieldLabel).toBe('Undesired Content')

    // Switch back to Illustrious -> restores saved Illustrious draft AND its saved WebUI client!
    const swBack = await workspace.switchProfile(ILLUSTRIOUS_COMFYUI_PROFILE.id)
    expect(swBack.restoredDraft).toBe(true)
    expect(app.activeClientId).toBe('webui')
    expect(editor.documentStats.totalTokens).toBe(4)

    // Switch to Plain API and rollback snapshot -> restores WebUI client from snapshot
    await workspace.switchClient('plain-api')
    expect(editor.serializedOutput.positive).toBe('long hair, red eyes')
    expect(workspace.rollbackToSnapshot(snap.id)).toBe(true)
    expect(app.activeClientId).toBe('webui')
  })
})
