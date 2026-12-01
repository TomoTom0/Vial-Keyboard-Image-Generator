import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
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

  it('回転クラスタ (rx/ry) ではカーソルが原点へリセットされ、回転を焼き込んだ位置になる', () => {
    // crkbd の親指キー形式: 原点 (4.5, 9.1) へリセット後に x/y を加算する
    const positions = parseKleKeymap([
      [{ r: 15, rx: 4.5, ry: 9.1, y: -4.85, x: -0.5 }, '3,4'],
    ])
    const thumb = positions[3][4]
    expect(thumb.rotation).toBe(0) // 描画側は回転を適用しないため焼き込む
    // 回転後の外接矩形は (3,3) の右隣・同じ高さ帯に来る（負座標にならない）
    expect(thumb.x).toBeGreaterThan(300)
    expect(thumb.x).toBeLessThan(600)
    expect(thumb.y).toBeGreaterThan(200)
    expect(thumb.y).toBeLessThan(400)
  })

  it('実 def (crkbd vial.json) の42キーが全て妥当な座標に配置される', () => {
    const def = JSON.parse(
      readFileSync(resolve(process.cwd(), 'tests/fixtures/crkbd_vial.json'), 'utf-8'),
    ) as { layouts: { keymap: unknown[][] } }
    const positions = parseKleKeymap(def.layouts.keymap)
    let count = 0
    let maxY = 0
    for (const row of Object.values(positions)) {
      for (const pos of Object.values(row)) {
        count++
        expect(pos.x).toBeGreaterThanOrEqual(0)
        expect(pos.y).toBeGreaterThanOrEqual(0)
        maxY = Math.max(maxY, pos.y + pos.height)
      }
    }
    expect(count).toBe(42)
    expect(maxY).toBeLessThan(500)
    // 親指キーは下段中央に集まる
    expect(positions[3][3].y).toBeGreaterThan(250)
    expect(positions[3][5].x).toBeGreaterThan(400)
    expect(positions[7][4].x).toBeGreaterThan(600)
    // rx のみの指定 (ry は直前の原点を引き継ぐ) でも左右対称になる
    expect(positions[7][5].y).toBeCloseTo(positions[3][5].y, 6)
    expect(positions[7][5].width).toBeCloseTo(positions[3][5].width, 6)
  })
})
