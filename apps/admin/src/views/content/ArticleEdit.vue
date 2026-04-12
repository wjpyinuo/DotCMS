<template>
  <div>
    <h2 class="text-2xl font-bold mb-6">{{ isEdit ? t('article.edit') : t('article.create') }}</h2>
    <a-form :model="form" layout="vertical" @finish="handleSubmit">
      <a-row :gutter="24">
        <a-col :span="18">
          <a-form-item :label="t('common.title')" name="title" :rules="[{ required: true }]">
            <a-input v-model:value="form.title" :placeholder="t('article.articleTitle')" size="large" />
          </a-form-item>
          <a-form-item label="Slug" name="slug">
            <a-input v-model:value="form.slug" placeholder="" />
          </a-form-item>
          <a-form-item
            :label="t('article.content')"
            name="content"
            :rules="[{ required: true, message: t('article.contentRequired') }]"
          >
            <TiptapEditor v-model="form.content" />
          </a-form-item>
          <a-form-item :label="t('article.excerpt')" name="excerpt">
            <a-textarea v-model:value="form.excerpt" :rows="3" :placeholder="t('article.excerptPlaceholder')" />
          </a-form-item>
        </a-col>
        <a-col :span="6">
          <a-card :title="t('article.publishSettings')" size="small">
            <a-form-item :label="t('common.status')">
              <a-radio-group v-model:value="form.status" button-style="solid">
                <a-radio-button :value="0">{{ t('article.draft') }}</a-radio-button>
                <a-radio-button :value="1">{{ t('article.publish') }}</a-radio-button>
              </a-radio-group>
            </a-form-item>
            <a-form-item :label="t('article.category')">
              <a-select v-model:value="form.categoryId" :placeholder="t('article.selectCategory')" allow-clear>
                <a-select-option v-for="cat in categories" :key="cat.id" :value="cat.id">
                  {{ cat.name }}
                </a-select-option>
              </a-select>
            </a-form-item>
            <a-form-item :label="t('article.cover')">
              <a-input v-model:value="form.cover" :placeholder="t('article.coverPlaceholder')" />
            </a-form-item>
            <a-form-item>
              <a-checkbox v-model:checked="form.isTop">{{ t('article.sticky') }}</a-checkbox>
              <a-checkbox v-model:checked="form.isRecommend">{{ t('article.recommend') }}</a-checkbox>
            </a-form-item>
          </a-card>
          <a-card :title="t('article.seoSettings')" size="small" class="mt-4">
            <a-form-item :label="t('article.seoTitle')">
              <a-input v-model:value="form.seoTitle" />
            </a-form-item>
            <a-form-item :label="t('article.seoKeywords')">
              <a-input v-model:value="form.seoKeywords" />
            </a-form-item>
            <a-form-item :label="t('article.seoDesc')">
              <a-textarea v-model:value="form.seoDesc" :rows="3" />
            </a-form-item>
          </a-card>
          <a-button type="primary" html-type="submit" size="large" block class="mt-4" :loading="submitting">
            {{ isEdit ? t('article.update') : t('article.create') }}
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
import { useI18n } from 'vue-i18n'
import api from '@/api'
import TiptapEditor from '@/components/TiptapEditor.vue'

const { t } = useI18n()

const route = useRoute()
const router = useRouter()
const isEdit = computed(() => !!route.params.id)
const submitting = ref(false)
const categories = ref([])

const form = reactive({
  title: '',
  slug: '',
  content: '',
  excerpt: '',
  cover: '',
  categoryId: undefined as string | undefined,
  status: 0 as number,
  isTop: false,
  isRecommend: false,
  seoTitle: '',
  seoKeywords: '',
  seoDesc: '',
})

onMounted(async () => {
  const catRes = await api.get('/categories', { params: { type: 'article' } })
  categories.value = catRes.data || []

  if (isEdit.value) {
    const res = await api.get(`/articles/${route.params.id}`)
    Object.assign(form, res)
  }
})

async function handleSubmit() {
  submitting.value = true
  try {
    if (isEdit.value) {
      await api.put(`/articles/${route.params.id}`, form)
      message.success(t('article.updateSuccess'))
    } else {
      await api.post('/articles', form)
      message.success(t('article.createSuccess'))
    }
    router.push('/articles')
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : (err as { response?: { data?: { message?: string } } })?.response?.data?.message
    message.error(msg || t('common.failed'))
  } finally {
    submitting.value = false
  }
}
</script>
