<template>
  <div class="max-w-4xl mx-auto px-4 py-12">
    <div v-if="article" class="bg-white rounded-xl shadow-sm overflow-hidden">
      <img v-if="article.cover" :src="article.cover" :alt="article.title" class="w-full h-64 object-cover" />
      <div class="p-8">
        <h1 class="text-3xl font-bold text-gray-900 mb-4">{{ article.title }}</h1>
        <div class="flex items-center gap-4 text-sm text-gray-500 mb-6">
          <span>{{ formatDate(article.publishedAt || article.createdAt) }}</span>
          <span v-if="article.category">{{ article.category.name }}</span>
          <span>{{ article.viewCount }} 次浏览</span>
        </div>
        <!-- SKU 信息 -->
        <div v-if="skus.length" class="mb-8 p-4 bg-gray-50 rounded-lg">
          <h3 class="font-semibold mb-3">产品规格</h3>
          <a-table :columns="skuColumns" :data-source="skus" :pagination="false" size="small" row-key="id">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'price'">
                <span class="text-red-500 font-semibold">¥{{ record.price.toFixed(2) }}</span>
              </template>
              <template v-if="column.key === 'stock'">
                <a-tag :color="record.stock > 0 ? 'green' : 'red'">
                  {{ record.stock > 0 ? `库存 ${record.stock}` : '缺货' }}
                </a-tag>
              </template>
            </template>
          </a-table>
        </div>
        <!-- 内容 -->
        <div class="prose max-w-none" :innerHTML="safeHtml(article.content)"></div>
        <!-- 询价按钮 -->
        <div class="mt-8 pt-6 border-t">
          <a-button type="primary" size="large" @click="showInquiry = true">
            <Icon name="heroicons:envelope" class="mr-2" /> 立即询价
          </a-button>
        </div>
      </div>
    </div>
    <div v-else class="text-center py-20 text-gray-500">产品不存在</div>

    <!-- 询价弹窗 -->
    <a-modal v-model:open="showInquiry" title="产品询价" @ok="submitInquiry">
      <a-form :model="inquiryForm" layout="vertical">
        <a-form-item label="姓名" required>
          <a-input v-model:value="inquiryForm.name" placeholder="请输入姓名" />
        </a-form-item>
        <a-form-item label="电话" required>
          <a-input v-model:value="inquiryForm.phone" placeholder="请输入电话" />
        </a-form-item>
        <a-form-item label="邮箱">
          <a-input v-model:value="inquiryForm.email" placeholder="请输入邮箱" />
        </a-form-item>
        <a-form-item label="询价内容">
          <a-textarea v-model:value="inquiryForm.content" :rows="4" placeholder="请描述您的需求" />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script>
import { useSafeHtml } from '~/composables/useSafeHtml' setup lang="ts">
definePageMeta({ name: 'products-detail' })

const route = useRoute()
const config = useRuntimeConfig()
const slug = computed(() => route.params.slug as string)

const { data } = await useFetch<unknown>(
  () => `${config.public.apiBase}/api/products/${slug.value}`,
  { onResponseError() {} },
)
const article = computed(() => data.value?.data)
const skus = computed(() => article.value?.skus || [])

const skuColumns = [
  { title: '规格', dataIndex: 'name', key: 'name' },
  { title: '价格', dataIndex: 'price', key: 'price', width: 120 },
  { title: '库存', dataIndex: 'stock', key: 'stock', width: 100 },
]

const showInquiry = ref(false)
const inquiryForm = reactive({ name: '', phone: '', email: '', content: '' })

async function submitInquiry() {
  if (!inquiryForm.name || !inquiryForm.phone) return
  await $fetch(`${config.public.apiBase}/api/inquiries`, {
    method: 'POST',
    body: { ...inquiryForm, articleId: article.value?.id },
  })
  showInquiry.value = false
}

function formatDate(d: string) {
  return d ? new Date(d).toLocaleDateString('zh-CN') : ''
}

useSeoMeta({
  title: () => article.value?.seoTitle || article.value?.title || '产品详情',
  description: () => article.value?.seoDesc || article.value?.excerpt || '',
})
</script>
