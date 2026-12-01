// VIA / Vial プロトコルでキーボードから .vil 互換データ (VialConfig) を読み取る。
//
// フレーミングは vial-qmk の via.c / vial.c と vial-gui の実装に拠る:
// - VIA コマンドは先頭 1 バイトがコマンド ID。バッファ取得系は
//   [cmd, offset(BE u16), size] で送り、応答のペイロードはバイト 4 から。
//   1 回に読めるのは 28 バイト (32 - ヘッダ 4)。
// - Vial コマンドは [0xFE, vial_cmd, ...] で送る。応答は受信バッファが
//   その場で書き換わる方式で、先頭に 0xFE は付かない（ペイロードがバイト 0 から）。
// - キーマップバッファ内のキーコードはビッグエンディアン u16、
//   Vial の dynamic entry 構造体内の u16 はリトルエンディアン。
import type { VialConfig, KeymapLayer, TapDanceInfo, KeyOverride } from './types'
import type { HidTransport } from './vialHid'
import { keycodeToName } from './keycodeTable'
import { parseKleKeymap } from './kleLayout'
import type { LayoutPositions } from './keyboardConfig'

export const VIA_GET_PROTOCOL_VERSION = 0x01
export const VIA_MACRO_GET_COUNT = 0x0c
export const VIA_MACRO_GET_BUFFER_SIZE = 0x0d
export const VIA_MACRO_GET_BUFFER = 0x0e
export const VIA_DYNAMIC_GET_LAYER_COUNT = 0x10
export const VIA_DYNAMIC_GET_BUFFER = 0x11

export const VIAL_PREFIX = 0xfe
export const VIAL_GET_KEYBOARD_ID = 0x00
export const VIAL_GET_SIZE = 0x01
export const VIAL_GET_DEF = 0x02
export const VIAL_GET_ENCODER = 0x03
export const VIAL_DYNAMIC_ENTRY_OP = 0x0d

const DYNAMIC_OP_GET_COUNTS = 0x00
const DYNAMIC_OP_TAP_DANCE_GET = 0x01
const DYNAMIC_OP_COMBO_GET = 0x03
const DYNAMIC_OP_KEY_OVERRIDE_GET = 0x05

/** バッファ取得 1 回分のペイロード上限 (32 バイトレポート - 4 バイトヘッダ) */
export const BUFFER_CHUNK_SIZE = 28
const REPORT_SIZE = 32

function makeRequest(...bytes: number[]): Uint8Array {
  const request = new Uint8Array(REPORT_SIZE)
  request.set(bytes)
  return request
}

function readU16BE(data: Uint8Array, offset: number): number {
  return (data[offset] << 8) | data[offset + 1]
}
function readU16LE(data: Uint8Array, offset: number): number {
  return data[offset] | (data[offset + 1] << 8)
}
function readU32LE(data: Uint8Array, offset: number): number {
  return (data[offset] | (data[offset + 1] << 8) | (data[offset + 2] << 16) | (data[offset + 3] << 24)) >>> 0
}

/**
 * VIA コマンドの応答確認付きリクエスト。
 * ファームウェア (via.c) は受信バッファをそのまま返すため、VIA コマンドでは
 * 応答の先頭バイトがコマンドと一致する。一致しない場合は、遅れて届いた
 * 別リクエストの応答を拾った可能性があるため、1 回だけ送り直す。
 * それでも一致しなければ、誤った内容でファイルを組み立てる前に止める。
 */
async function requestViaChecked(
  transport: HidTransport,
  requestBytes: number[],
): Promise<Uint8Array> {
  const command = requestBytes[0]
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await transport.request(makeRequest(...requestBytes))
    if (response[0] === command) return response
  }
  throw new Error(
    'キーボードからの応答がリクエストと一致しませんでした。接続し直してから再試行してください',
  )
}

/** VIA プロトコルバージョン (応答バイト 1-2 の BE u16) */
export async function getViaProtocolVersion(transport: HidTransport): Promise<number> {
  const response = await requestViaChecked(transport, [VIA_GET_PROTOCOL_VERSION])
  return readU16BE(response, 1)
}

/** Vial: キーボード ID。応答は [version u32 LE][UID 8 バイト] */
export async function getKeyboardId(
  transport: HidTransport,
): Promise<{ vialProtocol: number; uid: bigint }> {
  const response = await transport.request(makeRequest(VIAL_PREFIX, VIAL_GET_KEYBOARD_ID))
  const vialProtocol = readU32LE(response, 0)
  let uid = 0n
  for (let i = 0; i < 8; i++) {
    uid |= BigInt(response[4 + i]) << BigInt(8 * i)
  }
  return { vialProtocol, uid }
}

/** VIA dynamic keymap: レイヤー数 */
export async function getLayerCount(transport: HidTransport): Promise<number> {
  const response = await requestViaChecked(transport, [VIA_DYNAMIC_GET_LAYER_COUNT])
  return response[1]
}

/** offset/size チャンクでバッファ全量を読む共通処理（応答ペイロードはバイト 4 から） */
async function fetchBuffer(
  transport: HidTransport,
  command: number,
  totalSize: number,
): Promise<Uint8Array> {
  const out = new Uint8Array(totalSize)
  for (let offset = 0; offset < totalSize; offset += BUFFER_CHUNK_SIZE) {
    const size = Math.min(BUFFER_CHUNK_SIZE, totalSize - offset)
    const response = await requestViaChecked(transport, [
      command,
      (offset >> 8) & 0xff,
      offset & 0xff,
      size,
    ])
    out.set(response.subarray(4, 4 + size), offset)
  }
  return out
}

/** キーマップバッファ全量（layers * rows * cols * 2 バイト、キーコードは BE u16） */
export async function getKeymapBuffer(
  transport: HidTransport,
  layers: number,
  rows: number,
  cols: number,
): Promise<Uint8Array> {
  return fetchBuffer(transport, VIA_DYNAMIC_GET_BUFFER, layers * rows * cols * 2)
}

export async function getMacroCount(transport: HidTransport): Promise<number> {
  const response = await requestViaChecked(transport, [VIA_MACRO_GET_COUNT])
  return response[1]
}

export async function getMacroBufferSize(transport: HidTransport): Promise<number> {
  const response = await requestViaChecked(transport, [VIA_MACRO_GET_BUFFER_SIZE])
  return readU16BE(response, 1)
}

export async function getMacroBuffer(transport: HidTransport, size: number): Promise<Uint8Array> {
  return fetchBuffer(transport, VIA_MACRO_GET_BUFFER, size)
}

export interface KeyboardDefinition {
  name?: string
  rows: number
  cols: number
  encoderCount: number
  /** def の KLE キーマップから生成した描画位置（構造として登録できる） */
  positions?: LayoutPositions
}

/** xz 展開関数の型。テストではフェイクを注入できる */
export type XzDecompressor = (data: Uint8Array) => Promise<Uint8Array>

/** 既定の xz 展開（xz-decompress を遅延ロードする） */
export const defaultXzDecompressor: XzDecompressor = async (data) => {
  const { XzReadableStream } = await import('xz-decompress')
  const input = new Blob([data as BlobPart]).stream()
  const stream = new XzReadableStream(input)
  const buffer = await new Response(stream).arrayBuffer()
  return new Uint8Array(buffer)
}

/**
 * Vial: キーボード定義 (def) を取得する。
 * サイズ取得 (0x01) → ページ単位 (32 バイト) で取得 (0x02) → xz 展開 → JSON。
 * 失敗時は null を返し、呼び出し側が継続可否を判断する。
 */
export async function getKeyboardDefinition(
  transport: HidTransport,
  decompress: XzDecompressor = defaultXzDecompressor,
): Promise<KeyboardDefinition | null> {
  try {
    const sizeResponse = await transport.request(makeRequest(VIAL_PREFIX, VIAL_GET_SIZE))
    const size = readU32LE(sizeResponse, 0)
    if (size === 0 || size > 1024 * 1024) return null

    const compressed = new Uint8Array(size)
    const pages = Math.ceil(size / REPORT_SIZE)
    for (let page = 0; page < pages; page++) {
      const response = await transport.request(
        makeRequest(VIAL_PREFIX, VIAL_GET_DEF, page & 0xff, (page >> 8) & 0xff),
      )
      const start = page * REPORT_SIZE
      compressed.set(response.subarray(0, Math.min(REPORT_SIZE, size - start)), start)
    }

    const jsonText = new TextDecoder().decode(await decompress(compressed))
    const def = JSON.parse(jsonText) as {
      name?: string
      matrix?: { rows?: number; cols?: number }
      layouts?: { keymap?: unknown[][] }
    }
    const rows = def.matrix?.rows
    const cols = def.matrix?.cols
    if (!rows || !cols) return null

    // エンコーダーは keymap ラベルの "r,c\neN" 形式から数える
    const encoders = new Set<number>()
    for (const row of def.layouts?.keymap ?? []) {
      for (const label of row) {
        if (typeof label !== 'string') continue
        const match = label.match(/e(\d+)/)
        if (match) encoders.add(parseInt(match[1], 10))
      }
    }

    // KLE キーマップから描画位置を生成する（組み込み構造に無いキーボードでも
    // 取得したその場で描画できるよう、呼び出し側が構造として登録する）
    const positions = parseKleKeymap(def.layouts?.keymap)
    return {
      name: def.name,
      rows,
      cols,
      encoderCount: encoders.size,
      positions: Object.keys(positions).length > 0 ? positions : undefined,
    }
  } catch {
    return null
  }
}

/** Vial: エンコーダー 1 個分の [cw, ccw] キーコード（応答は BE u16 × 2、バイト 0 から） */
export async function getEncoder(
  transport: HidTransport,
  layer: number,
  index: number,
): Promise<[number, number]> {
  const response = await transport.request(makeRequest(VIAL_PREFIX, VIAL_GET_ENCODER, layer, index))
  return [readU16BE(response, 0), readU16BE(response, 2)]
}

export interface DynamicEntryCounts {
  tapDance: number
  combo: number
  keyOverride: number
  altRepeatKey: number
}

/** Vial dynamic entry: 種別ごとのエントリ数（応答バイト 0-3） */
export async function getDynamicEntryCounts(transport: HidTransport): Promise<DynamicEntryCounts> {
  const response = await transport.request(
    makeRequest(VIAL_PREFIX, VIAL_DYNAMIC_ENTRY_OP, DYNAMIC_OP_GET_COUNTS),
  )
  return {
    tapDance: response[0],
    combo: response[1],
    keyOverride: response[2],
    altRepeatKey: response[3],
  }
}

async function getDynamicEntry(
  transport: HidTransport,
  op: number,
  index: number,
): Promise<Uint8Array> {
  const response = await transport.request(makeRequest(VIAL_PREFIX, VIAL_DYNAMIC_ENTRY_OP, op, index))
  // 応答バイト 0 はステータス、構造体はバイト 1 から（u16 は LE）
  return response.subarray(1)
}

/** tap dance エントリ: [on_tap, on_hold, on_double_tap, on_tap_hold, custom_tapping_term] */
export async function getTapDanceEntry(
  transport: HidTransport,
  index: number,
): Promise<[number, number, number, number, number]> {
  const data = await getDynamicEntry(transport, DYNAMIC_OP_TAP_DANCE_GET, index)
  return [
    readU16LE(data, 0),
    readU16LE(data, 2),
    readU16LE(data, 4),
    readU16LE(data, 6),
    readU16LE(data, 8),
  ]
}

/** combo エントリ: 入力 4 キー + 出力（すべて u16 LE） */
export async function getComboEntry(
  transport: HidTransport,
  index: number,
): Promise<{ inputs: [number, number, number, number]; output: number }> {
  const data = await getDynamicEntry(transport, DYNAMIC_OP_COMBO_GET, index)
  return {
    inputs: [readU16LE(data, 0), readU16LE(data, 2), readU16LE(data, 4), readU16LE(data, 6)],
    output: readU16LE(data, 8),
  }
}

export interface KeyOverrideEntry {
  trigger: number
  replacement: number
  layers: number
  triggerMods: number
  negativeModMask: number
  suppressedMods: number
  options: number
}

/** key override エントリ: u16 LE × 3 + u8 × 4 */
export async function getKeyOverrideEntry(
  transport: HidTransport,
  index: number,
): Promise<KeyOverrideEntry> {
  const data = await getDynamicEntry(transport, DYNAMIC_OP_KEY_OVERRIDE_GET, index)
  return {
    trigger: readU16LE(data, 0),
    replacement: readU16LE(data, 2),
    layers: readU16LE(data, 4),
    triggerMods: data[6],
    negativeModMask: data[7],
    suppressedMods: data[8],
    options: data[9],
  }
}

// ---------------------------------------------------------------------------
// マクロバッファの解釈
// ---------------------------------------------------------------------------

type MacroAction = unknown[]

/**
 * マクロバッファ（0x00 区切りで macro_count 個）を .vil の macro 形式へ変換する。
 *
 * 形式は vial-gui の macro_deserialize に拠る:
 * - vial protocol >= 2（advanced macros）: 0x01 プレフィックス + アクション種別
 *   (1=tap / 2=down / 3=up、続く 1 バイトがキーコード。
 *    5/6/7 は拡張版で続く 2 バイト LE がキーコード)、
 *   4=delay（続く 2 バイトで (b1-1) + (b2-1)*255 ミリ秒）。
 *   それ以外のバイトはテキスト文字（UTF-8）として蓄積する。
 * - protocol < 2: アクション種別バイト (1/2/3) の直後に 1 バイトのキーコード、
 *   それ以外のバイトはテキスト文字。
 * 連続する同種アクションは .vil の慣例どおり 1 エントリにまとめる
 * （例: ["tap", "KC_A", "KC_B"]）。
 */
export function parseMacroBuffer(buffer: Uint8Array, macroCount: number, vialProtocol: number): unknown[][] {
  // 0x00 区切りに分割（末尾の余りは捨てる）
  const chunks: Uint8Array[] = []
  let start = 0
  for (let i = 0; i < buffer.length && chunks.length < macroCount; i++) {
    if (buffer[i] === 0x00) {
      chunks.push(buffer.subarray(start, i))
      start = i + 1
    }
  }
  while (chunks.length < macroCount) chunks.push(new Uint8Array(0))
  return chunks.map((chunk) => parseSingleMacro(chunk, vialProtocol))
}

function parseSingleMacro(data: Uint8Array, vialProtocol: number): unknown[] {
  const advanced = vialProtocol >= 2
  const actions: MacroAction[] = []
  let textBytes: number[] = []

  const flushText = () => {
    if (textBytes.length === 0) return
    actions.push(['text', new TextDecoder().decode(new Uint8Array(textBytes))])
    textBytes = []
  }
  const pushKeyAction = (kind: 'tap' | 'down' | 'up', keycode: number, protocol: number) => {
    flushText()
    const name = keycodeToName(keycode, protocol)
    const last = actions[actions.length - 1]
    if (last && last[0] === kind) {
      last.push(name)
    } else {
      actions.push([kind, name])
    }
  }

  let i = 0
  while (i < data.length) {
    const byte = data[i]
    if (advanced && byte === 0x01) {
      const act = data[i + 1]
      if (act === 1 || act === 2 || act === 3) {
        if (i + 2 > data.length - 1) break
        const kind = act === 1 ? 'tap' : act === 2 ? 'down' : 'up'
        pushKeyAction(kind, data[i + 2], vialProtocol)
        i += 3
      } else if (act === 5 || act === 6 || act === 7) {
        if (i + 3 > data.length - 1) break
        let kc = readU16LE(data, i + 2)
        // QMK の decode_keycode と同じ換算（vial-gui macro.py と同一）
        if (kc > 0xff00) kc = (kc & 0xff) << 8
        const kind = act === 5 ? 'tap' : act === 6 ? 'down' : 'up'
        pushKeyAction(kind, kc, vialProtocol)
        i += 4
      } else if (act === 4) {
        if (i + 3 > data.length - 1) break
        const delay = data[i + 2] - 1 + (data[i + 3] - 1) * 255
        flushText()
        actions.push(['delay', delay])
        i += 4
      } else {
        // 不正なアクション種別は vial-gui と同様に 2 バイト読み飛ばす
        i += 2
      }
    } else if (!advanced && (byte === 1 || byte === 2 || byte === 3)) {
      if (i + 1 > data.length - 1) break
      const kind = byte === 1 ? 'tap' : byte === 2 ? 'down' : 'up'
      pushKeyAction(kind, data[i + 1], vialProtocol)
      i += 2
    } else {
      textBytes.push(byte)
      i += 1
    }
  }
  flushText()
  return actions
}

// ---------------------------------------------------------------------------
// .vil (VialConfig) の組み立て
// ---------------------------------------------------------------------------

export interface FetchVilOptions {
  /** def が取れない場合の行列サイズ指定（省略時は def 必須） */
  rows?: number
  cols?: number
  /** def が取れない場合のエンコーダー数（省略時はプローブで推定） */
  encoderCount?: number
  decompress?: XzDecompressor
}

/**
 * 取得した .vil のファイル名: `<デバイス名>_<YYYYMMDD-HHmmss>.vil`。
 * 取得のたびに別スナップショットとして残るため、末尾に取得時刻を付ける
 * （同名だと履歴が上書きされ、いつの取得か区別できない）。
 */
export function fetchedVialFileName(deviceName: string, date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp =
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  return `${deviceName.replace(/[^\w.-]+/g, '_')}_${stamp}.vil`
}

export interface FetchVilResult {
  config: VialConfig
  keyboardName?: string
  vialProtocol: number
  viaProtocol: number
  /** 取得できた場合のキーボード定義（配置座標を含む） */
  definition?: KeyboardDefinition
}

/** def が無い場合のエンコーダー数プローブ: 全レイヤーで両方向 KC_NO になったら終端とみなす */
async function probeEncoderCount(
  transport: HidTransport,
  layerCount: number,
): Promise<number> {
  const MAX_ENCODERS = 16
  for (let index = 0; index < MAX_ENCODERS; index++) {
    let allEmpty = true
    for (let layer = 0; layer < layerCount; layer++) {
      const [cw, ccw] = await getEncoder(transport, layer, index)
      if (cw !== 0 || ccw !== 0) {
        allEmpty = false
        break
      }
    }
    if (allEmpty) return index
  }
  return MAX_ENCODERS
}

/**
 * 接続中キーボードから全データを読み、VialConfig を組み立てる。
 * 行列サイズは def (キーボード定義 JSON) から得るのが原則。
 * VIA には行列サイズを返すコマンドが無いため、def が取得できず
 * options.rows/cols も無い場合はエラーを投げる。
 */
export async function fetchVilConfig(
  transport: HidTransport,
  options: FetchVilOptions = {},
): Promise<FetchVilResult> {
  const viaProtocol = await getViaProtocolVersion(transport)
  const { vialProtocol, uid } = await getKeyboardId(transport)
  const layerCount = await getLayerCount(transport)
  if (layerCount < 1 || layerCount > 24) {
    // 0 や異常値は、デバイスが応答していない／対象外のデバイスを選んだ
    // 可能性が高い。空のファイルを組み立てて成功扱いにしない。
    throw new Error(
      `レイヤー数が取得できませんでした（応答値: ${layerCount}）。キーボードが接続・応答しているか、選択したデバイスが正しいかを確認してください`,
    )
  }

  const definition = await getKeyboardDefinition(transport, options.decompress)
  const rows = definition?.rows ?? options.rows
  const cols = definition?.cols ?? options.cols
  if (!rows || !cols) {
    throw new Error(
      'キーボード定義 (def) を取得できなかったため、行列サイズが分かりませんでした',
    )
  }

  // キーマップ
  const keymapBuffer = await getKeymapBuffer(transport, layerCount, rows, cols)
  const layout: KeymapLayer[] = []
  for (let layer = 0; layer < layerCount; layer++) {
    const layerRows: string[][] = []
    for (let row = 0; row < rows; row++) {
      const colsArray: string[] = []
      for (let col = 0; col < cols; col++) {
        const offset = (layer * rows * cols + row * cols + col) * 2
        colsArray.push(keycodeToName(readU16BE(keymapBuffer, offset), vialProtocol))
      }
      layerRows.push(colsArray)
    }
    layout.push(layerRows as unknown as KeymapLayer)
  }

  // エンコーダー
  const encoderCount =
    definition?.encoderCount ?? options.encoderCount ?? (await probeEncoderCount(transport, layerCount))
  const encoderLayout: string[][][] = []
  for (let layer = 0; layer < layerCount; layer++) {
    const layerEncoders: string[][] = []
    for (let index = 0; index < encoderCount; index++) {
      const [cw, ccw] = await getEncoder(transport, layer, index)
      layerEncoders.push([keycodeToName(cw, vialProtocol), keycodeToName(ccw, vialProtocol)])
    }
    encoderLayout.push(layerEncoders)
  }

  // マクロ
  const macroCount = await getMacroCount(transport)
  const macroBufferSize = await getMacroBufferSize(transport)
  const macroBuffer = macroBufferSize > 0 ? await getMacroBuffer(transport, macroBufferSize) : new Uint8Array(0)
  const macro = parseMacroBuffer(macroBuffer, macroCount, vialProtocol)

  // dynamic entries (tap dance / combo / key override)
  const counts = await getDynamicEntryCounts(transport)

  const tapDance: TapDanceInfo[] = []
  for (let index = 0; index < counts.tapDance; index++) {
    const [tap, hold, doubleTap, tapHold, term] = await getTapDanceEntry(transport, index)
    tapDance.push([
      keycodeToName(tap, vialProtocol),
      keycodeToName(hold, vialProtocol),
      keycodeToName(doubleTap, vialProtocol),
      keycodeToName(tapHold, vialProtocol),
      // custom_tapping_term が 0 の場合は QMK 既定の 200ms として記録する
      term === 0 ? 200 : term,
    ] as unknown as TapDanceInfo)
  }

  const combo: string[][] = []
  for (let index = 0; index < counts.combo; index++) {
    const entry = await getComboEntry(transport, index)
    combo.push([
      ...entry.inputs.map((kc) => keycodeToName(kc, vialProtocol)),
      keycodeToName(entry.output, vialProtocol),
    ])
  }

  const keyOverride: KeyOverride[] = []
  for (let index = 0; index < counts.keyOverride; index++) {
    const entry = await getKeyOverrideEntry(transport, index)
    keyOverride.push({
      trigger: keycodeToName(entry.trigger, vialProtocol),
      replacement: keycodeToName(entry.replacement, vialProtocol),
      layers: entry.layers,
      trigger_mods: entry.triggerMods,
      negative_mod_mask: entry.negativeModMask,
      suppressed_mods: entry.suppressedMods,
      options: entry.options,
    })
  }

  const config: VialConfig = {
    version: 1,
    uid: Number(uid),
    layout,
    encoder_layout: encoderLayout,
    // VIA の layout options は取得していないため 0（.vil の既定値）
    layout_options: 0,
    macro,
    vial_protocol: vialProtocol,
    via_protocol: viaProtocol,
    tap_dance: tapDance,
    combo,
    key_override: keyOverride,
    alt_repeat_key: [],
    settings: {},
  }

  return {
    config,
    keyboardName: definition?.name,
    vialProtocol,
    viaProtocol,
    definition: definition ?? undefined,
  }
}
