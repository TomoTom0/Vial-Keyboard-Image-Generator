// VIA/Vial のキーボード定義 (def) に含まれる KLE 形式キーマップから、
// このアプリの構造（描画位置表）を生成する。
//
// KLE 形式: 行の配列。各行はキーラベル文字列とプロパティオブジェクトの配列で、
// プロパティ (x/y の加算、w/h の指定) は後続のキーに適用される。
// キーラベルは改行区切りで、"行,列" がマトリクス位置、"eN" がエンコーダー番号を表す
// （例: "0,0\ne0" はマトリクス (0,0) のキー兼エンコーダー 0）。
//
// 座標系は組み込み構造に合わせる:
//   canvas_x = 20 + x * 82、canvas_y = 20 + y * 64
//   標準キー (1u) は 78 x 60、幅・高さは単位に比例する（w * 82 - 4、h * 64 - 4）。
// エンコーダーは vial_row = 100 + N とし、CW (col 0) をキー位置、
// CCW (col 1) をその右隣のセルに置く（組み込み TSV のエンコーダー配置と同じ方式）。
import type { LayoutPositions } from './keyboardConfig';

const ORIGIN_X = 20;
const ORIGIN_Y = 20;
const PITCH_X = 82;
const PITCH_Y = 64;
const KEY_INSET = 4;

interface KleKeyProperties {
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  r?: number;
}

function toPosition(x: number, y: number, w: number, h: number, rotation: number) {
  return {
    x: ORIGIN_X + x * PITCH_X,
    y: ORIGIN_Y + y * PITCH_Y,
    width: w * PITCH_X - KEY_INSET,
    height: h * PITCH_Y - KEY_INSET,
    rotation,
  };
}

/**
 * KLE 形式キーマップ (def.layouts.keymap) を構造の配置座標へ変換する。
 * マトリクス位置もエンコーダーも読み取れない場合は空オブジェクトを返す。
 */
export function parseKleKeymap(keymap: unknown[][] | undefined | null): LayoutPositions {
  const positions: LayoutPositions = {};
  if (!Array.isArray(keymap)) return positions;

  let cursorY = 0;

  for (const row of keymap) {
    if (!Array.isArray(row)) continue;
    let cursorX = 0;
    let nextW = 1;
    let nextH = 1;
    let nextR = 0;
    let rowYOffset = 0;

    for (const item of row) {
      if (typeof item === 'string') {
        const x = cursorX;
        const y = cursorY + rowYOffset;
        const w = nextW;
        const h = nextH;
        const rotation = nextR;

        let matrix: { row: number; col: number } | null = null;
        let encoderIndex: number | null = null;
        for (const line of item.split('\n')) {
          const text = line.trim();
          const matrixMatch = text.match(/^(\d+)\s*,\s*(\d+)$/);
          if (matrixMatch) {
            matrix = { row: parseInt(matrixMatch[1], 10), col: parseInt(matrixMatch[2], 10) };
            continue;
          }
          const encoderMatch = text.match(/^e(\d+)$/i);
          if (encoderMatch) {
            encoderIndex = parseInt(encoderMatch[1], 10);
          }
        }

        if (matrix) {
          if (!positions[matrix.row]) positions[matrix.row] = {};
          positions[matrix.row][matrix.col] = toPosition(x, y, w, h, rotation);
        }
        if (encoderIndex !== null) {
          const vialRow = 100 + encoderIndex;
          if (!positions[vialRow]) positions[vialRow] = {};
          positions[vialRow][0] = toPosition(x, y, w, h, rotation);
          positions[vialRow][1] = toPosition(x + w, y, w, h, rotation);
        }

        cursorX += w;
        nextW = 1;
        nextH = 1;
        nextR = 0;
      } else if (item && typeof item === 'object') {
        const props = item as KleKeyProperties;
        if (typeof props.x === 'number') cursorX += props.x;
        if (typeof props.y === 'number') rowYOffset += props.y;
        if (typeof props.w === 'number') nextW = props.w;
        if (typeof props.h === 'number') nextH = props.h;
        if (typeof props.r === 'number') nextR = props.r;
      }
    }

    cursorY += 1 + rowYOffset;
  }

  return positions;
}
