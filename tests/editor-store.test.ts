import fs from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { CuratedTagEntry, DanbooruIndexEntry, ZoneId } from '@/core'
import { useCatalogStore } from '@/stores/catalog'
import { useEditorStore } from '@/stores/editor'

const curatedPayload = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'public/data/curated-zones.json'), 'utf8'),
) as { entries: CuratedTagEntry<ZoneId>[] }

const indexPayload = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'public/data/danbooru-index.json'), 'utf8'),
) as { entries: DanbooruIndexEntry<ZoneId>[] }

describe('Pinia editor & catalog stores', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    const catalog = useCatalogStore()
    catalog.setCatalogData(curatedPayload.entries, indexPayload.entries)
  })

  it('implements pick-to-hide, conflict-to-disable, mute-to-unlock, and delete-to-restore', () => {
    const catalog = useCatalogStore()
    const editor = useEditorStore()

    const longHair = catalog.curatedEntries.find((e) => e.id === 'ap_long_hair')!
    const shortHair = catalog.curatedEntries.find((e) => e.id === 'ap_short_hair')!
    const bobCut = catalog.curatedEntries.find((e) => e.id === 'ap_bob_cut')!

    const added = editor.addCuratedEntry(longHair)
    expect(added).not.toBeNull()
    expect(editor.serializedOutput.positive).toBe('long hair')

    // long_hair hidden, short_hair & bob_cut disabled
    expect(editor.catalogConflictResult.byId.get('ap_long_hair')?.state).toBe('selected_hidden')
    expect(editor.catalogConflictResult.byId.get('ap_short_hair')?.state).toBe('conflicted_disabled')
    expect(editor.catalogConflictResult.byId.get('ap_bob_cut')?.state).toBe('conflicted_disabled')

    // Trying to pick conflicted entries returns null
    expect(editor.addCuratedEntry(shortHair)).toBeNull()
    expect(editor.addCuratedEntry(bobCut)).toBeNull()

    // Muting long_hair removes it from output and immediately unlocks short_hair & bob_cut
    editor.toggleTokenMute('appearance', added!.id)
    expect(editor.serializedOutput.positive).toBe('')
    expect(editor.catalogConflictResult.byId.get('ap_long_hair')?.state).toBe('selected_hidden')
    expect(editor.catalogConflictResult.byId.get('ap_short_hair')?.state).toBe('available')
    expect(editor.catalogConflictResult.byId.get('ap_bob_cut')?.state).toBe('available')

    // Deleting long_hair restores it to available
    editor.removeToken('appearance', added!.id)
    expect(editor.catalogConflictResult.byId.get('ap_long_hair')?.state).toBe('available')
  })

  it('releases conflict locks when the entire zone is muted', () => {
    const editor = useEditorStore()
    editor.addTagToken('scene_lighting', { raw: 'night' })
    expect(editor.catalogConflictResult.byId.get('sl_blue_sky')?.state).toBe('conflicted_disabled')

    editor.toggleZoneMute('scene_lighting')
    expect(editor.serializedOutput.zones.scene_lighting).toBe('')
    expect(editor.catalogConflictResult.byId.get('sl_blue_sky')?.state).toBe('available')
  })

  it('steps weights by ±0.05, clamps bounds, and serializes ComfyUI syntax options', () => {
    const editor = useEditorStore()
    const rem = editor.addTagToken('character', { raw: 'rem_(re:zero)' })!
    const kaomoji = editor.addTagToken('action_expression', { raw: '>_<' })!
    const brk = editor.addBreakToken('action_expression')!
    const lora = editor.addLoraToken('artist_style', { name: 'anime_detail', weight: 0.75 })!

    editor.stepTokenWeight('character', rem.id, 3) // +0.15 => 1.15
    expect(rem.weight).toBe(1.15)

    // Default space mode + escapeParentheses + BREAK + LoRA
    expect(editor.serializedOutput.positive).toBe(
      '<lora:anime_detail:0.75>, (rem \\(re:zero\\):1.15), >_<, BREAK',
    )

    // Toggle to underscore mode -> kaomoji still untouched, space tags become underscore
    editor.addTagToken('quality', { raw: 'best_quality' })
    editor.toggleFormatMode()
    expect(editor.syntaxOptions.formatMode).toBe('underscore')
    expect(editor.serializedOutput.zones.quality).toBe('best_quality')
    expect(editor.serializedOutput.zones.action_expression).toBe('>_<, BREAK')

    // Disable BREAK and LoRA syntax switches
    editor.setSyntaxOption('enableBreak', false)
    editor.setSyntaxOption('enableLora', false)
    expect(editor.serializedOutput.zones.artist_style).toBe('')
    expect(editor.serializedOutput.zones.action_expression).toBe('>_<')

    // Clamping test
    editor.setTokenWeight('character', rem.id, 9.9)
    expect(rem.weight).toBe(2.0)
    editor.setTokenWeight('character', rem.id, -5)
    expect(rem.weight).toBe(0.1)

    expect(kaomoji.kind).toBe('tag')
    expect(brk.kind).toBe('break')
    expect(lora.kind).toBe('lora')
  })

  it('edits dynamic {a|b|c} options including single-branch mute and simplify switch', () => {
    const editor = useEditorStore()
    const dyn = editor.addDynamicToken('appearance', [
      { raw: 'blue_eyes' },
      { raw: 'red_eyes' },
    ])!

    editor.addDynamicOption('appearance', dyn.id, 'green_eyes')
    expect(editor.serializedOutput.zones.appearance).toBe('{blue eyes|red eyes|green eyes}')

    // Mute two branches -> only 1 remains
    const opt1 = dyn.options[1]!
    const opt2 = dyn.options[2]!
    editor.toggleDynamicOptionMute('appearance', dyn.id, opt1.id)
    editor.toggleDynamicOptionMute('appearance', dyn.id, opt2.id)
    expect(editor.serializedOutput.zones.appearance).toBe('{blue eyes}')

    editor.setSyntaxOption('simplifySingleDynamicOption', true)
    expect(editor.serializedOutput.zones.appearance).toBe('blue eyes')

    // Remove an option
    editor.removeDynamicOption('appearance', dyn.id, opt2.id)
    expect(dyn.options.length).toBe(2)
  })

  it('reorders positive zones and moves tokens within/across positive zones while isolating negative', () => {
    const editor = useEditorStore()
    const q1 = editor.addTagToken('quality', { raw: 'masterpiece' })!
    const q2 = editor.addTagToken('quality', { raw: 'best_quality' })!
    const s1 = editor.addTagToken('subject', { raw: '1girl' })!
    const n1 = editor.addTagToken('negative', { raw: 'worst_quality' })!

    // Within-zone reorder: move q1 (index 0) to index 1
    expect(editor.moveToken('quality', q1.id, 'quality', 1)).toBe(true)
    expect(editor.serializedOutput.zones.quality).toBe('best quality, masterpiece')

    // Cross-positive-zone move: move q2 from quality -> subject at index 0
    expect(editor.moveToken('quality', q2.id, 'subject', 0)).toBe(true)
    expect(editor.serializedOutput.zones.subject).toBe('best quality, 1girl')

    // Cross-polarity move is rejected
    expect(editor.moveToken('subject', s1.id, 'negative', 0)).toBe(false)
    expect(editor.moveToken('negative', n1.id, 'quality', 0)).toBe(false)

    // Reorder positive zones: swap subject ahead of quality
    expect(editor.reorderZones('subject', 'quality')).toBe(true)
    expect(editor.doc.zoneOrder[0]).toBe('subject')
    expect(editor.serializedOutput.positive).toBe('best quality, 1girl, masterpiece')

    // Negative zone cannot be reordered into positive zone slots
    expect(editor.reorderZones('negative', 'quality')).toBe(false)
  })

  it('supports bilingual fuzzy search with grayed recallable selected items and conflict-disabled locks', () => {
    const editor = useEditorStore()

    // Search Chinese alias "水神" -> Furina
    editor.searchQuery = '水神'
    expect(editor.searchResults.items.some((i) => i.entry.tag === 'furina_(genshin_impact)')).toBe(true)

    // Select short_hair -> searching "长发" disables long_hair & blocks addCatalogTag
    editor.addTagToken('appearance', { raw: 'short_hair' })
    editor.searchQuery = '长发'
    const longHairResult = editor.searchResults.items.find((i) => i.entry.tag === 'long_hair')
    expect(longHairResult).toBeDefined()
    expect(longHairResult?.state).toBe('conflicted_disabled')
    expect(longHairResult?.conflictReasons.some((r) => r.normalizedKey === 'short_hair')).toBe(true)
    expect(editor.addCatalogTag('appearance', { raw: 'long_hair' })).toBeNull()

    // Searching "short_hair" keeps it visible with selected_hidden state (grayed & recallable)
    editor.searchQuery = 'short_hair'
    const shortHairResult = editor.searchResults.items.find((i) => i.entry.tag === 'short_hair')
    expect(shortHairResult).toBeDefined()
    expect(shortHairResult?.state).toBe('selected_hidden')
    expect(editor.searchResults.hiddenSelectedCount).toBeGreaterThanOrEqual(1)

    // Clicking to recall short_hair removes it and immediately unlocks long_hair
    const recalled = editor.recallTagByKey('short_hair', 'positive')
    expect(recalled).not.toBeNull()
    expect(recalled?.zoneId).toBe('appearance')
    expect(editor.catalogConflictResult.byId.get('ap_long_hair')?.state).toBe('available')
    expect(editor.addCatalogTag('appearance', { raw: 'long_hair' })).not.toBeNull()
  })
})
