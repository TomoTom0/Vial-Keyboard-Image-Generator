import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'

// サイドバーの子要素がサイドバーの右端を超えていないこと、
// ページ全体に横スクロールが出ていないことを、複数サイズで検証する。
// （単位7: 取得ボタンが主領域へ 156px はみ出した事故の再発防止）
for (const viewport of [
  { width: 1600, height: 900 },
  { width: 1280, height: 800 },
]) {
  test(`レイアウトが崩れていない (${viewport.width}x${viewport.height})`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('/')
    await expect(page.locator('.sidebar')).toBeVisible()

    const metrics = await page.evaluate(() => {
      const sidebar = document.querySelector('.sidebar')!
      const sidebarRight = sidebar.getBoundingClientRect().right
      let maxChildRight = 0
      document.querySelectorAll('.sidebar *').forEach((el) => {
        const r = el.getBoundingClientRect()
        if (r.width > 0 && r.right > maxChildRight) maxChildRight = r.right
      })
      return {
        sidebarRight,
        maxChildRight,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }
    })

    expect(metrics.maxChildRight).toBeLessThanOrEqual(metrics.sidebarRight + 1)
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth)
  })
}

test('実ファイル (sample_corne_v4.vil) を読み込むと落下警告が出ない', async ({ page }) => {
  await page.goto('/')
  const input = page.locator('input[type="file"][accept*=".vil"]')
  await input.setInputFiles(resolve(process.cwd(), 'public/data/sample_corne_v4.vil'))

  // 読み込んだファイルが対象になり、プレビューへ進む（単位6の導線）
  await expect(page.locator('.file-item.selected')).toContainText('sample_corne_v4.vil')

  // 物理キーの落下警告バッジが出ていないこと
  await expect(page.locator('.dropped-badge')).toHaveCount(0)
})
