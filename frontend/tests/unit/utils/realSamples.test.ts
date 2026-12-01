import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { findDroppedKeys, detectKeyboardStructure } from '@/utils/structureDetection'
import type { VialConfig } from '@/utils/types'

// 同梱の実サンプル .vil を fixture として使う。
// 構造表から生成した合成データでは、実ファイル特有の形
// （encoder_layout の割り当て等）を検証できないため、実物で担保する。
function loadSample(name: string): VialConfig {
  const path = resolve(process.cwd(), 'public/data', name)
  return JSON.parse(readFileSync(path, 'utf-8')) as VialConfig
}

describe('実サンプルの落下判定', () => {
  it('sample_corne_v4.vil は corne_v4 で落下 0 件と判定される', () => {
    const config = loadSample('sample_corne_v4.vil')
    expect(findDroppedKeys(config, 'corne_v4')).toHaveLength(0)
    expect(detectKeyboardStructure(config)).toBe('corne_v4')
  })

  it('sample_corne_w.vil は corne_w で落下 0 件と判定される', () => {
    const config = loadSample('sample_corne_w.vil')
    expect(findDroppedKeys(config, 'corne_w')).toHaveLength(0)
    expect(detectKeyboardStructure(config)).toBe('corne_w')
  })
})
