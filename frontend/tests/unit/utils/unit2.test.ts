import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { convertVialConfig, convertVialConfigWithReplaceRules } from '../../../src/utils/vilConverter'
import { VialDataProcessor } from '../../../src/utils/vialDataProcessor'
import { ParsedVial } from '../../../src/utils/types'
import type { VialConfig } from '../../../src/utils/types'
import { encodeTextToBase64, decodeBase64ToText } from '../../../src/utils/base64'

const sample = JSON.parse(
  readFileSync(resolve(__dirname, '../../../public/data/sample_corne_v4.vil'), 'utf-8')
) as VialConfig

describe('言語変換がレイアウト以外のセクションにも及ぶ', () => {
  const config = {
    layout: [{ 0: ['KC_LBRACKET'] }],
    encoder_layout: [[['KC_LBRACKET', 'KC_RBRACKET']]],
    combo: [['KC_LBRACKET', 'KC_Q', 'KC_NO', 'KC_NO', 'KC_X']],
    tap_dance: [['KC_LBRACKET', 'KC_LGUI', 'KC_NO', 'KC_NO', 200]],
    key_override: [{ trigger: 'KC_LBRACKET', replacement: 'KC_RBRACKET', layers: 65535, trigger_mods: 0, negative_mod_mask: 0, suppressed_mods: 0, options: 7 }],
    macro: [[['tap', 'KC_LBRACKET']]],
    alt_repeat_key: [['KC_LBRACKET', 'KC_RBRACKET']],
  } as unknown as VialConfig

  it('convertVialConfig: 全セクションのキーコードが変換される', () => {
    const converted = convertVialConfig(config, 'english', 'japanese')
    // 英 [ は日レイアウトでは KC_RBRACKET の位置
    expect(converted.combo![0][0]).toBe('KC_RBRACKET')
    expect(converted.tap_dance![0][0]).toBe('KC_RBRACKET')
    expect(converted.tap_dance![0][4]).toBe(200) // タイミング値は不変
    expect((converted.encoder_layout as unknown as string[][][])[0][0][0]).toBe('KC_RBRACKET')
    expect(converted.key_override![0].trigger).toBe('KC_RBRACKET')
    expect((converted.macro as unknown[][])[0][0][1]).toBe('KC_RBRACKET')
    expect((converted.alt_repeat_key as unknown[][])[0][0]).toBe('KC_RBRACKET')
  })

  it('convertVialConfigWithReplaceRules: コンボにもルールが適用される', () => {
    const rules = [{ from: '[', to: ']', enabled: true }] as never[]
    const converted = convertVialConfigWithReplaceRules(config, rules, 'english')
    expect(converted.combo![0][0]).toBe('KC_RBRACKET')
    expect(converted.tap_dance![0][0]).toBe('KC_RBRACKET')
  })
})

describe('タップダンスと特殊キーの表示', () => {
  beforeAll(() => {
    VialDataProcessor.setConfig({
      tap_dance: [['KC_NO', 'KC_LGUI', 'KC_NO', 'KC_NO', 200]],
    } as unknown as VialConfig)
  })

  it('ホールドのみのタップダンスは空白キーにならない', () => {
    const button = VialDataProcessor.createPhysicalButton('TD(0)')
    expect(button.main.keyText).not.toBe('')
    expect(button.main.keyText).toBe('LGui')
  })

  it('TG/DF/TT/OSL がレイヤーキーとして表示される', () => {
    expect(VialDataProcessor.createVirtualButton('TG(2)').keyText).toBe('TG(2)')
    expect(VialDataProcessor.createVirtualButton('DF(1)').keyText).toBe('DF(1)')
    expect(VialDataProcessor.createVirtualButton('TT(3)').keyText).toBe('TT(3)')
    expect(VialDataProcessor.createVirtualButton('OSL(1)').keyText).toBe('OSL(1)')
  })

  it('複合モディファイア HYPR が解釈される', () => {
    expect(VialDataProcessor.createVirtualButton('HYPR(KC_A)').keyText).toBe('H+A')
  })

  it('入れ子の LT でもタップキーが落ちない', () => {
    const button = VialDataProcessor.createPhysicalButton('LT1(LSFT(KC_A))')
    expect(button.main.keyText).not.toBe('')
    expect(button.sub?.hold?.keyText).toBe('LT1')
  })

  it('短縮名キーコードに表示テキストがある', () => {
    expect(VialDataProcessor.createVirtualButton('KC_BSPC').keyText).toBe('Bksp')
    expect(VialDataProcessor.createVirtualButton('KC_ENT').keyText).toBe('Enter')
    expect(VialDataProcessor.createVirtualButton('KC_F13').keyText).toBe('F13')
  })
})

describe('マクロ／キーオーバーライドの整形', () => {
  it('サンプルのマクロが読みやすい行になる', () => {
    const parsed = new ParsedVial(sample, [], [], [])
    const lines = parsed.macroLines()
    expect(lines.length).toBeGreaterThan(0)
    expect(lines[0]).toContain('↓LAlt')
    expect(lines[0]).toContain('↑LAlt')
  })

  it('有効なキーオーバーライドだけが行になる', () => {
    const config = {
      ...sample,
      key_override: [
        { trigger: 'KC_NO', replacement: 'KC_NO', layers: 0, trigger_mods: 0, negative_mod_mask: 0, suppressed_mods: 0, options: 0 },
        { trigger: 'KC_A', replacement: 'KC_B', layers: 65535, trigger_mods: 0, negative_mod_mask: 0, suppressed_mods: 0, options: 7 },
      ],
    } as VialConfig
    const parsed = new ParsedVial(config, [], [], [])
    expect(parsed.keyOverrideLines()).toEqual(['A → B'])
  })
})

describe('base64 の UTF-8 往復', () => {
  it('日本語を含むテキストが往復で保持される', () => {
    const text = JSON.stringify({ macro: [[['text', 'あいうえお']]] })
    expect(decodeBase64ToText(encodeTextToBase64(text))).toBe(text)
  })
})
