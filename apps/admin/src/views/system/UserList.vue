<template>
  <div>
    <h2 class="text-2xl font-bold mb-6">{{ t('user.title') }}</h2>

    <!-- 筛选栏 -->
    <div class="flex flex-wrap gap-4 mb-6">
      <a-input
        v-model:value="filter.keyword"
        :placeholder="t('user.searchPlaceholder')"
        allowClear
        style="width: 200px"
        @pressEnter="loadData"
      >
        <template #prefix><SearchOutlined /></template>
      </a-input>
      <a-select
        v-model:value="filter.status"
        :placeholder="t('common.status')"
        allowClear
        style="width: 120px"
        @change="loadData"
      >
        <a-select-option :value="1">{{ t('common.enabled') }}</a-select-option>
        <a-select-option :value="0">{{ t('common.disabled') }}</a-select-option>
      </a-select>
      <a-select
        v-model:value="filter.roleId"
        :placeholder="t('user.role')"
        allowClear
        style="width: 150px"
        @change="loadData"
      >
        <a-select-option v-for="r in roles" :key="r.id" :value="r.id">{{ r.name }}</a-select-option>
      </a-select>
      <a-button type="primary" @click="showCreateModal">
        <PlusOutlined /> {{ t('user.createUser') }}
      </a-button>
    </div>

    <!-- 用户表格 -->
    <a-table :scroll="{ x: 'max-content' }"
      :columns="columns"
      :data-source="users"
      :loading="loading"
      :pagination="pagination"
      row-key="id"
      @change="handleTableChange"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'avatar'">
          <a-avatar :src="record.avatar" :size="32">
            {{ record.nickname?.charAt(0) || record.username?.charAt(0) }}
          </a-avatar>
        </template>
        <template v-if="column.key === 'role'">
          <a-tag :color="record.role?.name === 'admin' ? 'red' : 'blue'">
            {{ record.role?.name || '-' }}
          </a-tag>
        </template>
        <template v-if="column.key === 'status'">
          <a-badge :status="record.status === 1 ? 'success' : 'default'" :text="record.status === 1 ? t('common.enabled') : t('common.disabled')" />
        </template>
        <template v-if="column.key === 'twoFactor'">
          <a-tag :color="record.twoFactorEnabled ? 'green' : 'default'">
            {{ record.twoFactorEnabled ? t('user.2faOn') : t('user.2faOff') }}
          </a-tag>
        </template>
        <template v-if="column.key === 'actions'">
          <a-space>
            <a-button type="link" size="small" @click="editUser(record)">
              <EditOutlined /> {{ t('common.edit') }}
            </a-button>
            <a-popconfirm :title="t('user.resetPasswordConfirm')" @confirm="resetPassword(record.id)">
              <a-button type="link" size="small">{{ t('user.resetPassword') }}</a-button>
            </a-popconfirm>
            <a-popconfirm :title="t('common.confirmDelete')" @confirm="deleteUser(record.id)">
              <a-button type="link" size="small" danger>{{ t('common.delete') }}</a-button>
            </a-popconfirm>
          </a-space>
        </template>
      </template>
    </a-table>

    <!-- 创建/编辑弹窗 -->
    <a-modal
      v-model:open="modalVisible"
      :title="editingUser ? t('user.editUser') : t('user.createUser')"
      @ok="handleSubmit"
      :confirmLoading="submitting"
    >
      <a-form :model="form" layout="vertical">
        <a-form-item :label="t('user.username')" required>
          <a-input v-model:value="form.username" :disabled="!!editingUser" />
        </a-form-item>
        <a-form-item :label="t('user.nickname')" required>
          <a-input v-model:value="form.nickname" />
        </a-form-item>
        <a-form-item :label="t('user.email')">
          <a-input v-model:value="form.email" type="email" />
        </a-form-item>
        <a-form-item :label="t('user.phone')">
          <a-input v-model:value="form.phone" />
        </a-form-item>
        <a-form-item :label="t('user.role')" required>
          <a-select v-model:value="form.roleId">
            <a-select-option v-for="r in roles" :key="r.id" :value="r.id">{{ r.name }}</a-select-option>
          </a-select>
        </a-form-item>
        <a-form-item :label="t('common.status')">
          <a-switch v-model:checked="formStatus" :checkedValue="1" :unCheckedValue="0" />
        </a-form-item>
        <a-form-item :label="t('user.password')" v-if="!editingUser" required>
          <a-input-password v-model:value="form.password" />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, computed } from 'vue'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import { message } from 'ant-design-vue'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import { useI18n } from 'vue-i18n'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import { SearchOutlined, PlusOutlined, EditOutlined } from '@ant-design/icons-vue'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import api from '@/api'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import type { TablePagination, TableSorter, TableChangeParams, BaseRecord, ApiResponse } from '../../types/antd'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'

const { t } = useI18n()
const loading = ref(false)
const users = ref<any[]>([])
const roles = ref<any[]>([])
const filter = reactive({ keyword: '', status: undefined as number | undefined, roleId: undefined as string | undefined })
const pagination = reactive({ current: 1, pageSize: DEFAULT_PAGE_SIZE, total: 0 })

const modalVisible = ref(false)
const editingUser = ref<any>(null)
const submitting = ref(false)
const form = reactive({ username: '', nickname: '', email: '', phone: '', roleId: '', password: '' })
const formStatus = ref(1)

const columns = computed(() => [
  { title: '', key: 'avatar', width: 50 },
  { title: t('user.username'), dataIndex: 'username', key: 'username', width: 140 },
  { title: t('user.nickname'), dataIndex: 'nickname', key: 'nickname', width: 140 },
  { title: t('user.email'), dataIndex: 'email', key: 'email' },
  { title: t('user.role'), key: 'role', width: 100 },
  { title: t('user.2fa'), key: 'twoFactor', width: 80 },
  { title: t('common.status'), key: 'status', width: 80 },
  { title: t('common.createdAt'), dataIndex: 'createdAt', key: 'createdAt', width: 180 },
  { title: t('common.actions'), key: 'actions', width: 240 },
])

onMounted(async () => {
  await Promise.all([loadData(), loadRoles()])
})

async function loadData() {
  loading.value = true
  try {
    const params: Record<string, unknown> = { page: pagination.current, pageSize: pagination.pageSize }
    if (filter.keyword) params.keyword = filter.keyword
    if (filter.status !== undefined) params.status = filter.status
    if (filter.roleId) params.roleId = filter.roleId
    const res = await api.get('/users', { params })
    users.value = res.items || []
    pagination.total = res.pagination?.total || 0
  } catch { message.error(t('user.loadFailed')) }
  finally { loading.value = false }
}

async function loadRoles() {
  try {
    const res = await api.get('/roles')
    roles.value = res.items || res || []
  } catch { /* empty */ }
}

function handleTableChange(params: TableChangeParams) {
  pagination.current = p.current
  pagination.pageSize = p.pageSize
  loadData()
}

function showCreateModal() {
  editingUser.value = null
  Object.assign(form, { username: '', nickname: '', email: '', phone: '', roleId: roles.value[0]?.id || '', password: '' })
  formStatus.value = 1
  modalVisible.value = true
}

function editUser(record: BaseRecord) {
  editingUser.value = record
  Object.assign(form, { username: record.username, nickname: record.nickname, email: record.email, phone: record.phone, roleId: record.roleId, password: '' })
  formStatus.value = record.status
  modalVisible.value = true
}

async function handleSubmit() {
  if (!form.username || !form.nickname) {
    message.warning(t('user.fillRequired'))
    return
  }
  submitting.value = true
  try {
    if (editingUser.value) {
      await api.put(`/users/${editingUser.value.id}`, { nickname: form.nickname, email: form.email, phone: form.phone, roleId: form.roleId, status: formStatus.value })
      message.success(t('common.updateSuccess'))
    } else {
      if (!form.password) { message.warning(t('user.passwordRequired')); return }
      await api.post('/users', { ...form, status: formStatus.value })
      message.success(t('common.createSuccess'))
    }
    modalVisible.value = false
    await loadData()
  } catch { message.error(t('common.saveFailed')) }
  finally { submitting.value = false }
}

async function resetPassword(id: string) {
  try {
    await api.post(`/users/${id}/reset-password`)
    message.success(t('user.resetPasswordSuccess'))
  } catch { message.error(t('common.operationFailed')) }
}

async function deleteUser(id: string) {
  try {
    await api.delete(`/users/${id}`)
    message.success(t('common.deleteSuccess'))
    await loadData()
  } catch { message.error(t('common.deleteFailed')) }
}
</script>
