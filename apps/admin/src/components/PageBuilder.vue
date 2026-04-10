<template>
  <div class="page-builder">
    <!-- 工具栏 -->
    <div class="builder-toolbar">
      <span class="text-sm text-gray-500">页面构建器</span>
      <div class="flex gap-2">
        <a-button v-for="block in blockTypes" :key="block.type" size="small" @click="addBlock(block.type)">
          {{ block.icon }} {{ block.label }}
        </a-button>
      </div>
    </div>

    <!-- 块列表 -->
    <div class="builder-canvas" ref="canvasRef">
      <div
        v-for="(block, index) in blocks"
        :key="block.id"
        class="builder-block"
        :class="{ 'is-selected': selectedIndex === index, 'is-dragging': dragIndex === index }"
        draggable="true"
        @dragstart="onDragStart(index, $event)"
        @dragover.prevent="onDragOver(index, $event)"
        @drop.prevent="onDrop(index)"
        @dragend="dragIndex = -1"
        @click="selectedIndex = index"
      >
        <!-- 块操作栏 -->
        <div class="block-actions" v-show="selectedIndex === index">
          <a-tooltip title="上移"><a-button size="small" type="text" :disabled="index === 0" @click.stop="moveBlock(index, -1)">↑</a-button></a-tooltip>
          <a-tooltip title="下移"><a-button size="small" type="text" :disabled="index === blocks.length - 1" @click.stop="moveBlock(index, 1)">↓</a-button></a-tooltip>
          <a-tooltip title="复制"><a-button size="small" type="text" @click.stop="duplicateBlock(index)">⧉</a-button></a-tooltip>
          <a-tooltip title="删除"><a-button size="small" type="text" danger @click.stop="removeBlock(index)">✕</a-button></a-tooltip>
        </div>

        <!-- 按类型渲染块 -->
        <component
          :is="getBlockComponent(block.type)"
          :data="block"
          @update="(data: Partial<Record<string, unknown>>) => updateBlock(index, data)"
        />
      </div>

      <!-- 空状态 -->
      <div v-if="blocks.length === 0" class="builder-empty">
        <p>点击上方按钮添加内容块</p>
        <p class="text-xs text-gray-400">支持拖拽排序，点击选中编辑</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { BlockData } from './blocks/types'
import { ref, watch, onMounted } from 'vue'
import BlockHeading from './blocks/BlockHeading.vue'
import BlockText from './blocks/BlockText.vue'
import BlockImage from './blocks/BlockImage.vue'
import BlockHero from './blocks/BlockHero.vue'
import BlockColumns from './blocks/BlockColumns.vue'
import BlockDivider from './blocks/BlockDivider.vue'
import BlockSpacer from './blocks/BlockSpacer.vue'
import BlockHtml from './blocks/BlockHtml.vue'

export interface PageBlock {
  id: string
  type: string
  data: Record<string, unknown>
}

const props = defineProps<{ modelValue: string }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>()

const blockTypes = [
  { type: 'heading', icon: 'H', label: '标题' },
  { type: 'text', icon: '¶', label: '段落' },
  { type: 'image', icon: '🖼', label: '图片' },
  { type: 'hero', icon: '★', label: '主视觉' },
  { type: 'columns', icon: '▥', label: '分栏' },
  { type: 'divider', icon: '—', label: '分隔线' },
  { type: 'spacer', icon: '↕', label: '间距' },
  { type: 'html', icon: '</>', label: '自定义HTML' },
]

const blockComponentMap: Record<string, unknown> = {
  heading: BlockHeading,
  text: BlockText,
  image: BlockImage,
  hero: BlockHero,
  columns: BlockColumns,
  divider: BlockDivider,
  spacer: BlockSpacer,
  html: BlockHtml,
}

function getBlockComponent(type: string) {
  return blockComponentMap[type] || BlockText
}

const blocks = ref<PageBlock[]>([])
const selectedIndex = ref(-1)
const dragIndex = ref(-1)
const canvasRef = ref<HTMLElement>()

// 解析初始值
onMounted(() => {
  try {
    const parsed = JSON.parse(props.modelValue)
    if (Array.isArray(parsed)) {
      blocks.value = parsed
    }
  } catch {
    // 非 JSON 内容，当作一个 text 块
    if (props.modelValue) {
      blocks.value = [{ id: genId(), type: 'text', data: { content: props.modelValue } }]
    }
  }
})

watch(() => props.modelValue, (val) => {
  if (!val) return
  try {
    const parsed = JSON.parse(val)
    if (Array.isArray(parsed) && parsed.length > 0 && blocks.value.length === 0) {
      blocks.value = parsed
    }
  } catch { /* ignore */ }
})

// 同步到外部
watch(blocks, (val) => {
  emit('update:modelValue', JSON.stringify(val))
}, { deep: true })

function genId() {
  return 'blk_' + Math.random().toString(36).slice(2, 10)
}

function defaultData(type: string): Record<string, unknown> {
  switch (type) {
    case 'heading': return { level: 2, text: '新标题', align: 'left' }
    case 'text': return { content: '请输入内容...' }
    case 'image': return { src: '', alt: '', width: '100%', caption: '' }
    case 'hero': return { title: '主标题', subtitle: '副标题', bgImage: '', bgColor: '#3b82f6', textColor: '#fff', ctaText: '了解更多', ctaLink: '#' }
    case 'columns': return { count: 2, gap: '24px', items: [{ content: '左栏内容' }, { content: '右栏内容' }] }
    case 'divider': return { style: 'solid', color: '#e5e7eb' }
    case 'spacer': return { height: '48px' }
    case 'html': return { code: '<div>自定义 HTML</div>' }
    default: return {}
  }
}

function addBlock(type: string) {
  blocks.value.push({ id: genId(), type, data: defaultData(type) })
  selectedIndex.value = blocks.value.length - 1
}

function removeBlock(index: number) {
  blocks.value.splice(index, 1)
  selectedIndex.value = -1
}

function duplicateBlock(index: number) {
  const copy = { ...blocks.value[index], id: genId(), data: { ...blocks.value[index].data } }
  blocks.value.splice(index + 1, 0, copy)
  selectedIndex.value = index + 1
}

function moveBlock(index: number, dir: number) {
  const target = index + dir
  if (target < 0 || target >= blocks.value.length) return
  const tmp = blocks.value[index]
  blocks.value[index] = blocks.value[target]
  blocks.value[target] = tmp
  selectedIndex.value = target
}

function updateBlock(index: number, data: Record<string, unknown>) {
  blocks.value[index] = { ...blocks.value[index], data: { ...blocks.value[index].data, ...data } }
}

// 拖拽
function onDragStart(index: number, e: DragEvent) {
  dragIndex.value = index
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}

function onDragOver(index: number, e: DragEvent) {
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
}

function onDrop(targetIndex: number) {
  if (dragIndex.value === -1 || dragIndex.value === targetIndex) return
  const item = blocks.value.splice(dragIndex.value, 1)[0]
  blocks.value.splice(targetIndex, 0, item)
  selectedIndex.value = targetIndex
  dragIndex.value = -1
}
</script>

<style scoped>
.page-builder {
  border: 1px solid #d9d9d9;
  border-radius: 8px;
  overflow: hidden;
}

.builder-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: #fafafa;
  border-bottom: 1px solid #f0f0f0;
  flex-wrap: wrap;
  gap: 8px;
}

.builder-canvas {
  min-height: 400px;
  padding: 16px;
  background: #fff;
}

.builder-block {
  position: relative;
  border: 2px solid transparent;
  border-radius: 6px;
  padding: 12px;
  margin-bottom: 8px;
  cursor: pointer;
  transition: all 0.15s;
}

.builder-block:hover {
  border-color: #d1d5db;
}

.builder-block.is-selected {
  border-color: #3b82f6;
  box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.15);
}

.builder-block.is-dragging {
  opacity: 0.4;
}

.block-actions {
  position: absolute;
  top: -12px;
  right: 8px;
  display: flex;
  gap: 2px;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  padding: 2px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  z-index: 10;
}

.builder-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 200px;
  color: #9ca3af;
  font-size: 14px;
}
</style>
