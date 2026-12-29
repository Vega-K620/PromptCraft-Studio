import type { SyntaxOptions } from '../types'

/**
 * Default Danbooru kaomoji and symbol tags whose underscores must never be
 * converted to spaces during formatting or key normalization.
 */
export const DEFAULT_UNDERSCORE_PROTECTED_TAGS: ReadonlySet<string> = new Set([
  '>_<',
  '>_<;',
  '^_^',
  '^_^;',
  '^o^',
  '^q^',
  '^_~',
  '~_^',
  'o_o',
  'o_o;',
  '0_0',
  'o_0',
  '0_o',
  '@_@',
  'x_x',
  '=_=',
  '=_=;',
  't_t',
  'u_u',
  'v_v',
  '+_+',
  "+_+'",
  '>_>',
  '<_<',
  '>_o',
  'o_<',
  'u_o',
  'o_u',
  '._.',
  '-_-',
  '-_-;',
  ';_;',
  ':_;',
  'q_q',
  'p_q',
  'n_n',
  'w_w',
  'm_m',
  'c_c',
  'd_b',
  'b_d',
  '*_*',
  '$_$',
  '#_#',
  '~_~',
  ':d',
  ';d',
  ':p',
  ';p',
  ':o',
  ':3',
  'x3',
  'xd',
  ':q',
  ':t',
  ':i',
  ':/',
  ':|',
  ':\\',
  ':<',
  ':>',
  ':(',
  ':)',
  ';)',
  ';(',
  '=)',
  '=(',
  'c:',
  ':c',
  '<3',
  '</3',
  '^^',
  '\\m/',
  '\\o/',
])

/**
 * Matches symbolic kaomoji containing an underscore flanked by non-alphanumeric
 * characters (e.g. `>_<`, `^_^`, `;_;`, `@_@`, `=_=;`).
 */
const SYMBOLIC_KAOMOJI_REGEX = /^[^a-z0-9\s]{1,3}_[^a-z0-9\s]{1,3}$/i

/**
 * Matches Pony / Anima model score, source, and rating tokens whose underscores
 * are syntactically required even when output formatMode is `'space'`.
 */
const MODEL_SYNTAX_UNDERSCORE_REGEX =
  /^(?:score_[0-9](?:_up)?|source_(?:anime|pony|furry|cartoon)|rating_(?:safe|questionable|explicit))$/i

/**
 * Unescape ComfyUI weight parentheses (`\(` -> `(`, `\)` -> `)`).
 */
export function unescapeParentheses(input: string): string {
  return input.replace(/\\([()])/g, '$1')
}

/**
 * Escape unescaped parentheses for ComfyUI (`(` -> `\(`, `)` -> `\)`).
 * Normalizes existing escaped parentheses first to avoid double-escaping.
 */
export function escapeParenthesesText(input: string): string {
  return unescapeParentheses(input).replace(/([()])/g, '\\$1')
}

/**
 * Checks whether a tag is a kaomoji / special symbol whose underscores must
 * be preserved verbatim instead of converted to spaces.
 */
export function isUnderscoreProtectedTag(
  raw: string,
  extraWhitelist?: readonly string[],
): boolean {
  const cleaned = unescapeParentheses(raw).trim().toLowerCase()
  if (!cleaned) return false
  if (DEFAULT_UNDERSCORE_PROTECTED_TAGS.has(cleaned)) return true
  if (SYMBOLIC_KAOMOJI_REGEX.test(cleaned)) return true
  if (MODEL_SYNTAX_UNDERSCORE_REGEX.test(cleaned)) return true

  if (extraWhitelist && extraWhitelist.length > 0) {
    for (const item of extraWhitelist) {
      if (unescapeParentheses(item).trim().toLowerCase() === cleaned) {
        return true
      }
    }
  }
  return false
}

/**
 * Produces a canonical comparison key for deduplication, catalog matching,
 * and conflict lookup:
 * - Unescapes `\(` / `\)`
 * - Trims and collapses repeated whitespace
 * - Lowercases
 * - Normalizes spaces to `_` unless the tag is an underscore-protected kaomoji/symbol
 */
export function normalizeTagKey(
  raw: string,
  extraWhitelist?: readonly string[],
): string {
  const unescaped = unescapeParentheses(raw).trim().replace(/\s+/g, ' ')
  if (!unescaped) return ''
  const lower = unescaped.toLowerCase()

  if (isUnderscoreProtectedTag(lower, extraWhitelist)) {
    return lower
  }

  return lower
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
}

/**
 * Formats a raw tag according to `formatMode` (`'space'` vs `'underscore'`)
 * and `escapeParentheses`, while protecting kaomoji/special symbols.
 */
export function formatTagText(
  raw: string,
  options: Pick<
    SyntaxOptions,
    'formatMode' | 'escapeParentheses' | 'preserveUnderscoreWhitelist'
  >,
): string {
  const unescaped = unescapeParentheses(raw).trim().replace(/\s+/g, ' ')
  if (!unescaped) return ''

  let formatted = unescaped
  const isProtected = isUnderscoreProtectedTag(
    unescaped,
    options.preserveUnderscoreWhitelist,
  )

  if (!isProtected) {
    if (options.formatMode === 'space') {
      formatted = unescaped.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim()
    } else {
      formatted = unescaped.replace(/\s+/g, '_').replace(/_+/g, '_').trim()
    }
  }

  if (options.escapeParentheses) {
    formatted = escapeParenthesesText(formatted)
  }

  return formatted
}

/**
 * Rounds a weight to clean decimal precision and formats it without trailing zeros.
 * Examples: 1.15 -> "1.15", 1.20 -> "1.2", 1.0 -> "1".
 */
export function formatWeight(weight: number): string {
  if (!Number.isFinite(weight)) return '1'
  const rounded = Math.round(weight * 100) / 100
  const fixed = rounded.toFixed(2)
  return fixed.replace(/\.?0+$/, '') || '0'
}

/**
 * Returns true if the given weight is effectively equal to the neutral weight 1.0.
 */
export function isDefaultWeight(weight: number): boolean {
  if (!Number.isFinite(weight)) return true
  return Math.round(weight * 100) === 100
}
