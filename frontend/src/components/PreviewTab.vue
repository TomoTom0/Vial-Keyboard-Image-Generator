<template>
  <div
    class="preview-tab"
    @drop="handleDrop"
    @dragover.prevent="handleDragOver"
    @dragenter.prevent="handleDragEnter"
    @dragleave.prevent="handleDragLeave"
  >
    <!-- ツールバー: 状態（落下キー）と保存アクション -->
    <div class="preview-toolbar">
      <div v-if="droppedKeyCount > 0" class="dropped-badge" title="現在の構造に描画位置がないキー">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
          <line x1="12" y1="9" x2="12" y2="13"/>
          <line x1="12" y1="17" x2="12.01" y2="17"/>
        </svg>
        <span>{{ droppedKeyCount }} 個のキーが表示されません</span>
      </div>
      <div class="preview-actions">
        <div class="format-selector">
          <button class="format-nav-btn" @click="cycleFormat(-1)">‹</button>
          <div class="format-current">
            <span class="format-name">{{ formatDisplayName }}</span>
          </div>
          <button class="format-nav-btn" @click="cycleFormat(1)">›</button>
        </div>
        <button
          class="save-btn"
          :disabled="!canSave || isSaving"
          @click="handleSave"
          title="全画像を保存"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7,10 12,15 17,10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
          <span>保存</span>
        </button>
      </div>
    </div>

    <div class="preview-container">
      <!-- 生成エラー（空白のままにせず、理由をここに示す） -->
      <div v-if="imagesStore.generationError" class="preview-error">
        {{ imagesStore.generationError }}
      </div>

      <!-- Header image -->
      <img v-if="settingsStore.showHeader && settingsStore.outputFormat !== 'separated' && imagesStore.getHeaderImageUrl()"
        :src="imagesStore.getHeaderImageUrl()"
        alt="Layout header"
        class="preview-header-image"
      />

      <!-- Layers grid -->
      <div :class="getLayersLayoutClass()" class="layers-container">
        <div
          v-for="layer in getOrderedLayers()"
          :key="layer"
          v-show="settingsStore.layerSelection[layer]"
          class="layer-item"
        >
          <div v-if="imagesStore.getLayerImageUrl(layer)" class="layer-image-container">
            <img
              :src="imagesStore.getLayerImageUrl(layer)"
              :alt="`Layer ${layer}`"
              :class="['layer-preview', { 'image-loaded': imageLoadedStates[layer] }]"
              loading="eager"
              @load="handleImageLoad(layer)"
              @loadstart="handleImageLoadStart(layer)"
              @error="handleImageError"
            />
            <!-- ズームボタン（最初のレイヤーのみ） -->
            <button
              v-if="layer === 0"
              class="zoom-btn"
              @click.stop="openZoomModal(imagesStore.getLayerImageUrl(layer), `Layer ${layer}`)"
              title="拡大表示"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2">
                <circle cx="11" cy="11" r="8"/>
                <path d="21 21l-4.35-4.35"/>
                <line x1="8" y1="11" x2="14" y2="11"/>
                <line x1="11" y1="8" x2="11" y2="14"/>
              </svg>
            </button>
          </div>
        </div>
      </div>

      <!-- Combo section -->
      <img v-if="settingsStore.showCombos && settingsStore.outputFormat !== 'separated' && imagesStore.getComboImageUrl()"
        :src="imagesStore.getComboImageUrl()"
        alt="Combo information"
        class="preview-combo-image"
      />

      <!-- 画像範囲オーバーレイ -->
      <div
        v-if="highlightGridSection >= 0"
        class="image-area-overlay"
        :class="`highlight-grid-${highlightGridSection}`"
        :style="imageOverlayStyle"
      ></div>
    </div>

    <!-- ズームモーダル -->
    <ImageZoomModal
      :is-open="isZoomModalOpen"
      :image-url="zoomImageUrl"
      :title="zoomImageTitle"
      @close="closeZoomModal"
      @grid-section-change="handleGridSectionChange"
    />

    <!-- 主領域ドロップのオーバーレイ -->
    <div v-if="isDragOver" class="drop-overlay">
      <span>.vil / PNG をドロップして読み込み</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { LAYERS } from '../constants/layout'
import { useVialStore } from '../stores/vial'
import { useSettingsStore } from '../stores/settings'
import { useImagesStore } from '../stores/images'
import { useUiStore } from '../stores/ui'
import { useFileImport } from '../composables/useFileImport'
import { findDroppedKeys } from '../utils/structureDetection'
import ImageZoomModal from './ImageZoomModal.vue'

interface LayerSelection {
  [layerId: number]: boolean
}

const vialStore = useVialStore()
const settingsStore = useSettingsStore()
const imagesStore = useImagesStore()
const uiStore = useUiStore()
const { importFile } = useFileImport()

// 現在の構造で描画位置がなく落ちるキーの数（状態表示）
const droppedKeyCount = computed(() => {
  const vial = vialStore.currentVial
  if (!vial || vialStore.selectedVialId === 'sample') return 0
  return findDroppedKeys(vial.config, settingsStore.effectiveKeyboardStructure).length
})

// 保存アクション（必要なら最終出力を生成してから保存する）
const isSaving = ref(false)
const canSave = computed(() => !!vialStore.selectedVialId && vialStore.selectedVialId !== 'sample')

const handleSave = async () => {
  if (isSaving.value) return
  isSaving.value = true
  try {
    await imagesStore.saveAllImages()
  } catch (error) {
    console.error('Failed to save images:', error)
    uiStore.showError('画像の保存に失敗しました')
  } finally {
    isSaving.value = false
  }
}

// 出力形式の切替（GenerateSection と同じ循環セレクタ）
const formatDisplayName = computed(() => {
  const formats = {
    separated: 'Separated',
    vertical: 'Vertical',
    rectangular: 'Rectangular'
  }
  return formats[settingsStore.outputFormat] || 'Separated'
})

const cycleFormat = (direction: number) => {
  settingsStore.cycleOutputFormat(direction)
  uiStore.debouncedGeneratePreview()
}

// 主領域へのドラッグ&ドロップ（判定・復元は useFileImport と共用）
const isDragOver = ref(false)

const handleDragOver = () => {
  isDragOver.value = true
}

const handleDragEnter = () => {
  isDragOver.value = true
}

const handleDragLeave = (e: DragEvent) => {
  if (!e.currentTarget || !(e.currentTarget as Element).contains(e.relatedTarget as Node)) {
    isDragOver.value = false
  }
}

const handleDrop = async (e: DragEvent) => {
  e.preventDefault()
  isDragOver.value = false

  const files = e.dataTransfer?.files
  if (files && files.length > 0) {
    const result = await importFile(files[0])
    if (result.kind === 'invalid') {
      uiStore.showError(result.message)
    }
  }
}

// Store から取得するcomputed値（計算が必要なもののみ）
const generatedImages = computed(() => imagesStore.images)

// 画像読み込み状態管理
const imageLoadingStates = ref<{[key: number]: boolean}>({})
const imageLoadedStates = ref<{[key: number]: boolean}>({})

// ズームモーダル状態
const isZoomModalOpen = ref(false)
const zoomImageUrl = ref('')
const zoomImageTitle = ref('')
const highlightGridSection = ref(-1) // -1は無効、0-8が有効なセクション

// 画面幅の監視（separatedレイアウト用）
const screenWidth = ref(window.innerWidth)

const updateScreenWidth = () => {
  screenWidth.value = window.innerWidth
}

onMounted(() => {
  window.addEventListener('resize', updateScreenWidth)
})

onUnmounted(() => {
  window.removeEventListener('resize', updateScreenWidth)
})

const getOrderedLayers = () => {
  return LAYERS.DISPLAY_ORDER
}

// ズーム機能
const openZoomModal = (imageUrl: string, title: string) => {
  zoomImageUrl.value = imageUrl
  zoomImageTitle.value = title
  isZoomModalOpen.value = true
}

const closeZoomModal = () => {
  isZoomModalOpen.value = false
  zoomImageUrl.value = ''
  zoomImageTitle.value = ''
  highlightGridSection.value = -1 // ハイライトをリセット
}

// 画像境界の計算
const imageOverlayStyle = ref({})

// 画像境界をキャッシュ
let cachedImageBounds = null
let lastCalculationTime = 0

const updateImageOverlay = () => {
  const now = Date.now()

  // 100ms以内の連続呼び出しはキャッシュを使用
  if (cachedImageBounds && (now - lastCalculationTime) < 100) {
    imageOverlayStyle.value = cachedImageBounds
    return
  }

  const container = document.querySelector('.preview-container')
  if (!container) return

  const images = container.querySelectorAll('img')
  if (images.length === 0) return

  let minTop = Infinity, maxBottom = -Infinity
  let minLeft = Infinity, maxRight = -Infinity

  images.forEach((img) => {
    const isVisible = img.offsetWidth > 0 && img.offsetHeight > 0

    if (isVisible) {
      const top = img.offsetTop
      const left = img.offsetLeft
      const bottom = top + img.offsetHeight
      const right = left + img.offsetWidth

      // 重なった画像（offsetLeft: 0）を除外
      if (left > 0 || (left === 0 && top > 0)) {
        minTop = Math.min(minTop, top)
        maxBottom = Math.max(maxBottom, bottom)
        minLeft = Math.min(minLeft, left)
        maxRight = Math.max(maxRight, right)
      }
    }
  })

  if (minTop !== Infinity) {
    const bounds = {
      position: 'absolute',
      top: `${minTop}px`,
      left: `${minLeft}px`,
      width: `${maxRight - minLeft}px`,
      height: `${maxBottom - minTop}px`,
      pointerEvents: 'none',
      zIndex: 5
    }

    cachedImageBounds = bounds
    lastCalculationTime = now
    imageOverlayStyle.value = bounds
  }
}

// ルーペのグリッドセクション変更を処理
const handleGridSectionChange = (section: number) => {
  // ルーペのグリッドセクション表示は即座に更新
  highlightGridSection.value = section

  // 黄色ハイライトのみ非同期で更新（重い処理だけを遅延）
  requestAnimationFrame(() => {
    updateImageOverlay()
  })
}


const getLayersLayoutClass = (): string => {
  const format = settingsStore.outputFormat || 'separated'
  
  if (format === 'vertical') {
    return 'layers-vertical'
  } else if (format === 'rectangular') {
    // レイヤー数に応じてグリッド列数を決定
    const selectedCount = Object.values(settingsStore.layerSelection).filter(Boolean).length
    return selectedCount <= 4 ? 'layers-rectangular-2col' : 'layers-rectangular-3col'
  } else if (format === 'separated') {
    // separatedの場合は有効なレイヤー数と画面幅に応じて列数を決定
    const selectedCount = Object.values(settingsStore.layerSelection).filter(Boolean).length
    if (selectedCount <= 1 || screenWidth.value < 600) {
      return 'layers-separated-1col'
    } else if (selectedCount <= 4 || screenWidth.value < 900) {
      return 'layers-separated-2col' 
    } else {
      return 'layers-separated-3col'
    }
  }
  return 'layers-separated'
}


// 画像読み込みイベントハンドラー
const handleImageLoad = (layer: number) => {
  imageLoadedStates.value[layer] = true
  imageLoadingStates.value[layer] = false
}

const handleImageLoadStart = (layer: number) => {
  imageLoadingStates.value[layer] = true
  imageLoadedStates.value[layer] = false
}

const handleImageError = (event: Event) => {
  console.warn('Failed to load layer image')
}

</script>

<style scoped lang="scss">
@use '../styles/layout.scss' as layout;
@use 'sass:math';

// Variables
$primary-color: #007bff;
$primary-hover: #0056b3;
$border-color: #dee2e6;
$background-light: #f5f5f5;
$transition-duration: 0.2s;

.preview-tab {
  height: auto;
  min-height: 0;
  padding: 10px;
  background: $background-light;
  position: relative;
}

.preview-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  max-width: calc(100vw - 290px);
  margin: 5px auto 0;
  padding: 0 5px;
  box-sizing: border-box;

  @media (max-width: 768px) {
    max-width: calc(100vw - 80px);
  }
}

.dropped-badge {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #856404;
  background: #fff3cd;
  border: 1px solid #ffc107;
  border-radius: 4px;
  padding: 5px 10px;
  font-size: 12px;
  font-weight: 500;
}

.preview-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;

  .format-selector {
    display: flex;
    align-items: center;
    gap: 2px;
    background: #ffffff;
    border: 1px solid #ddd;
    border-radius: 3px;
    padding: 2px;
    box-sizing: border-box;
    overflow: hidden;
  }

  .format-nav-btn {
    background: none;
    border: none;
    cursor: pointer;
    padding: 2px 6px;
    color: #666;
    font-size: 12px;
    font-weight: bold;
    border-radius: 2px;
    transition: all 0.2s ease;
    width: 18px;
    height: 26px;
    display: flex;
    align-items: center;
    justify-content: center;

    &:hover {
      background: #e9ecef;
      color: #495057;
    }
  }

  .format-current {
    flex: 1;
    text-align: center;
    min-width: 76px;
  }

  .format-name {
    font-size: 11px;
    color: #495057;
    font-weight: 500;
    white-space: nowrap;
  }
}

.save-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 16px;
  background: #28a745;
  border: none;
  border-radius: 3px;
  color: white;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;

  &:hover:not(:disabled) {
    background: #218838;
  }

  &:disabled {
    background: #6c757d;
    cursor: not-allowed;
    opacity: 0.6;
  }
}

.drop-overlay {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(59, 130, 246, 0.12);
  border: 2px dashed #3b82f6;
  border-radius: 8px;
  color: #1d4ed8;
  font-size: 16px;
  font-weight: 600;
  pointer-events: none;
}

.preview-container {
  background: white;
  border: 1px solid $border-color;
  border-radius: 8px;
  padding: 15px;
  margin: 5px auto;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  max-width: calc(100vw - 290px); // サイドバー250px + 余白40px
  width: 100%;
  transition: all 0.3s ease-in-out;
  box-sizing: border-box;
  overflow-x: auto;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  position: relative;

  // ハイライト用のオーバーレイ
  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    pointer-events: none;
    z-index: 5;
    background: transparent;
    transition: background 0.2s ease;
  }
}


// Common image styles
@mixin preview-image-base {
  width: auto;
  height: auto;
  object-fit: contain;
  display: block;
  margin: 0;
  padding: 0;
  border: none;
  box-sizing: border-box;
  transition: all $transition-duration;

}

.layer-image-container {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
}

.layer-image-container {
  .zoom-btn {
    position: absolute;
    bottom: 8px;
    left: 8px;
    background-color: rgba(0, 123, 255, 0.8);
    color: white;
    border: none;
    width: 18px;
    height: 18px;
    border-radius: 4px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s ease;
    box-shadow: 0 2px 6px rgba(0, 123, 255, 0.3);
    z-index: 10;
    opacity: 0.8;

    svg {
      width: 10px !important;
      height: 10px !important;
      min-width: 10px;
      min-height: 10px;
      display: block;
    }

    &:hover {
      background-color: rgba(0, 86, 179, 0.9);
      transform: scale(1.05);
      box-shadow: 0 3px 10px rgba(0, 123, 255, 0.4);
      opacity: 1;
    }

    &:active {
      transform: scale(0.95);
      background-color: #004494;
    }
  }
}

.preview-error {
  width: 100%;
  box-sizing: border-box;
  padding: 10px 14px;
  margin-bottom: 10px;
  border: 1px solid #fca5a5;
  border-radius: 6px;
  background: #fef2f2;
  color: #b91c1c;
  font-size: 14px;
  white-space: pre-wrap;
  word-break: break-word;
}

.preview-header-image {
  @include preview-image-base;
  border-radius: 8px 8px 0 0;
  margin: 0 auto;
  align-self: center;
  max-width: 100%;
  height: auto;
}

.preview-combo-image {
  @include preview-image-base;
  border-radius: 0 0 8px 8px;
  margin: 0 auto;
  align-self: center;
  max-width: 100%;
  height: auto;
}

.preview-layer-image {
  @include preview-image-base;
}

.layers-separated {
  @include layout.layers-grid-3x2-separated;
  padding: 0;
  margin: 10px auto;
  display: grid;
  justify-self: center;


  // 大きな画面でより大きな間隔
  @media (min-width: 1400px) {
    margin: 15px;
    gap: 15px;
  }

  @media (min-width: 1800px) {
    margin: 20px;
    gap: 20px;
  }
}

.layers-separated-1col {
  @include layout.layers-grid-1col-separated;
  padding: 0;
  margin: 10px auto;
  display: grid;
  justify-self: center;
  max-width: 100%;

}

.layers-separated-2col {
  @include layout.layers-grid-2col-separated;
  padding: 0;
  margin: 10px auto;
  display: grid;
  justify-self: center;


  @media (min-width: 1400px) {
    margin: 15px;
    gap: 15px;
  }

  @media (min-width: 1800px) {
    margin: 20px;
    gap: 20px;
  }
}

.layers-separated-3col {
  @include layout.layers-grid-3x2-separated;
  padding: 0;
  margin: 10px auto;
  display: grid;
  justify-self: center;


  @media (min-width: 1400px) {
    margin: 15px;
    gap: 15px;
  }

  @media (min-width: 1800px) {
    margin: 20px;
    gap: 20px;
  }
}

.layers-vertical {
  @include layout.layers-vertical-layout;
  max-width: 100%;

}

.layers-rectangular-2col {
  @include layout.layers-grid-2col;
  margin: 0 auto;
  display: grid;
  justify-self: center;
  max-width: 100%;

}

.layers-rectangular-3col {
  @include layout.layers-grid-3x2;
  margin: 0 auto;
  display: grid;
  justify-self: center;
  max-width: 100%;

}

.layer-item {
  transition: all $transition-duration;
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.layer-preview {
  @include preview-image-base;
  opacity: 0;
  transition: opacity 0.3s ease-in-out;
  max-width: 100%;
  height: auto;

  &.image-loaded {
    opacity: 1;
  }
}

.layer-placeholder {
  color: transparent;
  font-size: 24px;
  font-weight: bold;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  min-height: 60px;
  width: 100%;
  background: #f5f5f5;
  border-radius: 8px;
}

.placeholder-text {
  text-align: center;
  width: 100%;
  display: block;
}


// 画像ハイライト用オーバーレイ
.image-highlight-overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 5;
  background: transparent;
  transition: background 0.2s ease;
}

// 画像範囲オーバーレイ
.image-area-overlay {
  background: transparent;
  transition: background 0.2s ease;
}

// 画像範囲ハイライト（9分割）
@for $i from 0 through 8 {
  .image-area-overlay.highlight-grid-#{$i} {
    $row: math.floor(math.div($i, 3));
    $col: $i % 3;
    $left: $col * 33.33%;
    $top: $row * 33.33%;
    $right: ($col + 1) * 33.33%;
    $bottom: ($row + 1) * 33.33%;

    background: rgba(255, 193, 7, 0.4);
    clip-path: inset(#{$top} #{100% - $right} #{100% - $bottom} #{$left});
  }
}

@media (max-width: 768px) {
  .preview-tab {
    padding: 10px;
  }

  .preview-container {
    max-width: calc(100vw - 80px); // 折りたたみサイドバー40px + 余白40px
    align-items: center;

  }


}
</style>