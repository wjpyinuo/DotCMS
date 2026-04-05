<template>
  <div>
    <div class="page-header">
      <h2>{{ isEdit ? '编辑文章' : '写文章' }}</h2>
      <div style="display:flex;gap:8px;">
        <el-button @click="$router.push('/articles')">返回</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave(0)">保存草稿</el-button>
        <el-button type="success" :loading="saving" @click="handleSave(1)">发布</el-button>
      </div>
    </div>
    <el-row :gutter="20">
      <el-col :span="18">
        <div class="card">
          <el-form :model="form" label-position="top">
            <el-form-item label="标题"><el-input v-model="form.title" placeholder="请输入标题" size="large" /></el-form-item>
            <el-form-item label="别名 (Slug)"><el-input v-model="form.slug" placeholder="自动生成或自定义" /></el-form-item>
            <el-form-item label="摘要"><el-input v-model="form.excerpt" type="textarea" :rows="2" placeholder="文章摘要" /></el-form-item>
            <el-form-item label="内容">
              <el-input v-model="form.content" type="textarea" :rows="18" placeholder="文章内容（支持HTML）" />
            </el-form-item>
          </el-form>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="card">
          <h4 style="margin-bottom:12px;">发布设置</h4>
          <el-form :model="form" label-position="top" size="small">
            <el-form-item label="分类">
              <el-select v-model="form.categoryId" placeholder="选择分类" clearable filterable style="width:100%">
                <el-option v-for="c in categories" :key="c.id" :label="c.name" :value="c.id" />
              </el-select>
            </el-form-item>
            <el-form-item label="标签">
              <el-select v-model="form.tagIds" multiple filterable allow-create placeholder="选择或输入标签" style="width:100%">
                <el-option v-for="t in tags" :key="t.id" :label="t.name" :value="t.id" />
              </el-select>
            </el-form-item>
            <el-form-item label="封面图">
              <el-input v-model="form.cover" placeholder="封面图URL" />
            </el-form-item>
            <el-form-item label="排序"><el-input-number v-model="form.sortOrder" :min="0" style="width:100%" /></el-form-item>
            <el-form-item><el-checkbox v-model="form.isTop">置顶</el-checkbox><el-checkbox v-model="form.isRecommend">推荐</el-checkbox></el-form-item>
          </el-form>
        </div>
        <div class="card">
          <h4 style="margin-bottom:12px;">SEO 设置</h4>
          <el-form :model="form" label-position="top" size="small">
            <el-form-item label="SEO 标题"><el-input v-model="form.seoTitle" /></el-form-item>
            <el-form-item label="关键词"><el-input v-model="form.seoKeywords" /></el-form-item>
            <el-form-item label="描述"><el-input v-model="form.seoDesc" type="textarea" :rows="2" /></el-form-item>
          </el-form>
        </div>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import api from '../../api'

const route = useRoute()
const router = useRouter()
const isEdit = computed(() => !!route.params.id)
const saving = ref(false)
const categories = ref([])
const tags = ref([])

const form = reactive({
  title: '', slug: '', excerpt: '', content: '', cover: '',
  categoryId: '', tagIds: [], sortOrder: 0,
  isTop: false, isRecommend: false,
  seoTitle: '', seoKeywords: '', seoDesc: '',
})

onMounted(async () => {
  const [catRes, tagRes] = await Promise.all([
    api.get('/categories'),
    api.get('/tags'),
  ])
  categories.value = catRes.data || []
  tags.value = tagRes.data || []

  if (isEdit.value) {
    const res = await api.get(`/articles/${route.params.id}`)
    const a = res.data
    Object.assign(form, {
      title: a.title, slug: a.slug, excerpt: a.excerpt, content: a.content,
      cover: a.cover, categoryId: a.categoryId, sortOrder: a.sortOrder,
      isTop: a.isTop, isRecommend: a.isRecommend,
      seoTitle: a.seoTitle, seoKeywords: a.seoKeywords, seoDesc: a.seoDesc,
      tagIds: (a.tags || []).map(t => t.id),
    })
  }
})

async function handleSave(status) {
  if (!form.title) return ElMessage.warning('请输入标题')
  saving.value = true
  try {
    const data = { ...form, status }
    if (isEdit.value) {
      await api.put(`/articles/${route.params.id}`, data)
    } else {
      if (!form.slug) form.slug = form.title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-').replace(/(^-|-$)/g, '')
      await api.post('/articles', data)
    }
    ElMessage.success(status === 1 ? '已发布' : '已保存')
    router.push('/articles')
  } finally { saving.value = false }
}
</script>
