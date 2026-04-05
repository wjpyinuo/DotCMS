<template>
  <div>
    <div class="page-header"><h2>评论管理</h2></div>
    <div class="card">
      <div style="display:flex;gap:12px;margin-bottom:16px;">
        <el-select v-model="query.status" placeholder="状态" clearable style="width:140px" @change="load">
          <el-option label="待审核" :value="0" /><el-option label="已通过" :value="1" /><el-option label="已拒绝" :value="-1" />
        </el-select>
        <el-button @click="load">刷新</el-button>
        <el-button type="success" :disabled="!selectedIds.length" @click="batchReview(1)">批量通过</el-button>
        <el-button type="warning" :disabled="!selectedIds.length" @click="batchReview(-1)">批量拒绝</el-button>
      </div>
      <el-table :data="list" stripe v-loading="loading" @selection-change="handleSelection">
        <el-table-column type="selection" width="45" />
        <el-table-column prop="author" label="评论者" width="100" />
        <el-table-column prop="content" label="内容" show-overflow-tooltip min-width="200" />
        <el-table-column label="文章" width="160" show-overflow-tooltip>
          <template #default="{ row }">{{ row.article?.title || '-' }}</template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="row.status===1?'success':row.status===-1?'danger':'warning'" size="small">
              {{ row.status===1?'已通过':row.status===-1?'已拒绝':'待审核' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="ip" label="IP" width="120" />
        <el-table-column prop="createdAt" label="时间" width="160">
          <template #default="{ row }">{{ new Date(row.createdAt).toLocaleString() }}</template>
        </el-table-column>
        <el-table-column label="操作" width="180">
          <template #default="{ row }">
            <el-button size="small" type="success" v-if="row.status!==1" @click="review(row.id, 1)">通过</el-button>
            <el-button size="small" type="warning" v-if="row.status!==-1" @click="review(row.id, -1)">拒绝</el-button>
            <el-popconfirm title="删除此评论？" @confirm="handleDelete(row.id)"><template #reference><el-button size="small" type="danger">删除</el-button></template></el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
      <div style="display:flex;justify-content:flex-end;margin-top:16px;">
        <el-pagination background layout="total, prev, pager, next" :total="total" :page-size="query.pageSize" :current-page="query.page" @current-change="p=>{query.page=p;load()}" />
      </div>
    </div>
  </div>
</template>
<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import api from '../../api'

const list = ref([]); const total = ref(0); const loading = ref(false); const selectedIds = ref([])
const query = reactive({ page: 1, pageSize: 20, status: undefined })

async function load() {
  loading.value = true
  try {
    const res = await api.get('/comments', { params: query })
    list.value = res.data?.data || []; total.value = res.pagination?.total || 0
  } finally { loading.value = false }
}

function handleSelection(rows) { selectedIds.value = rows.map(r => r.id) }

async function review(id, status) {
  await api.put(`/comments/${id}/review`, { status })
  ElMessage.success(status === 1 ? '已通过' : '已拒绝'); load()
}

async function batchReview(status) {
  await api.put('/comments/batch-review', { ids: selectedIds.value, status })
  ElMessage.success('批量操作成功'); load()
}

async function handleDelete(id) {
  await api.delete(`/comments/${id}`); ElMessage.success('已删除'); load()
}

onMounted(load)
</script>
