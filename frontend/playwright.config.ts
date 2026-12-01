import { defineConfig } from '@playwright/test'

// ブラウザテスト: 本番ビルドを vite preview で配信し、実ブラウザで検証する。
// 単体テストでは検出できないレイアウト崩れ（横はみ出し等）をここで捕まえる。
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:4173',
  },
  webServer: {
    command: './node_modules/.bin/vite build && ./node_modules/.bin/vite preview --port 4173',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
