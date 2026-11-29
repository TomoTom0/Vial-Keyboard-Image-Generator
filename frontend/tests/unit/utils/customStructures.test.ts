import { describe, it, expect, afterEach } from 'vitest'
import {
  registerCustomStructure,
  unregisterCustomStructure,
  getStructurePositions,
  registerCustomKeymap,
  unregisterCustomKeymap,
  getKeyMapping,
  keyboardStructures,
} from '../../../src/utils/keyboardConfig'
import { findDroppedKeys } from '../../../src/utils/structureDetection'
import type { VialConfig } from '../../../src/utils/types'

describe('カスタム構造のランタイム登録（Preferences TSV）', () => {
  const positions = {
    0: {
      0: { x: 20, y: 20, width: 78, height: 60, rotation: 0 },
      1: { x: 102, y: 20, width: 78, height: 60, rotation: 0 },
    },
  }

  afterEach(() => {
    unregisterCustomStructure('my_board')
    unregisterCustomKeymap('english')
  })

  it('登録した構造が座標解決と構造一覧に現れる', () => {
    registerCustomStructure('my_board', 'my_board', positions)
    expect(getStructurePositions('my_board')).toEqual(positions)
    expect(keyboardStructures.some(s => s.id === 'my_board')).toBe(true)
  })

  it('登録した構造が落下キー判定の対象になる', () => {
    registerCustomStructure('my_board', 'my_board', positions)
    const config = { layout: [{ 0: ['KC_Q', 'KC_W', 'KC_E'] }], encoder_layout: [] } as unknown as VialConfig
    const dropped = findDroppedKeys(config, 'my_board')
    expect(dropped).toHaveLength(1)
    expect(dropped[0].keycode).toBe('KC_E')
  })

  it('解除すると組み込みへ戻る', () => {
    registerCustomStructure('my_board', 'my_board', positions)
    unregisterCustomStructure('my_board')
    expect(getStructurePositions('my_board')).toBeUndefined()
    expect(keyboardStructures.some(s => s.id === 'my_board')).toBe(false)
  })

  it('キーマップ上書きが getKeyMapping にマージされる', () => {
    const before = getKeyMapping('english')['KC_A']
    registerCustomKeymap('english', { KC_A: 'あ' })
    expect(getKeyMapping('english')['KC_A']).toBe('あ')
    unregisterCustomKeymap('english')
    expect(getKeyMapping('english')['KC_A']).toBe(before)
  })
})
