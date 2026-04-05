<template>
  <div>
    <div class="page-header"><h2>SEO 重定向</h2><el-button type="primary" @click="showDialog()">添加规则</el-button></div>
    <div class="card">
      <el-table :data="list" stripe v-loading="loading">
        <el-table-column prop="source" label="源路径" />
        <el-table-column prop="target" label="目标路径" />
        <el-table-column prop="statusCode" label="状态码" width="100"><template #default="{ row }"><el-tag size="small">{{ row.statusCode }}</el-tag></template></el-table-column>
        <el-table-column prop="hitCount" label="命中次数" width="100" />
        <el-table-column prop="isActive" label="启用" width="80"><template #default="{ row }"><el-switch v-model="row.isActive" @change="toggleActive(row)" /></template></el-table-column>
        <el-table-column label="操作" width="120">
          <template #default="{ row }">
            <el-button size="small" @click="showDialog(row)">编辑</el-button>
            <el-popconfirm title="删除？" @confirm="handleDelete(row.id)"><template #reference><el-button size="small" type="danger">删除</el-button></template></el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
    </div>
    <el-dialog v-model="visible" :title="editId?'编辑重定向':'添加重定向'" width="500px">
      <el-form :model="form" label-width="100px">
        <el-form-item label="源路径"><el-input v-model="form.source" placeholder="/old-page" /></el-form-item>
        <el-form-item label="目标路径"><el-input v-model="form.target" placeholder="/new-page" /></el-form-item>
        <el-form-item label="状态码"><el-select v-model="form.statusCode"><el-option label="301 永久" :value="301" /><el-option label="302 临时" :value="302" /></el-select></el-form-item>
        <el-form-item label="启用"><el-switch v-model="form.isActive" /></el-form-item>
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
const form=reactive({source:'',target:'',statusCode:301,isActive:true})
async function load(){loading.value=true;try{const res=await api.get('/seo/redirects');list.value=res.data?.data||[]}finally{loading.value=false}}
function showDialog(row){if(row){editId.value=row.id;Object.assign(form,{source:row.source,target:row.target,statusCode:row.statusCode,isActive:row.isActive})}else{editId.value='';Object.assign(form,{source:'',target:'',statusCode:301,isActive:true})}visible.value=true}
async function handleSave(){if(!form.source||!form.target)return ElMessage.warning('请填写路径');if(editId.value)await api.put(`/seo/redirects/${editId.value}`,form);else await api.post('/seo/redirects',form);ElMessage.success('保存成功');visible.value=false;load()}
async function handleDelete(id){await api.delete(`/seo/redirects/${id}`);ElMessage.success('删除成功');load()}
async function toggleActive(row){await api.put(`/seo/redirects/${row.id}`,{isActive:row.isActive})}
onMounted(load)
</script>
