<template>
  <div class="nav-editor">
    <div class="flex items-center justify-between mb-4">
      <h3 class="text-base font-semibold">{{ t('navEditor.title') }}</h3>
      <a-button type="primary" size="small" @click="addItem">+ {{ t('navEditor.addItem') }}</a-button>
    </div>

    <div class="nav-tree">
      <draggable
        v-model="items"
        item-key="id"
        handle=".drag-handle"
        ghost-class="ghost"
        animation="200"
      >
        <template #item="{ element, index }">
          <div class="nav-item" :class="{ 'is-nested': element.depth > 0 }">
            <div class="drag-handle cursor-grab mr-2 text-gray-400">⠿</div>
            <div class="flex-1 grid grid-cols-3 gap-2">
              <a-input
                :value="element.label"
                :placeholder="t('navEditor.menuNamePlaceholder')"
                size="small"
                @change="(e: InputChangeEvent) => updateItem(index, 'label', e.target.value)"
              />
              <a-input
                :value="element.url"
                :placeholder="t('navEditor.linkPlaceholder')"
                size="small"
                @change="(e: InputChangeEvent) => updateItem(index, 'url', e.target.value)"
              />
              <a-input
                :value="element.icon || ''"
                :placeholder="t('navEditor.iconPlaceholder')"
                size="small"
                @change="(e: InputChangeEvent) => updateItem(index, 'icon', e.target.value)"
              />
            </div>
            <div class="flex gap-1 ml-2">
              <a-tooltip :title="t('navEditor.addChild')">
                <a-button size="small" type="text" @click="addSubItem(index)">↳</a-button>
              </a-tooltip>
              <a-tooltip :title="t('navEditor.openInNew')">
                <a-button size="small" type="text" :type="element.target === '_blank' ? 'primary' : 'default'" @click="toggleTarget(index)">
                  ↗
                </a-button>
              </a-tooltip>
              <a-tooltip :title="t('navEditor.delete')">
                <a-button size="small" type="text" danger @click="removeItem(index)">✕</a-button>
              </a-tooltip>
            </div>
          </div>
        </template>
      </draggable>

      <div v-if="items.length === 0" class="text-center text-gray-400 py-8">
        {{ t('navEditor.emptyHint') }}
      </div>
    </div>

    <div class="mt-4 flex gap-2">
      <a-button type="primary" @click="save" :loading="saving">{{ t('navEditor.saveNav') }}</a-button>
      <a-button @click="reset">{{ t('common.reset') }}</a-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { InputChangeEvent } from './blocks/types'
import { ref, watch, onMounted } from 'vue'
import { message } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import draggable from 'vuedraggable'
import { useApi } from '@/composables/useApi'

interface NavItem {
  id: string
  label: string
  url: string
  icon?: string
  target?: string
  depth: number
  children?: NavItem[]
}

const props = defineProps<{
  modelValue: string // JSON string of NavItem[]
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

const { t } = useI18n()
const api = useApi()
const items = ref<NavItem[]>([])
const saving = ref(false)

onMounted(() => {
  try {
    const parsed = JSON.parse(props.modelValue)
    if (Array.isArray(parsed)) items.value = parsed
  } catch {
    items.value = []
  }
})

watch(() => props.modelValue, (val) => {
  if (items.value.length === 0) {
    try {
      const parsed = JSON.parse(val)
      if (Array.isArray(parsed)) items.value = parsed
    } catch { /* ignore */ }
  }
})

watch(items, (val) => {
  emit('update:modelValue', JSON.stringify(val))
}, { deep: true })

function genId() {
  return 'nav_' + Math.random().toString(36).slice(2, 8)
}

function addItem() {
  items.value.push({ id: genId(), label: '', url: '/', icon: '', target: '_self', depth: 0 })
}

function addSubItem(parentIndex: number) {
  items.value.splice(parentIndex + 1, 0, {
    id: genId(),
    label: '',
    url: '/',
    icon: '',
    target: '_self',
    depth: 1,
  })
}

function updateItem(index: number, field: string, value: string) {
  (items.value[index] as Record<string, unknown>)[field] = value
}

function toggleTarget(index: number) {
  items.value[index].target = items.value[index].target === '_blank' ? '_self' : '_blank'
}

function removeItem(index: number) {
  items.value.splice(index, 1)
}

async function save() {
  saving.value = true
  try {
    emit('update:modelValue', JSON.stringify(items.value))
    message.success(t('navEditor.saveSuccess'))
  } catch {
    message.error(t('navEditor.saveFailed'))
  } finally {
    saving.value = false
  }
}

function reset() {
  items.value = []
}
</script>

<style scoped>
.nav-editor {
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  padding: 16px;
}

.nav-item {
  display: flex;
  align-items: center;
  padding: 8px;
  margin-bottom: 4px;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  background: #fff;
  transition: all 0.15s;
}

.nav-item:hover {
  border-color: #93c5fd;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.nav-item.is-nested {
  margin-left: 32px;
  border-left: 3px solid #3b82f6;
}

.ghost {
  opacity: 0.4;
  background: #dbeafe;
  border-color: #3b82f6;
}

.dark .nav-item { background: #374151; border-color: #4b5563; }
.dark .nav-item:hover { border-color: #3b82f6; }
.dark .ghost { background: #1e3a5f; }
</style>
