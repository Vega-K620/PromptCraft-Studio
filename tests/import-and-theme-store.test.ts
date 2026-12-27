import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import {
  classifyComfyPrompts,
  type CuratedTagEntry,
  type DanbooruIndexEntry,
  type ZoneId,
} from '@/core'
import { useAppStore } from '@/stores/app'
import { useCatalogStore } from '@/stores/catalog'
import { useEditorStore } from '@/stores/editor'

function loadRealCatalog() {
  const curated = JSON.parse(
    readFileSync(resolve(process.cwd(), 'public/data/curated-zones.json'), 'utf-8'),
  ) as { entries: CuratedTagEntry<ZoneId>[] }
  const index = JSON.parse(
    readFileSync(resolve(process.cwd(), 'public/data/danbooru-index.json'), 'utf-8'),
  ) as { entries: DanbooruIndexEntry<ZoneId>[] }
  return { curated: curated.entries, index: index.entries }
}

describe('Phase 5 — smart import store integration & app theme/modal state', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('imports classified external text in replace mode (preserving negative when negative omitted) and append mode (deduplicating)', () => {
    const catalogStore = useCatalogStore()
    const editorStore = useEditorStore()
    const { curated, index } = loadRealCatalog()
    catalogStore.setCatalogData(curated, index)

    // Seed existing negative prompt
    editorStore.addTagToken('negative', { raw: 'worst_quality' })
    editorStore.addTagToken('quality', { raw: 'masterpiece' })

    // 1. Positive-only replace should replace positive zones while preserving existing negative
    const posOnly = classifyComfyPrompts(
      { positiveText: 'best quality, 1girl, silver hair, golden hour' },
      { curatedEntries: curated, danbooruIndex: index },
    )
    const replaceRes = editorStore.importClassifiedItems(posOnly.items, 'replace', {
      replacePositive: true,
      replaceNegative: false,
    })

    expect(replaceRes.appliedTokens).toBe(4)
    expect(editorStore.doc.tracks.quality.items.map((t) => (t.kind === 'tag' ? t.raw : ''))).toEqual([
      'best quality',
    ])
    expect(editorStore.doc.tracks.negative.items).toHaveLength(1)

    // 2. Manual zone override before append import (deduplicating `1girl` in subject)
    const more = classifyComfyPrompts(
      {
        positiveText: '1girl, custom_tag_alpha',
        negativeText: 'worst quality, bad hands',
      },
      { curatedEntries: curated, danbooruIndex: index },
    )
    const customItem = more.items.find(
      (i) => i.token.kind === 'tag' && i.token.raw === 'custom_tag_alpha',
    )!
    customItem.zoneId = 'scene_lighting'

    const appendRes = editorStore.importClassifiedItems(more.items, 'append')
    // `1girl` and `worst quality` are duplicates -> only `custom_tag_alpha` + `bad hands` added
    expect(appendRes.appliedTokens).toBe(2)
    expect(
      editorStore.doc.tracks.scene_lighting.items.some(
        (t) => t.kind === 'tag' && t.raw === 'custom_tag_alpha',
      ),
    ).toBe(true)
    expect(editorStore.doc.tracks.negative.items).toHaveLength(2)
  })

  it('manages theme switching, import modal tabs, and toast state cleanly in appStore', () => {
    const app = useAppStore()
    expect(app.theme).toBe('dark')

    app.toggleTheme()
    expect(app.theme).toBe('light')
    app.toggleTheme()
    expect(app.theme).toBe('dark')

    app.openImportModal('text')
    expect(app.importModalOpen).toBe(true)
    expect(app.importModalTab).toBe('text')

    app.openShortcutsModal()
    expect(app.shortcutsModalOpen).toBe(true)
    expect(app.importModalOpen).toBe(false)

    app.closeShortcutsModal()
    expect(app.shortcutsModalOpen).toBe(false)

    app.showToast('测试提示', 'info', 5000)
    expect(app.toast?.text).toBe('测试提示')
    app.dismissToast()
    expect(app.toast).toBeNull()
  })
})
