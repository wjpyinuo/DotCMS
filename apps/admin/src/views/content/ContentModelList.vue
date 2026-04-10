<template>
  <div class="content-model-builder">
    <div class="flex items-center justify-between mb-6">
      <h2 class="text-xl font-semibold">内容模型管理</h2>
      <a-button type="primary" @click="showCreateModal = true">+ 新建模型</a-button>
    </div>

    <!-- 模型列表 -->
    <a-table :columns="columns" :data-source="models" :loading="loading" row-key="id" :pagination="false">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'fields'">
          <a-tag v-for="f in (record.fields || []).slice(0, 4)" :key="f.id" color="blue">{{ f.label }}</a-tag>
          <span v-if="(record.fields || []).length > 4" class="text-gray-400 text-xs">+{{ record.fields.length - 4 }}</span>
        </template>
        <template v-if="column.key === 'action'">
          <a-space>
            <a @click="editModel(record)">编辑字段</a>
            <a class="text-red-500" @click="deleteModel(record.id)">删除</a>
          </a-space>
        </template>
      </template>
    </a-table>

    <!-- 创建模型弹窗 -->
    <a-modal v-model:open="showCreateModal" title="新建内容模型" @ok="createModel">
      <a-form layout="vertical">
        <a-form-item label="模型名称" required>
          <a-input v-model:value="newModel.name" placeholder="如：产品、案例、招聘" />
        </a-form-item>
        <a-form-item label="标识符 (slug)" required>
          <a-input v-model:value="newModel.slug" placeholder="如：product、case、job" />
        </a-form-item>
        <a-form-item label="描述">
          <a-textarea v-model:value="newModel.description" placeholder="模型用途说明" :rows="2" />
        </a-form-item>
      </a-form>
    </a-modal>

    <!-- 字段编辑弹窗 -->
    <a-modal v-model:open="showFieldModal" :title="`编辑字段 — ${editingModel?.name || ''}`" width="800px" @ok="saveFields">
      <div class="space-y-3">
        <div v-for="(field, i) in editingFields" :key="field._tmpId || field.id" class="flex gap-2 items-start p-3 border rounded-lg">
          <div class="flex-1 grid grid-cols-3 gap-2">
            <a-input v-model:value="field.label" placeholder="字段标签" size="small" />
            <a-input v-model:value="field.name" placeholder="字段名 (英文)" size="small" />
            <a-select v-model:value="field.type" size="small" placeholder="类型">
              <a-select-option value="text">单行文本</a-select-option>
              <a-select-option value="textarea">多行文本</a-select-option>
              <a-select-option value="richtext">富文本</a-select-option>
              <a-select-option value="number">数字</a-select-option>
              <a-select-option value="boolean">布尔值</a-select-option>
              <a-select-option value="date">日期</a-select-option>
              <a-select-option value="select">下拉选择</a-select-option>
              <a-select-option value="image">图片</a-select-option>
              <a-select-option value="url">链接</a-select-option>
              <a-select-option value="json">JSON</a-select-option>
            </a-select>
          </div>
          <a-checkbox v-model:checked="field.required" class="mt-1">必填</a-checkbox>
          <a-button size="small" type="text" danger @click="editingFields.splice(i, 1)">✕</a-button>
        </div>
        <a-button type="dashed" block @click="addField">+ 添加字段</a-button>
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { message, Modal } from 'ant-design-vue'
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

const api = useApi()
const models = ref<ContentModel[]>([])
const loading = ref(false)
const showCreateModal = ref(false)
const showFieldModal = ref(false)
const editingModel = ref<ContentModel | null>(null)
const editingFields = ref<ContentModelField[]>([])

const newModel = ref({ name: '', slug: '', description: '' })

const columns = computed(() => [
  { title: '模型名称', dataIndex: 'name', key: 'name' },
  { title: '标识符', dataIndex: 'slug', key: 'slug', width: 120 },
  { title: '字段', key: 'fields' },
  { title: '描述', dataIndex: 'description', key: 'description', ellipsis: true },
  { title: '操作', key: 'action', width: 150 },
])

onMounted(fetchModels)

async function fetchModels() {
  loading.value = true
  try {
    const res = await api.get('/custom-models')
    models.value = res.data?.data?.items || []
  } catch {
    message.error('加载失败')
  } finally {
    loading.value = false
  }
}

async function createModel() {
  if (!newModel.value.name || !newModel.value.slug) {
    return message.warning('请填写名称和标识符')
  }
  try {
    await api.post('/custom-models', newModel.value)
    message.success('模型创建成功')
    showCreateModal.value = false
    newModel.value = { name: '', slug: '', description: '' }
    await fetchModels()
  } catch (e: unknown) {
    message.error(e?.response?.data?.message || '创建失败')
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
    message.success('字段已保存')
    showFieldModal.value = false
    await fetchModels()
  } catch {
    message.error('保存失败')
  }
}

function deleteModel(id: string) {
  Modal.confirm({
    title: '确认删除此内容模型？',
    content: '所有关联数据将被清除',
    async onOk() {
      await api.delete(`/custom-models/${id}`)
      message.success('已删除')
      await fetchModels()
    },
  })
}
</script>
