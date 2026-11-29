import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { ParsedVialProcessor } from '@/utils/parsedVialProcessor'
import { detectKeyboardStructure } from '@/utils/structureDetection'
import type { VialConfig } from '@/utils/types'

const config = JSON.parse(readFileSync('public/data/sample_corne_w.vil', 'utf-8')) as VialConfig

describe('Corne W sample (from official KeyClicks keymap)', () => {
  it('auto-detects as corne_w', () => {
    expect(detectKeyboardStructure(config)).toBe('corne_w')
  })
  it('renders all 42 keys on layer 0 with no dropped keys', () => {
    const parsed = ParsedVialProcessor.parseVialConfig(config, 'corne_w', 'sample_corne_w')
    expect(parsed.droppedKeys).toHaveLength(0)
    expect(parsed.layers[0].buttons).toHaveLength(42)
  })
  it('as corne_v4 it reports dropped keys instead of silently losing them', () => {
    const parsed = ParsedVialProcessor.parseVialConfig(config, 'corne_v4', 'sample_corne_w')
    expect(parsed.droppedKeys!.length).toBeGreaterThan(0)
  })
})
