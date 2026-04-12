<template>
  <div>
    <h2 class="text-2xl font-bold mb-6">{{ t('cs.title') }}</h2>

    <a-row :gutter="16">
      <!-- 会话列表 -->
      <a-col :span="8">
        <a-card size="small" :title="t('cs.sessions')">
          <template #extra>
            <a-badge :count="activeSessions.length" :color="'green'" />
          </template>
          <a-list
            :data-source="sessions"
            :loading="loading"
            size="small"
            :pagination="{ pageSize: DEFAULT_PAGE_SIZE }"
          >
            <template #renderItem="{ item }">
              <a-list-item
                :class="{ 'bg-blue-50': selectedSession?.id === item.id }"
                style="cursor: pointer; padding: 8px 12px"
                @click="selectSession(item)"
              >
                <a-list-item-meta>
                  <template #avatar>
                    <a-badge :color="item.status === 1 ? 'green' : 'gray'" dot>
                      <a-avatar :size="36">{{ item.visitorName?.charAt(0) || 'V' }}</a-avatar>
                    </a-badge>
                  </template>
                  <template #title>
                    <div class="flex justify-between items-center">
                      <span>{{ item.visitorName || item.visitorId }}</span>
                      <span class="text-xs text-gray-400">{{ formatTime(item.createdAt) }}</span>
                    </div>
                  </template>
                  <template #description>
                    <a-typography-text :ellipsis="true" class="text-xs">
                      {{ getLastMessage(item) }}
                    </a-typography-text>
                  </template>
                </a-list-item-meta>
              </a-list-item>
            </template>
          </a-list>
        </a-card>
      </a-col>

      <!-- 聊天窗口 -->
      <a-col :span="16">
        <a-card size="small" :title="selectedSession ? (selectedSession.visitorName || selectedSession.visitorId) : t('cs.selectSession')">
          <template #extra v-if="selectedSession">
            <a-space>
              <a-tag :color="selectedSession.status === 1 ? 'green' : 'gray'">
                {{ selectedSession.status === 1 ? t('cs.active') : t('cs.closed') }}
              </a-tag>
              <a-button v-if="selectedSession.status === 1" size="small" @click="closeSession">
                {{ t('cs.close') }}
              </a-button>
            </a-space>
          </template>

          <template v-if="selectedSession">
            <!-- 消息列表 -->
            <div ref="messagesContainer" style="height: 400px; overflow-y: auto" class="mb-4">
              <div v-for="msg in messages" :key="msg.id" class="mb-3">
                <div :class="msg.sender === 'agent' ? 'text-right' : 'text-left'">
                  <div
                    :class="[
                      'inline-block px-3 py-2 rounded-lg max-w-[70%]',
                      msg.sender === 'agent' ? 'bg-blue-500 text-white' : 'bg-gray-100',
                    ]"
                  >
                    {{ msg.content }}
                  </div>
                  <div class="text-xs text-gray-400 mt-1">{{ formatTime(msg.createdAt) }}</div>
                </div>
              </div>
            </div>

            <!-- 回复输入 -->
            <div class="flex gap-2" v-if="selectedSession.status === 1">
              <a-textarea
                v-model:value="replyContent"
                :placeholder="t('cs.typeMessage')"
                :autoSize="{ minRows: 1, maxRows: 3 }"
                @pressEnter.ctrl="sendReply"
              />
              <a-button type="primary" @click="sendReply" :disabled="!replyContent.trim()">
                {{ t('cs.send') }}
              </a-button>
            </div>
          </template>

          <a-empty v-else :description="t('cs.selectSessionHint')" />
        </a-card>
      </a-col>
    </a-row>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import { message } from 'ant-design-vue'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import { useI18n } from 'vue-i18n'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import api from '@/api'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import type { TablePagination, TableSorter, TableChangeParams, BaseRecord, ApiResponse } from '../../types/antd'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'

const { t } = useI18n()
const loading = ref(false)
const sessions = ref<any[]>([])
const selectedSession = ref<any>(null)
const messages = ref<any[]>([])
const replyContent = ref('')
const messagesContainer = ref<HTMLElement>()

let refreshTimer: ReturnType<typeof setInterval> | null = null

const activeSessions = computed(() => sessions.value.filter(s => s.status === 1))

function formatTime(dateStr: string) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  return d.toLocaleString()
}

function getLastMessage(session: BaseRecord) {
  const msgs = session.messages || []
  if (msgs.length === 0) return t('cs.noMessages')
  return msgs[msgs.length - 1]?.content || ''
}

onMounted(async () => {
  await loadSessions()
  refreshTimer = setInterval(loadSessions, 10000)
})

onUnmounted(() => {
  if (refreshTimer) clearInterval(refreshTimer)
})

async function loadSessions() {
  loading.value = true
  try {
    const res = await api.get('/customer-service/sessions', { params: { pageSize: 50 } })
    sessions.value = res.items || []
  } catch { /* empty */ }
  finally { loading.value = false }
}

async function selectSession(session: BaseRecord) {
  selectedSession.value = session
  messages.value = session.messages || []
  await nextTick()
  scrollToBottom()
}

async function sendReply() {
  if (!replyContent.value.trim() || !selectedSession.value) return

  try {
    const res = await api.post(`/customer-service/sessions/${selectedSession.value.id}/messages`, {
      content: replyContent.value.trim(),
      sender: 'agent',
    })
    messages.value.push(res)
    replyContent.value = ''
    await nextTick()
    scrollToBottom()
  } catch { message.error(t('cs.sendFailed')) }
}

async function closeSession() {
  if (!selectedSession.value) return
  try {
    await api.put(`/customer-service/sessions/${selectedSession.value.id}/close`)
    selectedSession.value.status = 0
    message.success(t('cs.sessionClosed'))
    await loadSessions()
  } catch { message.error(t('cs.closeFailed')) }
}

function scrollToBottom() {
  if (messagesContainer.value) {
    messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight
  }
}
</script>
