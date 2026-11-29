import { describe, it, expect } from 'vitest'
import { keycodeToName, modExpression } from '../../../src/utils/keycodeTable'

describe('keycodeToName 基本キー', () => {
  it('文字・数字・修飾キー', () => {
    expect(keycodeToName(0x04)).toBe('KC_A')
    expect(keycodeToName(0x1d)).toBe('KC_Z')
    expect(keycodeToName(0x1e)).toBe('KC_1')
    expect(keycodeToName(0x27)).toBe('KC_0')
    expect(keycodeToName(0xe0)).toBe('KC_LCTRL')
    expect(keycodeToName(0xe5)).toBe('KC_RSHIFT')
    expect(keycodeToName(0x00)).toBe('KC_NO')
    expect(keycodeToName(0x01)).toBe('KC_TRNS')
  })
  it('F13-F24・メディア・システム系', () => {
    expect(keycodeToName(0x68)).toBe('KC_F13')
    expect(keycodeToName(0x73)).toBe('KC_F24')
    expect(keycodeToName(0xa9)).toBe('KC_VOLU')
    expect(keycodeToName(0xab)).toBe('KC_MNXT')
    expect(keycodeToName(0x90)).toBe('KC_LANG1')
    expect(keycodeToName(0x53)).toBe('KC_NUMLOCK')
  })
  it('RGB 系は vial protocol で値が異なる', () => {
    expect(keycodeToName(0x7821, 6)).toBe('RGB_MOD')
    expect(keycodeToName(0x5cc3, 5)).toBe('RGB_MOD')
  })
})

describe('keycodeToName 複合キー', () => {
  it('MO は protocol 6 (0x5220) と 5 以下 (0x5100) で符号化が違う', () => {
    expect(keycodeToName(0x5221, 6)).toBe('MO(1)')
    expect(keycodeToName(0x5101, 5)).toBe('MO(1)')
  })
  it('TO / DF / TG / OSL / TT', () => {
    expect(keycodeToName(0x5202, 6)).toBe('TO(2)')
    expect(keycodeToName(0x5012, 5)).toBe('TO(2)') // v5 は ON_PRESS ビット付き
    expect(keycodeToName(0x5240, 6)).toBe('DF(0)')
    expect(keycodeToName(0x5262, 6)).toBe('TG(2)')
    expect(keycodeToName(0x5283, 6)).toBe('OSL(3)')
    expect(keycodeToName(0x52c1, 6)).toBe('TT(1)')
    expect(keycodeToName(0x5302, 5)).toBe('TG(2)')
  })
  it('LT は LT<layer>(kc) 形式', () => {
    expect(keycodeToName(0x4105)).toBe('LT1(KC_B)')
    expect(keycodeToName(0x4339)).toBe('LT3(KC_CAPSLOCK)')
  })
  it('MT は protocol で符号化が違う', () => {
    expect(keycodeToName(0x2207, 6)).toBe('LSFT_T(KC_D)')
    expect(keycodeToName(0x6207, 5)).toBe('LSFT_T(KC_D)')
    expect(keycodeToName(0x2104, 6)).toBe('LCTL_T(KC_A)')
  })
  it('TD / M', () => {
    expect(keycodeToName(0x5702)).toBe('TD(2)')
    expect(keycodeToName(0x570f)).toBe('TD(15)')
    expect(keycodeToName(0x7703)).toBe('M(3)')
  })
  it('OSM は MOD_ 式で復元する', () => {
    expect(keycodeToName(0x52a1, 6)).toBe('OSM(MOD_LCTL)')
    expect(keycodeToName(0x5501, 5)).toBe('OSM(MOD_LCTL)')
    expect(keycodeToName(0x52a3, 6)).toBe('OSM(MOD_LCTL|MOD_LSFT)')
    expect(keycodeToName(0x52af, 6)).toBe('OSM(MOD_HYPR)')
  })
  it('修飾付きキーは接頭辞形式へ復元する', () => {
    expect(keycodeToName(0x0206)).toBe('LSFT(KC_C)')
    expect(keycodeToName(0x0104)).toBe('LCTL(KC_A)')
    expect(keycodeToName(0x0f04)).toBe('HYPR(KC_A)')
    expect(keycodeToName(0x1204)).toBe('RSFT(KC_A)')
    // シフト済みエイリアス KC_EXLM = LSFT(KC_1) として復元される
    expect(keycodeToName(0x021e)).toBe('LSFT(KC_1)')
  })
  it('LM', () => {
    expect(keycodeToName(0x5101, 6)).toBe('LM(1, MOD_LCTL)')
    expect(keycodeToName(0x5912, 5)).toBe('LM(1, MOD_LSFT)')
  })
  it('未知のコードは文字列化した 16 進表記（数値を残すと既存パーサが落ちるため）', () => {
    const name = keycodeToName(0x7e00)
    expect(name).toBe('0x7E00')
    expect(typeof name).toBe('string')
  })
})

describe('modExpression', () => {
  it('単体・組み合わせ・右手側', () => {
    expect(modExpression(0x01)).toBe('MOD_LCTL')
    expect(modExpression(0x03)).toBe('MOD_LCTL|MOD_LSFT')
    expect(modExpression(0x12)).toBe('MOD_RSFT')
    expect(modExpression(0x07)).toBe('MOD_MEH')
  })
})
