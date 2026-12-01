// キーボード設定と配列データの管理
// 注意: キーマッピングデータは自動生成されたkeyboardConfig.generated.tsから読み込まれます

import {
  KEYBOARD_LANGUAGES,
  KEYBOARD_MAPPINGS,
  KEYBOARD_LAYOUTS,
  getCurrentKeyboardLanguage as getGeneratedCurrentKeyboardLanguage,
  setCurrentKeyboardLanguage as setGeneratedCurrentKeyboardLanguage,
  getKeyMapping as getGeneratedKeyMapping,
  getShiftMapping as getGeneratedShiftMapping,
  type KeyboardLanguage
} from './keyboardConfig.generated';
import { parseModifier, getModifierDisplayText } from './modifierParser';

export type { KeyboardLanguage };

export interface KeyboardStructure {
  id: string;
  name: string;
  displayName: string;
}

// 利用可能なキーボード言語（生成されたデータを使用）
export const keyboardLanguages: KeyboardLanguage[] = Object.values(KEYBOARD_LANGUAGES);

// 構造選択で「自動判定」を表すID（実在する構造ではない）
export const AUTO_STRUCTURE_ID = 'auto';

// 利用可能なキーボード構造
export const keyboardStructures: KeyboardStructure[] = [
  {
    id: 'corne_v4',
    name: 'corne_v4',
    displayName: 'Corne v4'
  },
  {
    id: 'corne_w',
    name: 'corne_w',
    displayName: 'Corne W'
  },
  {
    id: 'cheapiano_v2',
    name: 'cheapiano_v2',
    displayName: 'Cheapiano v2'
  }
];

// 現在の言語設定を取得
export function getCurrentKeyboardLanguage(): KeyboardLanguage {
  const savedLanguageId = typeof window !== 'undefined' ? 
    localStorage.getItem('vial-keyboard-language') || 'japanese' : 'japanese';
  
  return KEYBOARD_LANGUAGES[savedLanguageId] || KEYBOARD_LANGUAGES.japanese;
}

// 言語設定を保存
export function setCurrentKeyboardLanguage(languageId: string): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('vial-keyboard-language', languageId);
  }
  setGeneratedCurrentKeyboardLanguage(languageId);
}

// UIの構造選択肢（先頭に「自動判定」を含む）
export const keyboardStructureOptions: KeyboardStructure[] = [
  {
    id: AUTO_STRUCTURE_ID,
    name: AUTO_STRUCTURE_ID,
    displayName: '自動判定'
  },
  ...keyboardStructures
];

export function getCurrentStructure(): KeyboardStructure {
  const savedStructureId = typeof window !== 'undefined' ?
    localStorage.getItem('vial-keyboard-structure') || 'corne_v4' : 'corne_v4';

  return keyboardStructures.find(structure => structure.id === savedStructureId) || keyboardStructures[0];
}

// キーボード構造設定を保存
export function setCurrentKeyboardStructure(structureId: string): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('vial-keyboard-structure', structureId);
  }
}

// === ランタイム登録（Preferences の TSV アップロード用） ===
// 以前はアップロードしても保存されるだけで、生成には一切使われていなかった。
// ここに登録された構造・キーマップは、組み込みデータより優先して参照される。

export interface LayoutPositionEntry {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}
export type LayoutPositions = { [row: number]: { [col: number]: LayoutPositionEntry } };

const customStructures = new Map<string, { displayName: string; positions: LayoutPositions }>();
const customKeymapOverrides = new Map<string, { [keycode: string]: string }>();

// カスタム構造は localStorage にも保存する。キーボードから取得した構造は
// その場の def から作られるため、保存しないと再読み込みで消え、
// 復元されたファイルが別の構造で描かれてしまう。
const CUSTOM_STRUCTURES_STORAGE_KEY = 'vial-custom-structures';

function persistCustomStructures(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const data: Record<string, { displayName: string; positions: LayoutPositions }> = {};
    for (const [id, entry] of customStructures) data[id] = entry;
    localStorage.setItem(CUSTOM_STRUCTURES_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // 保存できなくてもランタイム登録は有効
  }
}

export function restoreCustomStructures(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem(CUSTOM_STRUCTURES_STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw) as Record<string, { displayName: string; positions: LayoutPositions }>;
    for (const [id, entry] of Object.entries(data)) {
      if (entry && typeof entry.displayName === 'string' && entry.positions) {
        registerCustomStructure(id, entry.displayName, entry.positions);
      }
    }
  } catch {
    // 壊れた保存値は無視する
  }
}

export function registerCustomStructure(id: string, displayName: string, positions: LayoutPositions): void {
  customStructures.set(id, { displayName, positions });
  if (!keyboardStructures.some(s => s.id === id)) {
    const entry = { id, name: id, displayName };
    keyboardStructures.push(entry);
    keyboardStructureOptions.push(entry);
  }
  persistCustomStructures();
}

export function unregisterCustomStructure(id: string): void {
  if (!customStructures.delete(id)) return;
  persistCustomStructures();
  // 組み込み構造は一覧から消さない（同名で上書き登録していた場合のみ登録を解除）
  if (!(id in KEYBOARD_LAYOUTS)) {
    for (const list of [keyboardStructures, keyboardStructureOptions]) {
      const idx = list.findIndex(s => s.id === id);
      if (idx >= 0) list.splice(idx, 1);
    }
  }
}

// 構造IDから配置座標を引く（カスタム登録が優先、無ければ組み込み）
export function getStructurePositions(structureId: string): LayoutPositions | undefined {
  const custom = customStructures.get(structureId);
  if (custom) return custom.positions;
  return KEYBOARD_LAYOUTS[structureId]?.positions as LayoutPositions | undefined;
}

export function registerCustomKeymap(languageId: string, mapping: { [keycode: string]: string }): void {
  customKeymapOverrides.set(languageId, { ...customKeymapOverrides.get(languageId), ...mapping });
}

export function unregisterCustomKeymap(languageId: string): void {
  customKeymapOverrides.delete(languageId);
}

// 設定に基づいてキーマッピングを取得（カスタム上書きをマージ）
export function getKeyMapping(languageId: string): { [key: string]: string } {
  const base = getGeneratedKeyMapping(languageId);
  const overrides = customKeymapOverrides.get(languageId);
  return overrides ? { ...base, ...overrides } : base;
}

// getSpecialKeys関数は廃止 - keyMappingに統一

// キーコードから表示文字を取得する共通関数
export function getCharacterFromKeycode(keycode: string, languageId: string): string | null {
  const keyMapping = getGeneratedKeyMapping(languageId);
  const shiftMapping = getGeneratedShiftMapping(languageId);

  // モディファイアパターンの処理（全モディファイア対応）
  const modifierInfo = parseModifier(keycode);
  if (modifierInfo) {
    return getModifierDisplayText(
      modifierInfo,
      shiftMapping,
      (innerKeycode) => getCharacterFromKeycode(innerKeycode, languageId) || innerKeycode
    );
  }

  // KC_プレフィックス付きの場合 - 直接keyMappingから検索
  if (keycode.startsWith('KC_')) {
    return keyMapping[keycode] || null;
  }

  // KC_プレフィックスがない場合は追加して検索
  const kcKeycode = `KC_${keycode}`;
  return keyMapping[kcKeycode] || null;
}

// キーコード変換比較：あるキーコードが2つの言語で同じ結果になるかチェック
export function compareKeycodeResult(keycode: string, languageId1: string, languageId2: string): boolean {
  const result1 = getCharacterFromKeycode(keycode, languageId1);
  const result2 = getCharacterFromKeycode(keycode, languageId2);
  return result1 === result2;
}

// 文字からキーコード逆引き：特定の文字を入力するのに必要なキーコードを取得
// 注意: L/Rの区別は逆変換時には判断できないため、常にL（左）を使用する
export function getKeycodeForCharacter(character: string, languageId: string): string | null {
  const keyMapping = getGeneratedKeyMapping(languageId);
  const shiftMapping = getGeneratedShiftMapping(languageId);

  // KC_付きキーマッピングから逆引き
  for (const [keycode, mappedChar] of Object.entries(keyMapping)) {
    if (mappedChar === character) {
      return keycode; // 既にKC_付きなのでそのまま返す
    }
  }

  // Shiftキー組み合わせから逆引き（常にLSFTを使用）
  for (const [keycode, shiftChar] of Object.entries(shiftMapping)) {
    if (shiftChar === character) {
      return `LSFT(${keycode})`;
    }
  }

  return null; // 見つからなかった場合
}

// 言語間キーコード変換：ある言語でのキーコードを別の言語で同じ文字を出力するキーコードに変換
export function getEquivalentKeycode(
  sourceLanguage: string,
  targetLanguage: string, 
  sourceKeycode: string
): string | null {
  // 元の言語でそのキーコードが出力する文字を取得
  const character = getCharacterFromKeycode(sourceKeycode, sourceLanguage);
  
  if (!character) {
    return null; // 元のキーコードが無効または文字が取得できない
  }
  
  // その文字を目標言語で出力するためのキーコードを取得
  const equivalentKeycode = getKeycodeForCharacter(character, targetLanguage);
  
  return equivalentKeycode;
}

// 複数のキーコードを一括変換
export function convertKeycodeList(
  sourceLanguage: string,
  targetLanguage: string,
  keycodes: string[]
): Array<{ original: string; converted: string | null; character: string | null }> {
  return keycodes.map(keycode => {
    const character = getCharacterFromKeycode(keycode, sourceLanguage);
    const converted = character ? getKeycodeForCharacter(character, targetLanguage) : null;
    
    return {
      original: keycode,
      converted,
      character
    };
  });
}