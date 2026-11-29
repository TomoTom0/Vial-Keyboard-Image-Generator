// WebHID トランスポート層: QMK Raw HID (usagePage 0xFF60, usage 0x61) 越しの
// 32 バイトレポート送受信。
//
// プロトコル層 (vialProtocol.ts) は HidTransport インターフェースだけに依存し、
// 実デバイスの代わりにフェイクを注入して単体テストできる。
//
// VIA/Vial の応答にはリクエスト ID が無く、ファームウェアが受信バッファを
// その場で書き換えて返す方式のため、リクエストは常に 1 本だけ直列化する。

export const RAW_HID_USAGE_PAGE = 0xff60
export const RAW_HID_USAGE = 0x61
export const HID_REPORT_SIZE = 32

export interface HidTransport {
  /** 32 バイトのリクエストを送り、対応する 32 バイトの応答を返す */
  request(data: Uint8Array, timeoutMs?: number): Promise<Uint8Array>
  close(): Promise<void>
}

// WebHID の最小限の型（@types/w3c-web-hid に依存しないための構造的型）
interface HIDDeviceLike {
  opened: boolean
  productName?: string
  open(): Promise<void>
  close(): Promise<void>
  sendReport(reportId: number, data: BufferSource): Promise<void>
  addEventListener(type: 'inputreport', listener: (event: HIDInputReportEventLike) => void): void
  removeEventListener(type: 'inputreport', listener: (event: HIDInputReportEventLike) => void): void
}
interface HIDInputReportEventLike {
  data: DataView
}
interface HIDLike {
  requestDevice(options: { filters: { usagePage: number; usage: number }[] }): Promise<HIDDeviceLike[]>
}

function getHid(): HIDLike | null {
  if (typeof navigator === 'undefined') return null
  const hid = (navigator as unknown as { hid?: HIDLike }).hid
  return hid ?? null
}

/** この環境で WebHID が使えるか（Chrome / Edge のみ） */
export function isWebHidSupported(): boolean {
  return getHid() !== null
}

export class VialHidTransport implements HidTransport {
  private device: HIDDeviceLike
  private pending: {
    resolve: (data: Uint8Array) => void
    reject: (error: Error) => void
    timer: ReturnType<typeof setTimeout>
  } | null = null
  private queue: Promise<unknown> = Promise.resolve()
  private onInputReport = (event: HIDInputReportEventLike) => {
    if (!this.pending) return
    let bytes = new Uint8Array(event.data.buffer, event.data.byteOffset, event.data.byteLength)
    // デバイスによっては先頭にレポート ID バイトが付いて 33 バイトで届く
    if (bytes.length === HID_REPORT_SIZE + 1 && bytes[0] === 0) {
      bytes = bytes.slice(1)
    }
    const pending = this.pending
    this.pending = null
    clearTimeout(pending.timer)
    pending.resolve(new Uint8Array(bytes))
  }

  private constructor(device: HIDDeviceLike) {
    this.device = device
  }

  static async connect(device: HIDDeviceLike): Promise<VialHidTransport> {
    const transport = new VialHidTransport(device)
    if (!device.opened) await device.open()
    device.addEventListener('inputreport', transport.onInputReport)
    return transport
  }

  /** デバイス選択ダイアログを出し、選択されたデバイスへ接続する */
  static async requestAndConnect(): Promise<VialHidTransport | null> {
    const hid = getHid()
    if (!hid) return null
    const devices = await hid.requestDevice({
      filters: [{ usagePage: RAW_HID_USAGE_PAGE, usage: RAW_HID_USAGE }],
    })
    if (!devices || devices.length === 0) return null
    return VialHidTransport.connect(devices[0])
  }

  get productName(): string {
    return this.device.productName ?? ''
  }

  request(data: Uint8Array, timeoutMs: number = 2000): Promise<Uint8Array> {
    // 応答の対応付けができないプロトコルのため、前のリクエストの完了を待って直列化する
    const run = this.queue.then(() => this.requestNow(data, timeoutMs))
    this.queue = run.catch(() => undefined)
    return run
  }

  private requestNow(data: Uint8Array, timeoutMs: number): Promise<Uint8Array> {
    return new Promise<Uint8Array>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending) {
          this.pending = null
          reject(new Error('キーボードからの応答がタイムアウトしました'))
        }
      }, timeoutMs)
      this.pending = { resolve, reject, timer }

      const report = new Uint8Array(HID_REPORT_SIZE)
      report.set(data.subarray(0, HID_REPORT_SIZE))
      this.device.sendReport(0, report).catch((error: unknown) => {
        if (this.pending) {
          this.pending = null
          clearTimeout(timer)
          reject(error instanceof Error ? error : new Error(String(error)))
        }
      })
    })
  }

  async close(): Promise<void> {
    this.device.removeEventListener('inputreport', this.onInputReport)
    if (this.pending) {
      clearTimeout(this.pending.timer)
      this.pending.reject(new Error('接続が閉じられました'))
      this.pending = null
    }
    if (this.device.opened) await this.device.close()
  }
}
