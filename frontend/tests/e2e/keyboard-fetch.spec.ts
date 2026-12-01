import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// WebHID をスタブし、実 def (crkbd の vial.json を xz 圧縮したもの) を返す
// フェイクデバイスで「キーボードから取得」の全経路を検証する。
// 実機なしでは再現できなかった取得後描画（KLE 回転クラスタ等）をここで担保する。
const stubTemplate = readFileSync(resolve(process.cwd(), 'tests/e2e/fixtures/hid-stub.js'), 'utf-8')
const defB64 = readFileSync(resolve(process.cwd(), 'tests/e2e/fixtures/crkbd-def.b64.txt'), 'utf-8').trim()
const stub = stubTemplate.replace('__DEF_B64__', defB64)

test('キーボードから取得すると、タイムスタンプ付きファイル名で正しく描画される', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (err) => pageErrors.push(String(err)))

  await page.addInitScript(stub)
  await page.goto('/')
  await page.locator('.hid-fetch-btn').click()

  // ファイル名は <デバイス名>_<YYYYMMDD-HHmmss>.vil
  const fileItem = page.locator('.file-item.selected')
  await expect(fileItem).toContainText(/Crkbd_\d{8}-\d{6}\.vil/)

  // 実在する42キーだけを埋めたキーマップなので、落下警告は出ない
  await expect(page.locator('.dropped-badge')).toHaveCount(0)

  // レイヤー画像が実寸で生成されている（空画像でない）
  const layerImages = page.locator('.preview-container img[alt^="Layer"]')
  await expect(layerImages).toHaveCount(4)
  const sizes = await layerImages.evaluateAll((imgs) =>
    imgs.map((img) => ({
      w: (img as HTMLImageElement).naturalWidth,
      h: (img as HTMLImageElement).naturalHeight,
    })),
  )
  // プレビューは低画質 (0.5 倍) で生成される。実寸の約半分でも、
  // キーが潰れた空画像（高さ数十px）とは明確に区別できる大きさがあること
  for (const size of sizes) {
    expect(size.w).toBeGreaterThan(500)
    expect(size.h).toBeGreaterThan(150)
  }

  expect(pageErrors).toEqual([])
})
