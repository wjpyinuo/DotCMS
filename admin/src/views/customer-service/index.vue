<template>
  <div>
    <!-- 统计卡片 -->
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-value">{{ stats.total || 0 }}</div>
        <div class="stat-label">总会话数</div>
      </div>
      <div class="stat-card active">
        <div class="stat-value">{{ stats.active || 0 }}</div>
        <div class="stat-label">进行中</div>
      </div>
      <div class="stat-card waiting">
        <div class="stat-value">{{ stats.waiting || 0 }}</div>
        <div class="stat-label">等待接入</div>
      </div>
      <div class="stat-card ai">
        <div class="stat-value">{{ stats.aiHandled || 0 }}</div>
        <div class="stat-label">AI 处理中</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">{{ stats.todayCount || 0 }}</div>
        <div class="stat-label">今日会话</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">{{ (stats.avgRating || 0).toFixed(1) }} ⭐</div>
        <div class="stat-label">平均评分</div>
      </div>
    </div>

    <!-- 筛选栏 -->
    <div class="card" style="margin-top:16px;">
      <div style="display:flex;gap:12px;margin-bottom:16px;align-items:center;">
        <el-select v-model="query.status" placeholder="状态筛选" clearable style="width:140px" @change="loadSessions">
          <el-option label="等待中" :value="0" />
          <el-option label="AI处理中" :value="1" />
          <el-option label="人工服务中" :value="2" />
          <el-option label="已结束" :value="3" />
        </el-select>
        <el-input v-model="query.keyword" placeholder="搜索访客名称/IP" clearable style="width:200px" @clear="loadSessions" @keyup.enter="loadSessions" />
        <el-button @click="loadSessions">搜索</el-button>
        <el-button @click="loadStats" style="margin-left:auto;">刷新统计</el-button>
      </div>

      <!-- 会话列表 -->
      <el-table :data="sessions" stripe v-loading="loading" @row-click="openChat" highlight-current-row>
        <el-table-column prop="visitorName" label="访客" width="120">
          <template #default="{ row }">{{ row.visitorName || '匿名访客' }}</template>
        </el-table-column>
        <el-table-column prop="visitorIp" label="IP" width="130" />
        <el-table-column prop="channel" label="渠道" width="80">
          <template #default="{ row }">
            <el-tag size="small" type="info">{{ row.channel === 'web' ? '网页' : row.channel }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)" size="small">{{ statusText(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="AI" width="60">
          <template #default="{ row }">
            <el-tag v-if="row.aiEnabled" size="small" type="success">✓</el-tag>
            <el-tag v-else size="small" type="info">✗</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="评分" width="80">
          <template #default="{ row }">{{ row.rating ? '⭐'.repeat(row.rating) : '-' }}</template>
        </el-table-column>
        <el-table-column prop="createdAt" label="发起时间" width="160">
          <template #default="{ row }">{{ new Date(row.createdAt).toLocaleString() }}</template>
        </el-table-column>
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button size="small" @click.stop="openChat(row)">对话</el-button>
            <el-popconfirm v-if="row.status !== 3" title="结束会话？" @confirm="closeSession(row)">
              <template #reference><el-button size="small" type="danger" @click.stop>结束</el-button></template>
            </el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
      <div style="display:flex;justify-content:flex-end;margin-top:16px;">
        <el-pagination background layout="total, prev, pager, next" :total="total" :page-size="query.pageSize" :current-page="query.page" @current-change="p=>{query.page=p;loadSessions()}" />
      </div>
    </div>

    <!-- 对话窗口 -->
    <el-drawer v-model="chatVisible" :title="`对话 - ${currentSession?.visitorName || '访客'}`" size="500px" direction="rtl">
      <div class="chat-container" ref="chatContainer">
        <div v-for="msg in messages" :key="msg.id" :class="['chat-msg', msg.sender]">
          <div class="msg-bubble">
            <div class="msg-sender">{{ senderLabel(msg.sender) }}</div>
            <div class="msg-content">{{ msg.content }}</div>
            <div class="msg-time">{{ new Date(msg.createdAt).toLocaleTimeString() }}</div>
          </div>
        </div>
      </div>
      <div class="chat-input" v-if="currentSession?.status !== 3">
        <el-input v-model="replyContent" type="textarea" :rows="2" placeholder="输入回复内容..." @keyup.enter.ctrl="sendReply" />
        <div style="display:flex;gap:8px;margin-top:8px;">
          <el-button type="primary" @click="sendReply" :loading="sending">发送 (Ctrl+Enter)</el-button>
          <el-button @click="toggleAi">{{ currentSession?.aiEnabled ? '关闭AI' : '开启AI' }}</el-button>
          <el-select v-model="aiProvider" style="width:120px" @change="changeProvider" size="small">
            <el-option label="小米MiMo" value="mimo" />
            <el-option label="通义千问" value="tongyi" />
            <el-option label="DeepSeek" value="deepseek" />
          </el-select>
        </div>
      </div>
      <div v-else style="text-align:center;padding:20px;color:#999;">会话已结束</div>
    </el-drawer>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, nextTick } from 'vue'
import { ElMessage } from 'element-plus'

const loading = ref(false)
const sending = ref(false)
const sessions = ref([])
const total = ref(0)
const stats = ref({})
const query = reactive({ page: 1, pageSize: 20, status: undefined, keyword: '' })

const chatVisible = ref(false)
const currentSession = ref(null)
const messages = ref([])
const replyContent = ref('')
const aiProvider = ref('mimo')
const chatContainer = ref(null)

async function api(path, opts = {}) {
  const token = localStorage.getItem('admin_token')
  const res = await fetch(`/api${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...opts.headers },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  })
  return res.json()
}

async function loadSessions() {
  loading.value = true
  const params = new URLSearchParams()
  params.set('page', query.page)
  params.set('pageSize', query.pageSize)
  if (query.status !== undefined && query.status !== '') params.set('status', query.status)
  if (query.keyword) params.set('keyword', query.keyword)
  const res = await api(`/customer-service/sessions?${params}`)
  sessions.value = res.data?.list || []
  total.value = res.data?.pagination?.total || 0
  loading.value = false
}

async function loadStats() {
  const res = await api('/customer-service/stats')
  stats.value = res.data || {}
}

async function openChat(row) {
  currentSession.value = row
  chatVisible.value = true
  aiProvider.value = row.aiProvider || 'mimo'
  await loadMessages()
}

async function loadMessages() {
  if (!currentSession.value) return
  const res = await api(`/customer-service/session/${currentSession.value.id}/messages?pageSize=100`)
  messages.value = res.data?.list || []
  await nextTick()
  if (chatContainer.value) chatContainer.value.scrollTop = chatContainer.value.scrollHeight
}

async function sendReply() {
  if (!replyContent.value.trim() || !currentSession.value) return
  sending.value = true
  await api(`/customer-service/sessions/${currentSession.value.id}/agent-reply`, {
    method: 'POST',
    body: { content: replyContent.value },
  })
  replyContent.value = ''
  await loadMessages()
  sending.value = false
}

async function closeSession(row) {
  await api(`/customer-service/sessions/${row.id}/close`, { method: 'POST' })
  ElMessage.success('会话已结束')
  loadSessions()
  loadStats()
}

async function toggleAi() {
  if (!currentSession.value) return
  await api(`/customer-service/sessions/${currentSession.value.id}/ai-config`, {
    method: 'PUT',
    body: { enabled: !currentSession.value.aiEnabled },
  })
  currentSession.value.aiEnabled = !currentSession.value.aiEnabled
}

async function changeProvider() {
  if (!currentSession.value) return
  await api(`/customer-service/sessions/${currentSession.value.id}/ai-config`, {
    method: 'PUT',
    body: { provider: aiProvider.value },
  })
  ElMessage.success('已切换 AI 服务商')
}

function statusText(s) { return ['等待中', 'AI处理中', '人工服务中', '已结束'][s] || '未知' }
function statusType(s) { return ['warning', 'primary', 'success', 'info'][s] || 'info' }
function senderLabel(s) { return { visitor: '访客', ai: 'AI客服', agent: '人工客服', system: '系统' }[s] || s }

onMounted(() => { loadSessions(); loadStats() })
</script>

<style scoped>
.stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; }
.stat-card { background: #fff; border-radius: 12px; padding: 20px; text-align: center; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
.stat-card.active { border-left: 4px solid #67c23a; }
.stat-card.waiting { border-left: 4px solid #e6a23c; }
.stat-card.ai { border-left: 4px solid #409eff; }
.stat-value { font-size: 1.8rem; font-weight: 700; color: #1a1a2e; }
.stat-label { font-size: .85rem; color: #999; margin-top: 4px; }
.chat-container { height: 400px; overflow-y: auto; padding: 12px; background: #f5f7fa; border-radius: 8px; }
.chat-msg { margin-bottom: 12px; display: flex; }
.chat-msg.visitor { justify-content: flex-start; }
.chat-msg.ai, .chat-msg.agent { justify-content: flex-end; }
.chat-msg.system { justify-content: center; }
.msg-bubble { max-width: 80%; padding: 10px 14px; border-radius: 12px; font-size: .9rem; }
.chat-msg.visitor .msg-bubble { background: #fff; border: 1px solid #e4e7ed; }
.chat-msg.ai .msg-bubble { background: #e8f4fd; border: 1px solid #b3d8f7; }
.chat-msg.agent .msg-bubble { background: #ecf5ff; border: 1px solid #b3d8ff; }
.chat-msg.system .msg-bubble { background: #f4f4f5; color: #909399; font-size: .8rem; }
.msg-sender { font-size: .75rem; color: #909399; margin-bottom: 2px; }
.msg-time { font-size: .7rem; color: #c0c4cc; margin-top: 4px; text-align: right; }
.chat-input { margin-top: 16px; }
</style>
