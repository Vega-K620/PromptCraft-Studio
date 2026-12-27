import type { DanbooruIndexEntry, DanbooruTagCategory, ZoneId } from '@/core'

const CODE_TO_CAT: Record<string, DanbooruTagCategory> = {
  g: 'general',
  a: 'artist',
  c: 'character',
  p: 'copyright',
  m: 'meta',
  q: 'quality',
}

const CODE_TO_ZONE: Record<string, ZoneId> = {
  q: 'quality',
  s: 'subject',
  t: 'artist_style',
  c: 'character',
  p: 'appearance',
  e: 'action_expression',
  l: 'scene_lighting',
  n: 'negative',
}

/**
 * Decompresses gzip-compressed bytes if the gzip magic header (`0x1f 0x8b`) is present,
 * otherwise decodes directly as UTF-8 text. Works in Electron, modern browsers, and Node 18+.
 */
export async function decodeGzipText(bytes: Uint8Array): Promise<string> {
  const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b
  if (!isGzip) {
    return new TextDecoder('utf-8').decode(bytes)
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream is not supported in this runtime.')
  }
  const stream = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).text()
}

/**
 * Parses PromptCraft Studio's compact TSV dictionary format (`#v1\ttag\tzh\taliases\tcat\tzone\tfreq`)
 * into `DanbooruIndexEntry<ZoneId>[]` in a single fast pass.
 */
export function parseDanbooruTsv(text: string): DanbooruIndexEntry<ZoneId>[] {
  const entries: DanbooruIndexEntry<ZoneId>[] = []
  const len = text.length
  let pos = 0

  while (pos < len) {
    let lineEnd = text.indexOf('\n', pos)
    if (lineEnd === -1) lineEnd = len
    let actualEnd = lineEnd
    if (actualEnd > pos && text.charCodeAt(actualEnd - 1) === 13) {
      actualEnd--
    }

    if (actualEnd > pos && text.charCodeAt(pos) !== 35 /* '#' */) {
      const t1 = text.indexOf('\t', pos)
      if (t1 !== -1 && t1 < actualEnd) {
        const t2 = text.indexOf('\t', t1 + 1)
        if (t2 !== -1 && t2 < actualEnd) {
          const t3 = text.indexOf('\t', t2 + 1)
          if (t3 !== -1 && t3 < actualEnd) {
            const t4 = text.indexOf('\t', t3 + 1)
            if (t4 !== -1 && t4 < actualEnd) {
              const t5 = text.indexOf('\t', t4 + 1)
              if (t5 !== -1 && t5 < actualEnd) {
                const tag = text.slice(pos, t1)
                const zh = text.slice(t1 + 1, t2)
                const aliasesRaw = text.slice(t2 + 1, t3)
                const catCode = text.slice(t3 + 1, t4)
                const zoneCode = text.slice(t4 + 1, t5)
                const freqStr = text.slice(t5 + 1, actualEnd)

                if (tag) {
                  const category = CODE_TO_CAT[catCode] ?? 'general'
                  const zoneHint = CODE_TO_ZONE[zoneCode] ?? 'appearance'
                  const frequency = Number(freqStr) || 1
                  const entry: DanbooruIndexEntry<ZoneId> = {
                    tag,
                    zh,
                    category,
                    zoneHint,
                    frequency,
                  }
                  if (aliasesRaw) {
                    entry.aliases = aliasesRaw.split('|')
                  }
                  entries.push(entry)
                }
              }
            }
          }
        }
      }
    }

    pos = lineEnd + 1
  }

  return entries
}

export async function decodeDanbooruTsvBytes(
  bytes: Uint8Array,
): Promise<DanbooruIndexEntry<ZoneId>[]> {
  const text = await decodeGzipText(bytes)
  return parseDanbooruTsv(text)
}
