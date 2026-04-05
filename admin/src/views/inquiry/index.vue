<template>
  <div>
    <div class="page-header"><h2>询价管理</h2></div>
    <div class="card">
      <div style="display:flex;gap:12px;margin-bottom:16px;">
        <el-select v-model="query.status" placeholder="状态" clearable style="width:140px" @change="load">
          <el-option label="未处理" :value="0" /><el-option label="已回复" :value="1" /><el-option label="已完成" :value="2" />
        </el-select>
        <el-input v-model="query.keyword" placeholder="搜索联系人/内容" clearable style="width:200px" @clear="load" @keyup.enter="load" />
        <el-button @click="load">搜索</el-button>
      </div>
      <el-table :data="list" stripe v-loading="loading">
        <el-table-column prop="name" label="联系人" width="100" />
        <el-table-column prop="phone" label="电话" width="130" />
        <el-table-column prop="email" label="邮箱" width="160" />
        <el-table-column prop="company" label="公司" width="120" show-overflow-tooltip />
        <el-table-column prop="content" label="询价内容" show-overflow-tooltip min-width="180" />
        <el-table-column label="关联产品" width="140" show-overflow-tooltip>
          <template #default="{ row }">{{ row.articleTitle || '-' }}</template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="row.status===0?'warning':row.status===1?'primary':'success'" size="small">
              {{ row.status===0?'未处理':row.status===1?'已回复':'已完成' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="createdAt" label="时间" width="160">
          <template #default="{ row }">{{ new Date(row.createdAt).toLocaleString() }}</template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
          <template #default="{ row }">
            <el-button size="small" @click="showDetail(row)">详情</el-button>
            <el-popconfirm title="删除？" @confirm="handleDelete(row.id)"><template #reference><el-button size="small" type="danger">删除</el-button></template></el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
      <div style="display:flex;justify-content:flex-end;margin-top:16px;">
        <el-pagination background layout="total, prev, pager, next" :total="total" :page-size="query.pageSize" :current-page="query.page" @current-change="p=>{query.page=p;load()}" />
      </div>
    </div>
    <el-dialog v-model="visible" title="询价详情" width="600px">
      <div v-if="current" style="font-size:.95rem;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:20px;">
          <p><strong>联系人：</strong>{{ current.name }}</p>
          <p><strong>电话：</strong>{{ current.phone || '-' }}</p>
          <p><strong>邮箱：</strong>{{ current.email || '-' }}</p>
          <p><strong>公司：</strong>{{ current.company || '-' }}</p>
        </div>
        <p><strong>关联产品：</strong>{{ current.articleTitle || '-' }}</p>
        <p><strong>询价内容：</strong></p>
        <div style="background:#f9fafb;padding:12px;border-radius:8px;margin:8px 0;">{{ current.content }}</div>
        <div v-if="current.reply" style="margin-top:16px;">
          <p><strong>回复内容：</strong></p>
          <div style="background:#f0f5ff;padding:12px;border-radius:8px;border-left:3px solid #2563eb;margin:8px 0;">{{ current.reply }}</div>
        </div>
        <div v-if="current.status===0" style="margin-top:20px;">
          <el-input v-model="replyText" type="textarea" :rows="3" placeholder="输入回复内容..." />
        </div>
      </div>
      <template #footer>
        <el-button @click="visible=false">关闭</el-button>
        <el-button v-if="current?.status===0" type="primary" @click="handleReply">回复</el-button>
      </template>
    </el-dialog>
  </div>
</template>
<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import api from '../../api'

const list = ref([]); const total = ref(0); const loading = ref(false)
const visible = ref(false); const current = ref(null); const replyText = ref('')
const query = reactive({ page: 1, pageSize: 20, status: undefined, keyword: '' })

async function load() {
  loading.value = true
  try { const res = await api.get('/inquiries', { params: query }); list.value = res.data?.data || []; total.value = res.pagination?.total || 0 }
  finally { loading.value = false }
}

function showDetail(row) { current.value = { ...row }; replyText.value = ''; visible.value = true }

async function handleReply() {
  if (!replyText.value) return ElMessage.warning('请输入回复内容')
  await api.put(`/inquiries/${current.value.id}/reply`, { reply: replyText.value, status: 1 })
  ElMessage.success('回复成功'); visible.value = false; load()
}

async function handleDelete(id) { await api.delete(`/inquiries/${id}`); ElMessage.success('已删除'); load() }
onMounted(load)
</script>
