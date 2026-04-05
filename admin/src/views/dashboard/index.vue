<template>
  <div>
    <div class="stat-grid">
      <div class="stat-card"><div class="stat-icon" style="background:#e6f7ff;color:#1890ff">📄</div><div class="stat-info"><div class="number">{{ stats.articles || 0 }}</div><div class="label">文章</div></div></div>
      <div class="stat-card"><div class="stat-icon" style="background:#f6ffed;color:#52c41a">👥</div><div class="stat-info"><div class="number">{{ stats.users || 0 }}</div><div class="label">会员</div></div></div>
      <div class="stat-card"><div class="stat-icon" style="background:#fff7e6;color:#fa8c16">💬</div><div class="stat-info"><div class="number">{{ stats.comments || 0 }}</div><div class="label">评论</div></div></div>
      <div class="stat-card"><div class="stat-icon" style="background:#f9f0ff;color:#722ed1">📋</div><div class="stat-info"><div class="number">{{ stats.inquiries || 0 }}</div><div class="label">询价</div></div></div>
      <div class="stat-card"><div class="stat-icon" style="background:#fff1f0;color:#f5222d">🖼️</div><div class="stat-info"><div class="number">{{ stats.media || 0 }}</div><div class="label">媒体</div></div></div>
      <div class="stat-card"><div class="stat-icon" style="background:#e6fffb;color:#13c2c2">📝</div><div class="stat-info"><div class="number">{{ stats.pages || 0 }}</div><div class="label">页面</div></div></div>
    </div>
    <el-row :gutter="20">
      <el-col :span="16">
        <div class="card">
          <h3 style="margin-bottom:16px;">最近文章</h3>
          <el-table :data="recentArticles" stripe size="small">
            <el-table-column prop="title" label="标题" show-overflow-tooltip />
            <el-table-column prop="category.name" label="分类" width="120" />
            <el-table-column prop="status" label="状态" width="80">
              <template #default="{ row }">
                <el-tag :type="row.status === 1 ? 'success' : 'info'" size="small">{{ row.status === 1 ? '已发布' : '草稿' }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="createdAt" label="创建时间" width="160">
              <template #default="{ row }">{{ new Date(row.createdAt).toLocaleString() }}</template>
            </el-table-column>
          </el-table>
        </div>
      </el-col>
      <el-col :span="8">
        <div class="card">
          <h3 style="margin-bottom:16px;">系统信息</h3>
          <div v-for="(val, key) in sysInfo" :key="key" style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #f0f0f0;font-size:.9rem;">
            <span style="color:#999">{{ key }}</span>
            <span>{{ val }}</span>
          </div>
        </div>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import api from '../../api'

const stats = ref({})
const recentArticles = ref([])
const sysInfo = ref({})

onMounted(async () => {
  try {
    const [overview, articles, system] = await Promise.all([
      api.get('/dashboard/overview'),
      api.get('/articles', { params: { pageSize: 5 } }),
      api.get('/dashboard/system'),
    ])
    stats.value = overview.data
    recentArticles.value = articles.data?.data || []
    sysInfo.value = system.data || {}
  } catch {}
})
</script>
