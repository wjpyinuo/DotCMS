<template>
  <div>
    <div class="flex justify-between items-center mb-6">
      <h2 class="text-2xl font-bold">角色管理</h2>
    </div>

    <a-table :columns="columns" :data-source="roles" :loading="loading" row-key="id">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'permissions'">
          <a-tag v-for="p in parsePerms(record.permissions)" :key="p" size="small">{{ p }}</a-tag>
        </template>
        <template v-if="column.key === 'isSystem'">
          <a-tag :color="record.isSystem ? 'blue' : 'default'">{{ record.isSystem ? '系统' : '自定义' }}</a-tag>
        </template>
        <template v-if="column.key === 'action'">
          <a-button type="link" size="small" @click="showEdit(record)" :disabled="record.isSystem">编辑</a-button>
        </template>
      </template>
    </a-table>

    <a-modal v-model:open="editVisible" title="编辑角色" @ok="saveRole" :confirm-loading="saving">
      <a-form layout="vertical">
        <a-form-item label="角色名称">
          <a-input v-model:value="editForm.name" />
        </a-form-item>
        <a-form-item label="权限">
          <a-checkbox-group v-model:value="editForm.permissions" :options="allPermissions" />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { message } from 'ant-design-vue'
import api from '@/api'

const loading = ref(false)
const saving = ref(false)
const editVisible = ref(false)
const roles = ref<any[]>([])
const editForm = reactive({ id: '', name: '', permissions: [] as string[] })

const columns = [
  { title: '角色名称', dataIndex: 'name', key: 'name' },
  { title: '标识', dataIndex: 'slug', key: 'slug' },
  { title: '类型', key: 'isSystem', width: 100 },
  { title: '权限', key: 'permissions' },
  { title: '操作', key: 'action', width: 100 },
]

const allPermissions = [
  { label: '文章管理', value: 'article:*' },
  { label: '页面管理', value: 'page:*' },
  { label: '分类管理', value: 'category:*' },
  { label: '标签管理', value: 'tag:*' },
  { label: '媒体管理', value: 'media:*' },
  { label: '评论管理', value: 'comment:*' },
  { label: '会员管理', value: 'member:*' },
  { label: '系统配置', value: 'config:*' },
  { label: '插件管理', value: 'plugin:*' },
]

function parsePerms(p: any): string[] {
  try { return JSON.parse(p || '[]') } catch { return [] }
}

onMounted(loadData)

async function loadData() {
  loading.value = true
  try { roles.value = await api.get('/roles') }
  catch { message.error('加载失败') }
  finally { loading.value = false }
}

function showEdit(record: any) {
  editForm.id = record.id
  editForm.name = record.name
  editForm.permissions = parsePerms(record.permissions)
  editVisible.value = true
}

async function saveRole() {
  saving.value = true
  try {
    await api.put(`/roles/${editForm.id}`, {
      name: editForm.name,
      permissions: JSON.stringify(editForm.permissions),
    })
    message.success('保存成功')
    editVisible.value = false
    loadData()
  } catch { message.error('保存失败') }
  finally { saving.value = false }
}
</script>
