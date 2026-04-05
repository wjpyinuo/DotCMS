<template>
  <div>
    <div class="page-header"><h2>操作日志</h2><el-button @click="load">刷新</el-button></div>
    <div class="card">
      <div style="display:flex;gap:12px;margin-bottom:16px;">
        <el-input v-model="query.module" placeholder="模块" clearable style="width:140px" @clear="load" @keyup.enter="load" />
        <el-input v-model="query.action" placeholder="操作" clearable style="width:140px" @clear="load" @keyup.enter="load" />
        <el-button @click="load">搜索</el-button>
      </div>
      <el-table :data="list" stripe v-loading="loading">
        <el-table-column prop="user.nickname" label="用户" width="100" />
        <el-table-column prop="module" label="模块" width="100">
          <template #default="{ row }"><el-tag size="small">{{ row.module }}</el-tag></template>
        </el-table-column>
        <el-table-column prop="action" label="操作" width="100" />
        <el-table-column prop="detail" label="详情" show-overflow-tooltip />
        <el-table-column prop="ip" label="IP" width="130" />
        <el-table-column prop="createdAt" label="时间" width="160">
          <template #default="{ row }">{{ new Date(row.createdAt).toLocaleString() }}</template>
        </el-table-column>
      </el-table>
      <div v-if="!list.length" style="text-align:center;padding:40px;color:#999;">暂无日志</div>
    </div>
  </div>
</template>
<script setup>
import { ref, reactive, onMounted } from 'vue'
import api from '../../api'

const list = ref([]); const loading = ref(false)
const query = reactive({ module: '', action: '' })

async function load() {
  loading.value = true
  try {
    const res = await api.get('/logs', { params: query })
    list.value = res.data?.data || res.data || []
  } finally { loading.value = false }
}

onMounted(load)
</script>
