import { describe, it, expect } from 'vitest'
import { detectKeyboardStructure, findDroppedKeys } from '@/utils/structureDetection'
import { KEYBOARD_LAYOUTS } from '@/utils/keyboardConfig.generated'
import type { VialConfig } from '@/utils/types'

// 実レイアウトの全位置にキーを置いた最小の VialConfig を作る
function configFromLayout(structureId: string, keycode = 'KC_A'): VialConfig {
  const positions = KEYBOARD_LAYOUTS[structureId].positions
  const layer: Record<number, string[]> = {}
  positions.forEach((row, rowIndex) => {
    if (!row) return
    const cells: string[] = []
    row.forEach((pos, colIndex) => {
      if (pos) cells[colIndex] = keycode
    })
    if (cells.length > 0) layer[rowIndex] = cells
  })
  return {
    layout: [layer],
    encoder_layout: [],
  } as unknown as VialConfig
}

describe('structureDetection', () => {
  it('Corne W のレイアウトは corne_w と判定され、キーが落ちない', () => {
    const config = configFromLayout('corne_w')
    expect(findDroppedKeys(config, 'corne_w')).toHaveLength(0)
    expect(detectKeyboardStructure(config)).toBe('corne_w')
  })

  it('Corne W のレイアウトを corne_v4 で読むとキーが落ちる', () => {
    const config = configFromLayout('corne_w')
    expect(findDroppedKeys(config, 'corne_v4').length).toBeGreaterThan(0)
  })

  it('Corne v4 のレイアウトは corne_v4 と判定される', () => {
    const config = configFromLayout('corne_v4')
    expect(findDroppedKeys(config, 'corne_v4')).toHaveLength(0)
    expect(detectKeyboardStructure(config)).toBe('corne_v4')
  })

  it('位置のないセルにある有効キーは落下として列挙され、KC_NO は数えない', () => {
    // Corne W の (0, 0) には物理キーがない
    const config = {
      layout: [{ 0: ['KC_ESC', 'KC_Q'] }],
      encoder_layout: [],
    } as unknown as VialConfig
    const dropped = findDroppedKeys(config, 'corne_w')
    expect(dropped).toHaveLength(1)
    expect(dropped[0]).toMatchObject({ layer: 0, row: 0, col: 0, keycode: 'KC_ESC' })

    const emptyConfig = {
      layout: [{ 0: ['KC_NO'] }],
      encoder_layout: [],
    } as unknown as VialConfig
    expect(findDroppedKeys(emptyConfig, 'corne_w')).toHaveLength(0)
  })

  it('KC_TRNS は落下に数えない', () => {
    const config = {
      layout: [{ 0: ['KC_TRNS', 'KC_Q'] }],
      encoder_layout: [],
    } as unknown as VialConfig
    expect(findDroppedKeys(config, 'corne_w')).toHaveLength(0)
  })

  it('物理エンコーダーのない構造では encoder_layout を落下に数えない', () => {
    // Corne v4 の .vil には encoder_layout に RGB 割り当てが入っているが、
    // 実機にエンコーダーはないため「表示されないキー」ではない
    const config = {
      layout: [{ 0: ['KC_Q', 'KC_W', 'KC_E', 'KC_R', 'KC_T', 'KC_Y', 'KC_U'] }],
      encoder_layout: [[['RGB_MOD', 'RGB_RMOD'], ['RGB_HUI', 'RGB_HUD']]],
    } as unknown as VialConfig
    expect(findDroppedKeys(config, 'corne_v4')).toHaveLength(0)
  })

  it('エンコーダー位置を持つ構造では、位置のないエンコーダー割り当てを落下に数える', () => {
    // cheapiano_v2 はエンコーダー 0 の位置だけを持つ。index 3 は位置がない
    const config = {
      layout: [{}],
      encoder_layout: [[['KC_A', 'KC_B'], ['KC_NO', 'KC_NO'], ['KC_NO', 'KC_NO'], ['KC_C', 'KC_D']]],
    } as unknown as VialConfig
    const dropped = findDroppedKeys(config, 'cheapiano_v2')
    expect(dropped).toHaveLength(2)
    expect(dropped[0]).toMatchObject({ row: 103 })
  })

  it('全て空のレイアウトは同点になるため判定しない', () => {
    const config = {
      layout: [{ 0: ['KC_NO', 'KC_NO'] }],
      encoder_layout: [],
    } as unknown as VialConfig
    expect(detectKeyboardStructure(config)).toBeNull()
  })
})
