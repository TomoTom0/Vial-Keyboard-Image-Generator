import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useFileImport } from '../../../src/composables/useFileImport'
import { useVialStore } from '../../../src/stores/vial'
import { useUiStore } from '../../../src/stores/ui'

const vilJson = JSON.stringify({
  version: 1,
  uid: 1,
  layout: [{ 0: ['KC_A', 'KC_B'] }],
  encoder_layout: [],
  macro: [],
  tap_dance: [],
  combo: [],
  key_override: [],
})

describe('useFileImport（読み込みの自動進行）', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('.vil を読み込むと対象として選択され、プレビューへ進む', async () => {
    const uiStore = useUiStore()
    uiStore.setActiveTab('select')

    const { importFile } = useFileImport()
    const result = await importFile(new File([vilJson], 'board.vil'))

    expect(result.kind).toBe('vil')
    const vialStore = useVialStore()
    if (result.kind === 'vil') {
      expect(vialStore.selectedVialId).toBe(result.id)
    }
    expect(vialStore.currentVial?.name).toBe('board.vil')
    expect(uiStore.activeTab).toBe('preview')
  })

  it('未対応の拡張子は invalid を返す', async () => {
    const { importFile } = useFileImport()
    const result = await importFile(new File(['x'], 'notes.txt'))
    expect(result.kind).toBe('invalid')
  })

  it('10MB を超えるファイルは invalid を返す', async () => {
    const { importFile } = useFileImport()
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'big.vil')
    const result = await importFile(big)
    expect(result.kind).toBe('invalid')
  })

  it('壊れた .vil は error を返す', async () => {
    const { importFile } = useFileImport()
    const result = await importFile(new File(['{oops'], 'bad.vil'))
    expect(result.kind).toBe('error')
  })

  it('メタデータの無い PNG は png-plain（復元しない）', async () => {
    const { importFile } = useFileImport()
    // 1x1 の透明 PNG
    const base64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
    const result = await importFile(new File([bytes], 'plain.png', { type: 'image/png' }))
    expect(result.kind).toBe('png-plain')
    expect(useVialStore().vialFiles).toHaveLength(0)
  })
})
