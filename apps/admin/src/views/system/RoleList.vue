<template>
  <div>
    <div class="flex justify-between items-center mb-6">
      <h2 class="text-2xl font-bold">{{ t('role.title') }}</h2>
    </div>

    <a-table :columns="columns" :data-source="roles" :loading="loading" row-key="id" :scroll="{ x: 'max-content' }">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'permissions'">
          <a-tag v-for="p in parsePerms(record.permissions)" :key="p" size="small">{{ p }}</a-tag>
        </template>
        <template v-if="column.key === 'isSystem'">
          <a-tag :color="record.isSystem ? 'blue' : 'default'">{{
            record.isSystem ? t('role.system') : t('role.custom')
          }}</a-tag>
        </template>
        <template v-if="column.key === 'action'">
          <a-button type="link" size="small" @click="showEdit(record)" :disabled="record.isSystem">{{
            t('common.edit')
          }}</a-button>
        </template>
      </template>
    </a-table>

    <a-modal v-model:open="editVisible" :title="t('role.edit')" @ok="saveRole" :confirm-loading="saving">
      <a-form layout="vertical">
        <a-form-item :label="t('role.roleName')">
          <a-input v-model:value="editForm.name" />
        </a-form-item>
        <a-form-item :label="t('role.permission')">
          <a-checkbox-group v-model:value="editForm.permissions" :options="allPermissions" />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, computed } from 'vue'
import { message } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import api from '@/api'

const { t } = useI18n()
const loading = ref(false)
const saving = ref(false)
const editVisible = ref(false)
const roles = ref<any[]>([])
const editForm = reactive({ id: '', name: '', permissions: [] as string[] })

const columns = computed(() => [
  { title: t('role.roleName'), dataIndex: 'name', key: 'name' },
  { title: t('role.identifier'), dataIndex: 'slug', key: 'slug' },
  { title: t('common.type'), key: 'isSystem', width: 100 },
  { title: t('role.permission'), key: 'permissions' },
  { title: t('common.action'), key: 'action', width: 100 },
])

const allPermissions = computed(() => [
  { label: t('role.permArticles'), value: 'article:*' },
  { label: t('role.permPages'), value: 'page:*' },
  { label: t('role.permCategories'), value: 'category:*' },
  { label: t('role.permTags'), value: 'tag:*' },
  { label: t('role.permMedia'), value: 'media:*' },
  { label: t('role.permComments'), value: 'comment:*' },
  { label: t('role.permMembers'), value: 'member:*' },
  { label: t('role.permConfig'), value: 'config:*' },
  { label: t('role.permPlugins'), value: 'plugin:*' },
])

function parsePerms(p: unknown): string[] {
  try {
    return JSON.parse(p || '[]')
  } catch {
    return []
  }
}

onMounted(loadData)

async function loadData() {
  loading.value = true
  try {
    roles.value = await api.get('/roles')
  } catch {
    message.error(t('role.loadFailed'))
  } finally {
    loading.value = false
  }
}

function showEdit(record: unknown) {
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
    message.success(t('role.saveSuccess'))
    editVisible.value = false
    loadData()
  } catch {
    message.error(t('role.saveFailed'))
  } finally {
    saving.value = false
  }
}
</script>
