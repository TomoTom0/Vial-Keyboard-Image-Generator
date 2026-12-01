import { describe, it, expect } from 'vitest'
import { parseKleKeymap } from '../../../src/utils/kleLayout'

describe('parseKleKeymap（def の KLE から構造を生成）', () => {
  it('通常キーを組み込み構造と同じ座標系に変換する', () => {
    const positions = parseKleKeymap([
      ['0,0', '0,1'],
      ['1,0', '1,1'],
    ])
    expect(positions[0][0]).toEqual({ x: 20, y: 20, width: 78, height: 60, rotation: 0 })
    expect(positions[0][1]).toEqual({ x: 102, y: 20, width: 78, height: 60, rotation: 0 })
    expect(positions[1][0]).toEqual({ x: 20, y: 84, width: 78, height: 60, rotation: 0 })
    expect(positions[1][1]).toEqual({ x: 102, y: 84, width: 78, height: 60, rotation: 0 })
  })

  it('x オフセットと w（幅）を反映する', () => {
    const positions = parseKleKeymap([[{ x: 0.5, w: 2 }, '0,0', '0,1']])
    expect(positions[0][0]).toEqual({ x: 61, y: 20, width: 160, height: 60, rotation: 0 })
    // 次のキーは 0.5 + 2 = 2.5u の位置から
    expect(positions[0][1].x).toBe(225)
    expect(positions[0][1].width).toBe(78)
  })

  it('y オフセットはその行と後続行に効く', () => {
    const positions = parseKleKeymap([
      ['0,0'],
      [{ y: 0.25 }, '1,0'],
      ['2,0'],
    ])
    expect(positions[1][0].y).toBe(100) // 20 + 1.25 * 64
    expect(positions[2][0].y).toBe(164) // 20 + 2.25 * 64
  })

  it('h（高さ）を反映する', () => {
    const positions = parseKleKeymap([[{ h: 2 }, '0,0']])
    expect(positions[0][0].height).toBe(124) // 2 * 64 - 4
  })

  it('エンコーダー併記ラベルは通常キーとエンコーダー位置の両方を登録する', () => {
    const positions = parseKleKeymap([['0,0\ne0', '0,1']])
    expect(positions[0][0]).toEqual({ x: 20, y: 20, width: 78, height: 60, rotation: 0 })
    // CW はキー位置、CCW は右隣のセル（組み込み TSV と同じ方式）
    expect(positions[100][0]).toEqual({ x: 20, y: 20, width: 78, height: 60, rotation: 0 })
    expect(positions[100][1]).toEqual({ x: 102, y: 20, width: 78, height: 60, rotation: 0 })
  })

  it('エンコーダーのみのラベルはエンコーダー位置だけを登録する', () => {
    const positions = parseKleKeymap([['\n\n\ne1']])
    expect(positions[0]).toBeUndefined()
    expect(positions[101][0]).toEqual({ x: 20, y: 20, width: 78, height: 60, rotation: 0 })
    expect(positions[101][1].x).toBe(102)
  })

  it('マトリクス位置のないラベルは無視する', () => {
    expect(parseKleKeymap([['KC_A', 'ESC']])).toEqual({})
  })

  it('空・未定義は空オブジェクト', () => {
    expect(parseKleKeymap(undefined)).toEqual({})
    expect(parseKleKeymap(null)).toEqual({})
    expect(parseKleKeymap([])).toEqual({})
  })
})
