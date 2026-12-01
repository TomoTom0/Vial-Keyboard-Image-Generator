import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useImagesStore, type GeneratedImage } from '../../../src/stores/images'
import { useVialStore } from '../../../src/stores/vial'
import { useSettingsStore } from '../../../src/stores/settings'
import type { VialConfig } from '../../../src/utils/types'

const minimalConfig = {
  version: 1,
  uid: 1,
  layout: [{ 0: ['KC_A'] }],
  encoder_layout: [],
  macro: [],
  tap_dance: [],
  combo: [],
  key_override: [],
} as unknown as VialConfig

const PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

// ストア内部の鮮度キーと同じ組み立て方で「生成済み・最新」の状態を作る
function markFresh(imagesStore: ReturnType<typeof useImagesStore>) {
  const vialStore = useVialStore()
  const settingsStore = useSettingsStore()
  imagesStore.lastOutputKey = [
    vialStore.selectedVialId,
    settingsStore.outputFormat,
    settingsStore.imageFormat,
    JSON.stringify(settingsStore.layerSelection),
  ].join('|')
}

describe('images ストア saveAllImages（プレビューからの保存）', () => {
  let clickSpy: ReturnType<typeof vi.fn>

  beforeEach(() => {
    setActivePinia(createPinia())
    clickSpy = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(clickSpy)
    URL.createObjectURL = vi.fn(() => 'blob:mock-url')
    URL.revokeObjectURL = vi.fn()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('ファイル未選択では何もしない', async () => {
    const imagesStore = useImagesStore()
    await imagesStore.saveAllImages()
    expect(clickSpy).not.toHaveBeenCalled()
  })

  it('サンプルでは何もしない（Generate ボタンと同じ扱い）', async () => {
    const vialStore = useVialStore()
    vialStore.selectedVialId = 'sample'
    const imagesStore = useImagesStore()
    await imagesStore.saveAllImages()
    expect(clickSpy).not.toHaveBeenCalled()
  })

  it('生成済みの結合画像（vertical）は再生成せずそのままダウンロードする', async () => {
    const vialStore = useVialStore()
    vialStore.addVialData('board.vil', minimalConfig, JSON.stringify(minimalConfig))
    const settingsStore = useSettingsStore()
    settingsStore.outputFormat = 'vertical'

    const imagesStore = useImagesStore()
    imagesStore.outputImages = [
      {
        id: 'final-parsed-combined',
        type: 'combined',
        layer: 0,
        format: 'vertical',
        dataUrl: PNG_DATA_URL,
        filename: 'board_vertical.png',
        timestamp: new Date(),
      } as GeneratedImage,
    ]
    markFresh(imagesStore)

    await imagesStore.saveAllImages()
    expect(clickSpy).toHaveBeenCalledTimes(1)
    // 再生成されていないので出力はそのまま
    expect(imagesStore.outputImages).toHaveLength(1)
  })

  it('separated は全画像と .vil を ZIP にしてダウンロードする', async () => {
    const vialStore = useVialStore()
    vialStore.addVialData('board.vil', minimalConfig, JSON.stringify(minimalConfig))
    const settingsStore = useSettingsStore()
    settingsStore.outputFormat = 'separated'

    const imagesStore = useImagesStore()
    imagesStore.outputImages = [0, 1].map(
      (layer) =>
        ({
          id: `final-parsed-layer-${layer}`,
          type: 'layer',
          layer,
          format: 'separated',
          dataUrl: PNG_DATA_URL,
          filename: `board_L${layer}.png`,
          timestamp: new Date(),
        }) as GeneratedImage,
    )
    markFresh(imagesStore)

    await imagesStore.saveAllImages()
    expect(clickSpy).toHaveBeenCalledTimes(1)
  })
})
