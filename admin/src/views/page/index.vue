<template>
  <div>
    <div class="page-header"><h2>页面管理</h2><el-button type="primary" @click="showDialog()">新建页面</el-button></div>
    <div class="card">
      <el-table :data="list" stripe v-loading="loading">
        <el-table-column prop="title" label="标题" show-overflow-tooltip />
        <el-table-column prop="slug" label="别名" width="160" />
        <el-table-column prop="status" label="状态" width="90">
          <template #default="{ row }"><el-tag :type="row.status===1?'success':'info'" size="small">{{ row.status===1?'已发布':'草稿' }}</el-tag></template>
        </el-table-column>
        <el-table-column prop="createdAt" label="创建时间" width="160">
          <template #default="{ row }">{{ new Date(row.createdAt).toLocaleString() }}</template>
        </el-table-column>
        <el-table-column label="操作" width="150">
          <template #default="{ row }">
            <el-button size="small" @click="showDialog(row)">编辑</el-button>
            <el-popconfirm title="确定删除？" @confirm="handleDelete(row.id)"><template #reference><el-button size="small" type="danger">删除</el-button></template></el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
    </div>
    <el-dialog v-model="visible" :title="editId?'编辑页面':'新建页面'" width="600px">
      <el-form :model="form" label-width="80px">
        <el-form-item label="标题"><el-input v-model="form.title" /></el-form-item>
        <el-form-item label="别名"><el-input v-model="form.slug" /></el-form-item>
        <el-form-item label="内容"><el-input v-model="form.content" type="textarea" :rows="8" /></el-form-item>
        <el-form-item label="状态"><el-switch v-model="form.status" :active-value="1" :inactive-value="0" active-text="发布" inactive-text="草稿" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="visible=false">取消</el-button><el-button type="primary" @click="handleSave">保存</el-button></template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import api from '../../api'

const list = ref([]); const loading = ref(false); const visible = ref(false); const editId = ref('')
const form = reactive({ title:'', slug:'', content:'', status:0 })

async function load() {
  loading.value = true
  try { const res = await api.get('/pages'); list.value = res.data?.data || res.data || [] }
  finally { loading.value = false }
}

function showDialog(row) {
  if (row) { editId.value = row.id; Object.assign(form, { title:row.title, slug:row.slug, content:row.content, status:row.status }) }
  else { editId.value = ''; Object.assign(form, { title:'', slug:'', content:'', status:0 }) }
  visible.value = true
}

async function handleSave() {
  if (!form.title) return ElMessage.warning('请输入标题')
  if (!form.slug) form.slug = form.title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
  if (editId.value) await api.put(`/pages/${editId.value}`, form)
  else await api.post('/pages', form)
  ElMessage.success('保存成功'); visible.value = false; load()
}

async function handleDelete(id) { await api.delete(`/pages/${id}`); ElMessage.success('删除成功'); load() }
onMounted(load)
</script>
