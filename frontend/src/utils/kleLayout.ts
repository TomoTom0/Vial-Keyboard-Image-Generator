// VIA/Vial のキーボード定義 (def) に含まれる KLE 形式キーマップから、
// このアプリの構造（描画位置表）を生成する。
//
// KLE 形式: 行の配列。各行はキーラベル文字列とプロパティオブジェクトの配列。
// 解釈は kle-serial のセマンティクスに従う:
//   - カーソル (x, y) は全体を通して累積し、行末で y += 1、x = rx に戻る
//   - プロパティの x/y はカーソルへの加算、w/h は次のキーの大きさ
//   - r は回転角（以降のキーに持続）、rx/ry は回転原点。どちらかが指定されたら
//     カーソルは原点へリセットされ、その後 x/y が加算される
//     （片方だけの指定でも他方は直前の原点を引き継ぐ。crkbd の親指クラスタがこの形式）
//   - d (decal) のキーは装飾専用でマトリクス位置を持たないため読み飛ばす
// キーラベルは改行区切りで、"行,列" がマトリクス位置、"eN" がエンコーダー番号を表す
// （例: "0,0\ne0" はマトリクス (0,0) のキー兼エンコーダー 0）。
//
// 座標系は組み込み構造に合わせる:
//   canvas_x = 20 + x * 82、canvas_y = 20 + y * 64
//   標準キー (1u) は 78 x 60、幅・高さは単位に比例する（w * 82 - 4、h * 64 - 4）。
// 描画側は回転を適用しないため、回転するキーは回転後の外接矩形（バウンディング
// ボックス）を位置として焼き込む（組み込み TSV も全て rotation 0 で同じ方式）。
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
  rx?: number;
  ry?: number;
  d?: boolean;
}

function rotatePoint(
  px: number,
  py: number,
  ox: number,
  oy: number,
  degrees: number,
): { x: number; y: number } {
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = px - ox;
  const dy = py - oy;
  return { x: ox + dx * cos - dy * sin, y: oy + dx * sin + dy * cos };
}

/**
 * KLE 単位の矩形 (x, y, w, h) を、回転を焼き込んだキャンバス座標へ変換する。
 * 回転がある場合は4隅を回転原点の周りに回した外接矩形を使う。
 */
function toPosition(
  x: number,
  y: number,
  w: number,
  h: number,
  rotation: number,
  originX: number,
  originY: number,
) {
  if (!rotation) {
    return {
      x: ORIGIN_X + x * PITCH_X,
      y: ORIGIN_Y + y * PITCH_Y,
      width: w * PITCH_X - KEY_INSET,
      height: h * PITCH_Y - KEY_INSET,
      rotation: 0,
    };
  }
  const corners = [
    rotatePoint(x, y, originX, originY, rotation),
    rotatePoint(x + w, y, originX, originY, rotation),
    rotatePoint(x, y + h, originX, originY, rotation),
    rotatePoint(x + w, y + h, originX, originY, rotation),
  ];
  const minX = Math.min(...corners.map((c) => c.x));
  const maxX = Math.max(...corners.map((c) => c.x));
  const minY = Math.min(...corners.map((c) => c.y));
  const maxY = Math.max(...corners.map((c) => c.y));
  return {
    x: ORIGIN_X + minX * PITCH_X,
    y: ORIGIN_Y + minY * PITCH_Y,
    width: (maxX - minX) * PITCH_X - KEY_INSET,
    height: (maxY - minY) * PITCH_Y - KEY_INSET,
    rotation: 0,
  };
}

/**
 * KLE 形式キーマップ (def.layouts.keymap) を構造の配置座標へ変換する。
 * マトリクス位置もエンコーダーも読み取れない場合は空オブジェクトを返す。
 */
export function parseKleKeymap(keymap: unknown[][] | undefined | null): LayoutPositions {
  const positions: LayoutPositions = {};
  if (!Array.isArray(keymap)) return positions;

  // kle-serial のカーソル状態: 位置・回転・原点は行をまたいで持続する
  let cursorX = 0;
  let cursorY = 0;
  let rotation = 0;
  let originX = 0;
  let originY = 0;
  let nextW = 1;
  let nextH = 1;
  let nextDecal = false;

  for (const row of keymap) {
    if (!Array.isArray(row)) continue;

    for (const item of row) {
      if (typeof item === 'string') {
        if (!nextDecal) {
          const x = cursorX;
          const y = cursorY;
          const w = nextW;
          const h = nextH;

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
            positions[matrix.row][matrix.col] = toPosition(x, y, w, h, rotation, originX, originY);
          }
          if (encoderIndex !== null) {
            const vialRow = 100 + encoderIndex;
            if (!positions[vialRow]) positions[vialRow] = {};
            positions[vialRow][0] = toPosition(x, y, w, h, rotation, originX, originY);
            positions[vialRow][1] = toPosition(x + w, y, w, h, rotation, originX, originY);
          }
        }

        cursorX += nextW;
        nextW = 1;
        nextH = 1;
        nextDecal = false;
      } else if (item && typeof item === 'object') {
        const props = item as KleKeyProperties;
        if (typeof props.r === 'number') rotation = props.r;
        if (typeof props.rx === 'number') originX = props.rx;
        if (typeof props.ry === 'number') originY = props.ry;
        if (typeof props.rx === 'number' || typeof props.ry === 'number') {
          // 回転クラスタの切り替わり: カーソルを回転原点へ戻してから x/y を加算する
          cursorX = originX;
          cursorY = originY;
        }
        if (typeof props.x === 'number') cursorX += props.x;
        if (typeof props.y === 'number') cursorY += props.y;
        if (typeof props.w === 'number') nextW = props.w;
        if (typeof props.h === 'number') nextH = props.h;
        if (props.d === true) nextDecal = true;
      }
    }

    cursorY += 1;
    cursorX = originX;
  }

  return positions;
}
