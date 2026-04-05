<template>
  <div>
    <div class="page-header"><h2>标签管理</h2>
      <div style="display:flex;gap:8px;"><el-input v-model="newTag" placeholder="输入标签名" style="width:200px" @keyup.enter="handleCreate" /><el-button type="primary" @click="handleCreate">添加</el-button></div>
    </div>
    <div class="card">
      <el-table :data="list" stripe v-loading="loading">
        <el-table-column prop="name" label="标签名" />
        <el-table-column prop="slug" label="别名" />
        <el-table-column prop="createdAt" label="创建时间" width="160"><template #default="{ row }">{{ new Date(row.createdAt).toLocaleString() }}</template></el-table-column>
        <el-table-column label="操作" width="80">
          <template #default="{ row }"><el-popconfirm title="删除此标签？" @confirm="handleDelete(row.id)"><template #reference><el-button size="small" type="danger">删除</el-button></template></el-popconfirm></template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>
<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import api from '../../api'
const list=ref([]);const loading=ref(false);const newTag=ref('')
async function load(){loading.value=true;try{const res=await api.get('/tags');list.value=res.data||[]}finally{loading.value=false}}
async function handleCreate(){if(!newTag.value)return;await api.post('/tags',{name:newTag.value});ElMessage.success('添加成功');newTag.value='';load()}
async function handleDelete(id){await api.delete(`/tags/${id}`);ElMessage.success('删除成功');load()}
onMounted(load)
</script>
