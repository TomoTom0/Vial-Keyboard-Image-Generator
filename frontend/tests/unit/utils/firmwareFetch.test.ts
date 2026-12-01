import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fetchVilConfig } from '@/utils/vialProtocol'
import type { HidTransport } from '@/utils/vialHid'
import { registerCustomStructure } from '@/utils/keyboardConfig'
import { ParsedVialProcessor } from '@/utils/parsedVialProcessor'

// 実ファームウェアのモック: vial-qmk にある実際の crkbd 定義 (def) をそのまま返し、
// キーマップも実在する42キーだけを埋める。手書きの最小 def では、
// 実物にだけある形（回転クラスタ、負オフセット等）を検証できないため、
// 取得→構造生成→解析の全経路を実データで通す。
class RealFirmwareMock implements HidTransport {
  layers = 4
  rows = 8
  cols = 6
  defJson: string
  keymapBytes: Uint8Array

  constructor() {
    this.defJson = readFileSync(resolve(process.cwd(), 'tests/fixtures/crkbd_vial.json'), 'utf-8')
    const bytes = new Uint8Array(this.layers * this.rows * this.cols * 2)
    let o = 0
    for (let l = 0; l < this.layers; l++) {
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          // 実在するキー位置は rows 0-2/4-6 の全列と rows 3/7 の col 3-5 のみ
          const exists = r % 4 !== 3 || c >= 3
          const kc = exists ? 0x04 + ((r * this.cols + c) % 26) : 0
          bytes[o++] = (kc >> 8) & 0xff
          bytes[o++] = kc & 0xff
        }
      }
    }
    this.keymapBytes = bytes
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
        response[0] = 6
        response.set([1, 2, 3, 4, 5, 6, 7, 8], 4)
      } else if (vialCmd === 0x01) {
        const size = new TextEncoder().encode(this.defJson).length
        response[0] = size & 0xff
        response[1] = (size >> 8) & 0xff
        response[2] = (size >> 16) & 0xff
        response[3] = (size >> 24) & 0xff
      } else if (vialCmd === 0x02) {
        const page = data[2] | (data[3] << 8)
        const defBytes = new TextEncoder().encode(this.defJson)
        response.set(defBytes.subarray(page * 32, page * 32 + 32))
      }
      return response
    }
    switch (cmd) {
      case 0x01:
        response[1] = 0
        response[2] = 9
        break
      case 0x10:
        response[1] = this.layers
        break
      case 0x11: {
        const offset = (data[1] << 8) | data[2]
        const size = data[3]
        response.set(this.keymapBytes.subarray(offset, offset + size), 4)
        break
      }
      case 0x0c:
        response[1] = 0
        break
      case 0x0d:
        response[1] = 0
        response[2] = 0
        break
    }
    return response
  }

  async close(): Promise<void> {}
}

describe('実ファームウェアモックでの取得→解析', () => {
  it('42キーが全レイヤーに配置され、落下は 0 件', async () => {
    const identity = async (d: Uint8Array) => d
    const { config, definition } = await fetchVilConfig(new RealFirmwareMock(), { decompress: identity })
    expect(definition?.positions).toBeDefined()
    registerCustomStructure('device-crkbd-real', 'Crkbd', definition!.positions!)
    const parsed = ParsedVialProcessor.parseVialConfig(config, 'device-crkbd-real')
    expect(parsed.layers).toHaveLength(4)
    for (const layer of parsed.layers) {
      expect(layer.buttons.length).toBe(42)
    }
    expect(parsed.droppedKeys).toHaveLength(0)
  })
})
