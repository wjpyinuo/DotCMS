<template>
  <div>
    <h2 class="text-2xl font-bold mb-6">{{ isEdit ? '编辑文章' : '新建文章' }}</h2>
    <a-form :model="form" layout="vertical" @finish="handleSubmit">
      <a-row :gutter="24">
        <a-col :span="18">
          <a-form-item label="标题" name="title" :rules="[{ required: true }]">
            <a-input v-model:value="form.title" placeholder="文章标题" size="large" />
          </a-form-item>
          <a-form-item label="Slug" name="slug">
            <a-input v-model:value="form.slug" placeholder="自动生成，可自定义" />
          </a-form-item>
          <a-form-item label="内容" name="content" :rules="[{ required: true }]">
            <div class="border rounded-lg min-h-[400px] p-4">
              <a-textarea v-model:value="form.content" :rows="15" placeholder="文章内容（支持 HTML）" />
            </div>
          </a-form-item>
          <a-form-item label="摘要" name="excerpt">
            <a-textarea v-model:value="form.excerpt" :rows="3" placeholder="文章摘要，用于列表展示" />
          </a-form-item>
        </a-col>
        <a-col :span="6">
          <a-card title="发布设置" size="small">
            <a-form-item label="状态">
              <a-radio-group v-model:value="form.status" button-style="solid">
                <a-radio-button :value="0">草稿</a-radio-button>
                <a-radio-button :value="1">发布</a-radio-button>
              </a-radio-group>
            </a-form-item>
            <a-form-item label="分类">
              <a-select v-model:value="form.categoryId" placeholder="选择分类" allow-clear>
                <a-select-option v-for="cat in categories" :key="cat.id" :value="cat.id">
                  {{ cat.name }}
                </a-select-option>
              </a-select>
            </a-form-item>
            <a-form-item label="封面图">
              <a-input v-model:value="form.cover" placeholder="图片 URL" />
            </a-form-item>
            <a-form-item>
              <a-checkbox v-model:checked="form.isTop">置顶</a-checkbox>
              <a-checkbox v-model:checked="form.isRecommend">推荐</a-checkbox>
            </a-form-item>
          </a-card>
          <a-card title="SEO 设置" size="small" class="mt-4">
            <a-form-item label="SEO 标题">
              <a-input v-model:value="form.seoTitle" />
            </a-form-item>
            <a-form-item label="关键词">
              <a-input v-model:value="form.seoKeywords" />
            </a-form-item>
            <a-form-item label="描述">
              <a-textarea v-model:value="form.seoDesc" :rows="3" />
            </a-form-item>
          </a-card>
          <a-button type="primary" html-type="submit" size="large" block class="mt-4" :loading="submitting">
            {{ isEdit ? '更新' : '创建' }}
          </a-button>
        </a-col>
      </a-row>
    </a-form>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import api from '@/api'

const route = useRoute()
const router = useRouter()
const isEdit = computed(() => !!route.params.id)
const submitting = ref(false)
const categories = ref([])

const form = reactive({
  title: '', slug: '', content: '', excerpt: '', cover: '',
  categoryId: undefined as string | undefined, status: 0 as number,
  isTop: false, isRecommend: false, seoTitle: '', seoKeywords: '', seoDesc: '',
})

onMounted(async () => {
  const catRes = await api.get('/categories', { params: { type: 'article' } })
  categories.value = catRes.data || []

  if (isEdit.value) {
    const res = await api.get(`/articles/${route.params.id}`)
    Object.assign(form, res.data)
  }
})

async function handleSubmit() {
  submitting.value = true
  try {
    if (isEdit.value) {
      await api.put(`/articles/${route.params.id}`, form)
      message.success('更新成功')
    } else {
      await api.post('/articles', form)
      message.success('创建成功')
    }
    router.push('/articles')
  } catch (err: any) {
    message.error(err.response?.data?.message || '操作失败')
  } finally {
    submitting.value = false
  }
}
</script>
