import { describe, it, expect } from 'vitest'
import {
  fetchVilConfig,
  fetchedVialFileName,
  parseMacroBuffer,
  getKeymapBuffer,
  getKeyboardDefinition,
  VIA_DYNAMIC_GET_BUFFER,
} from '../../../src/utils/vialProtocol'
import type { HidTransport } from '../../../src/utils/vialHid'

// 実機の代わりに VIA/Vial ファームウェアの応答を再現するフェイク
class FakeKeyboard implements HidTransport {
  layers = 2
  rows = 4
  cols = 8
  vialProtocol = 6
  viaProtocol = 9
  uidBytes = [0x08, 0x07, 0x06, 0x05, 0x04, 0x03, 0x02, 0x01]
  keymap: number[][][] // [layer][row][col] uint16
  encoders: Record<string, [number, number]> = {}
  macroBuffer: Uint8Array
  macroCount: number
  defJson: string
  tapDanceEntry: number[] = []
  comboEntry: number[] = []
  keyOverrideEntry: number[] = []
  keymapRequests: number[] = []

  constructor() {
    this.keymap = Array.from({ length: this.layers }, () =>
      Array.from({ length: this.rows }, () => Array.from({ length: this.cols }, () => 0)),
    )
    this.keymap[0][0][0] = 0x04 // KC_A
    this.keymap[0][0][1] = 0x4105 // LT1(KC_B)
    this.keymap[0][0][2] = 0x5221 // MO(1) v6
    this.keymap[0][1][0] = 0x0206 // LSFT(KC_C)
    this.keymap[0][1][1] = 0x5702 // TD(2)
    this.keymap[0][1][2] = 0x2207 // LSFT_T(KC_D) v6
    this.keymap[1][3][7] = 0x05 // KC_B（後段チャンク内）
    this.encoders['0,0'] = [0x7821, 0x7822] // RGB_MOD / RGB_RMOD
    this.encoders['1,0'] = [0xa9, 0xaa] // KC_VOLU / KC_VOLD

    // マクロ0: down LALT → tap KP_0,KP_1 → up LALT → delay 100 → text
    // マクロ1: 拡張 tap で LT1(KC_B)
    const macro0 = [
      0x01, 0x02, 0xe2,
      0x01, 0x01, 0x62, 0x01, 0x01, 0x59,
      0x01, 0x03, 0xe2,
      0x01, 0x04, 101, 1,
      ...new TextEncoder().encode('Hello, world!'),
    ]
    const macro1 = [0x01, 0x05, 0x05, 0x41]
    this.macroBuffer = new Uint8Array([...macro0, 0x00, ...macro1, 0x00])
    this.macroCount = 2

    this.defJson = JSON.stringify({
      name: 'Fake KB',
      matrix: { rows: this.rows, cols: this.cols },
      layouts: { keymap: [['0,0\ne0', '0,1'], ['1,0', '1,1']] },
    })

    const le16 = (v: number) => [v & 0xff, (v >> 8) & 0xff]
    // tap dance: tap=KC_MINUS hold=KC_LCTRL double=KC_NO taphold=KC_LALT term=0
    this.tapDanceEntry = [...le16(0x2d), ...le16(0xe0), ...le16(0x00), ...le16(0xe2), ...le16(0)]
    // combo: TD(15), KC_K, KC_L, KC_NO → KC_LANG1
    this.comboEntry = [...le16(0x570f), ...le16(0x0e), ...le16(0x0f), ...le16(0x00), ...le16(0x90)]
    // key override: KC_A → LSFT(KC_A), layers=0xFFFF, options=0x87
    this.keyOverrideEntry = [...le16(0x04), ...le16(0x0204), ...le16(0xffff), 0, 0, 0, 0x87]
  }

  private keymapBytes(): Uint8Array {
    const bytes = new Uint8Array(this.layers * this.rows * this.cols * 2)
    let offset = 0
    for (let l = 0; l < this.layers; l++) {
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const kc = this.keymap[l][r][c]
          bytes[offset++] = (kc >> 8) & 0xff
          bytes[offset++] = kc & 0xff
        }
      }
    }
    return bytes
  }

  async request(data: Uint8Array): Promise<Uint8Array> {
    const response = new Uint8Array(32)
    const cmd = data[0]
    // 実ファームウェア (via.c) は受信バッファをそのまま返すため、
    // VIA コマンドでは応答の先頭バイトにコマンドが残る (0xFE 系は上書きされる)
    if (cmd !== 0xfe) response[0] = cmd

    if (cmd === 0xfe) {
      const vialCmd = data[1]
      if (vialCmd === 0x00) {
        // version u32 LE + UID 8 バイト
        response[0] = this.vialProtocol
        response.set(this.uidBytes, 4)
      } else if (vialCmd === 0x01) {
        const size = new TextEncoder().encode(this.defJson).length
        response[0] = size & 0xff
        response[1] = (size >> 8) & 0xff
      } else if (vialCmd === 0x02) {
        const page = data[2] | (data[3] << 8)
        const defBytes = new TextEncoder().encode(this.defJson)
        response.set(defBytes.subarray(page * 32, page * 32 + 32))
      } else if (vialCmd === 0x03) {
        const [cw, ccw] = this.encoders[`${data[2]},${data[3]}`] ?? [0, 0]
        response[0] = (cw >> 8) & 0xff
        response[1] = cw & 0xff
        response[2] = (ccw >> 8) & 0xff
        response[3] = ccw & 0xff
      } else if (vialCmd === 0x0d) {
        const op = data[2]
        if (op === 0x00) {
          response[0] = 1 // tap dance
          response[1] = 1 // combo
          response[2] = 1 // key override
          response[3] = 0 // alt repeat
        } else if (op === 0x01) {
          response.set(this.tapDanceEntry, 1)
        } else if (op === 0x03) {
          response.set(this.comboEntry, 1)
        } else if (op === 0x05) {
          response.set(this.keyOverrideEntry, 1)
        }
      }
      return response
    }

    switch (cmd) {
      case 0x01: // VIA protocol version
        response[1] = (this.viaProtocol >> 8) & 0xff
        response[2] = this.viaProtocol & 0xff
        break
      case 0x10: // layer count
        response[1] = this.layers
        break
      case VIA_DYNAMIC_GET_BUFFER: {
        const offset = (data[1] << 8) | data[2]
        const size = data[3]
        this.keymapRequests.push(offset)
        response.set(this.keymapBytes().subarray(offset, offset + size), 4)
        break
      }
      case 0x0c: // macro count
        response[1] = this.macroCount
        break
      case 0x0d: // macro buffer size (BE u16)
        response[1] = (this.macroBuffer.length >> 8) & 0xff
        response[2] = this.macroBuffer.length & 0xff
        break
      case 0x0e: { // macro get buffer
        const offset = (data[1] << 8) | data[2]
        const size = data[3]
        response.set(this.macroBuffer.subarray(offset, offset + size), 4)
        break
      }
    }
    return response
  }

  async close(): Promise<void> {}
}

// def は xz 圧縮されて届くが、テストでは素通しのフェイク展開を使う
const identityDecompress = async (data: Uint8Array) => data

describe('fetchedVialFileName', () => {
  it('末尾に取得時刻のタイムスタンプが付く', () => {
    const name = fetchedVialFileName('Crkbd', new Date(2026, 11, 1, 18, 22, 25))
    expect(name).toBe('Crkbd_20261201-182225.vil')
  })

  it('デバイス名の使用できない文字は _ に置換される', () => {
    const name = fetchedVialFileName('My KB/2', new Date(2026, 0, 2, 3, 4, 5))
    expect(name).toBe('My_KB_2_20260102-030405.vil')
  })
})

describe('getKeymapBuffer のチャンク結合', () => {
  it('28 バイト単位で複数回に分けて読み、順序どおり結合する', async () => {
    const kb = new FakeKeyboard()
    const buffer = await getKeymapBuffer(kb, kb.layers, kb.rows, kb.cols)
    expect(buffer.length).toBe(2 * 4 * 8 * 2)
    expect(kb.keymapRequests).toEqual([0, 28, 56, 84, 112])
    // 後段チャンク (offset 126) のキーコードが正しく復元できる
    const offset = (1 * 4 * 8 + 3 * 8 + 7) * 2
    expect((buffer[offset] << 8) | buffer[offset + 1]).toBe(0x05)
  })
})

describe('fetchVilConfig', () => {
  it('レイヤー数が 0 で応答するデバイスでは、空のファイルを作らずエラーにする', async () => {
    const kb = new FakeKeyboard()
    kb.layers = 0
    await expect(fetchVilConfig(kb, { decompress: identityDecompress })).rejects.toThrow(
      /レイヤー数が取得できませんでした/,
    )
  })

  it('応答の先頭バイトがずれた場合は送り直して復旧する', async () => {
    const kb = new FakeKeyboard()
    const inner = kb.request.bind(kb)
    let corrupted = false
    kb.request = async (data: Uint8Array) => {
      const response = await inner(data)
      // レイヤー数取得の最初の応答だけ、遅れて届いた別応答のように先頭を壊す
      if (!corrupted && data[0] === 0x10) {
        corrupted = true
        const broken = new Uint8Array(response)
        broken[0] = 0x00
        return broken
      }
      return response
    }
    const { config } = await fetchVilConfig(kb, { decompress: identityDecompress })
    expect((config.layout as unknown as unknown[]).length).toBe(kb.layers)
  })

  it('.vil 互換の VialConfig を組み立てる', async () => {
    const kb = new FakeKeyboard()
    const { config, keyboardName, vialProtocol, viaProtocol } = await fetchVilConfig(kb, {
      decompress: identityDecompress,
    })

    expect(keyboardName).toBe('Fake KB')
    expect(vialProtocol).toBe(6)
    expect(viaProtocol).toBe(9)
    expect(config.vial_protocol).toBe(6)
    expect(config.via_protocol).toBe(9)

    const layout = config.layout as unknown as string[][][]
    expect(layout[0][0][0]).toBe('KC_A')
    expect(layout[0][0][1]).toBe('LT1(KC_B)')
    expect(layout[0][0][2]).toBe('MO(1)')
    expect(layout[0][1][0]).toBe('LSFT(KC_C)')
    expect(layout[0][1][1]).toBe('TD(2)')
    expect(layout[0][1][2]).toBe('LSFT_T(KC_D)')
    expect(layout[1][3][7]).toBe('KC_B')
    // layout の全セルが文字列であること（数値が残ると既存パーサが落ちる）
    for (const layer of layout) {
      for (const row of layer) {
        for (const cell of row) expect(typeof cell).toBe('string')
      }
    }

    expect(config.encoder_layout[0][0]).toEqual(['RGB_MOD', 'RGB_RMOD'])
    expect(config.encoder_layout[1][0]).toEqual(['KC_VOLU', 'KC_VOLD'])

    expect(config.macro[0]).toEqual([
      ['down', 'KC_LALT'],
      ['tap', 'KC_KP_0', 'KC_KP_1'],
      ['up', 'KC_LALT'],
      ['delay', 100],
      ['text', 'Hello, world!'],
    ])
    expect(config.macro[1]).toEqual([['tap', 'LT1(KC_B)']])

    expect(config.tap_dance[0]).toEqual(['KC_MINUS', 'KC_LCTRL', 'KC_NO', 'KC_LALT', 200])
    expect(config.combo[0]).toEqual(['TD(15)', 'KC_K', 'KC_L', 'KC_NO', 'KC_LANG1'])
    expect(config.key_override[0]).toEqual({
      trigger: 'KC_A',
      replacement: 'LSFT(KC_A)',
      layers: 65535,
      trigger_mods: 0,
      negative_mod_mask: 0,
      suppressed_mods: 0,
      options: 0x87,
    })
  })

  it('def の KLE キーマップから描画位置を生成する', async () => {
    const kb = new FakeKeyboard()
    kb.defJson = JSON.stringify({
      name: 'KLE KB',
      matrix: { rows: 2, cols: 3 },
      layouts: {
        keymap: [
          ['0,0\ne0', { x: 0.5 }, '0,1', { w: 2 }, '0,2'],
          ['1,0', '1,1', '1,2'],
        ],
      },
    })
    const def = await getKeyboardDefinition(kb, identityDecompress)
    expect(def?.name).toBe('KLE KB')
    expect(def?.positions?.[0][0]).toEqual({ x: 20, y: 20, width: 78, height: 60, rotation: 0 })
    expect(def?.positions?.[0][1].x).toBe(20 + 1.5 * 82)
    expect(def?.positions?.[0][2].width).toBe(2 * 82 - 4)
    expect(def?.positions?.[1][2].y).toBe(20 + 64)
    // エンコーダー 0: CW はキー位置、CCW は右隣
    expect(def?.positions?.[100][0]).toEqual({ x: 20, y: 20, width: 78, height: 60, rotation: 0 })
    expect(def?.positions?.[100][1].x).toBe(20 + 82)
  })

  it('fetchVilConfig の結果に def（描画位置を含む）が伝播する', async () => {
    const kb = new FakeKeyboard()
    const { definition } = await fetchVilConfig(kb, { decompress: identityDecompress })
    expect(definition?.positions?.[0][1]).toEqual({ x: 102, y: 20, width: 78, height: 60, rotation: 0 })
    expect(definition?.positions?.[100][0]).toEqual({ x: 20, y: 20, width: 78, height: 60, rotation: 0 })
  })

  it('def が取れなくても rows/cols 指定があれば継続できる', async () => {
    const kb = new FakeKeyboard()
    kb.defJson = 'not json'
    const { config } = await fetchVilConfig(kb, {
      rows: kb.rows,
      cols: kb.cols,
      encoderCount: 1,
      decompress: identityDecompress,
    })
    const layout = config.layout as unknown as string[][][]
    expect(layout[0][0][0]).toBe('KC_A')
  })

  it('def が取れず rows/cols も無ければエラーにする', async () => {
    const kb = new FakeKeyboard()
    kb.defJson = 'not json'
    await expect(fetchVilConfig(kb, { decompress: identityDecompress })).rejects.toThrow()
  })
})

describe('parseMacroBuffer', () => {
  it('v1 形式（protocol < 2）: 種別バイト + 1 バイトキーコード', () => {
    const buffer = new Uint8Array([1, 0x04, 2, 0xe0, 0x00])
    expect(parseMacroBuffer(buffer, 1, 1)).toEqual([
      [['tap', 'KC_A'], ['down', 'KC_LCTRL']],
    ])
  })
  it('複数マクロと終端、空マクロ', () => {
    const buffer = new Uint8Array([0x01, 0x01, 0x04, 0x00, 0x00])
    const macros = parseMacroBuffer(buffer, 2, 6)
    expect(macros[0]).toEqual([['tap', 'KC_A']])
    expect(macros[1]).toEqual([])
  })
  it('delay の符号化 (b1-1) + (b2-1)*255 を復元する', () => {
    // 300ms → (46-1) + (2-1)*255 = 300
    const buffer = new Uint8Array([0x01, 0x04, 46, 2, 0x00])
    expect(parseMacroBuffer(buffer, 1, 6)).toEqual([[['delay', 300]]])
  })
})
