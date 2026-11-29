// uint16 キーコード → .vil キーコード名の変換表
//
// レンジ定義の出典は vial-gui の keycodes_v5.py / keycodes_v6.py
// （= vial-qmk ファームウェアが実際に送出する符号化。QMK quantum_keycodes.h 由来）。
// Vial プロトコル 6 では QMK の新番号体系（MO=0x5220 等）、
// 5 以下では旧番号体系（MO=0x5100 等）と符号化が異なるため、
// デバイスが報告した vial_protocol で切り替える（vial-gui も同じ方式）。
//
// 変換できないコードは "0xXXXX" 形式の文字列にする。数値のまま layout に
// 残すと既存パーサ（vialDataProcessor が keycode.startsWith を呼ぶ）が
// TypeError で落ちるため、必ず文字列化する。

const BASIC_KEYCODES: Record<number, string> = {
  0x00: 'KC_NO',
  0x01: 'KC_TRNS',
  0x28: 'KC_ENTER',
  0x29: 'KC_ESCAPE',
  0x2a: 'KC_BSPACE',
  0x2b: 'KC_TAB',
  0x2c: 'KC_SPACE',
  0x2d: 'KC_MINUS',
  0x2e: 'KC_EQUAL',
  0x2f: 'KC_LBRACKET',
  0x30: 'KC_RBRACKET',
  0x31: 'KC_BSLASH',
  0x32: 'KC_NONUS_HASH',
  0x33: 'KC_SCOLON',
  0x34: 'KC_QUOTE',
  0x35: 'KC_GRAVE',
  0x36: 'KC_COMMA',
  0x37: 'KC_DOT',
  0x38: 'KC_SLASH',
  0x39: 'KC_CAPSLOCK',
  0x46: 'KC_PSCREEN',
  0x47: 'KC_SCROLLLOCK',
  0x48: 'KC_PAUSE',
  0x49: 'KC_INSERT',
  0x4a: 'KC_HOME',
  0x4b: 'KC_PGUP',
  0x4c: 'KC_DELETE',
  0x4d: 'KC_END',
  0x4e: 'KC_PGDOWN',
  0x4f: 'KC_RIGHT',
  0x50: 'KC_LEFT',
  0x51: 'KC_DOWN',
  0x52: 'KC_UP',
  0x53: 'KC_NUMLOCK',
  0x54: 'KC_KP_SLASH',
  0x55: 'KC_KP_ASTERISK',
  0x56: 'KC_KP_MINUS',
  0x57: 'KC_KP_PLUS',
  0x58: 'KC_KP_ENTER',
  0x63: 'KC_KP_DOT',
  0x64: 'KC_NONUS_BSLASH',
  0x65: 'KC_APPLICATION',
  0x67: 'KC_KP_EQUAL',
  0x74: 'KC_EXEC',
  0x75: 'KC_HELP',
  0x77: 'KC_SLCT',
  0x78: 'KC_STOP',
  0x79: 'KC_AGIN',
  0x7a: 'KC_UNDO',
  0x7b: 'KC_CUT',
  0x7c: 'KC_COPY',
  0x7d: 'KC_PSTE',
  0x7e: 'KC_FIND',
  0x80: 'KC__VOLUP',
  0x81: 'KC__VOLDOWN',
  0x85: 'KC_KP_COMMA',
  0x87: 'KC_RO',
  0x88: 'KC_KANA',
  0x89: 'KC_JYEN',
  0x8a: 'KC_HENK',
  0x8b: 'KC_MHEN',
  0x90: 'KC_LANG1',
  0x91: 'KC_LANG2',
  0x92: 'KC_LANG3',
  0x93: 'KC_LANG4',
  0x94: 'KC_LANG5',
  0x95: 'KC_LANG6',
  0x96: 'KC_LANG7',
  0x97: 'KC_LANG8',
  0x98: 'KC_LANG9',
  0xa5: 'KC_PWR',
  0xa6: 'KC_SLEP',
  0xa7: 'KC_WAKE',
  0xa8: 'KC_MUTE',
  0xa9: 'KC_VOLU',
  0xaa: 'KC_VOLD',
  0xab: 'KC_MNXT',
  0xac: 'KC_MPRV',
  0xad: 'KC_MSTP',
  0xae: 'KC_MPLY',
  0xaf: 'KC_MSEL',
  0xb0: 'KC_EJCT',
  0xb1: 'KC_MAIL',
  0xb2: 'KC_CALC',
  0xb3: 'KC_MYCM',
  0xb4: 'KC_WSCH',
  0xb5: 'KC_WHOM',
  0xb6: 'KC_WBAK',
  0xb7: 'KC_WFWD',
  0xb8: 'KC_WSTP',
  0xb9: 'KC_WREF',
  0xba: 'KC_WFAV',
  0xbb: 'KC_MFFD',
  0xbc: 'KC_MRWD',
  0xbd: 'KC_BRIU',
  0xbe: 'KC_BRID',
  0xe0: 'KC_LCTRL',
  0xe1: 'KC_LSHIFT',
  0xe2: 'KC_LALT',
  0xe3: 'KC_LGUI',
  0xe4: 'KC_RCTRL',
  0xe5: 'KC_RSHIFT',
  0xe6: 'KC_RALT',
  0xe7: 'KC_RGUI',
}

// HID 順の連番区間はループで埋める
for (let i = 0; i < 26; i++) BASIC_KEYCODES[0x04 + i] = `KC_${String.fromCharCode(65 + i)}`
for (let i = 0; i < 9; i++) BASIC_KEYCODES[0x1e + i] = `KC_${i + 1}`
BASIC_KEYCODES[0x27] = 'KC_0'
for (let i = 0; i < 12; i++) BASIC_KEYCODES[0x3a + i] = `KC_F${i + 1}`
for (let i = 0; i < 10; i++) BASIC_KEYCODES[0x59 + i] = `KC_KP_${(i + 1) % 10}`
for (let i = 0; i < 12; i++) BASIC_KEYCODES[0x68 + i] = `KC_F${13 + i}`

// プロトコル 5 のマウスキーは 0xF0 台、6 では 0xCD 台（vial-gui の表で確認できた分のみ）
const BASIC_KEYCODES_V5: Record<number, string> = {
  ...BASIC_KEYCODES,
  0xf0: 'KC_MS_U',
  0xf1: 'KC_MS_D',
  0xf2: 'KC_MS_L',
  0xf3: 'KC_MS_R',
  0xf4: 'KC_BTN1',
  0xf5: 'KC_BTN2',
  0xf6: 'KC_BTN3',
  0xf7: 'KC_BTN4',
}
const BASIC_KEYCODES_V6: Record<number, string> = {
  ...BASIC_KEYCODES,
  0xcd: 'KC_MS_U',
  0xce: 'KC_MS_D',
}

// 単一コードの特殊キー（RGB / バックライト / オーディオ系。値は vial-gui の表そのまま）
const SPECIAL_KEYCODES_V5: Record<number, string> = {
  0x5c16: 'KC_GESC',
  0x5c1d: 'AU_ON', 0x5c1e: 'AU_OFF', 0x5c1f: 'AU_TOG',
  0x5c26: 'MU_ON', 0x5c27: 'MU_OFF', 0x5c28: 'MU_TOG', 0x5c29: 'MU_MOD',
  0x5cbb: 'BL_ON', 0x5cbc: 'BL_OFF', 0x5cbd: 'BL_DEC', 0x5cbe: 'BL_INC',
  0x5cbf: 'BL_TOGG', 0x5cc0: 'BL_STEP', 0x5cc1: 'BL_BRTG',
  0x5cc2: 'RGB_TOG', 0x5cc3: 'RGB_MOD', 0x5cc4: 'RGB_RMOD', 0x5cc5: 'RGB_HUI',
  0x5cc6: 'RGB_HUD', 0x5cc7: 'RGB_SAI', 0x5cc8: 'RGB_SAD', 0x5cc9: 'RGB_VAI',
  0x5cca: 'RGB_VAD', 0x5ccb: 'RGB_SPI', 0x5ccc: 'RGB_SPD', 0x5ccd: 'RGB_M_P',
  0x5cce: 'RGB_M_B', 0x5ccf: 'RGB_M_R', 0x5cd0: 'RGB_M_SW', 0x5cd1: 'RGB_M_SN',
  0x5cd2: 'RGB_M_K', 0x5cd3: 'RGB_M_X', 0x5cd4: 'RGB_M_G', 0x5cd5: 'RGB_M_T',
}
const SPECIAL_KEYCODES_V6: Record<number, string> = {
  0x7480: 'AU_ON', 0x7481: 'AU_OFF', 0x7482: 'AU_TOG',
  0x7490: 'MU_ON', 0x7491: 'MU_OFF', 0x7492: 'MU_TOG', 0x7493: 'MU_MOD',
  0x7800: 'BL_ON', 0x7801: 'BL_OFF', 0x7802: 'BL_TOGG', 0x7803: 'BL_DEC',
  0x7804: 'BL_INC', 0x7805: 'BL_STEP', 0x7806: 'BL_BRTG',
  0x7820: 'RGB_TOG', 0x7821: 'RGB_MOD', 0x7822: 'RGB_RMOD', 0x7823: 'RGB_HUI',
  0x7824: 'RGB_HUD', 0x7825: 'RGB_SAI', 0x7826: 'RGB_SAD', 0x7827: 'RGB_VAI',
  0x7828: 'RGB_VAD', 0x7829: 'RGB_SPI', 0x782a: 'RGB_SPD', 0x782b: 'RGB_M_P',
  0x782c: 'RGB_M_B', 0x782d: 'RGB_M_R', 0x782e: 'RGB_M_SW', 0x782f: 'RGB_M_SN',
  0x7830: 'RGB_M_K', 0x7831: 'RGB_M_X', 0x7832: 'RGB_M_G', 0x7833: 'RGB_M_T',
  0x7c16: 'KC_GESC',
}

// 修飾ビット（QMK の MOD_* 値。右手側は 0x10 ビット + 左手側ビット）
const MOD_BIT_NAMES: Record<number, string> = {
  0x01: 'LCTL', 0x02: 'LSFT', 0x04: 'LALT', 0x08: 'LGUI',
}
const MOD_BIT_NAMES_RIGHT: Record<number, string> = {
  0x01: 'RCTL', 0x02: 'RSFT', 0x04: 'RALT', 0x08: 'RGUI',
}
// 修飾の組み合わせに対する vial の慣用名（vial-gui の masked keycodes 由来）
const MOD_COMBO_NAMES: Record<number, string> = {
  0x01: 'LCTL', 0x02: 'LSFT', 0x04: 'LALT', 0x08: 'LGUI',
  0x11: 'RCTL', 0x12: 'RSFT', 0x14: 'RALT', 0x18: 'RGUI',
  0x03: 'C_S', 0x05: 'LCA', 0x06: 'LSA', 0x07: 'MEH', 0x09: 'LCG',
  0x0a: 'SGUI', 0x0c: 'LAG', 0x0d: 'LCAG', 0x0f: 'HYPR',
  0x13: 'RC_S', 0x15: 'RCA', 0x16: 'RSA', 0x19: 'RCG', 0x1c: 'RAG', 0x1d: 'RCAG',
}

function unknownKeycode(code: number): string {
  return `0x${code.toString(16).toUpperCase().padStart(4, '0')}`
}

function basicName(code: number, vialProtocol: number): string {
  const table = vialProtocol >= 6 ? BASIC_KEYCODES_V6 : BASIC_KEYCODES_V5
  return table[code] ?? unknownKeycode(code)
}

/** MOD_* 式（OSM / LM の引数用）。例: 0x01 → "MOD_LCTL"、0x03 → "MOD_LCTL|MOD_LSFT" */
export function modExpression(mod: number): string {
  if (mod === 0x0f) return 'MOD_HYPR'
  if (mod === 0x07) return 'MOD_MEH'
  const names: string[] = []
  const bits = mod & 0x0f
  const table = mod & 0x10 ? MOD_BIT_NAMES_RIGHT : MOD_BIT_NAMES
  for (const bit of [0x01, 0x02, 0x04, 0x08]) {
    if (bits & bit) names.push(`MOD_${table[bit]}`)
  }
  return names.length > 0 ? names.join('|') : '0'
}

/** 修飾付きキー / Mod-Tap の接頭辞名。慣用名がない組み合わせは null */
function modPrefixName(mod: number): string | null {
  return MOD_COMBO_NAMES[mod] ?? null
}

/**
 * uint16 キーコードを .vil のキーコード名へ変換する。
 * vialProtocol はデバイスが報告した Vial プロトコルバージョン（未取得時は 6）。
 */
export function keycodeToName(code: number, vialProtocol: number = 6): string {
  const v6 = vialProtocol >= 6

  if (code <= 0xff) return basicName(code, vialProtocol)

  const specials = v6 ? SPECIAL_KEYCODES_V6 : SPECIAL_KEYCODES_V5
  if (specials[code]) return specials[code]

  const high = code & 0xff00
  const low = code & 0xff

  // QK_MACRO: M(n)
  if (high === 0x7700) return `M(${low})`
  // QK_TAP_DANCE: TD(n)
  if (high === 0x5700) return `TD(${low})`
  // QK_LAYER_TAP: LT(layer, kc) — .vil 表記は LT<layer>(kc)
  if (high >= 0x4000 && high <= 0x4f00) {
    return `LT${(code >> 8) & 0x0f}(${basicName(low, vialProtocol)})`
  }

  if (v6) {
    // QK_MOD_TAP (0x2000-0x3FFF): MT / <MOD>_T(kc)
    if (code >= 0x2000 && code <= 0x3fff) {
      const prefix = modPrefixName((code >> 8) & 0x1f)
      if (prefix) return `${prefix}_T(${basicName(low, vialProtocol)})`
      return unknownKeycode(code)
    }
    // QK_LAYER_MOD (0x5000-0x51FF): LM(layer, mod)
    if (code >= 0x5000 && code <= 0x51ff) {
      return `LM(${(code >> 8) & 0x0f}, ${modExpression(low)})`
    }
    // 0x52xx レイヤー操作系（32 刻み）
    if (code >= 0x5200 && code <= 0x52df) {
      const layer = code & 0x1f
      switch ((code >> 5) & 0x07) {
        case 0: return `TO(${layer})`
        case 1: return `MO(${layer})`
        case 2: return `DF(${layer})`
        case 3: return `TG(${layer})`
        case 4: return `OSL(${layer})`
        case 5: return `OSM(${modExpression(code & 0x1f)})`
        case 6: return `TT(${layer})`
        default: return unknownKeycode(code)
      }
    }
  } else {
    // QK_MOD_TAP (0x6000-0x7FFF)
    if (code >= 0x6000 && code <= 0x7fff) {
      const prefix = modPrefixName((code >> 8) & 0x1f)
      if (prefix) return `${prefix}_T(${basicName(low, vialProtocol)})`
      return unknownKeycode(code)
    }
    // QK_LAYER_MOD (0x5900-0x59FF): LM(layer, mod) — layer は上位ニブル、mod は下位ニブル
    if (high === 0x5900) {
      return `LM(${(low >> 4) & 0x0f}, ${modExpression(low & 0x0f)})`
    }
    switch (high) {
      // TO は vial-gui の符号化で ON_PRESS ビット (0x10) が立つため下位ニブルがレイヤー
      case 0x5000: return `TO(${low & 0x0f})`
      case 0x5100: return `MO(${low})`
      case 0x5200: return `DF(${low})`
      case 0x5300: return `TG(${low})`
      case 0x5400: return `OSL(${low})`
      case 0x5500: return `OSM(${modExpression(low)})`
      case 0x5800: return `TT(${low})`
    }
  }

  // QK_MODS (0x0100-0x1FFF): (mod << 8) | kc → LCTL(kc) 等
  if (code >= 0x0100 && code <= 0x1fff) {
    const prefix = modPrefixName((code >> 8) & 0x1f)
    if (prefix) return `${prefix}(${basicName(low, vialProtocol)})`
    return unknownKeycode(code)
  }

  return unknownKeycode(code)
}
