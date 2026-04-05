<template>
  <div>
    <div class="page-header"><h2>表单管理</h2><el-button type="primary" @click="showDialog()">创建表单</el-button></div>
    <div class="card">
      <el-table :data="list" stripe v-loading="loading">
        <el-table-column prop="name" label="名称" />
        <el-table-column prop="slug" label="标识" />
        <el-table-column prop="isActive" label="状态" width="80"><template #default="{ row }"><el-tag :type="row.isActive?'success':'info'" size="small">{{ row.isActive?'启用':'禁用' }}</el-tag></template></el-table-column>
        <el-table-column prop="createdAt" label="创建时间" width="160"><template #default="{ row }">{{ new Date(row.createdAt).toLocaleString() }}</template></el-table-column>
        <el-table-column label="操作" width="200">
          <template #default="{ row }">
            <el-button size="small" @click="viewSubmissions(row)">提交记录</el-button>
            <el-button size="small" @click="showDialog(row)">编辑</el-button>
            <el-popconfirm title="删除？" @confirm="handleDelete(row.id)"><template #reference><el-button size="small" type="danger">删除</el-button></template></el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
    </div>
    <el-dialog v-model="visible" :title="editId?'编辑表单':'创建表单'" width="600px">
      <el-form :model="form" label-width="80px">
        <el-form-item label="名称"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="标识"><el-input v-model="form.slug" /></el-form-item>
        <el-form-item label="描述"><el-input v-model="form.description" type="textarea" :rows="2" /></el-form-item>
        <el-form-item label="启用"><el-switch v-model="form.isActive" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="visible=false">取消</el-button><el-button type="primary" @click="handleSave">保存</el-button></template>
    </el-dialog>
    <el-dialog v-model="subVisible" title="提交记录" width="800px">
      <el-table :data="submissions" stripe size="small">
        <el-table-column prop="data" label="数据" show-overflow-tooltip><template #default="{ row }">{{ formatData(row.data) }}</template></el-table-column>
        <el-table-column prop="ip" label="IP" width="120" />
        <el-table-column prop="createdAt" label="提交时间" width="160"><template #default="{ row }">{{ new Date(row.createdAt).toLocaleString() }}</template></el-table-column>
      </el-table>
      <div v-if="!submissions.length" style="text-align:center;padding:20px;color:#999;">暂无提交</div>
    </el-dialog>
  </div>
</template>
<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import api from '../../api'
const list=ref([]);const loading=ref(false);const visible=ref(false);const editId=ref('');const subVisible=ref(false);const submissions=ref([])
const form=reactive({name:'',slug:'',description:'',isActive:true})
async function load(){loading.value=true;try{const res=await api.get('/forms');list.value=res.data?.data||[]}finally{loading.value=false}}
function showDialog(row){if(row){editId.value=row.id;Object.assign(form,{name:row.name,slug:row.slug,description:row.description,isActive:row.isActive})}else{editId.value='';Object.assign(form,{name:'',slug:'',description:'',isActive:true})}visible.value=true}
async function handleSave(){if(!form.name)return ElMessage.warning('请输入名称');if(!form.slug)form.slug=form.name.toLowerCase().replace(/[^a-z0-9]+/g,'-');if(editId.value)await api.put(`/forms/${editId.value}`,form);else await api.post('/forms',form);ElMessage.success('保存成功');visible.value=false;load()}
async function handleDelete(id){await api.delete(`/forms/${id}`);ElMessage.success('删除成功');load()}
async function viewSubmissions(row){const res=await api.get(`/forms/${row.id}/submissions`);submissions.value=res.data?.data||[];subVisible.value=true}
function formatData(d){try{return Object.entries(JSON.parse(d)).map(([k,v])=>`${k}: ${v}`).join(' | ')}catch{return d}}
onMounted(load)
</script>
