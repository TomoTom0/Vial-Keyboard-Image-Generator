// VIALデータ統一処理モジュール
import type { VialConfig, VirtualButton, TapDance, ReplaceRule } from './types';
import { PhysicalButton, Combo } from './types';
import { getCurrentKeyboardLanguage, getKeyMapping } from './keyboardConfig';
import { parseModifier, getModifierDisplayText } from './modifierParser';

/**
 * VIALデータを統一的な構造体に変換する処理クラス
 */
export class VialDataProcessor {
  // 静的なReplace Rules（画像生成時に設定）
  private static currentReplaceRules: ReplaceRule[] = [];
  // 静的なVialConfig（画像生成時に設定）
  private static currentConfig: VialConfig | null = null;
  
  /**
   * Replace Rulesを設定
   */
  static setReplaceRules(replaceRules: ReplaceRule[]) {
    this.currentReplaceRules = replaceRules || [];
  }
  
  /**
   * VialConfigを設定
   */
  static setConfig(config: VialConfig) {
    this.currentConfig = config;
  }
  
  /**
   * keycode文字列から仮想ボタンを作成
   */
  static createVirtualButton(keycode: string, languageId?: string): VirtualButton {
    const language = languageId ? { id: languageId } : getCurrentKeyboardLanguage();
    const keyMapping = getKeyMapping(language.id);
    
    // 特殊キーの判定 (LT, MO, OSM, TD等は言語変更の影響を受けない)
    const isSpecial = this.isSpecialKey(keycode);
    
    // 表示テキストの決定
    let keyText: string;
    
    if (isSpecial) {
      keyText = this.getSpecialKeyText(keycode);
    } else {
      // 通常のキーは言語設定から取得（空文字列も有効な値として扱う）
      if (keycode in keyMapping) {
        keyText = keyMapping[keycode];
      } else {
        keyText = this.parseKeyCodeText(keycode, keyMapping);
      }
    }
    
    // Replace rulesを適用
    if (this.currentReplaceRules.length > 0) {
      keyText = this.applyReplaceRules(keyText, this.currentReplaceRules);
    }
    
    return {
      keyCode: keycode,
      keyText: keyText,
      isSpecial: isSpecial
    };
  }
  
  /**
   * Replace rulesをkeyTextに適用（完全一致のみ）
   */
  private static applyReplaceRules(keyText: string, replaceRules: ReplaceRule[]): string {
    // 有効なルールのみ適用
    const enabledRules = replaceRules.filter(rule => rule.enabled && rule.from.trim() && rule.to.trim());
    
    // 各ルールを順番に適用（完全一致のみ）
    for (const rule of enabledRules) {
      const fromText = rule.from.trim();
      const toText = rule.to.trim();
      
      // 完全一致の場合のみ置換
      if (keyText === fromText) {
        return toText;
      }
    }
    
    return keyText;
  }
  
  /**
   * 特殊キーかどうかを判定（レイヤー操作系のみ）
   */
  private static isSpecialKey(keycode: string): boolean {
    // レイヤー操作機能
    return keycode.startsWith('TO(') ||
           keycode.startsWith('MO(') ||
           keycode.startsWith('TG(') ||
           keycode.startsWith('DF(') ||
           keycode.startsWith('TT(') ||
           keycode.startsWith('OSL(') ||
           keycode.match(/^LT\d+\(/) ||  // LT1(XXX) 形式
           keycode.startsWith('OSM(');
  }
  
  /**
   * 非特殊キーコードのテキスト解析（TD, Modifier組み合わせなど）
   */
  private static parseKeyCodeText(keycode: string, keyMapping: { [key: string]: string }): string {
    // Tap Dance
    if (keycode.startsWith('TD(')) {
      const match = keycode.match(/TD\((\d+)\)/);
      return match ? `TD(${match[1]})` : keycode;
    }

    // 複合モディファイア（HYPR / MEH / LCAG など）: 「接頭辞+内部キー」で表示
    const combinedMatch = keycode.match(/^(HYPR|MEH|LCAG|RCAG|LCA|LSA|LCG|LSG|LAG|RAG|SGUI)\((.+)\)$/);
    if (combinedMatch) {
      const inner = combinedMatch[2];
      const innerText = keyMapping[inner] || this.parseKeyCodeText(inner, keyMapping);
      const prefix = combinedMatch[1] === 'HYPR' ? 'H+' : combinedMatch[1] === 'MEH' ? 'M+' : `${combinedMatch[1]}+`;
      return `${prefix}${innerText}`;
    }

    // 全モディファイアパターンの処理（LSFT/RSFT/LCTL/RCTL/LALT/RALT/LGUI/RGUI）
    const modifierInfo = parseModifier(keycode);
    if (modifierInfo) {
      if (modifierInfo.format === 'modifier_tap') {
        // Modifier Tap形式: モディファイア名を返す
        return `${modifierInfo.side}${modifierInfo.mod}`;
      } else {
        // Direct Modifier形式: 実際の表示文字を返す
        const language = getCurrentKeyboardLanguage();
        const result = getModifierDisplayText(
          modifierInfo,
          language.shiftMapping,
          (innerKeycode) => keyMapping[innerKeycode] || innerKeycode.replace('KC_', '')
        );

        // SFTでshiftMappingがない場合は「S+base」形式
        if (modifierInfo.mod === 'SFT' && !language.shiftMapping[modifierInfo.innerKeycode]) {
          const baseText = keyMapping[modifierInfo.innerKeycode] || modifierInfo.innerKeycode.replace('KC_', '');
          return `S+${baseText}`;
        }

        // CTL/ALT/GUIは「C+」「A+」「G+」形式
        if (modifierInfo.mod === 'CTL') {
          return `C+${result}`;
        }
        if (modifierInfo.mod === 'ALT') {
          return `A+${result}`;
        }
        if (modifierInfo.mod === 'GUI') {
          return `G+${result}`;
        }

        return result;
      }
    }

    // その他のケース
    return keycode;
  }

  /**
   * 特殊キーの表示テキストを生成（TO/MO/LT/OSM専用）
   */
  private static getSpecialKeyText(keycode: string): string {
    // TO - Layer Toggle
    if (keycode.startsWith('TO(')) {
      const match = keycode.match(/TO\((\d+)\)/);
      return match ? `TO(${match[1]})` : keycode;
    }
    
    // MO - Momentary Layer
    if (keycode.startsWith('MO(')) {
      const match = keycode.match(/MO\((\d+)\)/);
      return match ? `MO(${match[1]})` : keycode;
    }

    // TG / DF / TT / OSL - レイヤー操作（番号をそのまま表示）
    for (const prefix of ['TG', 'DF', 'TT', 'OSL']) {
      if (keycode.startsWith(`${prefix}(`)) {
        const match = keycode.match(new RegExp(`${prefix}\\((\\d+)\\)`));
        return match ? `${prefix}(${match[1]})` : keycode;
      }
    }
    
    // LT - Layer Tap (LT1(XXX) 形式)
    if (keycode.match(/^LT\d+\(/)) {
      const match = keycode.match(/^LT(\d+)\(/);
      return match ? `LT${match[1]}` : keycode;
    }
    
    // OSM - One Shot Modifier
    if (keycode.startsWith('OSM(')) {
      const match = keycode.match(/OSM\((.+)\)/);
      if (match) {
        const modifiers = match[1];
        
        // 左側と右側のモディファイアを分けて処理（元の実装に基づく）
        const leftMods = [];
        const rightMods = [];
        
        if (modifiers.includes('MOD_LCTL')) leftMods.push('C');
        if (modifiers.includes('MOD_LSFT')) leftMods.push('S');
        if (modifiers.includes('MOD_LALT')) leftMods.push('A');
        if (modifiers.includes('MOD_LGUI')) leftMods.push('G');
        
        if (modifiers.includes('MOD_RCTL')) rightMods.push('RC');
        if (modifiers.includes('MOD_RSFT')) rightMods.push('RS');
        if (modifiers.includes('MOD_RALT')) rightMods.push('RA');
        if (modifiers.includes('MOD_RGUI')) rightMods.push('RG');
        
        // 左側のモディファイアがある場合は L プレフィックス付き
        let result = '';
        if (leftMods.length > 0) {
          result += 'L' + leftMods.join('');
        }
        if (rightMods.length > 0) {
          result += rightMods.join('');
        }
        
        return result ? `OSM-${result}` : `OSM-${modifiers}`;
      }
      return keycode;
    }
    
    // 予期しないケース（この関数はSpecialキーのみで呼ばれるはず）
    return keycode;
  }
  
  /**
   * raw keycodeから物理ボタンを作成
   */
  static createPhysicalButton(rawKeycode: string): PhysicalButton {
    const config = this.currentConfig;
    // Tap Dance処理
    if (rawKeycode.startsWith('TD(')) {
      const match = rawKeycode.match(/TD\((\d+)\)/);
      if (match) {
        const tdIndex = parseInt(match[1]);
        const tapDance = this.getTapDanceByIndex(tdIndex, config);
        if (tapDance) {
          const subs: { hold?: VirtualButton; double?: VirtualButton; taphold?: VirtualButton } = {
            ...(tapDance.hold && { hold: tapDance.hold }),
            ...(tapDance.double && { double: tapDance.double }),
            ...(tapDance.taphold && { taphold: tapDance.taphold })
          };
          let main = tapDance.tap;
          // タップ側が KC_NO（表示テキストなし）の場合、メインが空だと
          // サブテキストごと描画されずキーが空白になってしまう。
          // 最初のサブ動作をメインに繰り上げて表示する。
          if (!main.keyText) {
            if (subs.hold) { main = subs.hold; delete subs.hold; }
            else if (subs.double) { main = subs.double; delete subs.double; }
            else if (subs.taphold) { main = subs.taphold; delete subs.taphold; }
          }
          return new PhysicalButton(rawKeycode, main, subs);
        }
      }
    }
    
    // Layer Tap処理（内部キーは KC_ 形式に限らない: LSFT(KC_A) 等も対象）
    if (rawKeycode.match(/^LT\d+\(/)) {
      const match = rawKeycode.match(/^LT(\d+)\((.+)\)$/);
      if (match) {
        const layerNum = match[1];
        const baseKey = match[2];

        return new PhysicalButton(
          rawKeycode,
          this.createVirtualButton(baseKey),
          {
            hold: this.createVirtualButton(`LT${layerNum}`)
          }
        );
      }
    }
    
    // Modifier Tap処理（全モディファイア対応）
    if (rawKeycode.includes('_T(')) {
      const modifierInfo = parseModifier(rawKeycode);
      if (modifierInfo && modifierInfo.format === 'modifier_tap') {
        // 内部キーコードを取得
        const baseKey = modifierInfo.innerKeycode;
        // モディファイア名
        const modifierName = `${modifierInfo.side}${modifierInfo.mod}`;

        return new PhysicalButton(
          rawKeycode,
          this.createVirtualButton(baseKey),
          {
            hold: this.createVirtualButton(modifierName)
          }
        );
      }
    }
    
    // 単純なキー (KC_A, LSFT(KC_A) など)
    return new PhysicalButton(
      rawKeycode,
      this.createVirtualButton(rawKeycode)
    );
  }
  
  /**
   * TapDanceデータを取得
   */
  static getTapDances(config: VialConfig): TapDance[] {
    if (!config.tap_dance) return [];
    
    const tapDances: TapDance[] = [];
    
    for (let i = 0; i < config.tap_dance.length; i++) {
      const td = config.tap_dance[i];
      if (td.length < 1) continue;
      
      const tapDance: TapDance = {
        index: i,
        rawData: td,
        tap: this.createVirtualButton(td[0])
      };
      
      // hold動作
      if (td.length > 1 && td[1] && td[1] !== 'KC_NO') {
        tapDance.hold = this.createVirtualButton(td[1]);
      }
      
      // double tap動作
      if (td.length > 2 && td[2] && td[2] !== 'KC_NO') {
        tapDance.double = this.createVirtualButton(td[2]);
      }
      
      // tap+hold動作
      if (td.length > 3 && td[3] && td[3] !== 'KC_NO') {
        tapDance.taphold = this.createVirtualButton(td[3]);
      }
      
      tapDances.push(tapDance);
    }
    
    return tapDances;
  }
  
  /**
   * インデックスからTapDanceを取得
   */
  private static getTapDanceByIndex(index: number, config: VialConfig): TapDance | null {
    const tapDances = this.getTapDances(config);
    return tapDances.find(td => td.index === index) || null;
  }
  
  /**
   * Comboデータを取得
   */
  static getCombos(config: VialConfig): Combo[] {
    if (!config.combo) return [];
    
    const combos: Combo[] = [];
    
    for (let i = 0; i < config.combo.length; i++) {
      const combo = config.combo[i];
      if (combo.length < 5) continue;
      
      // KC_NOでない有効なキーを抽出
      const validKeys = combo.slice(0, 4).filter(key => key !== 'KC_NO' && key !== '');
      if (validKeys.length === 0) continue;
      
      const action = combo[4];
      if (!action || action === 'KC_NO') continue;
      
      // 仮想ボタンに変換
      const keys = validKeys.map(key => this.createVirtualButton(key));
      const actionButton = this.createVirtualButton(action);
      
      combos.push(new Combo(
        i,
        validKeys,
        keys,
        actionButton,
        `${keys.map(k => k.keyText).join(' + ')} → ${actionButton.keyText}`
      ));
    }
    
    return combos;
  }
  
  /**
   * レイヤーの物理ボタンマップを取得
   */
  static getPhysicalButtons(config: VialConfig): PhysicalButton[][][] {
    if (!config.layout) return [];
    
    return config.layout.map(layer => {
      const layerButtons: PhysicalButton[][] = [];
      for (const [rowIndex, row] of Object.entries(layer)) {
        if (Array.isArray(row)) {
          layerButtons[parseInt(rowIndex)] = row.map((keycode: any) => this.createPhysicalButton(keycode));
        }
      }
      return layerButtons;
    });
  }
}