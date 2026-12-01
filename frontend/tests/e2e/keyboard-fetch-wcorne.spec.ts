import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// 実機相当 (KeyClicks w-corne-choc v3 の実 def / 8層 5x14) での取得→描画と、
// ページ再読み込み後の復元描画。再読み込みではファイルと選択中の構造だけが
// ストアから戻るため、取得時に作った構造と自動生成が揃わないと空白になる。
const stub = readFileSync(resolve('tests/e2e/fixtures/hid-stub-wcorne.js'), 'utf-8')

test.beforeEach(async ({ page }) => {
  await page.addInitScript(stub)
})

async function expectRenderedLayers(page: import('@playwright/test').Page) {
  const visibleLayers = page.locator('img[alt^="Layer "] >> visible=true')
  await expect
    .poll(
      async () =>
        visibleLayers.evaluateAll((imgs) =>
          imgs.map((img) => ({
            w: (img as HTMLImageElement).naturalWidth,
            h: (img as HTMLImageElement).naturalHeight,
          })),
        ),
      { timeout: 20000 },
    )
    .toEqual(
      expect.arrayContaining([
        expect.objectContaining({ w: expect.any(Number), h: expect.any(Number) }),
      ]),
    )
  const sizes = await visibleLayers.evaluateAll((imgs) =>
    imgs.map((img) => ({
      w: (img as HTMLImageElement).naturalWidth,
      h: (img as HTMLImageElement).naturalHeight,
    })),
  )
  expect(sizes.length).toBeGreaterThanOrEqual(4)
  for (const s of sizes) {
    expect(s.w).toBeGreaterThan(500)
    expect(s.h).toBeGreaterThan(100)
  }
  await expect(page.getByText(/個のキーが表示されません/)).toHaveCount(0)
}

test('w-corne-choc を取得すると描画され、再読み込み後も復元される', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'キーボードから取得' }).click()

  await expect(page.locator('.file-name', { hasText: /w-corne-choc/ })).toBeVisible({ timeout: 15000 })
  await expectRenderedLayers(page)

  // 再読み込み: 取得し直さなくても、復元されたファイルと構造で描画されること
  await page.reload()
  await expect(page.locator('.file-name', { hasText: /w-corne-choc/ })).toBeVisible({ timeout: 15000 })
  await expectRenderedLayers(page)
})
