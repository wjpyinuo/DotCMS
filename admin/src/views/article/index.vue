<template>
  <div>
    <div class="page-header">
      <h2>文章管理</h2>
      <el-button type="primary" @click="$router.push('/articles/create')">写文章</el-button>
    </div>
    <div class="card">
      <div style="display:flex;gap:12px;margin-bottom:16px;">
        <el-input v-model="query.keyword" placeholder="搜索文章" clearable style="width:240px" @clear="load" @keyup.enter="load" />
        <el-select v-model="query.status" placeholder="状态" clearable style="width:120px" @change="load">
          <el-option label="草稿" :value="0" />
          <el-option label="已发布" :value="1" />
        </el-select>
        <el-button @click="load">搜索</el-button>
      </div>
      <el-table :data="list" stripe v-loading="loading">
        <el-table-column prop="title" label="标题" show-overflow-tooltip min-width="200">
          <template #default="{ row }">
            <router-link :to="`/articles/${row.id}/edit`" style="color:#409eff;text-decoration:none;">{{ row.title }}</router-link>
          </template>
        </el-table-column>
        <el-table-column prop="category.name" label="分类" width="120" />
        <el-table-column prop="author.nickname" label="作者" width="100" />
        <el-table-column prop="status" label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="row.status === 1 ? 'success' : 'info'" size="small">{{ row.status === 1 ? '已发布' : '草稿' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="viewCount" label="浏览" width="80" />
        <el-table-column prop="createdAt" label="创建时间" width="160">
          <template #default="{ row }">{{ new Date(row.createdAt).toLocaleString() }}</template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
          <template #default="{ row }">
            <el-button size="small" @click="$router.push(`/articles/${row.id}/edit`)">编辑</el-button>
            <el-popconfirm title="确定删除？" @confirm="handleDelete(row.id)">
              <template #reference><el-button size="small" type="danger">删除</el-button></template>
            </el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
      <div style="display:flex;justify-content:flex-end;margin-top:16px;">
        <el-pagination background layout="total, prev, pager, next" :total="total" :page-size="query.pageSize" :current-page="query.page" @current-change="handlePageChange" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import api from '../../api'

const list = ref([])
const total = ref(0)
const loading = ref(false)
const query = reactive({ page: 1, pageSize: 20, keyword: '', status: undefined })

async function load() {
  loading.value = true
  try {
    const res = await api.get('/articles', { params: query })
    list.value = res.data?.data || res.data || []
    total.value = res.pagination?.total || res.data?.total || 0
  } finally { loading.value = false }
}

async function handleDelete(id) {
  await api.delete(`/articles/${id}`)
  ElMessage.success('删除成功')
  load()
}

function handlePageChange(p) { query.page = p; load() }
onMounted(load)
</script>
