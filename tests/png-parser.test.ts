import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import {
  buildDocumentFromClassifiedItems,
  classifyComfyPrompts,
  inflateZlib,
  isPngBuffer,
  parseComfyPng,
  readPngTextChunks,
  type CuratedTagEntry,
  type DanbooruIndexEntry,
  type ZoneId,
} from '@/core'

// -----------------------------------------------------------------------------
// Real PNG Binary Fixture Builder (with valid signature, IHDR, CRC32 & chunks)
// -----------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function uint32BE(value: number): Uint8Array {
  return new Uint8Array([
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ])
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

function makeChunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = new TextEncoder().encode(type)
  const crcInput = concatBytes([typeBytes, data])
  const crc = uint32BE(crc32(crcInput))
  return concatBytes([uint32BE(data.length), typeBytes, data, crc])
}

function makeIhdrChunk(width: number, height: number): Uint8Array {
  const data = concatBytes([
    uint32BE(width),
    uint32BE(height),
    new Uint8Array([8, 2, 0, 0, 0]), // 8-bit RGB
  ])
  return makeChunk('IHDR', data)
}

function makeTEXtChunk(keyword: string, text: string): Uint8Array {
  const encoder = new TextEncoder()
  return makeChunk(
    'tEXt',
    concatBytes([encoder.encode(keyword), new Uint8Array([0]), encoder.encode(text)]),
  )
}

function makeITXtChunk(
  keyword: string,
  text: string,
  compressed: boolean,
  languageTag = '',
  translatedKeyword = '',
): Uint8Array {
  const encoder = new TextEncoder()
  const rawTextBytes = encoder.encode(text)
  const payloadBytes = compressed ? new Uint8Array(deflateSync(rawTextBytes)) : rawTextBytes
  return makeChunk(
    'iTXt',
    concatBytes([
      encoder.encode(keyword),
      new Uint8Array([0, compressed ? 1 : 0, 0]),
      encoder.encode(languageTag),
      new Uint8Array([0]),
      encoder.encode(translatedKeyword),
      new Uint8Array([0]),
      payloadBytes,
    ]),
  )
}

function makeZTXtChunk(keyword: string, text: string): Uint8Array {
  const encoder = new TextEncoder()
  const compressed = new Uint8Array(deflateSync(encoder.encode(text)))
  return makeChunk(
    'zTXt',
    concatBytes([encoder.encode(keyword), new Uint8Array([0, 0]), compressed]),
  )
}

function buildPngFixture(
  width: number,
  height: number,
  extraChunks: Uint8Array[],
): Uint8Array {
  const signature = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  return concatBytes([
    signature,
    makeIhdrChunk(width, height),
    ...extraChunks,
    makeChunk('IEND', new Uint8Array(0)),
  ])
}

// Load real public catalog JSONs for classifier accuracy tests
function loadRealCatalog(): {
  curatedEntries: CuratedTagEntry<ZoneId>[]
  danbooruIndex: DanbooruIndexEntry<ZoneId>[]
} {
  const curatedRaw = JSON.parse(
    readFileSync(resolve(process.cwd(), 'public/data/curated-zones.json'), 'utf-8'),
  ) as { entries: CuratedTagEntry<ZoneId>[] }
  const indexRaw = JSON.parse(
    readFileSync(resolve(process.cwd(), 'public/data/danbooru-index.json'), 'utf-8'),
  ) as { entries: DanbooruIndexEntry<ZoneId>[] }
  return {
    curatedEntries: curatedRaw.entries,
    danbooruIndex: indexRaw.entries,
  }
}

describe('core/png-parser — binary chunk & zlib inflation', () => {
  it('decompresses real zlib streams (fixed & dynamic Huffman, UTF-8 JSON)', () => {
    const smallPayload = 'masterpiece, best quality, 1girl'
    const smallDeflated = new Uint8Array(deflateSync(Buffer.from(smallPayload, 'utf-8')))
    expect(new TextDecoder().decode(inflateZlib(smallDeflated))).toBe(smallPayload)

    // Large repetitive JSON triggers dynamic Huffman + LZ77 back-references
    const largeObj = {
      nodes: Array.from({ length: 45 }, (_, idx) => ({
        id: String(idx + 1),
        class_type: idx % 2 === 0 ? 'CLIPTextEncode' : 'KSampler',
        title: `测试节点 #${idx + 1} — Illustrious ComfyUI 工作流`,
        text: 'masterpiece, best quality, very aesthetic, 1girl, silver hair, blue eyes, golden hour',
      })),
    }
    const largeJson = JSON.stringify(largeObj)
    const largeDeflated = new Uint8Array(deflateSync(Buffer.from(largeJson, 'utf-8')))
    expect(new TextDecoder().decode(inflateZlib(largeDeflated))).toBe(largeJson)
  })

  it('reads IHDR, tEXt, uncompressed iTXt, zlib-compressed iTXt, and zTXt chunks', () => {
    const png = buildPngFixture(832, 1216, [
      makeTEXtChunk('Comment', 'plain tEXt comment'),
      makeITXtChunk('workflow', '{"nodes":[],"中文":"测试"}', false, 'zh-CN', '工作流'),
      makeITXtChunk('prompt', '{"1":{"class_type":"KSampler"}}', true),
      makeZTXtChunk('extra', 'compressed zTXt payload'),
    ])

    expect(isPngBuffer(png)).toBe(true)
    const res = readPngTextChunks(png)
    expect(res.width).toBe(832)
    expect(res.height).toBe(1216)
    expect(res.textMap.Comment).toBe('plain tEXt comment')
    expect(res.textMap.workflow).toBe('{"nodes":[],"中文":"测试"}')
    expect(res.textMap.prompt).toBe('{"1":{"class_type":"KSampler"}}')
    expect(res.textMap.extra).toBe('compressed zTXt payload')
    expect(res.chunks.find((c) => c.keyword === 'prompt')?.compressed).toBe(true)
  })

  it('rejects non-PNG binary buffers gracefully', () => {
    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
    expect(isPngBuffer(fakeJpeg)).toBe(false)
    const result = parseComfyPng(fakeJpeg)
    expect(result.ok).toBe(false)
    expect(result.error).toContain('PNG')
  })
})

describe('core/png-parser — ComfyUI graph & parameter extraction', () => {
  it('extracts multi-CLIPTextEncode candidates, KSampler wiring, and ComfyGenParams from tEXt prompt', () => {
    const promptApi = {
      '4': {
        class_type: 'CheckpointLoaderSimple',
        inputs: { ckpt_name: 'illustriousXL_v10.safetensors' },
      },
      '5': {
        class_type: 'EmptyLatentImage',
        inputs: { width: 896, height: 1152, batch_size: 1 },
      },
      '6': {
        class_type: 'CLIPTextEncode',
        _meta: { title: 'Main Positive Prompt' },
        inputs: {
          text: 'masterpiece, best quality, 1girl, silver hair, (cinematic lighting:1.15)',
          clip: ['4', 1],
        },
      },
      '7': {
        class_type: 'CLIPTextEncode',
        _meta: { title: 'Main Negative Prompt' },
        inputs: {
          text: 'worst quality, low quality, bad hands',
          clip: ['4', 1],
        },
      },
      '12': {
        class_type: 'CLIPTextEncode',
        _meta: { title: 'Backup Draft Prompt' },
        inputs: {
          text: 'masterpiece, 1boy, sunset, rooftop',
          clip: ['4', 1],
        },
      },
      '3': {
        class_type: 'KSampler',
        _meta: { title: 'Primary KSampler' },
        inputs: {
          seed: 421337,
          steps: 30,
          cfg: 6.0,
          sampler_name: 'dpmpp_2m_sde',
          scheduler: 'karras',
          denoise: 1.0,
          model: ['4', 0],
          positive: ['6', 0],
          negative: ['7', 0],
          latent_image: ['5', 0],
        },
      },
    }

    const png = buildPngFixture(896, 1152, [
      makeTEXtChunk('prompt', JSON.stringify(promptApi)),
    ])
    const parsed = parseComfyPng(png)

    expect(parsed.ok).toBe(true)
    expect(parsed.hasPromptMetadata).toBe(true)
    expect(parsed.textNodes).toHaveLength(3)
    expect(parsed.suggestedPositiveNodeId).toBe('6:text')
    expect(parsed.suggestedNegativeNodeId).toBe('7:text')

    const posNode = parsed.textNodes.find((n) => n.id === '6:text')
    const negNode = parsed.textNodes.find((n) => n.id === '7:text')
    const backupNode = parsed.textNodes.find((n) => n.id === '12:text')
    expect(posNode?.roleHint).toBe('positive')
    expect(posNode?.connectedSamplers[0]).toContain('Primary KSampler #3 (positive)')
    expect(negNode?.roleHint).toBe('negative')
    expect(backupNode?.connectedSamplers).toHaveLength(0)

    expect(parsed.extractedParams).toEqual({
      width: 896,
      height: 1152,
      steps: 30,
      cfg: 6.0,
      sampler: 'dpmpp_2m_sde',
      scheduler: 'karras',
      denoise: 1.0,
    })
    expect(parsed.metaInfo.checkpoint).toBe('illustriousXL_v10.safetensors')
    expect(parsed.metaInfo.seed).toBe(421337)
  })

  it('traces StringLiteral -> CLIPTextEncodeSDXL -> ConditioningCombine -> SamplerCustom + EmptySD3LatentImage in compressed iTXt', () => {
    const promptApi = {
      '10': {
        class_type: 'StringLiteral',
        _meta: { title: 'Positive Global Text' },
        inputs: { string: 'masterpiece, 1girl, rem_\\(re:zero\\), blue hair' },
      },
      '11': {
        class_type: 'CLIPTextEncodeSDXL',
        _meta: { title: 'SDXL Positive' },
        inputs: {
          text_g: ['10', 0],
          text_l: '1girl, maid outfit, smiling',
        },
      },
      '12': {
        class_type: 'ConditioningCombine',
        inputs: {
          conditioning_1: ['11', 0],
        },
      },
      '13': {
        class_type: 'CLIPTextEncode',
        _meta: { title: 'Negative' },
        inputs: { text: 'worst quality, lowres' },
      },
      '14': {
        class_type: 'EmptySD3LatentImage',
        inputs: { width: 1024, height: 1024 },
      },
      '15': {
        class_type: 'SamplerCustom',
        _meta: { title: 'Custom Sampler' },
        inputs: {
          noise_seed: 99999,
          cfg: 5.5,
          steps: 26,
          sampler_name: 'euler_ancestral',
          scheduler: 'sgm_uniform',
          denoise: 0.85,
          s_noise: 1.05,
          positive: ['12', 0],
          negative: ['13', 0],
          latent_image: ['14', 0],
        },
      },
    }

    const png = buildPngFixture(1024, 1024, [
      makeITXtChunk('prompt', JSON.stringify(promptApi), true),
    ])
    const parsed = parseComfyPng(png)

    expect(parsed.ok).toBe(true)
    // Distinct text_g (resolved from StringLiteral #10) and text_l both exposed as selectable candidates
    expect(parsed.textNodes.some((n) => n.id === '11:text_g' && n.text.includes('rem_\\(re:zero\\)'))).toBe(true)
    expect(parsed.textNodes.some((n) => n.id === '11:text_l' && n.text.includes('maid outfit'))).toBe(true)
    expect(parsed.suggestedPositiveNodeId).toBe('11:text_g')
    expect(parsed.suggestedNegativeNodeId).toBe('13:text')
    expect(parsed.extractedParams).toEqual({
      width: 1024,
      height: 1024,
      steps: 26,
      cfg: 5.5,
      sampler: 'euler_ancestral',
      scheduler: 'sgm_uniform',
      denoise: 0.85,
      sNoise: 1.05,
    })
  })

  it('falls back to workflow UI JSON when prompt API chunk is absent', () => {
    const workflowUi = {
      nodes: [
        {
          id: 1,
          type: 'CLIPTextEncode',
          title: 'Positive',
          widgets_values: ['masterpiece, 1girl, golden hour'],
          outputs: [{ name: 'CONDITIONING', links: [101] }],
        },
        {
          id: 2,
          type: 'CLIPTextEncode',
          title: 'Negative',
          widgets_values: ['worst quality, lowres'],
          outputs: [{ name: 'CONDITIONING', links: [102] }],
        },
        {
          id: 3,
          type: 'EmptyLatentImage',
          widgets_values: [768, 1344, 1],
        },
        {
          id: 4,
          type: 'KSampler',
          title: 'KSampler',
          inputs: [
            { name: 'positive', link: 101 },
            { name: 'negative', link: 102 },
          ],
          widgets_values: [123456, 'fixed', 24, 5.0, 'euler', 'normal', 1.0],
        },
      ],
      links: [
        [101, 1, 0, 4, 1, 'CONDITIONING'],
        [102, 2, 0, 4, 2, 'CONDITIONING'],
      ],
    }

    const png = buildPngFixture(768, 1344, [
      makeTEXtChunk('workflow', JSON.stringify(workflowUi)),
    ])
    const parsed = parseComfyPng(png)

    expect(parsed.ok).toBe(true)
    expect(parsed.hasPromptMetadata).toBe(false)
    expect(parsed.hasWorkflowMetadata).toBe(true)
    expect(parsed.textNodes).toHaveLength(2)
    expect(parsed.suggestedPositiveNodeId).toBe('1:widget_0')
    expect(parsed.suggestedNegativeNodeId).toBe('2:widget_0')
    expect(parsed.extractedParams).toMatchObject({
      width: 768,
      height: 1344,
      steps: 24,
      cfg: 5.0,
      sampler: 'euler',
      scheduler: 'normal',
      denoise: 1.0,
    })
  })

  it('reports a clean error when PNG has no ComfyUI metadata chunks', () => {
    const png = buildPngFixture(512, 512, [makeTEXtChunk('Author', 'Someone')])
    const parsed = parseComfyPng(png)
    expect(parsed.ok).toBe(false)
    expect(parsed.imageWidth).toBe(512)
    expect(parsed.imageHeight).toBe(512)
    expect(parsed.error).toContain('prompt')
  })
})

describe('core/png-parser — Smart 8-zone classifier', () => {
  it('classifies real ComfyUI prompts into 8 standard zones with syntax preservation and heuristics', () => {
    const catalog = loadRealCatalog()

    const positive = [
      'masterpiece',
      'best quality',
      'newest',
      '1girl',
      'upper body',
      'anime coloring',
      'artist:unseen_painter',
      'rem_\\(re:zero\\)',
      'custom_hero_\\(original_game\\)',
      'long silver hair',
      'blue eyes',
      '{white dress|maid outfit}',
      'looking at viewer',
      '>_<',
      '(cinematic lighting:1.15)',
      'golden hour',
      'BREAK',
      '<lora:illustrious_detail:0.75>',
      'totally_unknown_custom_concept_xyz',
    ].join(', ')

    const negative = 'worst quality, lowres, bad hands, (watermark:1.2)'

    const result = classifyComfyPrompts(
      { positiveText: positive, negativeText: negative },
      catalog,
    )

    const findByRaw = (rawPart: string) =>
      result.items.find(
        (i) => i.token.kind === 'tag' && i.token.raw.toLowerCase().includes(rawPart),
      )

    expect(findByRaw('masterpiece')?.zoneId).toBe('quality')
    expect(findByRaw('newest')?.zoneId).toBe('quality')
    expect(findByRaw('1girl')?.zoneId).toBe('subject')
    expect(findByRaw('upper body')?.zoneId).toBe('subject')
    expect(findByRaw('anime coloring')?.zoneId).toBe('artist_style')
    expect(findByRaw('artist:unseen_painter')?.zoneId).toBe('artist_style')
    expect(findByRaw('rem_(re:zero)')?.zoneId).toBe('character')
    expect(findByRaw('custom_hero_(original_game)')?.zoneId).toBe('character')
    expect(findByRaw('blue eyes')?.zoneId).toBe('appearance')
    expect(findByRaw('looking at viewer')?.zoneId).toBe('action_expression')
    expect(findByRaw('>_<')?.zoneId).toBe('action_expression')
    expect(findByRaw('cinematic lighting')?.zoneId).toBe('scene_lighting')
    expect(findByRaw('cinematic lighting')?.token).toMatchObject({
      kind: 'tag',
      weight: 1.15,
    })
    expect(findByRaw('golden hour')?.zoneId).toBe('scene_lighting')

    // Dynamic, BREAK, LoRA
    const dynItem = result.items.find((i) => i.token.kind === 'dynamic')
    expect(dynItem?.zoneId).toBe('appearance')
    const loraItem = result.items.find((i) => i.token.kind === 'lora')
    expect(loraItem?.zoneId).toBe('artist_style')
    expect(loraItem?.token).toMatchObject({
      kind: 'lora',
      name: 'illustrious_detail',
      weight: 0.75,
    })
    const breakItem = result.items.find((i) => i.token.kind === 'break')
    expect(breakItem?.zoneId).toBe('scene_lighting')

    // Fallback unknown tag
    const unknownItem = findByRaw('totally_unknown_custom_concept_xyz')
    expect(unknownItem?.zoneId).toBe('appearance')
    expect(unknownItem?.confidence).toBe('fallback')

    // Negative polarity
    const watermarkItem = findByRaw('watermark')
    expect(watermarkItem?.zoneId).toBe('negative')
    expect(watermarkItem?.token).toMatchObject({ weight: 1.2 })

    // Assemble document cleanly
    const doc = buildDocumentFromClassifiedItems(result.items)
    expect(doc.tracks.quality.items.length).toBeGreaterThanOrEqual(3)
    expect(doc.tracks.negative.items.length).toBe(4)
  })
})
