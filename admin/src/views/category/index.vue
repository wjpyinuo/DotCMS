<template>
  <div>
    <div class="page-header"><h2>分类管理</h2><el-button type="primary" @click="showDialog()">新建分类</el-button></div>
    <div class="card">
      <el-table :data="list" stripe v-loading="loading" row-key="id" default-expand-all>
        <el-table-column prop="name" label="名称" />
        <el-table-column prop="slug" label="别名" width="160" />
        <el-table-column prop="type" label="类型" width="100">
          <template #default="{ row }"><el-tag size="small">{{ row.type==='product'?'产品':'文章' }}</el-tag></template>
        </el-table-column>
        <el-table-column prop="sortOrder" label="排序" width="80" />
        <el-table-column label="操作" width="150">
          <template #default="{ row }">
            <el-button size="small" @click="showDialog(row)">编辑</el-button>
            <el-popconfirm title="确定删除？" @confirm="handleDelete(row.id)"><template #reference><el-button size="small" type="danger">删除</el-button></template></el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
    </div>
    <el-dialog v-model="visible" :title="editId?'编辑分类':'新建分类'" width="500px">
      <el-form :model="form" label-width="80px">
        <el-form-item label="名称"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="别名"><el-input v-model="form.slug" /></el-form-item>
        <el-form-item label="类型"><el-select v-model="form.type" style="width:100%"><el-option label="文章" value="article" /><el-option label="产品" value="product" /></el-select></el-form-item>
        <el-form-item label="父分类"><el-select v-model="form.parentId" clearable placeholder="无" style="width:100%"><el-option v-for="c in list" :key="c.id" :label="c.name" :value="c.id" /></el-select></el-form-item>
        <el-form-item label="排序"><el-input-number v-model="form.sortOrder" :min="0" /></el-form-item>
        <el-form-item label="描述"><el-input v-model="form.description" type="textarea" :rows="2" /></el-form-item>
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
const form = reactive({ name:'', slug:'', type:'article', parentId:'', sortOrder:0, description:'' })

async function load() { loading.value=true; try { const res=await api.get('/categories'); list.value=res.data||[] } finally { loading.value=false } }
function showDialog(row) { if(row){editId.value=row.id;Object.assign(form,{name:row.name,slug:row.slug,type:row.type,parentId:row.parentId,sortOrder:row.sortOrder,description:row.description})}else{editId.value='';Object.assign(form,{name:'',slug:'',type:'article',parentId:'',sortOrder:0,description:''})} visible.value=true }
async function handleSave() { if(!form.name)return ElMessage.warning('请输入名称'); if(!form.slug)form.slug=form.name.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g,'-'); if(editId.value)await api.put(`/categories/${editId.value}`,form); else await api.post('/categories',form); ElMessage.success('保存成功');visible.value=false;load() }
async function handleDelete(id) { await api.delete(`/categories/${id}`);ElMessage.success('删除成功');load() }
onMounted(load)
</script>
