<template>
  <div class="content-model-builder">
    <div class="flex items-center justify-between mb-6">
      <h2 class="text-xl font-semibold">{{ t('contentModel.title') }}</h2>
      <a-button type="primary" @click="showCreateModal = true">+ {{ t('contentModel.create') }}</a-button>
    </div>

    <!-- 模型列表 -->
    <a-table :columns="columns" :data-source="models" :loading="loading" row-key="id" :pagination="false" :scroll="{ x: 'max-content' }">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'fields'">
          <a-tag v-for="f in (record.fields || []).slice(0, 4)" :key="f.id" color="blue">{{ f.label }}</a-tag>
          <span v-if="(record.fields || []).length > 4" class="text-gray-400 text-xs">+{{ record.fields.length - 4 }}</span>
        </template>
        <template v-if="column.key === 'action'">
          <a-space>
            <a @click="editModel(record)">{{ t('contentModel.editFields') }}</a>
            <a class="text-red-500" @click="deleteModel(record.id)">{{ t('common.delete') }}</a>
          </a-space>
        </template>
      </template>
    </a-table>

    <!-- 创建模型弹窗 -->
    <a-modal v-model:open="showCreateModal" :title="t('contentModel.createModal')" @ok="createModel">
      <a-form layout="vertical">
        <a-form-item :label="t('contentModel.modelName')" required>
          <a-input v-model:value="newModel.name" :placeholder="t('contentModel.namePlaceholder')" />
        </a-form-item>
        <a-form-item :label="t('contentModel.slugLabel')" required>
          <a-input v-model:value="newModel.slug" :placeholder="t('contentModel.slugPlaceholder')" />
        </a-form-item>
        <a-form-item :label="t('common.description')">
          <a-textarea v-model:value="newModel.description" :placeholder="t('contentModel.descPlaceholder')" :rows="2" />
        </a-form-item>
      </a-form>
    </a-modal>

    <!-- 字段编辑弹窗 -->
    <a-modal v-model:open="showFieldModal" :title="t('contentModel.editFieldsTitle', { name: editingModel?.name || '' })" width="800px" @ok="saveFields">
      <div class="space-y-3">
        <div v-for="(field, i) in editingFields" :key="field._tmpId || field.id" class="flex gap-2 items-start p-3 border rounded-lg">
          <div class="flex-1 grid grid-cols-3 gap-2">
            <a-input v-model:value="field.label" :placeholder="t('contentModel.fieldLabel')" size="small" />
            <a-input v-model:value="field.name" :placeholder="t('contentModel.fieldName')" size="small" />
            <a-select v-model:value="field.type" size="small" :placeholder="t('contentModel.fieldType')">
              <a-select-option value="text">{{ t('contentModel.typeText') }}</a-select-option>
              <a-select-option value="textarea">{{ t('contentModel.typeTextarea') }}</a-select-option>
              <a-select-option value="richtext">{{ t('contentModel.typeRichtext') }}</a-select-option>
              <a-select-option value="number">{{ t('contentModel.typeNumber') }}</a-select-option>
              <a-select-option value="boolean">{{ t('contentModel.typeBoolean') }}</a-select-option>
              <a-select-option value="date">{{ t('contentModel.typeDate') }}</a-select-option>
              <a-select-option value="select">{{ t('contentModel.typeSelect') }}</a-select-option>
              <a-select-option value="image">{{ t('contentModel.typeImage') }}</a-select-option>
              <a-select-option value="url">{{ t('contentModel.typeUrl') }}</a-select-option>
              <a-select-option value="json">{{ t('contentModel.typeJson') }}</a-select-option>
            </a-select>
          </div>
          <a-checkbox v-model:checked="field.required" class="mt-1">{{ t('contentModel.required') }}</a-checkbox>
          <a-button size="small" type="text" danger @click="editingFields.splice(i, 1)">✕</a-button>
        </div>
        <a-button type="dashed" block @click="addField">+ {{ t('contentModel.addField') }}</a-button>
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { message, Modal } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { useApi } from '@/composables/useApi'

interface ContentModelField {
  id?: string
  _tmpId?: string
  label: string
  name: string
  type: string
  required: boolean
  options?: Record<string, unknown>
  sortOrder?: number
}

interface ContentModel {
  id: string
  name: string
  slug: string
  description: string
  fields: ContentModelField[]
}

const { t } = useI18n()
const api = useApi()
const models = ref<ContentModel[]>([])
const loading = ref(false)
const showCreateModal = ref(false)
const showFieldModal = ref(false)
const editingModel = ref<ContentModel | null>(null)
const editingFields = ref<ContentModelField[]>([])

const newModel = ref({ name: '', slug: '', description: '' })

const columns = computed(() => [
  { title: t('contentModel.nameColumn'), dataIndex: 'name', key: 'name' },
  { title: t('contentModel.slugColumn'), dataIndex: 'slug', key: 'slug', width: 120 },
  { title: t('contentModel.fieldsColumn'), key: 'fields' },
  { title: t('common.description'), dataIndex: 'description', key: 'description', ellipsis: true },
  { title: t('common.action'), key: 'action', width: 150 },
])

onMounted(fetchModels)

async function fetchModels() {
  loading.value = true
  try {
    const res = await api.get('/custom-models')
    models.value = res.data?.data?.items || []
  } catch {
    message.error(t('common.loadFailed'))
  } finally {
    loading.value = false
  }
}

async function createModel() {
  if (!newModel.value.name || !newModel.value.slug) {
    return message.warning(t('contentModel.nameSlugRequired'))
  }
  try {
    await api.post('/custom-models', newModel.value)
    message.success(t('contentModel.createSuccess'))
    showCreateModal.value = false
    newModel.value = { name: '', slug: '', description: '' }
    await fetchModels()
  } catch (e: unknown) {
    message.error(e?.response?.data?.message || t('contentModel.createFailed'))
  }
}

function editModel(model: ContentModel) {
  editingModel.value = model
  editingFields.value = (model.fields || []).map((f, i) => ({ ...f, _tmpId: f.id || `tmp_${i}` }))
  showFieldModal.value = true
}

function addField() {
  editingFields.value.push({
    _tmpId: 'tmp_' + Date.now(),
    label: '',
    name: '',
    type: 'text',
    required: false,
    sortOrder: editingFields.value.length,
  })
}

async function saveFields() {
  if (!editingModel.value) return
  try {
    const fields = editingFields.value.map((f, i) => ({
      label: f.label,
      name: f.name,
      type: f.type,
      required: f.required,
      sortOrder: i,
    }))
    await api.put(`/custom-models/${editingModel.value.id}/fields`, { fields })
    message.success(t('contentModel.fieldsSaved'))
    showFieldModal.value = false
    await fetchModels()
  } catch {
    message.error(t('common.saveFailed'))
  }
}

function deleteModel(id: string) {
  Modal.confirm({
    title: t('contentModel.deleteConfirm'),
    content: t('contentModel.deleteContent'),
    async onOk() {
      await api.delete(`/custom-models/${id}`)
      message.success(t('common.deleted'))
      await fetchModels()
    },
  })
}
</script>
