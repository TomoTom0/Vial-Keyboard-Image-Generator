import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useSettingsStore } from '@/stores/settings'

vi.mock('@/utils/keyboardConfig', () => ({
  getCurrentKeyboardLanguage: vi.fn(() => ({ id: 'japanese', name: '日本語', code: 'jp' })),
  setCurrentKeyboardLanguage: vi.fn(),
  getKeycodeForCharacter: vi.fn(() => null),
  keyboardStructures: [
    { id: 'corne_v4', name: 'corne_v4', displayName: 'Corne v4' },
    { id: 'corne_w', name: 'corne_w', displayName: 'Corne W' },
    { id: 'cheapiano_v2', name: 'cheapiano_v2', displayName: 'Cheapiano v2' },
  ],
  keyboardStructureOptions: [
    { id: 'auto', name: 'auto', displayName: '自動判定' },
    { id: 'corne_v4', name: 'corne_v4', displayName: 'Corne v4' },
    { id: 'corne_w', name: 'corne_w', displayName: 'Corne W' },
    { id: 'cheapiano_v2', name: 'cheapiano_v2', displayName: 'Cheapiano v2' },
  ],
  AUTO_STRUCTURE_ID: 'auto',
}))

describe('構造選択と自動判定の一致', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('初期選択は自動判定で、未判定時は corne_v4 にフォールバックする', () => {
    const store = useSettingsStore()
    expect(store.keyboardStructure).toBe('auto')
    expect(store.effectiveKeyboardStructure).toBe('corne_v4')
  })

  it('自動判定モードでは判定結果が実効構造になる', () => {
    const store = useSettingsStore()
    store.setDetectedKeyboardStructure('corne_w')
    expect(store.effectiveKeyboardStructure).toBe('corne_w')
  })

  it('手動選択は自動判定の結果で上書きされない', () => {
    const store = useSettingsStore()
    store.setKeyboardStructure('cheapiano_v2')
    store.setDetectedKeyboardStructure('corne_w')
    expect(store.keyboardStructure).toBe('cheapiano_v2')
    expect(store.effectiveKeyboardStructure).toBe('cheapiano_v2')
  })
})
