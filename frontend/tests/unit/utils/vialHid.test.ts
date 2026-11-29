import { describe, it, expect } from 'vitest'
import { VialHidTransport, isWebHidSupported } from '../../../src/utils/vialHid'

// WebHID デバイスの最小フェイク: sendReport を受けたら即座に応答レポートを返す
class FakeHidDevice {
  opened = false
  productName = 'Fake HID'
  private listeners: ((event: { data: DataView }) => void)[] = []
  sentReports: Uint8Array[] = []

  async open(): Promise<void> {
    this.opened = true
  }
  async close(): Promise<void> {
    this.opened = false
  }
  addEventListener(_type: 'inputreport', listener: (event: { data: DataView }) => void): void {
    this.listeners.push(listener)
  }
  removeEventListener(_type: 'inputreport', listener: (event: { data: DataView }) => void): void {
    this.listeners = this.listeners.filter((l) => l !== listener)
  }
  async sendReport(_reportId: number, data: BufferSource): Promise<void> {
    const bytes = new Uint8Array(data as ArrayBuffer)
    this.sentReports.push(new Uint8Array(bytes))
    // リクエストの先頭バイトを反転させた応答を非同期で返す
    const response = new Uint8Array(32)
    response[0] = bytes[0] ^ 0xff
    const view = new DataView(response.buffer)
    queueMicrotask(() => {
      for (const listener of this.listeners) listener({ data: view })
    })
  }
}

describe('VialHidTransport', () => {
  it('32 バイトで送り、応答を受け取る。リクエストは直列化される', async () => {
    const device = new FakeHidDevice()
    const transport = await VialHidTransport.connect(device as never)

    const [r1, r2] = await Promise.all([
      transport.request(new Uint8Array([0x01])),
      transport.request(new Uint8Array([0x02])),
    ])
    expect(device.sentReports).toHaveLength(2)
    expect(device.sentReports[0].length).toBe(32)
    expect(r1[0]).toBe(0x01 ^ 0xff)
    expect(r2[0]).toBe(0x02 ^ 0xff)
    await transport.close()
    expect(device.opened).toBe(false)
  })

  it('応答が無い場合はタイムアウトする', async () => {
    const device = new FakeHidDevice()
    device.sendReport = async () => undefined // 応答を返さない
    const transport = await VialHidTransport.connect(device as never)
    await expect(transport.request(new Uint8Array([0x01]), 30)).rejects.toThrow()
    await transport.close()
  })
})

describe('isWebHidSupported', () => {
  it('happy-dom 環境（navigator.hid なし）では false', () => {
    expect(isWebHidSupported()).toBe(false)
  })
})
