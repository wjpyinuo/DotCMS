<template>
  <div>
    <div class="page-header"><h2>友情链接</h2><el-button type="primary" @click="showDialog()">添加链接</el-button></div>
    <div class="card">
      <el-table :data="list" stripe v-loading="loading">
        <el-table-column prop="name" label="名称" />
        <el-table-column prop="url" label="链接" show-overflow-tooltip />
        <el-table-column prop="status" label="状态" width="80"><template #default="{ row }"><el-tag :type="row.status===1?'success':'info'" size="small">{{ row.status===1?'启用':'禁用' }}</el-tag></template></el-table-column>
        <el-table-column prop="sortOrder" label="排序" width="80" />
        <el-table-column label="操作" width="150">
          <template #default="{ row }">
            <el-button size="small" @click="showDialog(row)">编辑</el-button>
            <el-popconfirm title="删除？" @confirm="handleDelete(row.id)"><template #reference><el-button size="small" type="danger">删除</el-button></template></el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
    </div>
    <el-dialog v-model="visible" :title="editId?'编辑链接':'添加链接'" width="500px">
      <el-form :model="form" label-width="80px">
        <el-form-item label="名称"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="链接"><el-input v-model="form.url" placeholder="https://" /></el-form-item>
        <el-form-item label="Logo"><el-input v-model="form.logo" placeholder="Logo URL" /></el-form-item>
        <el-form-item label="排序"><el-input-number v-model="form.sortOrder" :min="0" /></el-form-item>
        <el-form-item label="状态"><el-switch v-model="form.status" :active-value="1" :inactive-value="0" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="visible=false">取消</el-button><el-button type="primary" @click="handleSave">保存</el-button></template>
    </el-dialog>
  </div>
</template>
<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import api from '../../api'
const list=ref([]);const loading=ref(false);const visible=ref(false);const editId=ref('')
const form=reactive({name:'',url:'',logo:'',sortOrder:0,status:1})
async function load(){loading.value=true;try{const res=await api.get('/links/all');list.value=res.data||[]}finally{loading.value=false}}
function showDialog(row){if(row){editId.value=row.id;Object.assign(form,{name:row.name,url:row.url,logo:row.logo,sortOrder:row.sortOrder,status:row.status})}else{editId.value='';Object.assign(form,{name:'',url:'',logo:'',sortOrder:0,status:1})}visible.value=true}
async function handleSave(){if(!form.name||!form.url)return ElMessage.warning('请填写名称和链接');if(editId.value)await api.put(`/links/${editId.value}`,form);else await api.post('/links',form);ElMessage.success('保存成功');visible.value=false;load()}
async function handleDelete(id){await api.delete(`/links/${id}`);ElMessage.success('删除成功');load()}
onMounted(load)
</script>
