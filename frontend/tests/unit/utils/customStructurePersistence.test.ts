import { describe, it, expect, afterEach } from 'vitest'
import {
  registerCustomStructure,
  unregisterCustomStructure,
  restoreCustomStructures,
  getStructurePositions,
} from '../../../src/utils/keyboardConfig'

// 取得したキーボードの構造は再読み込みをまたいで残らなければならない。
// ファイルと選択中の構造はストア側で復元されるのに構造だけ消えると、
// 復元されたファイルが無関係な構造で描かれてしまうため。
describe('カスタム構造の永続化', () => {
  const positions = {
    0: {
      0: { x: 20, y: 20, width: 78, height: 60, rotation: 0 },
      1: { x: 102, y: 20, width: 78, height: 60, rotation: 0 },
    },
  }

  afterEach(() => {
    unregisterCustomStructure('device-persist-test')
    localStorage.removeItem('vial-custom-structures')
  })

  it('登録すると localStorage に保存される', () => {
    registerCustomStructure('device-persist-test', 'Persist Test', positions)
    const saved = JSON.parse(localStorage.getItem('vial-custom-structures') ?? '{}')
    expect(saved['device-persist-test'].displayName).toBe('Persist Test')
    expect(saved['device-persist-test'].positions).toEqual(positions)
  })

  it('保存値から復元すると座標が引ける', () => {
    localStorage.setItem(
      'vial-custom-structures',
      JSON.stringify({ 'device-persist-test': { displayName: 'Persist Test', positions } }),
    )
    restoreCustomStructures()
    expect(getStructurePositions('device-persist-test')).toEqual(positions)
  })

  it('解除すると保存値からも消える', () => {
    registerCustomStructure('device-persist-test', 'Persist Test', positions)
    unregisterCustomStructure('device-persist-test')
    const saved = JSON.parse(localStorage.getItem('vial-custom-structures') ?? '{}')
    expect(saved['device-persist-test']).toBeUndefined()
  })
})
