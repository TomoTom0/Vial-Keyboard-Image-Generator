// キーボード構造の自動判定と、レイアウト位置を持たないキーの検出
//
// .vil の layout はキーボード構造を自己申告しないため、構造ごとに
// 「有効なキーコードのうち、描画位置がなく落ちるキー」の数を数え、
// 最も落下が少ない構造をそのファイルの構造とみなす。
import type { VialConfig, DroppedKey } from './types';
import { keyboardStructures, getStructurePositions } from './keyboardConfig';

export type { DroppedKey };

// 空キーとして扱い、落下数に数えないキーコード
// KC_TRNS は「下のレイヤーを見る」指示で、その位置に物理キーがなくても
// 意味を持たないため、落下には数えない
function isEmptyKeycode(keycode: unknown): boolean {
  return !keycode || keycode === -1 || keycode === 'KC_NO' || keycode === 'KC_TRNS';
}

/**
 * 指定した構造で描画位置を持たず、画像から落ちる有効キーを列挙する。
 * エンコーダー（vial_row 100-109）も対象に含める。
 */
export function findDroppedKeys(config: VialConfig, structureId: string): DroppedKey[] {
  const positions = getStructurePositions(structureId);
  if (!positions || !config.layout) return [];

  const dropped: DroppedKey[] = [];

  config.layout.forEach((layer, layerIndex) => {
    for (const [rowIndexStr, row] of Object.entries(layer)) {
      if (!row || !Array.isArray(row)) continue;
      const rowIndex = parseInt(rowIndexStr);
      row.forEach((keycode, colIndex) => {
        if (isEmptyKeycode(keycode)) return;
        if (!positions[rowIndex]?.[colIndex]) {
          dropped.push({ layer: layerIndex, row: rowIndex, col: colIndex, keycode: String(keycode) });
        }
      });
    }
  });

  // エンコーダー: encoder_layout[layer][index] = [cw, ccw]、vial_row = 100 + index
  // 構造がエンコーダー位置を1つも持たない場合、その機種に物理エンコーダーは
  // 無く、.vil 側の encoder_layout は実在しないスロットへの割り当てなので
  // 「表示されないキー」には数えない（Corne v4 等で 32 件と誤報になる）
  const structureHasEncoder = Object.keys(positions).some((row) => parseInt(row) >= 100);
  if (!structureHasEncoder) return dropped;

  config.encoder_layout?.forEach((encoderLayer, layerIndex) => {
    encoderLayer?.forEach((encoderData, encoderIndex) => {
      if (!encoderData) return;
      const vialRow = 100 + encoderIndex;
      encoderData.forEach((keycode, directionIndex) => {
        if (isEmptyKeycode(keycode)) return;
        if (!positions[vialRow]?.[directionIndex]) {
          dropped.push({ layer: layerIndex, row: vialRow, col: directionIndex, keycode: String(keycode) });
        }
      });
    });
  });

  return dropped;
}

/**
 * 落下キーが一意に最小になる構造を返す。
 * 同点で判定できない場合は null（現在の手動選択を維持する）。
 */
export function detectKeyboardStructure(config: VialConfig): string | null {
  let bestId: string | null = null;
  let bestCount = Infinity;
  let tied = false;

  for (const structure of keyboardStructures) {
    const count = findDroppedKeys(config, structure.id).length;
    if (count < bestCount) {
      bestId = structure.id;
      bestCount = count;
      tied = false;
    } else if (count === bestCount) {
      tied = true;
    }
  }

  return tied ? null : bestId;
}
