// .vil ファイルと復元用 PNG (ytvil.png) の読み込み処理。
// FileUpload（サイドバーのアップロードゾーン）と PreviewTab（主領域ドロップ）で
// 共用するため、判別・パース・設定復元をここに一本化する。
//
// 読み込みが成功したら、対象ファイルの選択とプレビュー表示まで自動で進める
// （addVialData / selectVial が選択とプレビュー生成を行い、ここでタブも切り替える）。
import { useVialStore } from '../stores/vial'
import { useUiStore } from '../stores/ui'
import { useSettingsStore } from '../stores/settings'
import { extractMetadataFromPng } from '../utils/pngMetadata'
import { encodeTextToBase64DataUrl } from '../utils/base64'

export type FileImportResult =
  | { kind: 'vil'; id: string }
  | { kind: 'png-restored'; id: string }
  | { kind: 'png-plain' }
  | { kind: 'invalid'; message: string }
  | { kind: 'error'; message: string }

const MAX_FILE_SIZE = 10 * 1024 * 1024

function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

async function clearGeneratedImages() {
  const { useImagesStore } = await import('../stores/images')
  useImagesStore().clearImages()
}

// VILファイルをパースして store に保存し、選択・プレビュー表示まで進める
async function parseAndSaveVilFile(file: File): Promise<FileImportResult> {
  const vialStore = useVialStore()
  const uiStore = useUiStore()
  try {
    const fileContent = await file.text()
    const vilConfig = JSON.parse(fileContent)

    // VialStoreに保存（base64形式で統一）
    const base64Content = `data:application/octet-stream;base64,${btoa(fileContent)}`
    const newId = vialStore.addVialData(file.name, vilConfig, base64Content)

    // 既存の画像をクリア（同名ファイル上書き対応）
    await clearGeneratedImages()

    // 追加したファイルを自動選択（プレビュー生成はウォッチャー経由）
    vialStore.selectVial(newId)
    uiStore.setActiveTab('preview')

    return { kind: 'vil', id: newId }
  } catch (error) {
    console.error('Failed to parse VIL file:', error)
    uiStore.showError('VILファイルの解析に失敗しました')
    return { kind: 'error', message: 'VILファイルの解析に失敗しました' }
  }
}

// ytvil.pngファイルの処理（埋め込みメタデータから VIL 設定と生成設定を復元）
async function importYtvilPngFile(file: File): Promise<FileImportResult> {
  const vialStore = useVialStore()
  const uiStore = useUiStore()
  const settingsStore = useSettingsStore()

  const dataUrl = await readFileAsDataURL(file)
  const metadata = extractMetadataFromPng(dataUrl)

  if (!metadata || !metadata.vilConfig) {
    throw new Error('No VIL configuration found in PNG metadata')
  }

  const vilConfig = JSON.parse(metadata.vilConfig)

  // ファイル名から拡張子を除去し、ytomo-vial-kb-プレフィックスがあれば除去して.vilに変更
  let originalName = file.name.replace(/(_ytvil\.png$|\.ytvil\.png$|\.png$)/, '')

  // ytomo-vial-kb-{ファイル名}-{日時}形式の場合、プレフィックスと日時部分を除去
  if (originalName.startsWith('ytomo-vial-kb-')) {
    originalName = originalName.replace(/^ytomo-vial-kb-/, '')
    originalName = originalName.replace(/-\d{14}$/, '') // 旧形式
    originalName = originalName.replace(/-[A-Z0-9]+$/, '') // 新形式（36進数圧縮）
  }

  originalName = originalName + '.vil'

  const base64Content = encodeTextToBase64DataUrl(metadata.vilConfig)
  const newId = vialStore.addVialData(originalName, vilConfig, base64Content)

  // 既存の画像をクリア（同名ファイル上書き対応）
  await clearGeneratedImages()

  // 埋め込まれた設定を復元
  if (metadata.settings) {
    try {
      const savedSettings = JSON.parse(metadata.settings)

      settingsStore.outputFormat = savedSettings.outputFormat || 'vertical'
      settingsStore.enableDarkMode = savedSettings.theme === 'dark'
      settingsStore.showHeader = savedSettings.showHeader ?? true
      settingsStore.showCombos = savedSettings.showCombos ?? true
      // highlightEnabled は読み取り専用の導出値なので、実体である
      // highlightLevel 側を書き換える（以前は代入が無効で復元されていなかった）
      if (savedSettings.highlightEnabled !== undefined) {
        settingsStore.highlightLevel = savedSettings.highlightEnabled
          ? (settingsStore.highlightLevel > 10 ? settingsStore.highlightLevel : 30)
          : 10
      }

      if (savedSettings.layerSelection) {
        settingsStore.layerSelection = savedSettings.layerSelection
      }

      if (savedSettings.replaceRules) {
        settingsStore.replaceRules = savedSettings.replaceRules
      }

      uiStore.showToast('success', 'Settings Restored', 'VIL configuration and settings have been restored from PNG metadata')
    } catch (err) {
      console.warn('Failed to restore settings from metadata:', err)
    }
  }

  // ファイルを選択状態にし、プレビューへ進む
  vialStore.selectVial(newId)
  uiStore.setActiveTab('preview')

  uiStore.showToast('success', 'PNG Import Complete', `Imported VIL configuration from ${file.name}`)

  return { kind: 'png-restored', id: newId }
}

// PNGファイルの処理（メタデータがあれば復元、無ければ通常のPNGとして扱う）
async function importPngFile(file: File): Promise<FileImportResult> {
  const dataUrl = await readFileAsDataURL(file)
  const metadata = extractMetadataFromPng(dataUrl)

  if (metadata && metadata.vilConfig) {
    return importYtvilPngFile(file)
  }
  return { kind: 'png-plain' }
}

export function useFileImport() {
  /**
   * ファイルを判別して読み込む。
   * .vil → パースして選択・プレビューへ。PNG → メタデータがあれば復元、無ければ何もしない。
   * 形式・サイズが不正な場合は { kind: 'invalid' } を返す（表示は呼び出し側の責務）。
   */
  const importFile = async (file: File): Promise<FileImportResult> => {
    const fileName = file.name.toLowerCase()
    const isVilFile = fileName.endsWith('.vil')
    const isPng = fileName.endsWith('.png')

    if (!isVilFile && !isPng) {
      return { kind: 'invalid', message: '.vilまたは.pngファイルのみアップロード可能です' }
    }

    if (file.size > MAX_FILE_SIZE) {
      return { kind: 'invalid', message: 'ファイルサイズは10MB以下にしてください' }
    }

    if (isPng) {
      try {
        return await importPngFile(file)
      } catch (err) {
        console.error('Failed to process PNG file:', err)
        // メタデータが無い・壊れている場合は通常のPNGとして処理を続行
        return { kind: 'png-plain' }
      }
    }

    return parseAndSaveVilFile(file)
  }

  return { importFile }
}
