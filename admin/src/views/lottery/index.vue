<template>
  <div>
    <div class="page-header">
      <h2>🎰 抽奖管理</h2>
      <el-button type="primary" @click="$router.push('/lottery/create')">创建活动</el-button>
    </div>

    <!-- 筛选 -->
    <div class="card">
      <div style="display:flex;gap:12px;margin-bottom:16px;">
        <el-select v-model="query.status" placeholder="状态筛选" clearable style="width:140px" @change="load">
          <el-option label="草稿" :value="0" />
          <el-option label="进行中" :value="1" />
          <el-option label="已暂停" :value="2" />
          <el-option label="已结束" :value="3" />
        </el-select>
        <el-input v-model="query.keyword" placeholder="搜索活动名称" clearable style="width:200px" @clear="load" @keyup.enter="load" />
        <el-button @click="load">搜索</el-button>
      </div>

      <!-- 活动列表 -->
      <el-table :data="list" stripe v-loading="loading">
        <el-table-column label="封面" width="80">
          <template #default="{ row }">
            <div class="cover-icon">{{ typeIcon(row.type) }}</div>
          </template>
        </el-table-column>
        <el-table-column prop="name" label="活动名称" min-width="160" />
        <el-table-column label="类型" width="100">
          <template #default="{ row }">{{ typeName(row.type) }}</template>
        </el-table-column>
        <el-table-column label="奖品数" width="80">
          <template #default="{ row }">{{ row._count?.prizes || 0 }}</template>
        </el-table-column>
        <el-table-column label="参与人次" width="100">
          <template #default="{ row }">{{ row._count?.records || 0 }}</template>
        </el-table-column>
        <el-table-column label="条件" width="140">
          <template #default="{ row }">
            <el-tag v-if="row.pointsCost > 0" size="small" type="warning">{{ row.pointsCost }}积分</el-tag>
            <el-tag v-if="row.userLevel > 0" size="small" type="info">Lv.{{ row.userLevel }}</el-tag>
            <el-tag v-if="row.dailyLimit > 0" size="small">{{ row.dailyLimit }}次/天</el-tag>
            <span v-if="!row.pointsCost && !row.userLevel && !row.dailyLimit">-</span>
          </template>
        </el-table-column>
        <el-table-column label="时间" width="180">
          <template #default="{ row }">
            <div v-if="row.startTime || row.endTime" style="font-size:.8rem;">
              {{ row.startTime ? new Date(row.startTime).toLocaleDateString() : '不限' }} ~ {{ row.endTime ? new Date(row.endTime).toLocaleDateString() : '不限' }}
            </div>
            <span v-else style="color:#999;">不限</span>
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="['info','success','warning','danger'][row.status]" size="small">
              {{ ['草稿','进行中','已暂停','已结束'][row.status] }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button size="small" @click="$router.push(`/lottery/${row.id}/edit`)">编辑</el-button>
            <el-button size="small" type="primary" @click="showStats(row)">统计</el-button>
            <el-popconfirm title="删除此活动？" @confirm="handleDelete(row.id)">
              <template #reference><el-button size="small" type="danger">删除</el-button></template>
            </el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
      <div style="display:flex;justify-content:flex-end;margin-top:16px;">
        <el-pagination background layout="total, prev, pager, next" :total="total" :page-size="query.pageSize" :current-page="query.page" @current-change="p=>{query.page=p;load()}" />
      </div>
    </div>

    <!-- 统计弹窗 -->
    <el-dialog v-model="statsVisible" title="📊 活动统计" width="700px">
      <div v-if="statsData" class="stats-detail">
        <div class="stats-grid">
          <div class="stat-item"><div class="stat-num">{{ statsData.totalDraws }}</div><div class="stat-name">总抽奖次数</div></div>
          <div class="stat-item"><div class="stat-num">{{ statsData.totalWins }}</div><div class="stat-name">中奖次数</div></div>
          <div class="stat-item"><div class="stat-num">{{ statsData.winRate }}%</div><div class="stat-name">中奖率</div></div>
        </div>
        <h4 style="margin:20px 0 12px;">奖品分布</h4>
        <el-table :data="statsData.prizeStats" stripe size="small">
          <el-table-column prop="prizeName" label="奖品" />
          <el-table-column label="状态">
            <template #default="{ row }">{{ ['待领取','已领取','已发放','已过期'][row.status] }}</template>
          </el-table-column>
          <el-table-column prop="_count.id" label="数量" width="80" />
        </el-table>
        <h4 style="margin:20px 0 12px;">每日数据</h4>
        <el-table :data="statsData.dailyStats" stripe size="small">
          <el-table-column prop="date" label="日期" />
          <el-table-column prop="users" label="参与人数" />
          <el-table-column prop="draws" label="抽奖次数" />
        </el-table>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'

const loading = ref(false)
const list = ref([])
const total = ref(0)
const query = reactive({ page: 1, pageSize: 20, status: undefined, keyword: '' })
const statsVisible = ref(false)
const statsData = ref(null)

async function api(path, opts = {}) {
  const token = localStorage.getItem('admin_token')
  const res = await fetch(`/api${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...opts.headers },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  })
  return res.json()
}

async function load() {
  loading.value = true
  const params = new URLSearchParams()
  params.set('page', query.page)
  params.set('pageSize', query.pageSize)
  if (query.status !== undefined && query.status !== '') params.set('status', query.status)
  if (query.keyword) params.set('keyword', query.keyword)
  const res = await api(`/lottery/admin/activities?${params}`)
  list.value = res.data?.list || []
  total.value = res.data?.pagination?.total || 0
  loading.value = false
}

async function handleDelete(id) {
  await api(`/lottery/admin/activities/${id}`, { method: 'DELETE' })
  ElMessage.success('删除成功')
  load()
}

async function showStats(row) {
  const res = await api(`/lottery/admin/activities/${row.id}/stats`)
  statsData.value = res.data
  statsVisible.value = true
}

function typeIcon(t) { return { wheel: '🎡', scratch: '🎫', grid: '🎯', slot: '🎰', redbag: '🧧' }[t] || '🎁' }
function typeName(t) { return { wheel: '转盘', scratch: '刮刮卡', grid: '九宫格', slot: '老虎机', redbag: '红包雨' }[t] || t }

onMounted(load)
</script>

<style scoped>
.page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.page-header h2 { margin: 0; }
.cover-icon { font-size: 1.8rem; text-align: center; }
.stats-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
.stat-item { text-align: center; padding: 16px; background: #f5f7fa; border-radius: 8px; }
.stat-num { font-size: 1.6rem; font-weight: 700; color: #409eff; }
.stat-name { font-size: .85rem; color: #909399; margin-top: 4px; }
</style>
